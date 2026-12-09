using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SystemDesign.Domain;
using SystemDesign.Infrastructure.Repositories;
using SystemDesign.Infrastructure.Retention;

namespace SystemDesign.Infrastructure.Persistence;

public static class DependencyInjection
{
    public static IServiceCollection AddPersistence(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection")
            ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");

        services.AddDbContext<ApplicationDbContext>(options =>
        {
            options.UseNpgsql(
                connectionString,
                npgsqlOptions =>
                {
                    npgsqlOptions.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName);
                    // 3 retries, up to 5 seconds delay, no custom error codes
                    npgsqlOptions.EnableRetryOnFailure(3, TimeSpan.FromSeconds(5), null);
                    npgsqlOptions.CommandTimeout(30);
                });

            // Add interceptors if needed
            // options.AddInterceptors(new AuditableEntityInterceptor());
        });

        // Register repositories
        services.AddScoped(typeof(IRepository<>), typeof(Repository<>));

        // Guest activity and the cleanup of abandoned data
        services.AddScoped<GuestActivityTracker>();
        services.AddScoped<DataRetentionCleaner>();

        return services;
    }
}
