using MediatR;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Features.Scenarios.Commands;
using SystemDesign.Application.Features.Scenarios.Queries;

namespace SystemDesign.Api.Endpoints;

/// <summary>
/// Extension methods to map Scenario endpoints
/// </summary>
public static class ScenarioEndpoints
{
    public static IEndpointRouteBuilder MapScenarioEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/scenarios")
            .WithTags("Scenarios");

        // POST /api/diagrams/{diagramId}/scenarios - Save a new scenario for a diagram
        app.MapPost("/api/diagrams/{diagramId:guid}/scenarios", 
            async (Guid diagramId, CreateScenarioDto dto, IMediator mediator, CancellationToken ct) =>
        {
            var command = new SaveScenarioCommand(
                diagramId,
                dto.Name,
                dto.VersionTag,
                dto.ContentJson,
                dto.ChangeLog,
                dto.ParentScenarioId,
                dto.IsSnapshot
            );

            var result = await mediator.Send(command, ct);
            return result.IsSuccess
                ? Results.Created($"/api/scenarios/{result.Value!.Id}", result.Value)
                : Results.BadRequest(new { error = result.Error });
        })
        .WithName("CreateScenario")
        .WithSummary("Create a new scenario for a diagram");

        // GET /api/diagrams/{diagramId}/scenarios - Get all scenarios of a diagram
        app.MapGet("/api/diagrams/{diagramId:guid}/scenarios", 
            async (Guid diagramId, IMediator mediator, CancellationToken ct) =>
        {
            var query = new GetScenariosByDiagramQuery(diagramId);
            var result = await mediator.Send(query, ct);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : Results.BadRequest(new { error = result.Error });
        })
        .WithName("GetScenariosByDiagram")
        .WithSummary("Get all scenarios of a diagram");

        // GET /api/scenarios/{id} - Get scenario by ID
        group.MapGet("/{id:guid}", async (Guid id, IMediator mediator, CancellationToken ct) =>
        {
            var query = new GetScenarioByIdQuery(id);
            var result = await mediator.Send(query, ct);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : Results.NotFound(new { error = result.Error });
        })
        .WithName("GetScenarioById")
        .WithSummary("Get scenario by ID");

        // PUT /api/scenarios/{id} - Update scenario
        group.MapPut("/{id:guid}", async (Guid id, UpdateScenarioDto dto, IMediator mediator, CancellationToken ct) =>
        {
            var command = new UpdateScenarioCommand(id, dto.Name, dto.ContentJson, dto.ChangeLog);
            var result = await mediator.Send(command, ct);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : Results.NotFound(new { error = result.Error });
        })
        .WithName("UpdateScenario")
        .WithSummary("Update scenario");

        return app;
    }
}
