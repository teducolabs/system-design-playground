using SystemDesign.Domain.Enums;

namespace SystemDesign.Domain.Models;

// ============================================
// Diagram content (schema v2) - stored as raw JSON (jsonb) in Diagram.JsonData and Scenario.ContentJson.
// Matches Diagram / DiagramNode / DiagramEdge in the frontend (diagram/model.ts).
// Simulation runs in the browser; the backend only stores, validates and reads the content (e.g. to build AI prompts).
// ============================================

/// <summary>The whole diagram</summary>
/// <param name="SchemaVersion">Schema version, currently 2</param>
public record DiagramContent(
    int SchemaVersion,
    List<DiagramNode> Nodes,
    List<DiagramEdge> Edges
)
{
    public const int CurrentSchemaVersion = 2;
}

/// <summary>A component on the diagram</summary>
/// <param name="Kind">Behavior kind - determines how it is simulated</param>
/// <param name="ComponentId">Catalog entry id (e.g. "aws-rds", "redis") - only a product label</param>
/// <param name="Params">Parameters per the Kind's schema (e.g. vcpu, cpuMsPerRequest, ramGb)</param>
/// <param name="Zone">Availability zone: "a", "b" or "c"</param>
public record DiagramNode(
    string Id,
    ComponentKind Kind,
    string ComponentId,
    string Label,
    Dictionary<string, double> Params,
    string? Zone = null,
    Position? Position = null
);

/// <summary>Directed connection: Source sends requests to Target</summary>
/// <param name="Weight">Load-split weight when Source connects to multiple Targets (default 1)</param>
/// <param name="LatencyMs">Extra network latency on the connection</param>
public record DiagramEdge(
    string Id,
    string Source,
    string Target,
    double? Weight = null,
    double? LatencyMs = null
);

/// <summary>Node position on the canvas</summary>
public record Position(double X, double Y);
