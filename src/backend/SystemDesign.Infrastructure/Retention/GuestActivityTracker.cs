using Microsoft.EntityFrameworkCore;
using SystemDesign.Infrastructure.Persistence;

namespace SystemDesign.Infrastructure.Retention;

/// <summary>Records that a guest was active (upsert into GuestActivities)</summary>
public sealed class GuestActivityTracker(ApplicationDbContext db)
{
    public Task TouchAsync(string ownerId, bool isPersistent, DateTime now, CancellationToken ct) =>
        db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "GuestActivities" ("OwnerId", "LastSeenAt", "IsPersistent")
            VALUES ({ownerId}, {now}, {isPersistent})
            ON CONFLICT ("OwnerId") DO UPDATE
            SET "LastSeenAt" = EXCLUDED."LastSeenAt", "IsPersistent" = EXCLUDED."IsPersistent"
            """, ct);
}
