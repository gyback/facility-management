using FacilityManagementService.API.Comments;
using FacilityManagementService.API.Http.Responses;
using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Comments;
using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Comments;
using FacilityManagementService.Domain.Facilities;
using Microsoft.AspNetCore.Http.HttpResults;

namespace FacilityManagementService.API.Bookings;

internal static class StayEndpoints
{
    public static IEndpointRouteBuilder MapStayEndpoints(this IEndpointRouteBuilder app)
    {
        var facilityStays = app.MapGroup("/facilities/{facilityId:guid}/stays").WithTags("Stays");

        facilityStays.MapPost("", CreateStay)
            .WithName(nameof(Application.Bookings.CreateStay))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        facilityStays.MapGet("", GetStays)
            .WithName(nameof(Application.Bookings.GetStays))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound);

        facilityStays.MapGet("/deleted", GetDeletedStays)
            .WithName(nameof(Application.Bookings.GetDeletedStays))
            .ProducesProblem(StatusCodes.Status404NotFound);

        var stay = app.MapGroup("/stays/{stayId:guid}").WithTags("Stays");

        stay.MapGet("", GetStay)
            .WithName(nameof(Application.Bookings.GetStay))
            .ProducesProblem(StatusCodes.Status404NotFound);

        stay.MapDelete("", DeleteStay)
            .WithName(nameof(Application.Bookings.DeleteStay))
            .ProducesProblem(StatusCodes.Status404NotFound);

        stay.MapPut("/nights", RescheduleStay)
            .WithName(nameof(Application.Bookings.RescheduleStay))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        stay.MapPut("/party-size", SetStayPartySize)
            .WithName(nameof(Application.Bookings.SetStayPartySize))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        stay.MapPut("/status", SetStayStatus)
            .WithName(nameof(Application.Bookings.SetStayStatus))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        stay.MapPut("/exclusive", SetStayExclusive)
            .WithName(nameof(Application.Bookings.SetStayExclusive))
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        stay.MapPut("/note", SetStayNote)
            .WithName(nameof(Application.Bookings.SetStayNote))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        var comments = stay.MapGroup("/comments");

        comments.MapGet("", GetStayComments)
            .WithName(nameof(Application.Bookings.GetStayComments))
            .ProducesProblem(StatusCodes.Status404NotFound);

        comments.MapPost("", PostStayComment)
            .WithName(nameof(Application.Bookings.PostStayComment))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        comments.MapGet("/moderator-history", GetStayCommentHistoryForModerator)
            .WithName(nameof(Application.Bookings.GetStayCommentHistoryForModerator))
            .ProducesProblem(StatusCodes.Status404NotFound);

        comments.MapPut("/{commentId:guid}", EditStayComment)
            .WithName(nameof(Application.Bookings.EditStayComment))
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        comments.MapDelete("/{commentId:guid}", DeleteStayComment)
            .WithName(nameof(Application.Bookings.DeleteStayComment))
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        comments.MapGet("/{commentId:guid}/versions", GetStayCommentVersions)
            .WithName(nameof(Application.Bookings.GetStayCommentVersions))
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        return app;
    }

    private static async Task<Created<CreatedResponse>> CreateStay(
        Guid facilityId,
        CreateStayRequest request,
        ICommandHandler<Application.Bookings.CreateStay, Outcome<StayId>> handler,
        CancellationToken cancellationToken)
    {
        var outcome = await handler.HandleAsync(request.ToCommand(facilityId), cancellationToken);
        return TypedResults.Created($"/stays/{outcome.Value.Value}", CreatedResponse.From(outcome));
    }

    private static async Task<Ok<StayCalendarResponse>> GetStays(
        Guid facilityId,
        DateOnly from,
        DateOnly to,
        IQueryHandler<Application.Bookings.GetStays, StayCalendar> handler,
        CancellationToken cancellationToken)
    {
        var calendar = await handler.HandleAsync(
            new Application.Bookings.GetStays(FacilityId.From(facilityId), from, to),
            cancellationToken);
        return TypedResults.Ok(StayCalendarResponse.From(calendar));
    }

    private static async Task<Ok<IReadOnlyList<DeletedStayResponse>>> GetDeletedStays(
        Guid facilityId,
        IQueryHandler<Application.Bookings.GetDeletedStays, IReadOnlyList<DeletedStaySummary>> handler,
        CancellationToken cancellationToken)
    {
        var stays = await handler.HandleAsync(
            new Application.Bookings.GetDeletedStays(FacilityId.From(facilityId)),
            cancellationToken);
        return TypedResults.Ok<IReadOnlyList<DeletedStayResponse>>(stays.Select(DeletedStayResponse.From).ToArray());
    }

    private static async Task<Ok<StayResponse>> GetStay(
        Guid stayId,
        IQueryHandler<Application.Bookings.GetStay, StayDetails> handler,
        CancellationToken cancellationToken)
    {
        var stay = await handler.HandleAsync(new Application.Bookings.GetStay(StayId.From(stayId)), cancellationToken);
        return TypedResults.Ok(StayResponse.From(stay));
    }

    private static async Task<Ok<CommandResponse>> DeleteStay(
        Guid stayId,
        ICommandHandler<Application.Bookings.DeleteStay, Unit> handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(new Application.Bookings.DeleteStay(StayId.From(stayId)), cancellationToken);
        return TypedResults.Ok(CommandResponse.NoWarnings);
    }

    private static async Task<Ok<CommandResponse>> RescheduleStay(
        Guid stayId,
        RescheduleStayRequest request,
        ICommandHandler<Application.Bookings.RescheduleStay, Outcome<Unit>> handler,
        CancellationToken cancellationToken)
    {
        var outcome = await handler.HandleAsync(request.ToCommand(stayId), cancellationToken);
        return TypedResults.Ok(CommandResponse.From(outcome.Warnings));
    }

    private static async Task<Ok<CommandResponse>> SetStayPartySize(
        Guid stayId,
        SetStayPartySizeRequest request,
        ICommandHandler<Application.Bookings.SetStayPartySize, Outcome<Unit>> handler,
        CancellationToken cancellationToken)
    {
        var outcome = await handler.HandleAsync(request.ToCommand(stayId), cancellationToken);
        return TypedResults.Ok(CommandResponse.From(outcome.Warnings));
    }

    private static async Task<Ok<CommandResponse>> SetStayStatus(
        Guid stayId,
        SetStayStatusRequest request,
        ICommandHandler<Application.Bookings.SetStayStatus, Unit> handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(request.ToCommand(stayId), cancellationToken);
        return TypedResults.Ok(CommandResponse.NoWarnings);
    }

    private static async Task<Ok<CommandResponse>> SetStayExclusive(
        Guid stayId,
        SetStayExclusiveRequest request,
        ICommandHandler<Application.Bookings.SetStayExclusive, Unit> handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(request.ToCommand(stayId), cancellationToken);
        return TypedResults.Ok(CommandResponse.NoWarnings);
    }

    private static async Task<Ok<CommandResponse>> SetStayNote(
        Guid stayId,
        SetStayNoteRequest request,
        ICommandHandler<Application.Bookings.SetStayNote, Unit> handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(request.ToCommand(stayId), cancellationToken);
        return TypedResults.Ok(CommandResponse.NoWarnings);
    }

    private static async Task<Ok<IReadOnlyList<CommentResponse>>> GetStayComments(
        Guid stayId,
        IQueryHandler<Application.Bookings.GetStayComments, IReadOnlyList<CommentView>> handler,
        CancellationToken cancellationToken)
    {
        var comments = await handler.HandleAsync(
            new Application.Bookings.GetStayComments(StayId.From(stayId)),
            cancellationToken);
        return TypedResults.Ok<IReadOnlyList<CommentResponse>>(comments.Select(CommentResponse.From).ToArray());
    }

    private static async Task<Created<CreatedResponse>> PostStayComment(
        Guid stayId,
        PostStayCommentRequest request,
        ICommandHandler<Application.Bookings.PostStayComment, CommentId> handler,
        CancellationToken cancellationToken)
    {
        var commentId = await handler.HandleAsync(request.ToCommand(stayId), cancellationToken);
        return TypedResults.Created(
            $"/stays/{stayId}/comments/{commentId.Value}",
            CreatedResponse.From(commentId));
    }

    private static async Task<Ok<ModeratedCommentThreadResponse>> GetStayCommentHistoryForModerator(
        Guid stayId,
        IQueryHandler<Application.Bookings.GetStayCommentHistoryForModerator, ModeratedCommentThread> handler,
        CancellationToken cancellationToken)
    {
        var thread = await handler.HandleAsync(
            new Application.Bookings.GetStayCommentHistoryForModerator(StayId.From(stayId)),
            cancellationToken);
        return TypedResults.Ok(ModeratedCommentThreadResponse.From(thread));
    }

    private static async Task<Ok<CommandResponse>> EditStayComment(
        Guid stayId,
        Guid commentId,
        EditStayCommentRequest request,
        ICommandHandler<Application.Bookings.EditStayComment, Unit> handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(request.ToCommand(stayId, commentId), cancellationToken);
        return TypedResults.Ok(CommandResponse.NoWarnings);
    }

    private static async Task<Ok<CommandResponse>> DeleteStayComment(
        Guid stayId,
        Guid commentId,
        ICommandHandler<Application.Bookings.DeleteStayComment, Unit> handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(
            new Application.Bookings.DeleteStayComment(StayId.From(stayId), CommentId.From(commentId)),
            cancellationToken);
        return TypedResults.Ok(CommandResponse.NoWarnings);
    }

    private static async Task<Ok<IReadOnlyList<CommentVersionResponse>>> GetStayCommentVersions(
        Guid stayId,
        Guid commentId,
        IQueryHandler<Application.Bookings.GetStayCommentVersions, IReadOnlyList<CommentVersion>> handler,
        CancellationToken cancellationToken)
    {
        var versions = await handler.HandleAsync(
            new Application.Bookings.GetStayCommentVersions(StayId.From(stayId), CommentId.From(commentId)),
            cancellationToken);
        return TypedResults.Ok<IReadOnlyList<CommentVersionResponse>>(
            versions.Select(CommentVersionResponse.From).ToArray());
    }
}
