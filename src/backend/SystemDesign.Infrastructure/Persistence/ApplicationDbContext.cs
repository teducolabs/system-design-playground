using Microsoft.EntityFrameworkCore;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Infrastructure.Persistence;

/// <summary>
/// Application DbContext: diagrams, their saved versions (scenarios) and guest activity. There are no users.
/// </summary>
public sealed class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : DbContext(options)
{
    public DbSet<Diagram> Diagrams => Set<Diagram>();
    public DbSet<Scenario> Scenarios => Set<Scenario>();
    public DbSet<GuestActivity> GuestActivities => Set<GuestActivity>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Apply all configurations from the current assembly
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);
    }

    protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
    {
        base.OnConfiguring(optionsBuilder);

        optionsBuilder.EnableSensitiveDataLogging(false);
        optionsBuilder.EnableDetailedErrors(false);
    }
}
