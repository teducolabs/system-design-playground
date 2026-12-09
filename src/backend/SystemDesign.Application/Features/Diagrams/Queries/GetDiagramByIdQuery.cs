using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Diagrams.Queries;

/// <summary>
/// A diagram owned by the guest
/// </summary>
public sealed record GetDiagramByIdQuery(string OwnerId, Guid Id) : IRequest<Result<DiagramDto>>;

public sealed class GetDiagramByIdHandler(IRepository<Diagram> repository)
    : IRequestHandler<GetDiagramByIdQuery, Result<DiagramDto>>
{
    public async Task<Result<DiagramDto>> Handle(GetDiagramByIdQuery request, CancellationToken cancellationToken)
    {
        try
        {
            var diagram = await OwnedDiagrams.FindAsync(repository, request.Id, request.OwnerId, cancellationToken);
            return diagram is null
                ? Result<DiagramDto>.Failure(OwnedDiagrams.NotFound)
                : Result<DiagramDto>.Success(diagram.ToDto());
        }
        catch (Exception ex)
        {
            return Result<DiagramDto>.Failure($"Error getting diagram: {ex.Message}");
        }
    }
}
