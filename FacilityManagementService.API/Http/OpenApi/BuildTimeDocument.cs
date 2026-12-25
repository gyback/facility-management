using System.Reflection;
using Microsoft.Extensions.Options;

namespace FacilityManagementService.API.Http.OpenApi;

/// <summary>
/// The build writes the OpenAPI document for the frontend's generated client (#17, ADR-0021)
/// by starting the host inside <c>GetDocument.Insider</c>, with no environment and no
/// configuration. Settings validated on start would stop it, so that one run skips startup
/// validation. Nothing reads the settings while the document is generated.
/// </summary>
internal static class BuildTimeDocument
{
    public static bool IsGenerating =>
        Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider";

    public static IServiceCollection SkipStartupValidationWhenGenerating(this IServiceCollection services)
    {
        if (IsGenerating)
        {
            // Registered after ValidateOnStart's own TryAdd, so the host resolves this one.
            services.AddSingleton<IStartupValidator, NoStartupValidation>();
        }

        return services;
    }

    private sealed class NoStartupValidation : IStartupValidator
    {
        public void Validate()
        {
        }
    }
}
