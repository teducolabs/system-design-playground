using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Scenarios.Commands;

/// <summary>
/// Command to update a scenario
/// </summary>
public sealed record UpdateScenarioCommand(
    Guid Id,
    string Name,
    string ContentJson,
    string ChangeLog = ""
) : IRequest<Result<ScenarioDto>>;

/// <summary>
/// Handler for UpdateScenarioCommand
/// </summary>
public sealed class UpdateScenarioHandler(IRepository<Scenario> repository) 
    : IRequestHandler<UpdateScenarioCommand, Result<ScenarioDto>>
{
    public async Task<Result<ScenarioDto>> Handle(UpdateScenarioCommand request, CancellationToken cancellationToken)
    {
        if (DiagramContentValidator.Validate(request.ContentJson) is { } invalid)
            return Result<ScenarioDto>.Failure(invalid);

        try
        {
            var scenario = await repository.GetByIdAsync(request.Id, cancellationToken);
            if (scenario == null || scenario.IsDeleted)
                return Result<ScenarioDto>.Failure("Scenario not found");

            scenario.Name = request.Name;
            scenario.ContentJson = request.ContentJson;
            scenario.ChangeLog = request.ChangeLog;
            scenario.UpdatedAt = DateTime.UtcNow;

            await repository.UpdateAsync(scenario, cancellationToken);
            await repository.SaveChangesAsync(cancellationToken);

            return Result<ScenarioDto>.Success(scenario.ToDto());
        }
        catch (Exception ex)
        {
            return Result<ScenarioDto>.Failure($"Error updating scenario: {ex.Message}");
        }
    }
}
