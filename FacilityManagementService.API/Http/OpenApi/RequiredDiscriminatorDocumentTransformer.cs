using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace FacilityManagementService.API.Http.OpenApi;

/// <summary>
/// Marks the discriminator of every polymorphic contract as required in each of its subtypes,
/// such as <c>code</c> in a warning (ADR-0017). The serializer always writes it, but the
/// generated schemas leave it optional, so the generated client could not narrow the union on
/// it (#17).
/// </summary>
internal sealed class RequiredDiscriminatorDocumentTransformer : IOpenApiDocumentTransformer
{
    public Task TransformAsync(
        OpenApiDocument document,
        OpenApiDocumentTransformerContext context,
        CancellationToken cancellationToken)
    {
        var schemas = document.Components?.Schemas;
        if (schemas is null)
        {
            return Task.CompletedTask;
        }

        foreach (var schema in schemas.Values)
        {
            if (schema.Discriminator is not { PropertyName: { } propertyName, Mapping: { } mapping })
            {
                continue;
            }

            foreach (var subtype in mapping.Values)
            {
                if (subtype.Reference.Id is { } id && schemas.TryGetValue(id, out var target) &&
                    target is OpenApiSchema subtypeSchema)
                {
                    subtypeSchema.Required ??= new HashSet<string>();
                    subtypeSchema.Required.Add(propertyName);
                }
            }
        }

        return Task.CompletedTask;
    }
}
