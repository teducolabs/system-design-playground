namespace SystemDesign.Domain.Entities;

/// <summary>
/// Entity representing a diagram (project) in the system
/// </summary>
public sealed class Diagram : BaseEntity, IOwnable
{
    public required string Name { get; set; }
    public string? Description { get; set; }

    /// <summary>
    /// User ID of the creator or owner
    /// </summary>
    public Guid? UserId { get; set; }

    /// <summary>
    /// Creator or owner of the diagram
    /// </summary>
    public string? CreatedBy { get; set; }

    // Stores the diagram JSON from React Flow
    public required string JsonData { get; set; }

    public int Version { get; set; } = 1;


    /// <summary>
    /// Relationship: one Diagram has many Scenarios (versions)
    /// </summary>
    public ICollection<Scenario> Scenarios { get; set; } = new List<Scenario>();

    public required string OwnerId { get; set; }
}
