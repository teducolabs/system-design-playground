using Microsoft.AspNetCore.Identity;

namespace SystemDesign.Domain.Entities;

/// <summary>
/// Application user - extends IdentityUser with additional properties
/// </summary>
public class ApplicationUser : IdentityUser
{
    /// <summary>
    /// The user's full name
    /// </summary>
    public string? FullName { get; set; }

    /// <summary>
    /// Account creation date
    /// </summary>
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>
    /// Last updated date
    /// </summary>
    public DateTime? UpdatedAt { get; set; }

    /// <summary>
    /// Avatar URL
    /// </summary>
    public string? AvatarUrl { get; set; }

    /// <summary>
    /// Whether the user is active
    /// </summary>
    public bool IsActive { get; set; } = true;

    // Navigation properties
    // public ICollection<Diagram> Diagrams { get; set; } = [];
}
