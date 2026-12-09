using MediatR;
using SystemDesign.Api.Guests;
using SystemDesign.Api.RateLimiting;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Features.Scenarios.Commands;
using SystemDesign.Application.Features.Scenarios.Queries;

namespace SystemDesign.Api.Endpoints;

/// <summary>
/// Scenario (saved version) endpoints. A scenario is reachable only by the guest that owns its diagram.
/// </summary>
public static class ScenarioEndpoints
{
    private const string ScenarioNotFound = "Scenario not found";

    public static IEndpointRouteBuilder MapScenarioEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/scenarios")
            .WithTags("Scenarios");

        // POST /api/diagrams/{diagramId}/scenarios - Save a new version of a diagram
        app.MapPost("/api/diagrams/{diagramId:guid}/scenarios",
            async (Guid diagramId, CreateScenarioDto dto, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var command = new SaveScenarioCommand(
                GuestId.Get(http),
                diagramId,
                dto.Name,
                dto.VersionTag,
                dto.ContentJson,
                dto.ChangeLog,
                dto.ParentScenarioId,
                dto.IsSnapshot);

            var result = await mediator.Send(command, ct);
            return result.IsSuccess
                ? Results.Created($"/api/scenarios/{result.Value!.Id}", result.Value)
                : NotFoundOrBadRequest(result.Error);
        })
        .WithTags("Scenarios")
        .WithName("CreateScenario")
        .WithSummary("Save a new version of one of the guest's diagrams")
        .RateLimited(RateLimitPolicies.Create)
        .RequireGuest();

        // GET /api/diagrams/{diagramId}/scenarios - All versions of a diagram
        app.MapGet("/api/diagrams/{diagramId:guid}/scenarios",
            async (Guid diagramId, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new GetScenariosByDiagramQuery(GuestId.Get(http), diagramId), ct);
            return result.IsSuccess ? Results.Ok(result.Value) : NotFoundOrBadRequest(result.Error);
        })
        .WithTags("Scenarios")
        .WithName("GetScenariosByDiagram")
        .WithSummary("Get all versions of one of the guest's diagrams")
        .RateLimited(RateLimitPolicies.Read)
        .RequireGuest();

        // GET /api/scenarios/{id}
        group.MapGet("/{id:guid}", async (Guid id, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new GetScenarioByIdQuery(GuestId.Get(http), id), ct);
            return result.IsSuccess ? Results.Ok(result.Value) : NotFoundOrBadRequest(result.Error);
        })
        .WithName("GetScenarioById")
        .WithSummary("Get one version")
        .RateLimited(RateLimitPolicies.Read)
        .RequireGuest();

        // PUT /api/scenarios/{id}
        group.MapPut("/{id:guid}", async (Guid id, UpdateScenarioDto dto, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new UpdateScenarioCommand(GuestId.Get(http), id, dto.Name, dto.ContentJson, dto.ChangeLog), ct);
            return result.IsSuccess ? Results.Ok(result.Value) : NotFoundOrBadRequest(result.Error);
        })
        .WithName("UpdateScenario")
        .WithSummary("Update one version")
        .RateLimited(RateLimitPolicies.Write)
        .RequireGuest();

        return app;
    }

    private static IResult NotFoundOrBadRequest(string? error) =>
        error is OwnedDiagrams.NotFound or ScenarioNotFound
            ? Results.NotFound(new { error })
            : Results.BadRequest(new { error });
}
