using System.Text.Json.Nodes;
using FacilityManagementService.API.Http.Authentication;
using FacilityManagementService.API.Http.Problems;
using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Rules;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace FacilityManagementService.API.Http.OpenApi;

/// <summary>
/// Describes every problem response with one <c>Problem</c> schema, a union on <c>code</c>, and
/// every validation error with one <c>ValidationError</c> schema, also a union on <c>code</c>, so
/// the generated client has a type for each set of codes, for the fields of each problem and for
/// the parameters of each validation error (ADR-0017).
/// </summary>
/// <remarks>
/// A code whose problem carries fields of its own has its own schema in <see cref="OwnFields"/>;
/// all other codes share <c>OtherProblem</c>. To declare a new code's fields, add them there.
/// <see cref="OwnParameters"/> does the same for the parameters of a validation code.
/// Endpoints declare their problems with the built-in <c>.ProducesProblem(status)</c>; this
/// replaces the schema of each such response. It also declares the <c>401</c> and <c>403</c>
/// responses from authentication and the fallback policy (ADR-0015), the <c>400</c> every
/// <c>POST</c> can return for its idempotency key, and the <c>500</c> every operation can return.
/// </remarks>
internal sealed class ProblemSchemaDocumentTransformer
    : IOpenApiOperationTransformer, IOpenApiDocumentTransformer
{
    private const string ProblemContentType = "application/problem+json";

    private const string ProblemSchema = "Problem";
    private const string OtherProblemSchema = "OtherProblem";
    private const string ProblemCodeSchema = "ProblemCode";
    private const string ValidationErrorSchema = "ValidationError";
    private const string OtherValidationErrorSchema = "OtherValidationError";
    private const string ValidationErrorCodeSchema = "ValidationErrorCode";

    /// <summary>The framework's problem schemas, which <see cref="ProblemSchema"/> replaces.</summary>
    private static readonly string[] FrameworkProblemSchemas = ["ProblemDetails", "HttpValidationProblemDetails"];

    public Task TransformAsync(
        OpenApiOperation operation,
        OpenApiOperationTransformerContext context,
        CancellationToken cancellationToken)
    {
        var metadata = context.Description.ActionDescriptor.EndpointMetadata;

        if (!metadata.OfType<IAllowAnonymous>().Any())
        {
            operation.Responses ??= new OpenApiResponses();
            operation.Responses.TryAdd("401", ProblemResponse("Unauthorized"));

            var allowsUnregistered = metadata
                .OfType<IAuthorizeData>()
                .Any(data => data.Policy == AuthorizationPolicies.AuthenticatedIdentity);

            if (!allowsUnregistered)
            {
                operation.Responses.TryAdd("403", ProblemResponse("Forbidden"));
            }
        }

        return Task.CompletedTask;
    }

    public Task TransformAsync(
        OpenApiDocument document,
        OpenApiDocumentTransformerContext context,
        CancellationToken cancellationToken)
    {
        document.Components ??= new OpenApiComponents();
        document.Components.Schemas ??= new Dictionary<string, IOpenApiSchema>();
        var schemas = document.Components.Schemas;

        schemas[ProblemCodeSchema] = StringEnum(ProblemCodes.All.Concat(RuleCodes.All));
        schemas[ValidationErrorCodeSchema] = StringEnum(ValidationCodes.All);
        AddValidationErrors(schemas, document);
        AddProblems(schemas, document);

        foreach (var schema in FrameworkProblemSchemas)
        {
            schemas.Remove(schema);
        }

        foreach (var (method, operation) in Operations(document))
        {
            operation.Responses ??= new OpenApiResponses();

            if (method == HttpMethod.Post)
            {
                operation.Responses.TryAdd("400", ProblemResponse("Bad Request"));
                operation.Responses.TryAdd("409", ProblemResponse("Conflict"));
                operation.Responses.TryAdd("422", ProblemResponse("Unprocessable Content"));
            }

            operation.Responses.TryAdd("500", ProblemResponse("Internal Server Error"));

            foreach (var response in operation.Responses.Values)
            {
                if (response.Content?.TryGetValue(ProblemContentType, out var mediaType) == true)
                {
                    mediaType.Schema = new OpenApiSchemaReference(ProblemSchema, document);
                }
            }
        }

        return Task.CompletedTask;
    }

    private static IEnumerable<(HttpMethod Method, OpenApiOperation Operation)> Operations(OpenApiDocument document) =>
        document.Paths?.Values
            .SelectMany(path => path.Operations ?? [])
            .Select(operation => (operation.Key, operation.Value))
        ?? [];

    private static OpenApiResponse ProblemResponse(string description) => new()
    {
        Description = description,
        Content = new Dictionary<string, OpenApiMediaType> { [ProblemContentType] = new() },
    };

    private static OpenApiSchema StringEnum(IEnumerable<string> values) => new()
    {
        Type = JsonSchemaType.String,
        Enum = values.Order(StringComparer.Ordinal).Select(value => (JsonNode)JsonValue.Create(value)).ToList(),
    };

    private static OpenApiSchema String() => new() { Type = JsonSchemaType.String };

    private static OpenApiSchema Uuid(string description) =>
        new() { Type = JsonSchemaType.String, Format = "uuid", Description = description };

    private static OpenApiSchema Date() => new() { Type = JsonSchemaType.String, Format = "date" };

    private static OpenApiSchema Integer() => new() { Type = JsonSchemaType.Integer, Format = "int32" };

    private static OpenApiSchema Union(string description, IEnumerable<string> schemas, OpenApiDocument document) => new()
    {
        Description = description,
        OneOf = schemas.Select(schema => (IOpenApiSchema)new OpenApiSchemaReference(schema, document)).ToList(),
    };

    /// <summary>The parameters a validation error has when it has this code. All are required.</summary>
    private sealed record ErrorParameters(string Schema, string Code, Dictionary<string, IOpenApiSchema> Properties);

    private static ErrorParameters[] OwnParameters() =>
    [
        new(
            "TooLongError",
            ValidationCodes.TooLong,
            new Dictionary<string, IOpenApiSchema> { ["maxLength"] = Integer() }),
        new(
            "OutOfRangeError",
            ValidationCodes.OutOfRange,
            new Dictionary<string, IOpenApiSchema> { ["minimum"] = Integer(), ["maximum"] = Integer() }),
        new(
            "DateOutOfRangeError",
            ValidationCodes.DateOutOfRange,
            new Dictionary<string, IOpenApiSchema> { ["minimum"] = Date(), ["maximum"] = Date() }),
        new(
            "MustBeAfterError",
            ValidationCodes.MustBeAfter,
            new Dictionary<string, IOpenApiSchema>
            {
                ["otherProperty"] = new OpenApiSchema
                {
                    Type = JsonSchemaType.String,
                    Description = "The camelCase name of the other property.",
                },
            }),
    ];

    /// <summary>
    /// Adds <c>ValidationError</c> and the schemas it is a union of, whose <c>code</c> enums do
    /// not overlap, like those of <see cref="AddProblems"/>.
    /// </summary>
    private static void AddValidationErrors(IDictionary<string, IOpenApiSchema> schemas, OpenApiDocument document)
    {
        var ownParameters = OwnParameters();

        foreach (var parameters in ownParameters)
        {
            schemas[parameters.Schema] = ValidationError([parameters.Code], parameters.Properties);
        }

        schemas[OtherValidationErrorSchema] = ValidationError(
            ValidationCodes.All.Except(ownParameters.Select(parameters => parameters.Code)),
            []);

        schemas[ValidationErrorSchema] = Union(
            "An error of one property. Switch on code; never show message to users.",
            ownParameters.Select(parameters => parameters.Schema).Append(OtherValidationErrorSchema),
            document);
    }

    private static OpenApiSchema ValidationError(
        IEnumerable<string> codes,
        Dictionary<string, IOpenApiSchema> parameters) => new()
    {
        Type = JsonSchemaType.Object,
        Properties = new Dictionary<string, IOpenApiSchema>
        {
            ["code"] = StringEnum(codes),
            ["message"] = String(),
            ["parameters"] = new OpenApiSchema
            {
                Type = JsonSchemaType.Object,
                Description = parameters.Count == 0 ? "Always empty." : "The values the error's text needs.",
                Properties = parameters,
                Required = parameters.Keys.ToHashSet(),
            },
        },
        Required = new HashSet<string> { "code", "message", "parameters" },
    };

    /// <summary>The fields a problem has only when it has this code, besides those every problem has.</summary>
    private sealed record ProblemFields(
        string Schema,
        string Code,
        Dictionary<string, IOpenApiSchema> Properties,
        string[] Required);

    private static ProblemFields[] OwnFields(OpenApiDocument document) =>
    [
        new(
            "ValidationFailedProblem",
            ProblemCodes.ValidationFailed,
            new Dictionary<string, IOpenApiSchema>
            {
                ["errors"] = new OpenApiSchema
                {
                    Type = JsonSchemaType.Object,
                    Description = "The errors of each property, by its camelCase name.",
                    AdditionalProperties = new OpenApiSchema
                    {
                        Type = JsonSchemaType.Array,
                        Items = new OpenApiSchemaReference(ValidationErrorSchema, document),
                    },
                },
            },
            Required: ["errors"]),
        new(
            "ExclusiveStayOverlapsProblem",
            RuleCodes.ExclusiveStayOverlaps,
            new Dictionary<string, IOpenApiSchema>
            {
                ["nights"] = new OpenApiSchema
                {
                    Type = JsonSchemaType.Array,
                    Description = "The nights the stays would share, in order. Missing when the database's unique key found the overlap.",
                    Items = Date(),
                },
            },
            Required: []),
        new(
            "AlreadyFacilityMemberProblem",
            RuleCodes.AlreadyFacilityMember,
            new Dictionary<string, IOpenApiSchema>
            {
                ["facilityId"] = Uuid(
                    "The facility the caller already belongs to. Missing when the database's unique key found the membership."),
            },
            Required: []),
    ];

    /// <summary>
    /// Adds <c>Problem</c> and the schemas it is a union of. Their <c>code</c> enums do not
    /// overlap, so a client can narrow the union on <c>code</c>.
    /// </summary>
    private static void AddProblems(IDictionary<string, IOpenApiSchema> schemas, OpenApiDocument document)
    {
        var ownFields = OwnFields(document);

        foreach (var fields in ownFields)
        {
            schemas[fields.Schema] = Problem([fields.Code], fields.Properties, fields.Required);
        }

        schemas[OtherProblemSchema] = Problem(
            ProblemCodes.All.Concat(RuleCodes.All).Except(ownFields.Select(fields => fields.Code)),
            [],
            []);

        schemas[ProblemSchema] = Union(
            "An RFC 9457 problem. Switch on code; never show title, detail or message to users.",
            ownFields.Select(fields => fields.Schema).Append(OtherProblemSchema),
            document);
    }

    private static OpenApiSchema Problem(
        IEnumerable<string> codes,
        Dictionary<string, IOpenApiSchema> ownProperties,
        string[] ownRequired)
    {
        var properties = new Dictionary<string, IOpenApiSchema>
        {
            ["type"] = String(),
            ["title"] = String(),
            ["status"] = Integer(),
            ["detail"] = String(),
            ["instance"] = String(),
            ["code"] = StringEnum(codes),
            ["traceId"] = String(),
        };

        foreach (var (name, schema) in ownProperties)
        {
            properties.Add(name, schema);
        }

        return new OpenApiSchema
        {
            Type = JsonSchemaType.Object,
            Properties = properties,
            Required = new HashSet<string>(["type", "title", "status", "code", "traceId", .. ownRequired]),
        };
    }
}
