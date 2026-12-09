namespace SystemDesign.Domain.Entities;

/// <summary>
/// When an anonymous guest was last seen, used to delete abandoned data. One row per guest id.
/// </summary>
public sealed class GuestActivity
{
    /// <summary>Guest id ("guest-&lt;uuid&gt;"), the same value as Diagram.OwnerId</summary>
    public required string OwnerId { get; set; }

    public DateTime LastSeenAt { get; set; }

    /// <summary>
    /// True when the visitor accepted browser storage, so the id survives the tab and may come back later.
    /// False for "this session only": once the tab is closed nobody can reach the data again.
    /// </summary>
    public bool IsPersistent { get; set; }
}
