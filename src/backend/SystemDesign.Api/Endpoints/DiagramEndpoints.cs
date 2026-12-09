using MediatR;
using SystemDesign.Api.Guests;
using SystemDesign.Api.RateLimiting;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Features.Diagrams.Commands;
using SystemDesign.Application.Features.Diagrams.Queries;

namespace SystemDesign.Api.Endpoints;

/// <summary>
/// Diagram endpoints. No accounts: every request carries the anonymous guest id (X-Guest-Id) and only
/// sees that guest's diagrams. Another guest's diagram answers 404, like a missing one.
/// </summary>
public static class DiagramEndpoints
{
    public static IEndpointRouteBuilder MapDiagramEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/diagrams")
            .WithTags("Diagrams");

        // POST /api/diagrams - Create a new diagram
        group.MapPost("/", async (CreateDiagramDto dto, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new CreateDiagramCommand(GuestId.Get(http), dto.Name, dto.Description, dto.JsonData), ct);
            return result.IsSuccess
                ? Results.Created($"/api/diagrams/{result.Value!.Id}", result.Value)
                : Results.BadRequest(new { error = result.Error });
        })
        .WithName("CreateDiagram")
        .WithSummary("Create a new diagram for the guest")
        .RateLimited(RateLimitPolicies.Create)
        .RequireGuest();

        // GET /api/diagrams - The guest's diagrams (with optional search by name)
        group.MapGet("/", async (string? search, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new GetDiagramsByOwnerQuery(GuestId.Get(http), search), ct);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : Results.BadRequest(new { error = result.Error });
        })
        .WithName("GetDiagrams")
        .WithSummary("Get the guest's diagrams (with optional search by name)")
        .RateLimited(RateLimitPolicies.Read)
        .RequireGuest();

        // GET /api/diagrams/{id}
        group.MapGet("/{id:guid}", async (Guid id, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new GetDiagramByIdQuery(GuestId.Get(http), id), ct);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : Results.NotFound(new { error = result.Error });
        })
        .WithName("GetDiagramById")
        .WithSummary("Get one of the guest's diagrams")
        .RateLimited(RateLimitPolicies.Read)
        .RequireGuest();

        // PUT /api/diagrams/{id}
        group.MapPut("/{id:guid}", async (Guid id, UpdateDiagramDto dto, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new UpdateDiagramCommand(GuestId.Get(http), id, dto.Name, dto.Description, dto.JsonData), ct);
            return ToResult(result.IsSuccess, result.Error, () => Results.Ok(result.Value));
        })
        .WithName("UpdateDiagram")
        .WithSummary("Update one of the guest's diagrams")
        .RateLimited(RateLimitPolicies.Write)
        .RequireGuest();

        // DELETE /api/diagrams/{id} (soft delete)
        group.MapDelete("/{id:guid}", async (Guid id, HttpContext http, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new DeleteDiagramCommand(GuestId.Get(http), id), ct);
            return ToResult(result.IsSuccess, result.Error, Results.NoContent);
        })
        .WithName("DeleteDiagram")
        .WithSummary("Delete one of the guest's diagrams (soft delete)")
        .RateLimited(RateLimitPolicies.Write)
        .RequireGuest();

        return app;
    }

    private static IResult ToResult(bool success, string? error, Func<IResult> ok) =>
        success ? ok()
        : error == OwnedDiagrams.NotFound ? Results.NotFound(new { error })
        : Results.BadRequest(new { error });
}
