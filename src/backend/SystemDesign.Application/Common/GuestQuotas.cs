namespace SystemDesign.Application.Common;

/// <summary>
/// Per-guest storage limits (anti-spam). Rate limits per IP / guest are applied in the API layer.
/// </summary>
public static class GuestQuotas
{
    /// <summary>Maximum diagrams (not deleted) one guest can keep</summary>
    public const int MaxDiagramsPerOwner = 100;

    /// <summary>Maximum saved versions per diagram</summary>
    public const int MaxVersionsPerDiagram = 200;

    /// <summary>Maximum size of diagram JSON (JsonData / ContentJson), in characters</summary>
    public const int MaxContentLength = 512 * 1024;
}
