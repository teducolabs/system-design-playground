namespace SystemDesign.Domain.Entities;

/// <summary>
/// Entity representing a diagram (project) in the system
/// </summary>
public sealed class Diagram : BaseEntity
{
    public required string Name { get; set; }
    public string? Description { get; set; }

    // Stores the diagram JSON from React Flow
    public required string JsonData { get; set; }

    public int Version { get; set; } = 1;


    /// <summary>
    /// Relationship: one Diagram has many Scenarios (versions)
    /// </summary>
    public ICollection<Scenario> Scenarios { get; set; } = new List<Scenario>();

    /// <summary>
    /// Anonymous guest id of the browser that created the diagram ("guest-&lt;uuid&gt;", kept in its localStorage).
    /// Not personal data; only that browser can read or change the diagram.
    /// </summary>
    public required string OwnerId { get; set; }
}
