using System.Net.Http.Json;
using System.Text.Json;
using FacilityManagementService.API.Http.Authentication;
using FacilityManagementService.API.Http.Problems;
using FacilityManagementService.API.Http.Responses;
using FacilityManagementService.Application.Validation;
using FacilityManagementService.Domain.Bookings;
using FacilityManagementService.Domain.Facilities;
using FacilityManagementService.Domain.Rules;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.TestHost;

namespace FacilityManagementService.API.Tests.Http.OpenApi;

/// <summary>The OpenAPI document as the client generator (#17) reads it.</summary>
public sealed class OpenApiDocumentTests : IAsyncLifetime
{
    private WebApplication _app = null!;
    private JsonElement _document;

    public async ValueTask InitializeAsync()
    {
        _app = await TestHost.StartAsync(app =>
        {
            app.MapPost("/things", CreateThing).WithName("CreateThing").ProducesProblem(StatusCodes.Status409Conflict);
            app.MapGet("/things/{thingId:guid}", (Guid thingId) => TypedResults.Ok(thingId.ToString())).WithName("GetThing");
            app.MapPut("/things/{thingId:guid}", (Guid thingId) => TypedResults.Ok(CommandResponse.NoWarnings)).WithName("UpdateThing");
            app.MapGet("/me", () => TypedResults.Ok("me")).WithName("GetMe").AllowUnregisteredUser();
            app.MapGet("/public", () => TypedResults.Ok("ok")).WithName("GetPublic").AllowAnonymous();
        });

        using var client = _app.GetTestClient();
        _document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", TestContext.Current.CancellationToken);
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    private static Created<CreatedResponse> CreateThing()
    {
        var id = ThingId.New();
        return TypedResults.Created($"/things/{id.Value}", CreatedResponse.From(id));
    }

    private JsonElement Schemas => _document.GetProperty("components").GetProperty("schemas");

    private JsonElement Operation(string path, string method) =>
        _document.GetProperty("paths").GetProperty(path).GetProperty(method);

    [Fact]
    public void Problem_codes_are_an_enum_of_the_apis_and_the_rules_codes() =>
        Assert.Equal(
            ProblemCodes.All.Concat(RuleCodes.All).Order(StringComparer.Ordinal),
            Enum(Schemas.GetProperty("ProblemCode")));

    [Fact]
    public void Validation_codes_are_an_enum() =>
        Assert.Equal(ValidationCodes.All.Order(StringComparer.Ordinal), Enum(Schemas.GetProperty("ValidationErrorCode")));

    [Fact]
    public void A_problem_is_a_union_with_each_code_in_exactly_one_schema() =>
        Assert.Equal(
            ProblemCodes.All.Concat(RuleCodes.All).Order(StringComparer.Ordinal),
            ProblemSchemas().SelectMany(CodesOf).Order(StringComparer.Ordinal));

    [Fact]
    public void Every_problem_schema_requires_a_code_and_a_trace_id() =>
        Assert.All(ProblemSchemas(), schema => Assert.Superset(
            new HashSet<string?> { "code", "status", "title", "traceId", "type" },
            Required(schema).ToHashSet()));

    [Fact]
    public void A_validation_problem_requires_its_errors()
    {
        var problem = ProblemSchemaOf(ProblemCodes.ValidationFailed);

        Assert.Contains("errors", Required(problem));
        Assert.Equal(
            "#/components/schemas/ValidationError",
            problem.GetProperty("properties").GetProperty("errors").GetProperty("additionalProperties")
                .GetProperty("items").GetProperty("$ref").GetString());
    }

    /// <summary>An error of every validation code, as the validators create it.</summary>
    private static readonly ValidationError[] ValidationErrors =
    [
        ValidationError.Required("Name"),
        ValidationError.TooLong("Name", 100),
        ValidationError.OutOfRange("Capacity", 1, 100),
        ValidationError.DateOutOfRange("Departure", new DateOnly(2027, 7, 11), new DateOnly(2028, 7, 10)),
        ValidationError.MustBeAfter("Departure", "Arrival"),
        ValidationError.UnknownValue("Role"),
    ];

    [Fact]
    public void A_validation_error_is_a_union_with_each_code_in_exactly_one_schema()
    {
        Assert.Equal(
            ValidationCodes.All.Order(StringComparer.Ordinal),
            UnionSchemas("ValidationError").SelectMany(CodesOf).Order(StringComparer.Ordinal));
        Assert.All(UnionSchemas("ValidationError"), schema =>
            Assert.Equal(["code", "message", "parameters"], Required(schema).Order()));
    }

    [Fact]
    public void Each_validation_code_declares_the_parameters_its_errors_carry()
    {
        Assert.Equal(ValidationCodes.All.Order(), ValidationErrors.Select(error => error.Code).Order());

        Assert.All(ValidationErrors, error =>
        {
            var schema = Assert.Single(UnionSchemas("ValidationError"), schema => CodesOf(schema).Contains(error.Code))
                .GetProperty("properties").GetProperty("parameters");
            var declared = schema.TryGetProperty("properties", out var properties)
                ? properties.EnumerateObject().ToDictionary(property => property.Name, property => TypeOf(property.Value))
                : [];
            var carried = (error.Parameters ?? new Dictionary<string, object>())
                .ToDictionary(parameter => parameter.Key, parameter => WireTypeOf(parameter.Value));

            Assert.Equal(carried, declared);
            Assert.Equal(
                carried.Keys.Order<string?>(),
                schema.TryGetProperty("required", out _) ? Required(schema).Order() : []);
        });
    }

    private static string? TypeOf(JsonElement schema) =>
        schema.TryGetProperty("format", out var format) ? format.GetString() : schema.GetProperty("type").GetString();

    private static string? WireTypeOf(object parameter) => parameter switch
    {
        int => "int32",
        DateOnly => "date",
        string => "string",
        _ => throw new ArgumentException($"No wire type for {parameter.GetType()}.", nameof(parameter)),
    };

    [Fact]
    public void An_exclusive_overlap_declares_the_rules_parameters_as_optional()
    {
        var exception = new ExclusiveStayOverlapsException([new DateOnly(2027, 7, 10)]);
        var problem = ProblemSchemaOf(exception.Code);
        var properties = problem.GetProperty("properties");

        // Optional, because the problem has none when the database's unique key found the overlap.
        Assert.All(exception.Parameters.Keys, name =>
        {
            Assert.True(properties.TryGetProperty(name, out _));
            Assert.DoesNotContain(name, Required(problem));
        });
        Assert.Equal("date", properties.GetProperty("nights").GetProperty("items").GetProperty("format").GetString());
    }

    [Fact]
    public void An_existing_membership_declares_the_facility_as_optional()
    {
        var exception = new AlreadyFacilityMemberException(FacilityId.New());
        var problem = ProblemSchemaOf(exception.Code);

        // Optional, because the problem has none when the database's unique key found the membership.
        var name = Assert.Single(exception.Parameters.Keys);
        Assert.Equal("uuid", problem.GetProperty("properties").GetProperty(name).GetProperty("format").GetString());
        Assert.DoesNotContain(name, Required(problem));
    }

    [Fact]
    public void Fields_of_one_code_are_not_declared_for_the_others()
    {
        var properties = ProblemSchemaOf(ProblemCodes.NotFound).GetProperty("properties");

        Assert.False(properties.TryGetProperty("errors", out _));
        Assert.False(properties.TryGetProperty("nights", out _));
        Assert.False(properties.TryGetProperty("facilityId", out _));
    }

    [Fact]
    public void The_frameworks_problem_schemas_are_replaced() =>
        Assert.False(Schemas.TryGetProperty("ProblemDetails", out _));

    [Theory]
    [InlineData("400")]
    [InlineData("401")]
    [InlineData("403")]
    [InlineData("409")]
    [InlineData("422")]
    [InlineData("500")]
    public void A_posts_problem_responses_use_the_problem_schema(string status) =>
        Assert.Equal("#/components/schemas/Problem", ProblemSchemaRef(Operation("/things", "post"), status));

    [Fact]
    public void A_get_declares_the_401_403_and_500_problems_but_not_the_idempotency_400()
    {
        var operation = Operation("/things/{thingId}", "get");

        Assert.Equal("#/components/schemas/Problem", ProblemSchemaRef(operation, "401"));
        Assert.Equal("#/components/schemas/Problem", ProblemSchemaRef(operation, "403"));
        Assert.Equal("#/components/schemas/Problem", ProblemSchemaRef(operation, "500"));
        Assert.False(operation.GetProperty("responses").TryGetProperty("400", out _));
        Assert.DoesNotContain(Parameters(operation), parameter => parameter.GetProperty("name").GetString() == "Idempotency-Key");
    }

    [Fact]
    public void An_endpoint_for_unregistered_users_declares_401_and_500_without_403()
    {
        var responses = Operation("/me", "get").GetProperty("responses");

        Assert.True(responses.TryGetProperty("401", out _));
        Assert.False(responses.TryGetProperty("403", out _));
        Assert.True(responses.TryGetProperty("500", out _));
    }

    [Fact]
    public void An_anonymous_endpoint_declares_500_without_401_or_403()
    {
        var responses = Operation("/public", "get").GetProperty("responses");

        Assert.False(responses.TryGetProperty("401", out _));
        Assert.False(responses.TryGetProperty("403", out _));
        Assert.True(responses.TryGetProperty("500", out _));
    }

    [Fact]
    public void A_post_requires_the_idempotency_key_header()
    {
        var header = Assert.Single(
            Parameters(Operation("/things", "post")),
            parameter => parameter.GetProperty("name").GetString() == "Idempotency-Key");

        Assert.Equal("header", header.GetProperty("in").GetString());
        Assert.True(header.GetProperty("required").GetBoolean());
        Assert.Equal(64, header.GetProperty("schema").GetProperty("maxLength").GetInt32());
    }

    [Fact]
    public void The_operation_id_is_the_endpoints_name() =>
        Assert.Equal("CreateThing", Operation("/things", "post").GetProperty("operationId").GetString());

    [Fact]
    public void The_created_response_requires_an_id_and_warnings() =>
        Assert.Equal(
            ["id", "warnings"],
            Schemas.GetProperty(nameof(CreatedResponse)).GetProperty("required").EnumerateArray().Select(name => name.GetString()).Order());

    [Fact]
    public void The_created_responses_id_is_a_uuid_string()
    {
        var id = Schemas.GetProperty(nameof(CreatedResponse)).GetProperty("properties").GetProperty("id");

        Assert.Equal("string", id.GetProperty("type").GetString());
        Assert.Equal("uuid", id.GetProperty("format").GetString());
    }

    [Fact]
    public void A_warning_subtype_requires_its_code()
    {
        var mapping = Schemas.GetProperty(nameof(WarningResponse)).GetProperty("discriminator").GetProperty("mapping");
        var subtype = mapping.GetProperty("capacity-exceeded").GetString()!.Split('/')[^1];

        Assert.Contains(
            "code",
            Schemas.GetProperty(subtype).GetProperty("required").EnumerateArray().Select(name => name.GetString()));
    }

    [Fact]
    public void Numbers_are_integers_not_strings()
    {
        var mapping = Schemas.GetProperty(nameof(WarningResponse)).GetProperty("discriminator").GetProperty("mapping");
        var subtype = mapping.GetProperty("capacity-exceeded").GetString()!.Split('/')[^1];
        var capacity = Schemas.GetProperty(subtype).GetProperty("properties").GetProperty("capacity");

        Assert.Equal(JsonValueKind.String, capacity.GetProperty("type").ValueKind);
        Assert.Equal("integer", capacity.GetProperty("type").GetString());

        // No number anywhere may also be read from a string, which the document shows as a type
        // array mixing "integer" or "number" with "string" (#17).
        Assert.Empty(NumbersReadFromStrings(_document, "#"));
    }

    private static IEnumerable<string> NumbersReadFromStrings(JsonElement element, string path)
    {
        if (element.ValueKind == JsonValueKind.Array)
        {
            return element.EnumerateArray().SelectMany((item, index) => NumbersReadFromStrings(item, $"{path}/{index}"));
        }

        if (element.ValueKind != JsonValueKind.Object)
        {
            return [];
        }

        var found = element.EnumerateObject().SelectMany(property => NumbersReadFromStrings(property.Value, $"{path}/{property.Name}"));
        if (element.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.Array)
        {
            var types = type.EnumerateArray().Select(value => value.GetString()).ToList();
            if (types.Contains("string") && (types.Contains("integer") || types.Contains("number")))
            {
                found = found.Prepend(path);
            }
        }

        return found;
    }

    private IEnumerable<JsonElement> ProblemSchemas() => UnionSchemas("Problem");

    private IEnumerable<JsonElement> UnionSchemas(string union) =>
        Schemas.GetProperty(union).GetProperty("oneOf").EnumerateArray()
            .Select(schema => Schemas.GetProperty(schema.GetProperty("$ref").GetString()!.Split('/')[^1]));

    private JsonElement ProblemSchemaOf(string code) =>
        Assert.Single(ProblemSchemas(), schema => CodesOf(schema).Contains(code));

    private static IEnumerable<string?> CodesOf(JsonElement schema) =>
        Enum(schema.GetProperty("properties").GetProperty("code"));

    private static IEnumerable<string?> Required(JsonElement schema) =>
        schema.GetProperty("required").EnumerateArray().Select(name => name.GetString());

    private static IEnumerable<string?> Enum(JsonElement schema) =>
        schema.GetProperty("enum").EnumerateArray().Select(value => value.GetString());

    private static IEnumerable<JsonElement> Parameters(JsonElement operation) =>
        operation.TryGetProperty("parameters", out var parameters) ? parameters.EnumerateArray().ToList() : [];

    private static string? ProblemSchemaRef(JsonElement operation, string status) =>
        operation.GetProperty("responses").GetProperty(status).GetProperty("content")
            .GetProperty("application/problem+json").GetProperty("schema").GetProperty("$ref").GetString();
}
