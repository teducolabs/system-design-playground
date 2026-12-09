namespace SystemDesign.Api.RateLimiting;

/// <summary>
/// Counter storage for the rate limiter: Redis in production (shared across restarts and instances),
/// in memory for local development.
/// </summary>
public interface IRateLimitStore
{
    /// <summary>Adds 1 to a fixed-window counter that expires after <paramref name="window"/>; returns the count and time left</summary>
    Task<(long Count, TimeSpan TimeLeft)> IncrementAsync(string key, TimeSpan window);

    /// <summary>Adds a member to a set that expires after <paramref name="lifetime"/>; returns the set size</summary>
    Task<long> AddToSetAsync(string key, string member, TimeSpan lifetime);
}
