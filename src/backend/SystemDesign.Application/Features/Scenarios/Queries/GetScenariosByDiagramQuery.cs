using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Scenarios.Queries;

/// <summary>
/// All versions of a diagram owned by the guest
/// </summary>
public sealed record GetScenariosByDiagramQuery(string OwnerId, Guid DiagramId) : IRequest<Result<IEnumerable<ScenarioDto>>>;

public sealed class GetScenariosByDiagramHandler(IRepository<Scenario> repository, IRepository<Diagram> diagramRepository)
    : IRequestHandler<GetScenariosByDiagramQuery, Result<IEnumerable<ScenarioDto>>>
{
    public async Task<Result<IEnumerable<ScenarioDto>>> Handle(GetScenariosByDiagramQuery request, CancellationToken cancellationToken)
    {
        try
        {
            if (await OwnedDiagrams.FindAsync(diagramRepository, request.DiagramId, request.OwnerId, cancellationToken) is null)
                return Result<IEnumerable<ScenarioDto>>.Failure(OwnedDiagrams.NotFound);

            var scenarios = await repository.FindAsync(s => s.DiagramId == request.DiagramId && !s.IsDeleted, cancellationToken);
            return Result<IEnumerable<ScenarioDto>>.Success(scenarios.ToDto());
        }
        catch (Exception ex)
        {
            return Result<IEnumerable<ScenarioDto>>.Failure($"Error getting scenarios: {ex.Message}");
        }
    }
}
