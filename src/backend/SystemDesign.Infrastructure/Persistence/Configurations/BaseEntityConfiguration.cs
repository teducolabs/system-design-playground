using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace SystemDesign.Infrastructure.Persistence.Configurations;

/// <summary>
/// Base configuration class for all entities
/// Can be overridden to add shared configuration
/// </summary>
public abstract class BaseEntityConfiguration<TEntity> : IEntityTypeConfiguration<TEntity>
    where TEntity : class
{
    public virtual void Configure(EntityTypeBuilder<TEntity> builder)
    {
        // Shared configuration for all entities can be added here
        // E.g. auditable fields, soft delete, etc.
    }
}
