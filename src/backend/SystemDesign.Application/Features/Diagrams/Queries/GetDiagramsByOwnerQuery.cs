using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Diagrams.Queries;

/// <summary>
/// The guest's diagrams, optionally filtered by a keyword in the name
/// </summary>
public sealed record GetDiagramsByOwnerQuery(string OwnerId, string? Search = null) : IRequest<Result<IEnumerable<DiagramDto>>>;

public sealed class GetDiagramsByOwnerHandler(IRepository<Diagram> repository)
    : IRequestHandler<GetDiagramsByOwnerQuery, Result<IEnumerable<DiagramDto>>>
{
    public async Task<Result<IEnumerable<DiagramDto>>> Handle(GetDiagramsByOwnerQuery request, CancellationToken cancellationToken)
    {
        try
        {
            // PostgreSQL string comparison is case-sensitive, so lowercase both sides
            var keyword = request.Search?.Trim().ToLower();
            var diagrams = string.IsNullOrEmpty(keyword)
                ? await repository.FindAsync(d => d.OwnerId == request.OwnerId && !d.IsDeleted, cancellationToken)
                : await repository.FindAsync(d => d.OwnerId == request.OwnerId && !d.IsDeleted && d.Name.ToLower().Contains(keyword), cancellationToken);

            return Result<IEnumerable<DiagramDto>>.Success(diagrams.ToDto());
        }
        catch (Exception ex)
        {
            return Result<IEnumerable<DiagramDto>>.Failure($"Error getting diagrams: {ex.Message}");
        }
    }
}
