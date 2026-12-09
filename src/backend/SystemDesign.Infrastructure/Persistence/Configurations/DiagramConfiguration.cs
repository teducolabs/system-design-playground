using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Infrastructure.Persistence.Configurations;

/// <summary>
/// Configuration for Diagram entity
/// </summary>
public sealed class DiagramConfiguration : IEntityTypeConfiguration<Diagram>
{
    public void Configure(EntityTypeBuilder<Diagram> builder)
    {
        builder.ToTable("Diagrams");

        builder.HasKey(d => d.Id);

        builder.Property(d => d.Name)
            .IsRequired()
            .HasMaxLength(200);

        builder.Property(d => d.Description)
            .HasMaxLength(1000);

        builder.Property(d => d.JsonData)
            .IsRequired()
            .HasColumnType("jsonb");

        builder.Property(d => d.Version)
            .IsRequired()
            .HasDefaultValue(1);

        builder.Property(d => d.CreatedAt)
            .IsRequired()
            .HasDefaultValueSql("now()");

        builder.Property(d => d.UpdatedAt);

        builder.Property(d => d.IsDeleted)
            .IsRequired()
            .HasDefaultValue(false);

        builder.Property(d => d.OwnerId)
            .IsRequired()
            .HasMaxLength(64);

        // Indexes for soft delete, the owner's list and search
        builder.HasIndex(d => new { d.OwnerId, d.IsDeleted });
        builder.HasIndex(d => d.IsDeleted);
        builder.HasIndex(d => d.CreatedAt);
    }
}
