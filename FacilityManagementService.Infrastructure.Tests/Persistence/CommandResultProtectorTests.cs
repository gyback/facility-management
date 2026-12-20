using System.Security.Cryptography;
using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.Infrastructure.Tests.Persistence;

public sealed class CommandResultProtectorTests
{
    private const string Result = """{"Id":"0193a5b2-0000-7000-8000-000000000001","Token":"raw-invitation-token"}""";

    private static readonly string KeyA = Convert.ToBase64String(Enumerable.Range(0, 32).Select(i => (byte)i).ToArray());
    private static readonly string KeyB = Convert.ToBase64String(Enumerable.Range(100, 32).Select(i => (byte)i).ToArray());

    [Fact]
    public void A_protected_result_round_trips_on_its_own_marker()
    {
        var protector = Create("a", ("a", KeyA));

        var stored = protector.Protect("user:1", "key-1", Result);

        Assert.Equal(Result, protector.Unprotect("user:1", "key-1", stored));
    }

    [Fact]
    public void The_stored_value_does_not_contain_the_result()
    {
        var stored = Create("a", ("a", KeyA)).Protect("user:1", "key-1", Result);

        Assert.DoesNotContain("raw-invitation-token", stored);
        Assert.StartsWith("a.", stored);
    }

    [Fact]
    public void Protecting_the_same_result_twice_gives_different_values()
    {
        var protector = Create("a", ("a", KeyA));

        Assert.NotEqual(
            protector.Protect("user:1", "key-1", Result),
            protector.Protect("user:1", "key-1", Result));
    }

    [Theory]
    [InlineData("user:2", "key-1")]
    [InlineData("user:1", "key-2")]
    public void A_result_does_not_decrypt_on_another_marker(string scope, string key)
    {
        var protector = Create("a", ("a", KeyA));
        var stored = protector.Protect("user:1", "key-1", Result);

        Assert.ThrowsAny<CryptographicException>(() => protector.Unprotect(scope, key, stored));
    }

    [Fact]
    public void A_tampered_result_is_rejected()
    {
        var protector = Create("a", ("a", KeyA));
        var stored = protector.Protect("user:1", "key-1", Result);
        var tampered = stored[..^2] + (stored[^2] == 'A' ? 'B' : 'A') + stored[^1];

        Assert.ThrowsAny<CryptographicException>(() => protector.Unprotect("user:1", "key-1", tampered));
    }

    [Fact]
    public void A_result_stored_under_a_previous_key_decrypts_while_that_key_is_configured()
    {
        var stored = Create("a", ("a", KeyA)).Protect("user:1", "key-1", Result);

        var rotated = Create("b", ("a", KeyA), ("b", KeyB));

        Assert.Equal(Result, rotated.Unprotect("user:1", "key-1", stored));
        Assert.StartsWith("b.", rotated.Protect("user:1", "key-2", Result));
    }

    [Fact]
    public void A_result_whose_key_was_removed_is_rejected()
    {
        var stored = Create("a", ("a", KeyA)).Protect("user:1", "key-1", Result);

        var exception = Assert.Throws<CryptographicException>(() =>
            Create("b", ("b", KeyB)).Unprotect("user:1", "key-1", stored));

        Assert.Contains("'a'", exception.Message);
    }

    [Theory]
    [InlineData("")]
    [InlineData("a.only-two")]
    [InlineData("a.!!!.???")]
    public void A_malformed_value_is_rejected(string stored)
    {
        Assert.ThrowsAny<CryptographicException>(() =>
            Create("a", ("a", KeyA)).Unprotect("user:1", "key-1", stored));
    }

    private static CommandResultProtector Create(string currentKeyId, params (string Id, string Key)[] keys) =>
        new(Options.Create(new CommandResultProtectionOptions
        {
            CurrentKeyId = currentKeyId,
            Keys = keys.ToDictionary(key => key.Id, key => key.Key),
        }));
}
