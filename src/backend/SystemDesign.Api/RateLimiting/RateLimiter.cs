using Microsoft.Extensions.Options;

namespace SystemDesign.Api.RateLimiting;

/// <summary>Result of a rate-limit check; RetryAfter is set when the request is rejected</summary>
public readonly record struct RateLimitDecision(bool Allowed, TimeSpan? RetryAfter, string? Reason)
{
    public static readonly RateLimitDecision Allow = new(true, null, null);
}

/// <summary>
/// Fixed-window rate limiting per hashed client IP and per hashed guest id, with counters in an
/// <see cref="IRateLimitStore"/> (Redis in production, memory locally). If the store fails (Redis down),
/// the request is allowed and a warning is logged (fail open), so an outage does not take the API down.
/// </summary>
public sealed class RateLimiter(IRateLimitStore store, IOptionsMonitor<RateLimitOptions> options, ILogger<RateLimiter> logger)
{
    public async Task<RateLimitDecision> CheckAsync(string policyName, string clientIpTag, string? guestTag)
    {
        var settings = options.CurrentValue;
        if (!settings.Enabled || !settings.Policies.TryGetValue(policyName, out var policy))
            return RateLimitDecision.Allow;

        try
        {
            if (guestTag is not null && settings.MaxGuestsPerIpPerDay > 0)
            {
                var day = DateTime.UtcNow.ToString("yyyyMMdd");
                var guests = await store.AddToSetAsync($"{settings.KeyPrefix}guests:{clientIpTag}:{day}", guestTag, TimeSpan.FromDays(2));
                if (guests > settings.MaxGuestsPerIpPerDay)
                    return new RateLimitDecision(false, DateTime.UtcNow.Date.AddDays(1) - DateTime.UtcNow, "Too many new devices from this network today");
            }

            var ipDecision = await HitAsync($"{settings.KeyPrefix}{policyName}:ip:{clientIpTag}", policy.PerIp);
            if (!ipDecision.Allowed)
                return ipDecision with { Reason = "Too many requests from this network" };

            if (guestTag is not null)
            {
                var guestDecision = await HitAsync($"{settings.KeyPrefix}{policyName}:guest:{guestTag}", policy.PerGuest);
                if (!guestDecision.Allowed)
                    return guestDecision with { Reason = "Too many requests from this device" };
            }

            return RateLimitDecision.Allow;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Rate limiter store unavailable; allowing request for policy {Policy}", policyName);
            return RateLimitDecision.Allow;
        }
    }

    private async Task<RateLimitDecision> HitAsync(string key, WindowLimit limit)
    {
        if (limit.PermitLimit <= 0 || limit.WindowSeconds <= 0)
            return RateLimitDecision.Allow;

        var (count, timeLeft) = await store.IncrementAsync(key, TimeSpan.FromSeconds(limit.WindowSeconds));
        return count <= limit.PermitLimit
            ? RateLimitDecision.Allow
            : new RateLimitDecision(false, timeLeft < TimeSpan.FromSeconds(1) ? TimeSpan.FromSeconds(1) : timeLeft, null);
    }
}
