using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Frontend;

internal static class FrontendServiceCollectionExtensions
{
    /// <summary>
    /// Registers <see cref="FrontendLinks"/>, configured from the <c>Frontend</c> section. The
    /// API validates the section when it starts. The operator commands never start their host, so
    /// only a command that uses the links needs it.
    /// </summary>
    public static IServiceCollection AddFrontendLinks(this IServiceCollection services)
    {
        services.AddOptions<FrontendSettings>()
            .BindConfiguration(FrontendSettings.SectionName)
            .ValidateOnStart();
        services.TryAddEnumerable(
            ServiceDescriptor.Singleton<IValidateOptions<FrontendSettings>, FrontendSettingsValidator>());
        services.TryAddSingleton<FrontendLinks>();

        return services;
    }
}
