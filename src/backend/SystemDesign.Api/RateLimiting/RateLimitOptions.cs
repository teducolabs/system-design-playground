namespace SystemDesign.Api.RateLimiting;

/// <summary>A fixed-window limit: at most PermitLimit requests per WindowSeconds</summary>
public sealed class WindowLimit
{
    public int PermitLimit { get; set; }
    public int WindowSeconds { get; set; }
}

/// <summary>Limits of one policy, counted per client IP and per guest id (device)</summary>
public sealed class RateLimitPolicy
{
    public WindowLimit PerIp { get; set; } = new();
    public WindowLimit PerGuest { get; set; } = new();
}

/// <summary>
/// "RateLimiting" configuration section. Counters live in Redis so they hold across restarts and instances.
/// IP limits are generous because a classroom or office can share one public IP.
/// </summary>
public sealed class RateLimitOptions
{
    public const string SectionName = "RateLimiting";

    public bool Enabled { get; set; } = true;

    /// <summary>Prefix for every Redis key, so the Redis server can be shared with other apps</summary>
    public string KeyPrefix { get; set; } = "syslab:rl:";

    /// <summary>Most distinct guest ids one IP may use per day (stops rotating ids to dodge the per-guest limits)</summary>
    public int MaxGuestsPerIpPerDay { get; set; } = 300;

    public Dictionary<string, RateLimitPolicy> Policies { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

/// <summary>Policy names used by the endpoints</summary>
public static class RateLimitPolicies
{
    /// <summary>GET requests</summary>
    public const string Read = "read";
    /// <summary>PUT / DELETE</summary>
    public const string Write = "write";
    /// <summary>Creating a project or a version (spam target)</summary>
    public const string Create = "create";
}
