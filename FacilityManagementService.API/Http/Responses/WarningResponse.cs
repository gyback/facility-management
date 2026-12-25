using System.Text.Json.Serialization;
using FacilityManagementService.Application.Bookings;
using FacilityManagementService.Application.Messaging;

namespace FacilityManagementService.API.Http.Responses;

/// <summary>
/// A warning in a command response (ADR-0017): a <c>code</c>, an English <c>message</c> for
/// developers, and the fields of its kind. Polymorphic on <c>code</c>, so OpenAPI and the
/// generated client see a union of the known warnings.
/// </summary>
/// <remarks>
/// To add a warning: a <see cref="Warning"/> subtype in Application with a
/// <see cref="WarningCodes"/> constant, a subtype of this record registered with
/// <c>[JsonDerivedType(typeof(XWarningResponse), WarningCodes.X)]</c>, an arm in
/// <see cref="From(Warning)"/>, and an entry in the README's catalogue. There is no
/// <c>Code</c> property: the discriminator writes <c>code</c>.
/// </remarks>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "code")]
[JsonDerivedType(typeof(CapacityExceededWarningResponse), WarningCodes.CapacityExceeded)]
internal abstract record WarningResponse(string Message)
{
    public static WarningResponse From(Warning warning) => warning switch
    {
        CapacityExceededWarning capacity => new CapacityExceededWarningResponse(
            capacity.Message,
            capacity.Nights,
            capacity.Capacity),
        _ => throw new InvalidOperationException(
            $"There is no response contract for the warning {warning.GetType().Name}."),
    };

    public static IReadOnlyList<WarningResponse> From(IReadOnlyList<Warning> warnings) =>
        warnings.Select(From).ToArray();
}

/// <summary>
/// <c>capacity-exceeded</c>: the stay was saved, but on <c>nights</c> the party sizes of all
/// stays add up to more than the facility's <c>capacity</c> (ADR-0005).
/// </summary>
internal sealed record CapacityExceededWarningResponse(
    string Message,
    IReadOnlyList<DateOnly> Nights,
    int Capacity) : WarningResponse(Message);
