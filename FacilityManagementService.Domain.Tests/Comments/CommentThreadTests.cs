using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Domain.Tests.Comments;

public sealed class CommentThreadTests
{
    private static readonly DateTimeOffset T0 = new(2027, 6, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset T1 = T0.AddHours(1);
    private static readonly DateTimeOffset T2 = T0.AddHours(2);

    private readonly UserId _author = UserId.New();
    private readonly UserId _other = UserId.New();

    [Fact]
    public void Post_trims_the_body_and_records_author_and_time()
    {
        var thread = CommentThread.Start(T0);

        var comment = thread.Post(_author, "  See you there!  ", T1);

        Assert.Equal("See you there!", comment.Body);
        Assert.Equal(_author, comment.AuthorId);
        Assert.Equal(thread.Id, comment.ThreadId);
        Assert.Equal(T1, comment.PostedAt);
        Assert.Null(comment.EditedAt);
        Assert.Null(comment.PreviousVersionId);
        Assert.Same(comment, Assert.Single(thread.Comments));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Post_refuses_an_empty_body(string body) =>
        Assert.ThrowsAny<ArgumentException>(() => CommentThread.Start(T0).Post(_author, body, T1));

    [Fact]
    public void A_body_may_have_4000_characters_but_not_more()
    {
        var thread = CommentThread.Start(T0);

        thread.Post(_author, new string('a', Comment.MaxBodyLength), T1);

        Assert.Throws<ArgumentOutOfRangeException>(() =>
            thread.Post(_author, new string('a', Comment.MaxBodyLength + 1), T1));
    }

    [Fact]
    public void Comments_are_in_posted_order()
    {
        var thread = CommentThread.Start(T0);
        var later = thread.Post(_author, "second", T2);
        var earlier = thread.Post(_other, "first", T1);

        Assert.Equal([earlier, later], thread.Comments);
    }

    [Fact]
    public void Edit_keeps_the_id_and_records_the_replaced_body_as_a_superseded_version()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Arriving Friday", T0);

        thread.Edit(comment.Id, _author, "Arriving Saturday", T1);

        Assert.Equal("Arriving Saturday", comment.Body);
        Assert.Equal(T0, comment.PostedAt);
        Assert.Equal(T1, comment.EditedAt);
        Assert.NotNull(comment.PreviousVersionId);
        Assert.Same(comment, thread.Find(comment.Id));
        Assert.Same(comment, Assert.Single(thread.Comments));
    }

    [Fact]
    public void Editing_twice_builds_a_chain_from_newest_to_oldest()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "v1", T0);
        thread.Edit(comment.Id, _author, "v2", T1);
        var firstReplacedId = comment.PreviousVersionId;

        thread.Edit(comment.Id, _author, "v3", T2);

        Assert.NotEqual(firstReplacedId, comment.PreviousVersionId);
        Assert.Equal("v3", comment.Body);
        Assert.Equal(T2, comment.EditedAt);
    }

    [Fact]
    public void An_edit_that_leaves_the_body_unchanged_records_nothing()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Same", T0);

        thread.Edit(comment.Id, _author, "  Same ", T1);

        Assert.Null(comment.EditedAt);
        Assert.Null(comment.PreviousVersionId);
    }

    [Fact]
    public void Only_the_author_may_edit()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Mine", T0);

        Assert.Throws<ForbiddenException>(() => thread.Edit(comment.Id, _other, "Yours", T1));
        Assert.Equal("Mine", comment.Body);
    }

    [Fact]
    public void A_deleted_comment_cannot_be_edited()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Oops", T0);
        thread.Delete(comment.Id, _author, asModerator: false, T1);

        var exception = Assert.Throws<CommentDeletedException>(() => thread.Edit(comment.Id, _author, "Fixed", T2));

        Assert.Equal(RuleCodes.CommentDeleted, exception.Code);
    }

    [Fact]
    public void The_author_may_delete_and_the_comment_keeps_its_body()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Never mind", T0);

        thread.Delete(comment.Id, _author, asModerator: false, T1);

        Assert.True(comment.IsDeleted);
        Assert.Equal(T1, comment.DeletedAt);
        Assert.Equal(_author, comment.DeletedByUserId);
        Assert.Equal("Never mind", comment.Body);
        Assert.Same(comment, Assert.Single(thread.Comments));
    }

    [Fact]
    public void A_moderator_may_delete_someone_elses_comment_but_another_member_may_not()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Rude", T0);

        Assert.Throws<ForbiddenException>(() => thread.Delete(comment.Id, _other, asModerator: false, T1));
        Assert.False(comment.IsDeleted);

        thread.Delete(comment.Id, _other, asModerator: true, T1);

        Assert.Equal(_other, comment.DeletedByUserId);
    }

    [Fact]
    public void Deleting_again_changes_nothing()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Gone", T0);
        thread.Delete(comment.Id, _author, asModerator: false, T1);

        thread.Delete(comment.Id, _other, asModerator: true, T2);

        Assert.Equal(T1, comment.DeletedAt);
        Assert.Equal(_author, comment.DeletedByUserId);
    }

    [Fact]
    public void A_deleted_thread_accepts_no_posts_edits_or_deletes()
    {
        var thread = CommentThread.Start(T0);
        var comment = thread.Post(_author, "Before", T0);

        thread.Delete(_other, T1);

        Assert.True(thread.IsDeleted);
        Assert.Equal(_other, thread.DeletedByUserId);
        Assert.Throws<CommentThreadDeletedException>(() => thread.Post(_author, "After", T2));
        Assert.Throws<CommentThreadDeletedException>(() => thread.Edit(comment.Id, _author, "Changed", T2));
        Assert.Throws<CommentThreadDeletedException>(() => thread.Delete(comment.Id, _author, false, T2));
    }

    [Fact]
    public void Deleting_a_thread_again_changes_nothing()
    {
        var thread = CommentThread.Start(T0);
        thread.Delete(_author, T1);

        thread.Delete(_other, T2);

        Assert.Equal(T1, thread.DeletedAt);
        Assert.Equal(_author, thread.DeletedByUserId);
    }

    [Fact]
    public void Find_returns_null_for_a_comment_in_another_thread()
    {
        var thread = CommentThread.Start(T0);
        var other = CommentThread.Start(T0).Post(_author, "Elsewhere", T0);

        Assert.Null(thread.Find(other.Id));
    }
}
