using Microsoft.Extensions.Caching.Memory;

namespace SystemDesign.Api.Guests;

/// <summary>
/// Anonymous guest identity. There are no accounts: the browser creates a random id ("guest-&lt;uuid&gt;"),
/// keeps it in localStorage and sends it in the X-Guest-Id header. It owns that browser's diagrams.
/// It is not personal data, but it works like a password for those diagrams, so it is never logged
/// in full or returned in responses.
/// </summary>
public static class GuestId
{
    public const string HeaderName = "X-Guest-Id";

    /// <summary>"1" when the visitor accepted browser storage (the id is kept), "0" for this session only</summary>
    public const string PersistentHeaderName = "X-Guest-Persistent";

    /// <summary>Activity is written at most once per hour per guest and persistence choice</summary>
    private static readonly TimeSpan TouchInterval = TimeSpan.FromHours(1);
    private const string Prefix = "guest-";
    private const string ItemKey = "syslab.guestId";

    /// <summary>Normalized guest id if the value is "guest-" followed by a UUID, otherwise null</summary>
    public static string? Parse(string? value)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Length > 64 || !value.StartsWith(Prefix, StringComparison.Ordinal))
            return null;
        return Guid.TryParse(value.AsSpan(Prefix.Length), out var id) && id != Guid.Empty ? Prefix + id.ToString("D") : null;
    }

    /// <summary>The validated guest id of the request (set by RequireGuest)</summary>
    public static string Get(HttpContext context) =>
        context.Items[ItemKey] as string ?? throw new InvalidOperationException("Endpoint is missing RequireGuest()");

    /// <summary>Short, non-reversible tag for logs and rate-limit keys</summary>
    public static string Fingerprint(string guestId) =>
        Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(guestId)))[..16];

    /// <summary>
    /// Rejects requests without a valid X-Guest-Id header (400) and records that the guest is active
    /// (for the cleanup of abandoned data). A missing X-Guest-Persistent header counts as persistent, so data is
    /// never removed early by mistake.
    /// </summary>
    public static TBuilder RequireGuest<TBuilder>(this TBuilder builder) where TBuilder : IEndpointConventionBuilder =>
        builder.AddEndpointFilter(async (ctx, next) =>
        {
            var http = ctx.HttpContext;
            var guestId = Parse(http.Request.Headers[HeaderName]);
            if (guestId is null)
                return Results.BadRequest(new { error = $"Missing or invalid {HeaderName} header" });
            http.Items[ItemKey] = guestId;

            var persistent = http.Request.Headers[PersistentHeaderName] != "0";
            var cache = http.RequestServices.GetRequiredService<IMemoryCache>();
            var touchKey = $"guest-touch:{Fingerprint(guestId)}:{persistent}";
            if (!cache.TryGetValue(touchKey, out _))
            {
                var tracker = http.RequestServices.GetRequiredService<SystemDesign.Infrastructure.Retention.GuestActivityTracker>();
                await tracker.TouchAsync(guestId, persistent, DateTime.UtcNow, http.RequestAborted);
                cache.Set(touchKey, true, TouchInterval);
            }

            return await next(ctx);
        });
}
