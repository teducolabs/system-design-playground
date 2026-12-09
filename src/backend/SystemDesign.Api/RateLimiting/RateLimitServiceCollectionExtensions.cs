using Microsoft.Extensions.DependencyInjection.Extensions;
using StackExchange.Redis;

namespace SystemDesign.Api.RateLimiting;

public static class RateLimitServiceCollectionExtensions
{
    /// <summary>
    /// Registers the rate limiter. Counters go to Redis when ConnectionStrings:Redis is set (required in
    /// Production), otherwise to memory, which suits local development.
    /// </summary>
    public static IServiceCollection AddGuestRateLimiting(this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        services.Configure<RateLimitOptions>(configuration.GetSection(RateLimitOptions.SectionName));
        services.AddSingleton<RateLimiter>();

        var redisConnection = configuration.GetConnectionString("Redis");
        var configured = !string.IsNullOrWhiteSpace(redisConnection) && !redisConnection.StartsWith('[');

        if (!configured)
        {
            if (environment.IsProduction())
                throw new InvalidOperationException("ConnectionStrings:Redis must be set in Production (env ConnectionStrings__Redis)");

            services.TryAddSingleton(TimeProvider.System);
            services.AddSingleton<IRateLimitStore, MemoryRateLimitStore>();
            return services;
        }

        // Connects in the background; while Redis is unreachable the limiter fails open and logs a warning
        services.AddSingleton<IConnectionMultiplexer>(_ =>
        {
            var config = ConfigurationOptions.Parse(redisConnection!);
            config.AbortOnConnectFail = false;
            config.ClientName = "syslab-api";
            return ConnectionMultiplexer.Connect(config);
        });
        services.AddSingleton<IRateLimitStore, RedisRateLimitStore>();
        return services;
    }
}
