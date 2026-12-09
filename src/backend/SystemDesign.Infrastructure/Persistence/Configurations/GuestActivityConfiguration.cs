using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Infrastructure.Persistence.Configurations;

public sealed class GuestActivityConfiguration : IEntityTypeConfiguration<GuestActivity>
{
    public void Configure(EntityTypeBuilder<GuestActivity> builder)
    {
        builder.ToTable("GuestActivities");
        builder.HasKey(a => a.OwnerId);
        builder.Property(a => a.OwnerId).HasMaxLength(64);
        builder.Property(a => a.LastSeenAt).IsRequired();
        builder.Property(a => a.IsPersistent).IsRequired();
        builder.HasIndex(a => new { a.IsPersistent, a.LastSeenAt });
    }
}
