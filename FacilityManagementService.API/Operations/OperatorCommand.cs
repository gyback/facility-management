using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.API.Operations;

/// <summary>
/// A command run from the API image's command line instead of starting the API: the migration
/// entry point (ADR-0007, ADR-0009) and the operator commands (ADR-0015). Parsed by
/// <see cref="OperatorCommandLine"/>.
/// </summary>
internal abstract record OperatorCommand
{
    private OperatorCommand()
    {
    }

    /// <summary>Prints the usage.</summary>
    public sealed record Help : OperatorCommand;

    /// <summary>Creates the database if needed and applies every pending migration.</summary>
    public sealed record Migrate : OperatorCommand;

    /// <summary>Creates the first facility and prints its administrator invitation token.</summary>
    public sealed record Bootstrap(string FacilityName, int Capacity) : OperatorCommand;

    /// <summary>Allows a user to create facilities.</summary>
    public sealed record GrantFacilityCreation(UserId UserId) : OperatorCommand;

    /// <summary>Stops a user from creating facilities.</summary>
    public sealed record RevokeFacilityCreation(UserId UserId) : OperatorCommand;
}
