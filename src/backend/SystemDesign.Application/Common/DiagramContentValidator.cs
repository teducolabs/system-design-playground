using System.Text.Json;
using SystemDesign.Domain.Models;

namespace SystemDesign.Application.Common;

/// <summary>
/// Kiểm tra JSON sơ đồ trước khi lưu (Diagram.JsonData, Scenario.ContentJson):
/// đúng schema v2, kind hợp lệ, id node không trùng, cạnh trỏ tới node có thật.
/// </summary>
public static class DiagramContentValidator
{
    public const int MaxNodes = 500;

    /// <summary>Trả về null nếu hợp lệ, ngược lại là thông báo lỗi</summary>
    public static string? Validate(string json)
    {
        DiagramContent? diagram;
        try
        {
            diagram = JsonSerializer.Deserialize<DiagramContent>(json, JsonSerializerOptions.Web);
        }
        catch (JsonException ex)
        {
            return $"Nội dung sơ đồ không hợp lệ: {ex.Message}";
        }

        if (diagram is null)
            return "Nội dung sơ đồ trống";
        if (diagram.SchemaVersion != DiagramContent.CurrentSchemaVersion)
            return $"schemaVersion phải là {DiagramContent.CurrentSchemaVersion}";
        if (diagram.Nodes is null || diagram.Edges is null)
            return "Sơ đồ phải có nodes và edges";
        if (diagram.Nodes.Count > MaxNodes)
            return $"Sơ đồ tối đa {MaxNodes} thành phần";

        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var node in diagram.Nodes)
        {
            if (string.IsNullOrWhiteSpace(node.Id) || !ids.Add(node.Id))
                return $"Id node trống hoặc bị trùng: '{node.Id}'";
            if (node.Params is null)
                return $"Node '{node.Id}' thiếu params";
            if (node.Params.Values.Any(v => double.IsNaN(v) || double.IsInfinity(v)))
                return $"Node '{node.Id}' có tham số không phải số hữu hạn";
        }

        foreach (var edge in diagram.Edges)
        {
            if (!ids.Contains(edge.Source) || !ids.Contains(edge.Target))
                return $"Kết nối '{edge.Id}' trỏ tới node không tồn tại";
        }

        return null;
    }
}
