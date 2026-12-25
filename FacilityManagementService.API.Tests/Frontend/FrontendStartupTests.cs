using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Tests.Frontend;

public sealed class FrontendStartupTests
{
    [Fact]
    public async Task The_api_does_not_start_without_a_frontend_base_url()
    {
        var exception = await Assert.ThrowsAsync<OptionsValidationException>(() => TestHost.StartAsync(
            _ => { },
            settings: new Dictionary<string, string?> { ["Frontend:BaseUrl"] = "" }));

        Assert.Equal(["Frontend:BaseUrl is required."], exception.Failures);
    }
}
