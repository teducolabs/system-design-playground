using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Common;

/// <summary>
/// Ownership check shared by the diagram and scenario handlers. A diagram owned by someone else is
/// reported exactly like a missing one, so ids cannot be probed.
/// </summary>
public static class OwnedDiagrams
{
    public const string NotFound = "Diagram not found";

    public static async Task<Diagram?> FindAsync(IRepository<Diagram> repository, Guid id, string ownerId, CancellationToken ct)
    {
        var diagram = await repository.GetByIdAsync(id, ct);
        return diagram is { IsDeleted: false } && diagram.OwnerId == ownerId ? diagram : null;
    }
}
