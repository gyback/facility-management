using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Rules;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Tests.Bookings;

/// <summary>
/// The author, moderator and other-member cases of each stay comment command (ADR-0016).
/// </summary>
public sealed class StayCommentCommandTests
{
    private readonly BookingFixture _fixture = new();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Any_member_may_post_and_an_outsider_does_not_find_the_stay()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);

        var commentId = await Post(_fixture.Admin, stay, "  Room for one more?  ");

        var comment = Thread(stay).Find(commentId);
        Assert.NotNull(comment);
        Assert.Equal("Room for one more?", comment.Body);
        Assert.Equal(_fixture.Admin.Id, comment.AuthorId);
        Assert.Equal(BookingFixture.Now, comment.PostedAt);

        await Assert.ThrowsAsync<NotFoundException>(() => Post(_fixture.Outsider, stay, "Hi"));
    }

    [Fact]
    public async Task Only_the_author_may_edit()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);
        var commentId = await Post(_fixture.Member, stay, "Arriving Friday");

        await Assert.ThrowsAsync<ForbiddenException>(() => Edit(_fixture.Admin, stay, commentId, "Arriving never"));
        await Edit(_fixture.Member, stay, commentId, "Arriving Saturday");

        Assert.Equal("Arriving Saturday", Thread(stay).Find(commentId)!.Body);
    }

    [Fact]
    public async Task Editing_or_deleting_a_comment_not_in_the_stays_thread_is_not_found()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);
        var otherStay = await _fixture.BookAsync(_fixture.Member, arrivalOffset: 10);
        var elsewhere = await Post(_fixture.Member, otherStay, "Elsewhere");

        await Assert.ThrowsAsync<NotFoundException>(() => Edit(_fixture.Member, stay, elsewhere, "Moved"));
        await Assert.ThrowsAsync<NotFoundException>(() => Delete(_fixture.Member, stay, CommentId.New()));
    }

    [Fact]
    public async Task The_author_and_an_administrator_may_delete_but_another_member_may_not()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);
        var adminsComment = await Post(_fixture.Admin, stay, "From the admin");
        var membersComment = await Post(_fixture.Member, stay, "From the member");

        await Assert.ThrowsAsync<ForbiddenException>(() => Delete(_fixture.Member, stay, adminsComment));

        await Delete(_fixture.Admin, stay, membersComment);
        await Delete(_fixture.Admin, stay, adminsComment);

        Assert.Equal(_fixture.Admin.Id, Thread(stay).Find(membersComment)!.DeletedByUserId);
        Assert.True(Thread(stay).Find(adminsComment)!.IsDeleted);

        // Deleting again is harmless.
        await Delete(_fixture.Member, stay, membersComment);
    }

    [Fact]
    public async Task A_deleted_stays_thread_is_refused_to_its_moderator_and_not_found_by_members()
    {
        var stay = await _fixture.BookAsync(_fixture.Member);
        var commentId = await Post(_fixture.Member, stay, "Before");
        await new DeleteStayHandler(_fixture.As(_fixture.Member), _fixture.Facilities, _fixture.Stays, _fixture.Threads, _fixture.Clock)
            .HandleAsync(new DeleteStay(stay.Id), Token);

        await Assert.ThrowsAsync<NotFoundException>(() => Post(_fixture.Member, stay, "After"));
        await Assert.ThrowsAsync<CommentThreadDeletedException>(() => Post(_fixture.Admin, stay, "After"));
        await Assert.ThrowsAsync<CommentThreadDeletedException>(() => Delete(_fixture.Admin, stay, commentId));
    }

    private CommentThread Thread(Stay stay) => _fixture.Threads.All.Single(thread => thread.Id == stay.CommentThreadId);

    private Task<CommentId> Post(User caller, Stay stay, string body) =>
        new PostStayCommentHandler(_fixture.As(caller), _fixture.Facilities, _fixture.Stays, _fixture.Threads, _fixture.Clock)
            .HandleAsync(new PostStayComment(stay.Id, body), Token);

    private Task<Unit> Edit(User caller, Stay stay, CommentId commentId, string body) =>
        new EditStayCommentHandler(_fixture.As(caller), _fixture.Facilities, _fixture.Stays, _fixture.Threads, _fixture.Clock)
            .HandleAsync(new EditStayComment(stay.Id, commentId, body), Token);

    private Task<Unit> Delete(User caller, Stay stay, CommentId commentId) =>
        new DeleteStayCommentHandler(_fixture.As(caller), _fixture.Facilities, _fixture.Stays, _fixture.Threads, _fixture.Clock)
            .HandleAsync(new DeleteStayComment(stay.Id, commentId), Token);
}
