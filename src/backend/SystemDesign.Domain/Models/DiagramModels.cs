using SystemDesign.Domain.Enums;

namespace SystemDesign.Domain.Models;

// ============================================
// Diagram content (schema v2) - stored as raw JSON (jsonb) in Diagram.JsonData and Scenario.ContentJson.
// Matches Diagram / DiagramNode / DiagramEdge in the frontend (diagram/model.ts).
// Simulation runs in the browser; the backend only stores, validates and reads the content.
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
/// <param name="TimeoutMs">Caller gives up after this many ms (0 or null = no timeout)</param>
/// <param name="Retries">Extra attempts after a failure or timeout</param>
/// <param name="BackoffMs">First retry wait; doubles on each attempt</param>
/// <param name="BreakerErrorPct">Circuit breaker opens above this failure % (0 or null = off)</param>
/// <param name="BreakerOpenSec">How long the breaker stays open before a trial</param>
public record DiagramEdge(
    string Id,
    string Source,
    string Target,
    double? Weight = null,
    double? LatencyMs = null,
    double? TimeoutMs = null,
    double? Retries = null,
    double? BackoffMs = null,
    double? BreakerErrorPct = null,
    double? BreakerOpenSec = null
);

/// <summary>Node position on the canvas</summary>
public record Position(double X, double Y);
