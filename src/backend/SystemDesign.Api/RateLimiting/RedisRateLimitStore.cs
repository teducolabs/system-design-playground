using StackExchange.Redis;

namespace SystemDesign.Api.RateLimiting;

/// <summary>Rate-limit counters in Redis; each operation is one atomic Lua script</summary>
public sealed class RedisRateLimitStore(IConnectionMultiplexer redis) : IRateLimitStore
{
    // Returns { count, ttl_ms }, creating the counter with the window as expiry
    private const string IncrementScript = """
        local count = redis.call('INCR', KEYS[1])
        if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
        local ttl = redis.call('PTTL', KEYS[1])
        if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
        return { count, ttl }
        """;

    // Adds the member, sets the expiry once; returns the set size
    private const string AddToSetScript = """
        redis.call('SADD', KEYS[1], ARGV[1])
        if redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
        return redis.call('SCARD', KEYS[1])
        """;

    public async Task<(long Count, TimeSpan TimeLeft)> IncrementAsync(string key, TimeSpan window)
    {
        var result = (RedisResult[])(await redis.GetDatabase().ScriptEvaluateAsync(
            IncrementScript, [new RedisKey(key)], [(long)window.TotalMilliseconds]))!;
        return ((long)result[0], TimeSpan.FromMilliseconds((long)result[1]));
    }

    public async Task<long> AddToSetAsync(string key, string member, TimeSpan lifetime) =>
        (long)await redis.GetDatabase().ScriptEvaluateAsync(
            AddToSetScript, [new RedisKey(key)], [member, (long)lifetime.TotalSeconds]);
}
