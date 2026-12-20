using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.Infrastructure.Persistence;

/// <summary>
/// Checks <see cref="CommandResultProtectionOptions"/> at startup, so a missing or malformed key
/// fails the host instead of the first command.
/// </summary>
internal sealed partial class CommandResultProtectionOptionsValidator : IValidateOptions<CommandResultProtectionOptions>
{
    public ValidateOptionsResult Validate(string? name, CommandResultProtectionOptions options)
    {
        var failures = new List<string>();
        const string section = CommandResultProtectionOptions.SectionName;

        if (string.IsNullOrWhiteSpace(options.CurrentKeyId))
        {
            failures.Add($"{section}:CurrentKeyId is required.");
        }
        else if (!options.Keys.Keys.Any(id => string.Equals(id, options.CurrentKeyId, StringComparison.OrdinalIgnoreCase)))
        {
            failures.Add($"{section}:CurrentKeyId '{options.CurrentKeyId}' has no key in {section}:Keys.");
        }

        foreach (var (id, key) in options.Keys)
        {
            if (!KeyIdPattern().IsMatch(id))
            {
                failures.Add($"{section}:Keys:{id} has an invalid id; use 1 to 32 letters, digits, '-' or '_'.");
            }

            if (!CommandResultProtector.TryDecodeKey(key, out _))
            {
                failures.Add(
                    $"{section}:Keys:{id} must be {CommandResultProtector.KeySizeInBytes} random bytes, base64-encoded.");
            }
        }

        return failures.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(failures);
    }

    [GeneratedRegex("^[A-Za-z0-9_-]{1,32}$")]
    private static partial Regex KeyIdPattern();
}
