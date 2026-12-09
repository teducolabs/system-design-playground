using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Scenarios.Queries;

/// <summary>
/// Query to get the scenarios of a diagram
/// </summary>
public sealed record GetScenariosByDiagramQuery(Guid DiagramId) : IRequest<Result<IEnumerable<ScenarioDto>>>;

/// <summary>
/// Handler for GetScenariosByDiagramQuery
/// </summary>
public sealed class GetScenariosByDiagramHandler(IRepository<Scenario> repository) 
    : IRequestHandler<GetScenariosByDiagramQuery, Result<IEnumerable<ScenarioDto>>>
{
    public async Task<Result<IEnumerable<ScenarioDto>>> Handle(GetScenariosByDiagramQuery request, CancellationToken cancellationToken)
    {
        try
        {
            var scenarios = await repository.FindAsync(
                s => s.DiagramId == request.DiagramId && !s.IsDeleted,
                cancellationToken
            );

            return Result<IEnumerable<ScenarioDto>>.Success(scenarios.ToDto());
        }
        catch (Exception ex)
        {
            return Result<IEnumerable<ScenarioDto>>.Failure($"Error getting scenarios: {ex.Message}");
        }
    }
}
