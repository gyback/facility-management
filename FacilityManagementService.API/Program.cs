using FacilityManagementService.API;
using FacilityManagementService.API.Bookings;
using FacilityManagementService.API.Facilities;
using FacilityManagementService.API.Http.OpenApi;
using FacilityManagementService.API.Operations;
using FacilityManagementService.API.Telemetry;
using FacilityManagementService.API.Users;
using FacilityManagementService.Application;
using FacilityManagementService.Infrastructure;

// "migrate" and the other operator commands run instead of the API (ADR-0007, ADR-0009, ADR-0015).
if (OperatorCommandLine.IsOperatorCommand(args))
{
    using var cancellation = new CancellationTokenSource();
    Console.CancelKeyPress += (_, eventArgs) =>
    {
        eventArgs.Cancel = true;
        cancellation.Cancel();
    };

    return await OperatorCommandRunner.RunAsync(args, Console.Out, Console.Error, cancellation.Token);
}

var builder = WebApplication.CreateBuilder(args);

builder.AddTelemetry();
builder.Services.AddApplication();
builder.Services.AddInfrastructure();
builder.Services.AddApi();
builder.Services.SkipStartupValidationWhenGenerating();

var app = builder.Build();

app.UseApi();

app.MapUserEndpoints();
app.MapFacilityEndpoints();
app.MapStayEndpoints();

await app.RunAsync();

return 0;

