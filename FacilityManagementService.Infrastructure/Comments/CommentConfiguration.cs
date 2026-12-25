using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FacilityManagementService.Infrastructure.Comments;

internal sealed class CommentConfiguration : IEntityTypeConfiguration<Comment>
{
    private const string PreviousVersionOfSupersededIndex = "IX_Comments_PreviousVersionId_Superseded";
    private const string PreviousVersionOfCurrentIndex = "IX_Comments_PreviousVersionId_Current";

    public void Configure(EntityTypeBuilder<Comment> builder)
    {
        builder.ToTable("Comments");

        builder.HasKey(comment => comment.Id);

        // nvarchar(4000), the same unit and limit as the domain (ADR-0016).
        builder.Property(comment => comment.Body)
            .HasMaxLength(Comment.MaxBodyLength);

        // Optimistic concurrency, kept out of the domain. An edit updates the current row, so two
        // racing edits cannot both commit; without the token two first edits would each insert a
        // superseded row with no previous version (which neither filtered index covers) and one
        // version would be lost.
        builder.Property<byte[]>("RowVersion")
            .IsRowVersion();

        // Each version points at the one it replaced, so the history is a chain (ADR-0016).
        builder.HasOne<Comment>()
            .WithMany()
            .HasForeignKey(comment => comment.PreviousVersionId)
            .OnDelete(DeleteBehavior.Restrict);

        // The chain is kept linear by two unique indexes rather than one. An edit inserts the
        // replaced version, which takes over the current row's PreviousVersionId, before it
        // points the current row at it (the foreign key needs that order). SQL Server checks a
        // unique index per statement, so between the two statements both rows hold the same
        // value; one index over all rows would refuse every edit after the first.
        builder.HasIndex(comment => comment.PreviousVersionId, PreviousVersionOfSupersededIndex)
            .IsUnique()
            .HasFilter("[PreviousVersionId] IS NOT NULL AND [SupersededAt] IS NOT NULL");

        builder.HasIndex(comment => comment.PreviousVersionId, PreviousVersionOfCurrentIndex)
            .IsUnique()
            .HasFilter("[PreviousVersionId] IS NOT NULL AND [SupersededAt] IS NULL");

        builder.HasIndex(comment => new { comment.ThreadId, comment.PostedAt });

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(comment => comment.AuthorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(comment => comment.DeletedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
