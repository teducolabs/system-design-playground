using Microsoft.AspNetCore.Authorization;
using MediatR;
using SystemDesign.Api.Extensions;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Features.Diagrams.Commands;
using SystemDesign.Application.Features.Diagrams.Queries;

namespace SystemDesign.Api.Endpoints;

/// <summary>
/// Extension methods to map Diagram endpoints
/// </summary>
public static class DiagramEndpoints
{
    public static IEndpointRouteBuilder MapDiagramEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/diagrams")
            .WithTags("Diagrams");

        // POST /api/diagrams - Create a new diagram
        group.MapPost("/", [Authorize] async (CreateDiagramDto dto, HttpContext context, IMediator mediator, CancellationToken ct) =>
        {
            // Get userId from JWT claims
            var userId = context.User.GetUserId();
            if (string.IsNullOrEmpty(userId))
            {
                return Results.Unauthorized();
            }

            var command = new CreateDiagramCommand(dto.Name, dto.Description, dto.JsonData, userId);
            var result = await mediator.Send(command, ct);
            return result.IsSuccess
                ? Results.Created($"/api/diagrams/{result.Value!.Id}", result.Value)
                : Results.BadRequest(new { error = result.Error });
        })
        .WithName("CreateDiagram")
        .WithSummary("Create a new diagram")
        .RequireAuthorization();

        // GET /api/diagrams - Get the logged-in user's diagrams (with optional search)
        group.MapGet("/", [Authorize] async (string? search, HttpContext context, IMediator mediator, CancellationToken ct) =>
        {
            // Get userId from JWT claims
            var userId = context.User.GetUserId();
            if (string.IsNullOrEmpty(userId))
            {
                return Results.Unauthorized();
            }

            // Always filter by the logged-in user's userId
            if (!string.IsNullOrWhiteSpace(search))
            {
                var query = new SearchDiagramsByNameQuery(search);
                var result = await mediator.Send(query, ct);

                // Filter results by ownerId
                if (result.IsSuccess && result.Value != null)
                {
                    var filteredDiagrams = result.Value.Where(d => d.OwnerId == userId).ToList();
                    return Results.Ok(filteredDiagrams);
                }

                return result.IsSuccess
                    ? Results.Ok(result.Value)
                    : Results.BadRequest(new { error = result.Error });
            }
            else
            {
                var query = new GetDiagramsByUserQuery(userId);
                var result = await mediator.Send(query, ct);
                return result.IsSuccess
                    ? Results.Ok(result.Value)
                    : Results.BadRequest(new { error = result.Error });
            }
        })
        .WithName("GetAllDiagrams")
        .WithSummary("Get the logged-in user's diagrams (with optional search by name)")
        .RequireAuthorization();

        // GET /api/diagrams/{id} - Get diagram by ID (checks ownership)
        group.MapGet("/{id:guid}", [Authorize] async (Guid id, HttpContext context, IMediator mediator, CancellationToken ct) =>
        {
            var userId = context.User.GetUserId();
            if (string.IsNullOrEmpty(userId))
            {
                return Results.Unauthorized();
            }

            var query = new GetDiagramByIdQuery(id);
            var result = await mediator.Send(query, ct);

            if (!result.IsSuccess)
            {
                return Results.NotFound(new { error = result.Error });
            }

            // Check ownership
            if (result.Value?.OwnerId != userId)
            {
                return Results.Forbid();
            }

            return Results.Ok(result.Value);
        })
        .WithName("GetDiagramById")
        .WithSummary("Get diagram by ID (owner only)")
        .RequireAuthorization();

        // PUT /api/diagrams/{id} - Update diagram (checks ownership)
        group.MapPut("/{id:guid}", [Authorize] async (Guid id, UpdateDiagramDto dto, HttpContext context, IMediator mediator, CancellationToken ct) =>
        {
            var userId = context.User.GetUserId();
            if (string.IsNullOrEmpty(userId))
            {
                return Results.Unauthorized();
            }

            // Check ownership before updating
            var getQuery = new GetDiagramByIdQuery(id);
            var getResult = await mediator.Send(getQuery, ct);

            if (!getResult.IsSuccess)
            {
                return Results.NotFound(new { error = getResult.Error });
            }

            if (getResult.Value?.OwnerId != userId)
            {
                return Results.Forbid();
            }

            // Perform the update
            var command = new UpdateDiagramCommand(id, dto.Name, dto.Description, dto.JsonData);
            var result = await mediator.Send(command, ct);
            return result.IsSuccess
                ? Results.Ok(result.Value)
                : Results.NotFound(new { error = result.Error });
        })
        .WithName("UpdateDiagram")
        .WithSummary("Update diagram (owner only)")
        .RequireAuthorization();

        // DELETE /api/diagrams/{id} - Delete diagram (soft delete, checks ownership)
        group.MapDelete("/{id:guid}", [Authorize] async (Guid id, HttpContext context, IMediator mediator, CancellationToken ct) =>
        {
            var userId = context.User.GetUserId();
            if (string.IsNullOrEmpty(userId))
            {
                return Results.Unauthorized();
            }

            // Check ownership before deleting
            var getQuery = new GetDiagramByIdQuery(id);
            var getResult = await mediator.Send(getQuery, ct);

            if (!getResult.IsSuccess)
            {
                return Results.NotFound(new { error = getResult.Error });
            }

            if (getResult.Value?.OwnerId != userId)
            {
                return Results.Forbid();
            }

            // Perform the delete
            var command = new DeleteDiagramCommand(id);
            var result = await mediator.Send(command, ct);
            return result.IsSuccess
                ? Results.NoContent()
                : Results.NotFound(new { error = result.Error });
        })
        .WithName("DeleteDiagram")
        .WithSummary("Delete diagram (soft delete, owner only)")
        .RequireAuthorization();

        return app;
    }
}
