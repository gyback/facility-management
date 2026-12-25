using FacilityManagementService.Domain.Entities;

namespace FacilityManagementService.Domain.Bookings;

/// <summary>
/// The identifier of a <see cref="Stay"/> (ADR-0018).
/// </summary>
public readonly record struct StayId(Guid Value) : IEntityId<StayId>
{
    public static StayId New() => new(Guid.CreateVersion7());
    public static StayId From(Guid value) => new(value);
    public override string ToString() => Value.ToString();
}
