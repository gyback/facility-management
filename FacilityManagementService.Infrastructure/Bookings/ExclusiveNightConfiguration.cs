using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FacilityManagementService.Infrastructure.Bookings;

internal sealed class ExclusiveNightConfiguration : IEntityTypeConfiguration<ExclusiveNight>
{
    public void Configure(EntityTypeBuilder<ExclusiveNight> builder)
    {
        builder.ToTable("ExclusiveNights");

        // The unique key on facility and night that keeps two exclusive stays off the same
        // night, even when they race (ADR-0005). Named so a violation maps to its rule.
        builder.HasKey(night => new { night.FacilityId, night.Night })
            .HasName(UniqueIndexRules.ExclusiveNightsPrimaryKey);

        builder.HasIndex(night => night.StayId);

        // NoAction: the stay's own key to the facility already restricts deleting a facility,
        // and SQL Server refuses a second cascade path through Stays.
        builder.HasOne<Facility>()
            .WithMany()
            .HasForeignKey(night => night.FacilityId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}
