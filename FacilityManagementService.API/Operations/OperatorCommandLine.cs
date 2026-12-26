using System.Globalization;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.API.Operations;

/// <summary>
/// Parses the operator command line. The first argument names the command; with no argument,
/// or any other first argument, <c>Program</c> starts the API as usual.
/// </summary>
internal static class OperatorCommandLine
{
    public const string HelpCommand = "help";
    public const string MigrateCommand = "migrate";
    public const string BootstrapCommand = "bootstrap";
    public const string GrantFacilityCreationCommand = "grant-facility-creation";
    public const string RevokeFacilityCreationCommand = "revoke-facility-creation";

    public const string FacilityNameOption = "--facility-name";
    public const string CapacityOption = "--capacity";
    public const string UserOption = "--user";

    public const string Usage =
        """
        Usage: dotnet FacilityManagementService.API.dll [<command> [options]]

        With no command, the API starts. The commands use the API's configuration
        (appsettings and environment variables), and only the Database section is needed,
        plus CommandResults for the commands that write data and Frontend for bootstrap.

        Commands:
          migrate
              Create the database if needed and apply every pending migration. Then give the
              API's managed identity access to it, if Database:ApiUser is set.
              Run it before each deployment; the API never migrates on startup.

          bootstrap --facility-name <name> --capacity <people>
              Create the first facility and print its administrator invitation link.
              Whoever accepts it becomes the facility's administrator and may create
              facilities. Refused once any user exists. Run again while the invitation
              is unaccepted to replace it with a new one for the same facility.
              The link goes to standard output, so log collectors keep it: accept
              the invitation straight away.

          grant-facility-creation --user <user-id>
              Allow a user to create facilities.

          revoke-facility-creation --user <user-id>
              Stop a user from creating facilities. Facilities they created are kept.

          help (or --help, -h)
              Show this help.

        Exit codes: 0 success, 1 failure, 2 invalid command line.
        """;

    /// <summary>
    /// Whether <paramref name="args"/> start with an operator command, rather than being
    /// arguments for the API host.
    /// </summary>
    /// <remarks>
    /// <c>--help</c> and <c>-h</c> are aliases of <see cref="HelpCommand"/>: the API host gives
    /// them no meaning, and without them an operator reaching for the usual spelling would start
    /// the API instead.
    /// </remarks>
    public static bool IsOperatorCommand(IReadOnlyList<string> args) =>
        args.Count > 0 && Normalize(args[0]) is HelpCommand or MigrateCommand or BootstrapCommand
            or GrantFacilityCreationCommand or RevokeFacilityCreationCommand;

    private static string Normalize(string command) =>
        command is "--help" or "-h" ? HelpCommand : command;

    /// <summary>
    /// Parses <paramref name="args"/>, whose first argument is an operator command.
    /// </summary>
    /// <exception cref="OperatorUsageException">The command line is not valid.</exception>
    public static OperatorCommand Parse(IReadOnlyList<string> args)
    {
        if (!IsOperatorCommand(args))
        {
            throw new OperatorUsageException("No operator command was given.");
        }

        var command = Normalize(args[0]);
        var options = ParseOptions(command, args.Skip(1).ToList());

        return command switch
        {
            HelpCommand => Expect(options, command, () => new OperatorCommand.Help()),
            MigrateCommand => Expect(options, command, () => new OperatorCommand.Migrate()),
            BootstrapCommand => Expect(
                options,
                command,
                () => new OperatorCommand.Bootstrap(
                    Required(options, command, FacilityNameOption),
                    ParseCapacity(Required(options, command, CapacityOption))),
                FacilityNameOption,
                CapacityOption),
            GrantFacilityCreationCommand => Expect(
                options,
                command,
                () => new OperatorCommand.GrantFacilityCreation(ParseUserId(Required(options, command, UserOption))),
                UserOption),
            RevokeFacilityCreationCommand => Expect(
                options,
                command,
                () => new OperatorCommand.RevokeFacilityCreation(ParseUserId(Required(options, command, UserOption))),
                UserOption),
            _ => throw new OperatorUsageException($"Unknown command '{command}'."),
        };
    }

    private static Dictionary<string, string> ParseOptions(string command, List<string> args)
    {
        var options = new Dictionary<string, string>(StringComparer.Ordinal);

        for (var index = 0; index < args.Count; index += 2)
        {
            var name = args[index];

            if (!name.StartsWith("--", StringComparison.Ordinal))
            {
                throw new OperatorUsageException($"Unexpected argument '{name}' for '{command}'.");
            }

            if (index + 1 >= args.Count || args[index + 1].StartsWith("--", StringComparison.Ordinal))
            {
                throw new OperatorUsageException($"Option '{name}' needs a value.");
            }

            if (!options.TryAdd(name, args[index + 1]))
            {
                throw new OperatorUsageException($"Option '{name}' is given more than once.");
            }
        }

        return options;
    }

    private static OperatorCommand Expect(
        Dictionary<string, string> options,
        string command,
        Func<OperatorCommand> create,
        params string[] allowed)
    {
        var unknown = options.Keys.FirstOrDefault(name => !allowed.Contains(name, StringComparer.Ordinal));

        if (unknown is not null)
        {
            throw new OperatorUsageException($"Unknown option '{unknown}' for '{command}'.");
        }

        return create();
    }

    private static string Required(Dictionary<string, string> options, string command, string name) =>
        options.TryGetValue(name, out var value)
            ? value
            : throw new OperatorUsageException($"'{command}' needs {name}.");

    private static int ParseCapacity(string value) =>
        int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var capacity)
            ? capacity
            : throw new OperatorUsageException($"{CapacityOption} must be a whole number, not '{value}'.");

    private static UserId ParseUserId(string value) =>
        Guid.TryParse(value, out var id)
            ? UserId.From(id)
            : throw new OperatorUsageException($"{UserOption} must be a user id (a GUID), not '{value}'.");
}

/// <summary>The operator command line is not valid.</summary>
internal sealed class OperatorUsageException(string message) : Exception(message);
