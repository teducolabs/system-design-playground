using SystemDesign.Domain.Enums;

namespace SystemDesign.Domain.Models;

/// <summary>
/// Thông số kỹ thuật cho mô phỏng node
/// </summary>
public record NodeSpecs(
    double LatencyBase,
    int MaxThroughput,
    double Reliability
);

/// <summary>
/// Logic routing và dependencies của node
/// </summary>
public record NodeLogic(
    List<string> CanReceiveFrom,
    List<string> CanSendTo
);

/// <summary>
/// Technical Props - Cấu hình kỹ thuật của node
/// </summary>
public record TechnicalProps(
    int? InstanceCount = null,
    bool? IsClustered = null,
    string? BackupPolicy = null,
    string? Region = null,
    Dictionary<string, object>? AdditionalProps = null
);

/// <summary>
/// Simulation Props - Thông số mô phỏng
/// </summary>
public record SimulationProps(
    double ProcessingTimeMs,
    double FailureRate,
    int? QueueSize = null,
    double? CurrentLoad = null
);

/// <summary>
/// Metadata đầy đủ cho node - chứa tất cả thông tin về node
/// </summary>
/// <param name="Category">Nhóm cũ (5 nhóm) - vẫn dùng cho phân tích tĩnh, AI và xuất k6</param>
/// <param name="Kind">Kiểu hành vi dùng cho mô phỏng. Null với sơ đồ tạo trước khi có catalog.</param>
/// <param name="ComponentId">Id mục trong catalog (ví dụ "aws-rds", "redis")</param>
/// <param name="Params">Tham số tài nguyên theo schema của Kind (ví dụ vcpu, cpuMsPerRequest, ramGb)</param>
/// <param name="Zone">Availability zone ("a", "b", "c") - dùng cho kịch bản zone outage</param>
public record NodeMetadata(
    string Label,
    string Category,
    NodeSpecs Specs,
    List<string>? Technologies = null,
    string? Provider = null,
    NodeLogic? Logic = null,
    TechnicalProps? Props = null,
    SimulationProps? Simulation = null,
    string? IconName = null,
    string? Status = null,
    ComponentKind? Kind = null,
    string? ComponentId = null,
    Dictionary<string, double>? Params = null,
    string? Zone = null
);

/// <summary>
/// Vị trí node trên canvas
/// </summary>
public record Position(double X, double Y);

/// <summary>
/// Model node duy nhất - dùng cho cả Backend logic và React Flow visualization
/// </summary>
public record NodeModel(
    string Id,
    string Type,
    NodeMetadata Metadata,
    Position? Position = null
);
