using FacilityManagementService.API.Operations;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.API.Tests.Operations;

public sealed class OperatorCommandLineTests
{
    [Theory]
    [InlineData("help")]
    [InlineData("--help")]
    [InlineData("-h")]
    [InlineData("migrate")]
    [InlineData("bootstrap")]
    [InlineData("grant-facility-creation")]
    [InlineData("revoke-facility-creation")]
    public void A_known_first_argument_is_an_operator_command(string command)
    {
        Assert.True(OperatorCommandLine.IsOperatorCommand([command, "--anything"]));
    }

    [Theory]
    [InlineData]
    [InlineData("--urls", "http://localhost:5000")]
    [InlineData("--environment=Development")]
    [InlineData("Migrate")]
    public void Anything_else_starts_the_api(params string[] args)
    {
        Assert.False(OperatorCommandLine.IsOperatorCommand(args));
    }

    [Fact]
    public void Parses_each_command()
    {
        var userId = UserId.New();

        Assert.Equal(new OperatorCommand.Help(), OperatorCommandLine.Parse(["help"]));
        Assert.Equal(new OperatorCommand.Help(), OperatorCommandLine.Parse(["--help"]));
        Assert.Equal(new OperatorCommand.Help(), OperatorCommandLine.Parse(["-h"]));
        Assert.Equal(new OperatorCommand.Migrate(), OperatorCommandLine.Parse(["migrate"]));
        Assert.Equal(
            new OperatorCommand.Bootstrap("Lake Cabin", 12),
            OperatorCommandLine.Parse(["bootstrap", "--facility-name", "Lake Cabin", "--capacity", "12"]));
        Assert.Equal(
            new OperatorCommand.Bootstrap("Lake Cabin", 12),
            OperatorCommandLine.Parse(["bootstrap", "--capacity", "12", "--facility-name", "Lake Cabin"]));
        Assert.Equal(
            new OperatorCommand.GrantFacilityCreation(userId),
            OperatorCommandLine.Parse(["grant-facility-creation", "--user", userId.ToString()]));
        Assert.Equal(
            new OperatorCommand.RevokeFacilityCreation(userId),
            OperatorCommandLine.Parse(["revoke-facility-creation", "--user", userId.ToString()]));
    }

    [Theory]
    [InlineData("'bootstrap' needs --capacity.", "bootstrap", "--facility-name", "Lake Cabin")]
    [InlineData("'bootstrap' needs --facility-name.", "bootstrap", "--capacity", "12")]
    [InlineData("--capacity must be a whole number, not 'twelve'.", "bootstrap", "--facility-name", "Lake Cabin", "--capacity", "twelve")]
    [InlineData("--capacity must be a whole number, not '-1'.", "bootstrap", "--facility-name", "Lake Cabin", "--capacity", "-1")]
    [InlineData("Option '--capacity' needs a value.", "bootstrap", "--facility-name", "Lake Cabin", "--capacity")]
    [InlineData("Option '--facility-name' needs a value.", "bootstrap", "--facility-name", "--capacity", "12")]
    [InlineData("Option '--capacity' is given more than once.", "bootstrap", "--capacity", "1", "--capacity", "2")]
    [InlineData("Unknown option '--name' for 'bootstrap'.", "bootstrap", "--name", "Lake Cabin", "--capacity", "12")]
    [InlineData("Unknown option '--force' for 'migrate'.", "migrate", "--force", "true")]
    [InlineData("Unexpected argument 'now' for 'migrate'.", "migrate", "now")]
    [InlineData("'grant-facility-creation' needs --user.", "grant-facility-creation")]
    [InlineData("--user must be a user id (a GUID), not 'alice'.", "revoke-facility-creation", "--user", "alice")]
    [InlineData("No operator command was given.")]
    public void Rejects_an_invalid_command_line(string message, params string[] args)
    {
        var exception = Assert.Throws<OperatorUsageException>(() => OperatorCommandLine.Parse(args));

        Assert.Equal(message, exception.Message);
    }
}
