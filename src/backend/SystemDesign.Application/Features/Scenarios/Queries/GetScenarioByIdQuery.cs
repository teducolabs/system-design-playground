using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Scenarios.Queries;

/// <summary>
/// A version of a diagram owned by the guest
/// </summary>
public sealed record GetScenarioByIdQuery(string OwnerId, Guid Id) : IRequest<Result<ScenarioDto>>;

public sealed class GetScenarioByIdHandler(IRepository<Scenario> repository, IRepository<Diagram> diagramRepository)
    : IRequestHandler<GetScenarioByIdQuery, Result<ScenarioDto>>
{
    public async Task<Result<ScenarioDto>> Handle(GetScenarioByIdQuery request, CancellationToken cancellationToken)
    {
        try
        {
            var scenario = await repository.GetByIdAsync(request.Id, cancellationToken);
            if (scenario is null || scenario.IsDeleted
                || await OwnedDiagrams.FindAsync(diagramRepository, scenario.DiagramId, request.OwnerId, cancellationToken) is null)
                return Result<ScenarioDto>.Failure("Scenario not found");

            return Result<ScenarioDto>.Success(scenario.ToDto());
        }
        catch (Exception ex)
        {
            return Result<ScenarioDto>.Failure($"Error getting scenario: {ex.Message}");
        }
    }
}
