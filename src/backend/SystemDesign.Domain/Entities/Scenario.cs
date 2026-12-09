namespace SystemDesign.Domain.Entities;

/// <summary>
/// Entity storing the drawing and JSON of each scenario/version
/// </summary>
public sealed class Scenario : BaseEntity
{
    public Guid DiagramId { get; init; }
    
    /// <summary>
    /// Id of the parent version (to build the version tree)
    /// </summary>
    public Guid? ParentScenarioId { get; set; }
    
    public required string Name { get; set; }
    
    /// <summary>
    /// Version tag, e.g. "1.0.1"
    /// </summary>
    public required string VersionTag { get; set; }
    
    /// <summary>
    /// Short description of the change
    /// </summary>
    public string ChangeLog { get; set; } = string.Empty;
    
    /// <summary>
    /// JSON content of the diagram (nodes, edges)
    /// </summary>
    public required string ContentJson { get; set; }
    
    /// <summary>
    /// True if archived (read-only), false if it is the version being edited
    /// </summary>
    public bool IsSnapshot { get; set; }
    
    // Navigation property
    public Diagram? Diagram { get; set; }
}
