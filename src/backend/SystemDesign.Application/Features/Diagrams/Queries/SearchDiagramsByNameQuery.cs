using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Diagrams.Queries;

/// <summary>
/// Query to search diagrams by name
/// </summary>
public sealed record SearchDiagramsByNameQuery(string Keyword) : IRequest<Result<IEnumerable<DiagramDto>>>;

/// <summary>
/// Handler for SearchDiagramsByNameQuery
/// </summary>
public sealed class SearchDiagramsByNameHandler(IRepository<Diagram> repository) 
    : IRequestHandler<SearchDiagramsByNameQuery, Result<IEnumerable<DiagramDto>>>
{
    public async Task<Result<IEnumerable<DiagramDto>>> Handle(SearchDiagramsByNameQuery request, CancellationToken cancellationToken)
    {
        try
        {
            // PostgreSQL string comparison is case-sensitive (unlike SQL Server), so lowercase both sides
            var keyword = request.Keyword.ToLower();
            var diagrams = await repository.FindAsync(
                d => !d.IsDeleted && d.Name.ToLower().Contains(keyword),
                cancellationToken
            );
            
            return Result<IEnumerable<DiagramDto>>.Success(diagrams.ToDto());
        }
        catch (Exception ex)
        {
            return Result<IEnumerable<DiagramDto>>.Failure($"Error searching diagrams: {ex.Message}");
        }
    }
}
