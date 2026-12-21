using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Facilities;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;

namespace FacilityManagementService.Application.Bookings;

internal sealed class CreateStayHandler(
    ICurrentUser currentUser,
    IFacilityRepository facilities,
    IStayRepository stays,
    ICommentThreadRepository threads,
    TimeProvider timeProvider) : ICommandHandler<CreateStay, Outcome<StayId>>
{
    public async Task<Outcome<StayId>> HandleAsync(
        CreateStay command,
        CancellationToken cancellationToken = default)
    {
        var userId = currentUser.Id;
        var facility = await facilities.GetAsync(command.FacilityId, cancellationToken);

        if (facility is null || !facility.IsMember(userId))
        {
            throw new NotFoundException();
        }

        var now = timeProvider.GetUtcNow();
        var thread = CommentThread.Start(now);
        var stay = Stay.Book(
            facility.Id,
            userId,
            command.Arrival,
            command.Departure,
            command.PartySize,
            command.Status,
            command.IsExclusive,
            command.Note,
            thread.Id,
            now);

        await stays.LockSchedulingAsync(facility.Id, cancellationToken);
        var overlapping = await stays.ListOverlappingAsync(
            facility.Id,
            stay.Arrival,
            stay.Departure,
            cancellationToken);
        StayScheduling.EnsureNoExclusiveOverlap(stay, overlapping);

        threads.Add(thread);
        stays.Add(stay);

        return new Outcome<StayId>(stay.Id, CapacityExceededWarning.For(stay, overlapping, facility.Capacity));
    }
}
