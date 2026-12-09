using System.Text.Json;
using SystemDesign.Domain.Models;

namespace SystemDesign.Application.Common;

/// <summary>
/// Validates diagram JSON before saving (Diagram.JsonData, Scenario.ContentJson):
/// schema v2, valid kinds, unique node ids, edges pointing to existing nodes.
/// </summary>
public static class DiagramContentValidator
{
    public const int MaxNodes = 500;

    /// <summary>Returns null if valid, otherwise an error message</summary>
    public static string? Validate(string json)
    {
        if (string.IsNullOrEmpty(json))
            return "Diagram content is empty";
        if (json.Length > GuestQuotas.MaxContentLength)
            return $"Diagram content is too large (max {GuestQuotas.MaxContentLength / 1024} KB)";

        DiagramContent? diagram;
        try
        {
            diagram = JsonSerializer.Deserialize<DiagramContent>(json, JsonSerializerOptions.Web);
        }
        catch (JsonException ex)
        {
            return $"Invalid diagram content: {ex.Message}";
        }

        if (diagram is null)
            return "Diagram content is empty";
        if (diagram.SchemaVersion != DiagramContent.CurrentSchemaVersion)
            return $"schemaVersion must be {DiagramContent.CurrentSchemaVersion}";
        if (diagram.Nodes is null || diagram.Edges is null)
            return "Diagram must have nodes and edges";
        if (diagram.Nodes.Count > MaxNodes)
            return $"Diagram can have at most {MaxNodes} components";

        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var node in diagram.Nodes)
        {
            if (string.IsNullOrWhiteSpace(node.Id) || !ids.Add(node.Id))
                return $"Node id is empty or duplicated: '{node.Id}'";
            if (node.Params is null)
                return $"Node '{node.Id}' is missing params";
            if (node.Params.Values.Any(v => double.IsNaN(v) || double.IsInfinity(v)))
                return $"Node '{node.Id}' has a parameter that is not a finite number";
        }

        foreach (var edge in diagram.Edges)
        {
            if (!ids.Contains(edge.Source) || !ids.Contains(edge.Target))
                return $"Connection '{edge.Id}' points to a node that does not exist";
        }

        return null;
    }
}
