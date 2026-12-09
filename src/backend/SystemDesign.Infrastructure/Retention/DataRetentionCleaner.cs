using Microsoft.EntityFrameworkCore;
using SystemDesign.Infrastructure.Persistence;

namespace SystemDesign.Infrastructure.Retention;

/// <summary>Rows removed by one cleanup run</summary>
public sealed record DataRetentionResult(int PurgedDeletedDiagrams, int InactiveGuestDiagrams, int UntrackedDiagrams, int GuestActivities);

/// <summary>
/// Hard-deletes data nobody can reach or use any more (scenarios go with their diagram through the cascade FK):
/// <list type="bullet">
/// <item>diagrams soft-deleted before <c>purgeDeletedBefore</c>;</item>
/// <item>all diagrams of "this session only" guests last seen before <c>sessionGuestsSeenBefore</c>
/// (their id was never saved, so the data is unreachable once the tab closed);</item>
/// <item>all diagrams of guests who accepted storage but were last seen before <c>persistentGuestsSeenBefore</c>;</item>
/// <item>diagrams without any activity record (older data) not changed since <c>persistentGuestsSeenBefore</c>.</item>
/// </list>
/// </summary>
public sealed class DataRetentionCleaner(ApplicationDbContext db)
{
    public async Task<DataRetentionResult> RunAsync(
        DateTime purgeDeletedBefore, DateTime sessionGuestsSeenBefore, DateTime persistentGuestsSeenBefore, CancellationToken ct)
    {
        var purged = await db.Diagrams
            .Where(d => d.IsDeleted && (d.UpdatedAt ?? d.CreatedAt) < purgeDeletedBefore)
            .ExecuteDeleteAsync(ct);

        var staleGuests = db.GuestActivities.Where(a =>
            (!a.IsPersistent && a.LastSeenAt < sessionGuestsSeenBefore) ||
            (a.IsPersistent && a.LastSeenAt < persistentGuestsSeenBefore));

        var inactive = await db.Diagrams
            .Where(d => staleGuests.Any(a => a.OwnerId == d.OwnerId))
            .ExecuteDeleteAsync(ct);

        var activities = await staleGuests.ExecuteDeleteAsync(ct);

        var untracked = await db.Diagrams
            .Where(d => !db.GuestActivities.Any(a => a.OwnerId == d.OwnerId)
                        && (d.UpdatedAt ?? d.CreatedAt) < persistentGuestsSeenBefore)
            .ExecuteDeleteAsync(ct);

        return new DataRetentionResult(purged, inactive, untracked, activities);
    }
}
