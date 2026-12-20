using FacilityManagementService.Infrastructure.Persistence;

namespace FacilityManagementService.Infrastructure.Tests.Persistence;

public sealed class CommandResultProtectionOptionsValidatorTests
{
    private static readonly string ValidKey = Convert.ToBase64String(new byte[32]);

    private readonly CommandResultProtectionOptionsValidator _validator = new();

    [Fact]
    public void A_current_key_with_a_256_bit_key_is_valid()
    {
        var result = _validator.Validate(null, Options("k1", ("k1", ValidKey)));

        Assert.True(result.Succeeded);
    }

    [Fact]
    public void A_previous_key_may_be_kept_next_to_the_current_one()
    {
        var result = _validator.Validate(null, Options("k2", ("k1", ValidKey), ("k2", ValidKey)));

        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")]
    public void A_current_key_id_is_required(string? currentKeyId)
    {
        var result = _validator.Validate(null, Options(currentKeyId, ("k1", ValidKey)));

        Assert.Equal(["CommandResults:CurrentKeyId is required."], result.Failures);
    }

    [Fact]
    public void The_current_key_id_must_have_a_key()
    {
        var result = _validator.Validate(null, Options("k2", ("k1", ValidKey)));

        Assert.Equal(["CommandResults:CurrentKeyId 'k2' has no key in CommandResults:Keys."], result.Failures);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not base64!")]
    [InlineData("AAECAwQFBgcICQoLDA0ODw==")]
    [InlineData("AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gIQ==")]
    public void Keys_must_be_256_bits_of_base64(string key)
    {
        var result = _validator.Validate(null, Options("k1", ("k1", key)));

        Assert.Equal(["CommandResults:Keys:k1 must be 32 random bytes, base64-encoded."], result.Failures);
    }

    [Fact]
    public void Key_ids_must_not_contain_the_separator()
    {
        var result = _validator.Validate(null, Options("k1", ("k1", ValidKey), ("k.2", ValidKey)));

        var failure = Assert.Single(result.Failures!);
        Assert.StartsWith("CommandResults:Keys:k.2 has an invalid id", failure);
    }

    private static CommandResultProtectionOptions Options(string? currentKeyId, params (string Id, string Key)[] keys) =>
        new()
        {
            CurrentKeyId = currentKeyId,
            Keys = keys.ToDictionary(key => key.Id, key => key.Key),
        };
}
