using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FacilityManagementService.Infrastructure.Bookings;

internal sealed class StayConfiguration : IEntityTypeConfiguration<Stay>
{
    public void Configure(EntityTypeBuilder<Stay> builder)
    {
        builder.ToTable("Stays");

        builder.HasKey(stay => stay.Id);

        builder.Property(stay => stay.Status)
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(stay => stay.Note)
            .HasMaxLength(Stay.MaxNoteLength);

        // Optimistic concurrency, kept out of the domain. Every change that touches the exclusive
        // nights also updates a Stays column, so racing writes (a delete against making the stay
        // exclusive, a reschedule against it) cannot both commit and leave nights that no longer
        // match the stay; the loser gets a concurrency conflict.
        builder.Property<byte[]>("RowVersion")
            .IsRowVersion();

        // The calendar and the overlap checks look stays up by facility and nights.
        builder.HasIndex(stay => new { stay.FacilityId, stay.Arrival, stay.Departure });

        builder.HasOne<Facility>()
            .WithMany()
            .HasForeignKey(stay => stay.FacilityId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(stay => stay.OwnerId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(stay => stay.DeletedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // One thread per stay (ADR-0013). The key points from the owner to the thread, so the
        // database cannot cascade; threads are soft-deleted with their stay instead (ADR-0016).
        builder.HasOne<CommentThread>()
            .WithOne()
            .HasForeignKey<Stay>(stay => stay.CommentThreadId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(stay => stay.CommentThreadId)
            .IsUnique();

        builder.HasMany(stay => stay.ExclusiveNights)
            .WithOne()
            .HasForeignKey(night => night.StayId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Navigation(stay => stay.ExclusiveNights)
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
