using System.Collections.Concurrent;

namespace SystemDesign.Api.RateLimiting;

/// <summary>
/// In-process rate-limit counters for local development (no Redis needed). Counters reset when the app restarts
/// and are not shared between instances, so production uses <see cref="RedisRateLimitStore"/>.
/// </summary>
public sealed class MemoryRateLimitStore(TimeProvider clock) : IRateLimitStore
{
    private sealed class Entry
    {
        public long Count;
        public DateTimeOffset ExpiresAt;
        public HashSet<string>? Members;
    }

    private readonly ConcurrentDictionary<string, Entry> _entries = new();
    private long _operations;

    public Task<(long Count, TimeSpan TimeLeft)> IncrementAsync(string key, TimeSpan window)
    {
        var entry = GetLive(key, window);
        lock (entry)
        {
            entry.Count++;
            return Task.FromResult((entry.Count, entry.ExpiresAt - clock.GetUtcNow()));
        }
    }

    public Task<long> AddToSetAsync(string key, string member, TimeSpan lifetime)
    {
        var entry = GetLive(key, lifetime);
        lock (entry)
        {
            (entry.Members ??= []).Add(member);
            return Task.FromResult((long)entry.Members.Count);
        }
    }

    private Entry GetLive(string key, TimeSpan lifetime)
    {
        var now = clock.GetUtcNow();
        if (Interlocked.Increment(ref _operations) % 1000 == 0)
            RemoveExpired(now);

        while (true)
        {
            var entry = _entries.GetOrAdd(key, _ => new Entry { ExpiresAt = now + lifetime });
            if (entry.ExpiresAt > now)
                return entry;
            // Expired: replace it with a fresh window
            _entries.TryUpdate(key, new Entry { ExpiresAt = now + lifetime }, entry);
        }
    }

    private void RemoveExpired(DateTimeOffset now)
    {
        foreach (var (key, entry) in _entries)
            if (entry.ExpiresAt <= now)
                _entries.TryRemove(new KeyValuePair<string, Entry>(key, entry));
    }
}
