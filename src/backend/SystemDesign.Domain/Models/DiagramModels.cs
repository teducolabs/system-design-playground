using SystemDesign.Domain.Enums;

namespace SystemDesign.Domain.Models;

// ============================================
// Nội dung sơ đồ (schema v2) - lưu nguyên dạng JSON (jsonb) trong Diagram.JsonData và Scenario.ContentJson.
// Khớp với Diagram / DiagramNode / DiagramEdge ở frontend (diagram/model.ts).
// Mô phỏng chạy ở trình duyệt; backend chỉ lưu, kiểm tra và đọc nội dung (ví dụ để dựng prompt AI).
// ============================================

/// <summary>Toàn bộ sơ đồ</summary>
/// <param name="SchemaVersion">Phiên bản cấu trúc, hiện là 2</param>
public record DiagramContent(
    int SchemaVersion,
    List<DiagramNode> Nodes,
    List<DiagramEdge> Edges
)
{
    public const int CurrentSchemaVersion = 2;
}

/// <summary>Một thành phần trên sơ đồ</summary>
/// <param name="Kind">Kiểu hành vi - quyết định cách mô phỏng</param>
/// <param name="ComponentId">Id mục trong catalog (ví dụ "aws-rds", "redis") - chỉ là nhãn sản phẩm</param>
/// <param name="Params">Tham số theo schema của Kind (ví dụ vcpu, cpuMsPerRequest, ramGb)</param>
/// <param name="Zone">Availability zone: "a", "b" hoặc "c"</param>
public record DiagramNode(
    string Id,
    ComponentKind Kind,
    string ComponentId,
    string Label,
    Dictionary<string, double> Params,
    string? Zone = null,
    Position? Position = null
);

/// <summary>Kết nối có hướng: Source gửi request tới Target</summary>
/// <param name="Weight">Tỉ trọng chia tải khi Source nối tới nhiều Target (mặc định 1)</param>
/// <param name="LatencyMs">Độ trễ mạng thêm trên kết nối</param>
public record DiagramEdge(
    string Id,
    string Source,
    string Target,
    double? Weight = null,
    double? LatencyMs = null
);

/// <summary>Vị trí node trên canvas</summary>
public record Position(double X, double Y);
