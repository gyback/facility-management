using FacilityManagementService.Domain.Facilities;

namespace FacilityManagementService.Application.Facilities;

/// <summary>
/// Persistence of <see cref="Facility"/> aggregates for command handlers (ADR-0014).
/// Always loads the facility with its members, and never calls <c>SaveChanges</c>.
/// </summary>
public interface IFacilityRepository
{
    Task<Facility?> GetAsync(FacilityId id, CancellationToken cancellationToken = default);

    /// <summary>
    /// The first facility that <see cref="Facility.IsUnclaimed">has no members</see>, if any:
    /// one the operator's bootstrap created whose invitation has not been accepted (ADR-0015).
    /// </summary>
    Task<Facility?> FindUnclaimedAsync(CancellationToken cancellationToken = default);

    void Add(Facility facility);
}
