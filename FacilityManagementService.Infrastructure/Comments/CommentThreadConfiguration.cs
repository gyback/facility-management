using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FacilityManagementService.Infrastructure.Comments;

internal sealed class CommentThreadConfiguration : IEntityTypeConfiguration<CommentThread>
{
    public void Configure(EntityTypeBuilder<CommentThread> builder)
    {
        builder.ToTable("CommentThreads");

        builder.HasKey(thread => thread.Id);

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(thread => thread.DeletedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        // Every row of the thread, superseded versions included. The domain property filters
        // to current versions in memory; EF Core reads and writes the backing field only.
        builder.HasMany(thread => thread.Comments)
            .WithOne()
            .HasForeignKey(comment => comment.ThreadId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Navigation(thread => thread.Comments)
            .HasField("_comments")
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
