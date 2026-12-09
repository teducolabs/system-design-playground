using SystemDesign.Api.Guests;

namespace SystemDesign.Api.RateLimiting;

public static class RateLimitEndpointExtensions
{
    /// <summary>
    /// Applies a rate-limit policy (per client IP and per guest id) to an endpoint or group.
    /// Rejected requests get 429 with a Retry-After header.
    /// </summary>
    public static TBuilder RateLimited<TBuilder>(this TBuilder builder, string policy) where TBuilder : IEndpointConventionBuilder =>
        builder.AddEndpointFilter(async (ctx, next) =>
        {
            var http = ctx.HttpContext;
            var limiter = http.RequestServices.GetRequiredService<RateLimiter>();
            // Behind nginx, RemoteIpAddress is the real client thanks to UseForwardedHeaders.
            // Only a hash of the IP reaches the counter store: it never holds a raw address.
            var ip = HashTag(http.Connection.RemoteIpAddress?.ToString() ?? "unknown");
            var guest = GuestId.Parse(http.Request.Headers[GuestId.HeaderName]);

            var decision = await limiter.CheckAsync(policy, ip, guest is null ? null : GuestId.Fingerprint(guest));
            if (decision.Allowed)
                return await next(ctx);

            var retryAfter = (int)Math.Ceiling((decision.RetryAfter ?? TimeSpan.FromMinutes(1)).TotalSeconds);
            http.Response.Headers.RetryAfter = retryAfter.ToString();
            return Results.Json(
                new { error = $"{decision.Reason}. Please try again in {FormatWait(retryAfter)}." },
                statusCode: StatusCodes.Status429TooManyRequests);
        });

    private static string HashTag(string value) =>
        Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes("syslab-ip:" + value)))[..16];

    private static string FormatWait(int seconds) =>
        seconds < 90 ? $"{seconds} seconds" : seconds < 5400 ? $"{(seconds + 59) / 60} minutes" : $"{(seconds + 3599) / 3600} hours";
}
