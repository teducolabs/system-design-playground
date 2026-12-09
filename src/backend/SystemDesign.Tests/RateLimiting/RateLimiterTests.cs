using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using SystemDesign.Api.RateLimiting;

namespace SystemDesign.Tests.RateLimiting;

public class RateLimiterTests
{
    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 9, 10, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class StaticOptions(RateLimitOptions value) : IOptionsMonitor<RateLimitOptions>
    {
        public RateLimitOptions CurrentValue => value;
        public RateLimitOptions Get(string? name) => value;
        public IDisposable? OnChange(Action<RateLimitOptions, string?> listener) => null;
    }

    private sealed class BrokenStore : IRateLimitStore
    {
        public Task<(long Count, TimeSpan TimeLeft)> IncrementAsync(string key, TimeSpan window) => throw new TimeoutException("redis down");
        public Task<long> AddToSetAsync(string key, string member, TimeSpan lifetime) => throw new TimeoutException("redis down");
    }

    private static RateLimitOptions Options(int perIp, int perGuest, int maxGuestsPerIp = 100) => new()
    {
        MaxGuestsPerIpPerDay = maxGuestsPerIp,
        Policies = new(StringComparer.OrdinalIgnoreCase)
        {
            ["create"] = new RateLimitPolicy
            {
                PerIp = new WindowLimit { PermitLimit = perIp, WindowSeconds = 60 },
                PerGuest = new WindowLimit { PermitLimit = perGuest, WindowSeconds = 60 },
            },
        },
    };

    private static RateLimiter Limiter(IRateLimitStore store, RateLimitOptions options) =>
        new(store, new StaticOptions(options), NullLogger<RateLimiter>.Instance);

    [Fact]
    public async Task Rejects_a_guest_over_its_limit_until_the_window_ends()
    {
        var clock = new ManualClock();
        var limiter = Limiter(new MemoryRateLimitStore(clock), Options(perIp: 100, perGuest: 2));

        (await limiter.CheckAsync("create", "ip1", "g1")).Allowed.Should().BeTrue();
        (await limiter.CheckAsync("create", "ip1", "g1")).Allowed.Should().BeTrue();
        var rejected = await limiter.CheckAsync("create", "ip1", "g1");
        rejected.Allowed.Should().BeFalse();
        rejected.RetryAfter.Should().BeCloseTo(TimeSpan.FromSeconds(60), TimeSpan.FromSeconds(1));

        // Another guest on the same network is not affected
        (await limiter.CheckAsync("create", "ip1", "g2")).Allowed.Should().BeTrue();

        clock.Now += TimeSpan.FromSeconds(61);
        (await limiter.CheckAsync("create", "ip1", "g1")).Allowed.Should().BeTrue();
    }

    [Fact]
    public async Task The_ip_limit_covers_all_guests_of_a_network()
    {
        var limiter = Limiter(new MemoryRateLimitStore(new ManualClock()), Options(perIp: 3, perGuest: 100));

        for (var i = 0; i < 3; i++)
            (await limiter.CheckAsync("create", "ip1", $"g{i}")).Allowed.Should().BeTrue();

        var rejected = await limiter.CheckAsync("create", "ip1", "g9");
        rejected.Allowed.Should().BeFalse();
        rejected.Reason.Should().Contain("network");
        (await limiter.CheckAsync("create", "ip2", "g9")).Allowed.Should().BeTrue();
    }

    [Fact]
    public async Task Limits_new_guest_ids_per_network_per_day()
    {
        var limiter = Limiter(new MemoryRateLimitStore(new ManualClock()), Options(perIp: 100, perGuest: 100, maxGuestsPerIp: 2));

        (await limiter.CheckAsync("create", "ip1", "g1")).Allowed.Should().BeTrue();
        (await limiter.CheckAsync("create", "ip1", "g2")).Allowed.Should().BeTrue();
        (await limiter.CheckAsync("create", "ip1", "g1")).Allowed.Should().BeTrue();
        (await limiter.CheckAsync("create", "ip1", "g3")).Reason.Should().Contain("new devices");
    }

    [Fact]
    public async Task Fails_open_when_the_store_is_down() =>
        (await Limiter(new BrokenStore(), Options(1, 1)).CheckAsync("create", "ip1", "g1")).Allowed.Should().BeTrue();

    [Fact]
    public async Task Unknown_policy_or_disabled_limiter_allows()
    {
        var options = Options(0, 0);
        (await Limiter(new BrokenStore(), options).CheckAsync("other", "ip1", "g1")).Allowed.Should().BeTrue();
        options.Enabled = false;
        (await Limiter(new BrokenStore(), options).CheckAsync("create", "ip1", "g1")).Allowed.Should().BeTrue();
    }
}
