using FacilityManagementService.API.Frontend;

namespace FacilityManagementService.API.Tests.Frontend;

public sealed class FrontendSettingsValidatorTests
{
    private readonly FrontendSettingsValidator _validator = new();

    [Theory]
    [InlineData("https://app.example.com")]
    [InlineData("http://localhost:5173")]
    public void An_origin_is_valid(string baseUrl) =>
        Assert.True(_validator.Validate(null, new FrontendSettings { BaseUrl = baseUrl }).Succeeded);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public void A_missing_base_url_is_rejected(string? baseUrl)
    {
        var result = _validator.Validate(null, new FrontendSettings { BaseUrl = baseUrl });

        Assert.Equal("Frontend:BaseUrl is required.", Assert.Single(result.Failures!));
    }

    [Theory]
    [InlineData("https://app.example.com/")]
    [InlineData("https://app.example.com/spa")]
    [InlineData("https://app.example.com#spa")]
    [InlineData("https://admin:pw@app.example.com")]
    [InlineData("https://@app.example.com")]
    [InlineData("app.example.com")]
    [InlineData("ftp://app.example.com")]
    public void Anything_but_an_origin_is_rejected(string baseUrl)
    {
        var result = _validator.Validate(null, new FrontendSettings { BaseUrl = baseUrl });

        Assert.StartsWith($"Frontend:BaseUrl '{baseUrl}' is not an origin", Assert.Single(result.Failures!));
    }
}
