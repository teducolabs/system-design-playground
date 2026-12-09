using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Scenarios.Commands;

/// <summary>
/// Command to save a new scenario
/// </summary>
public sealed record SaveScenarioCommand(
    Guid DiagramId,
    string Name,
    string VersionTag,
    string ContentJson,
    string ChangeLog = "",
    Guid? ParentScenarioId = null,
    bool IsSnapshot = false
) : IRequest<Result<ScenarioDto>>;

/// <summary>
/// Handler for SaveScenarioCommand - uses a primary constructor
/// </summary>
public sealed class SaveScenarioHandler(IRepository<Scenario> scenarioRepository, IRepository<Diagram> diagramRepository) 
    : IRequestHandler<SaveScenarioCommand, Result<ScenarioDto>>
{
    public async Task<Result<ScenarioDto>> Handle(SaveScenarioCommand request, CancellationToken cancellationToken)
    {
        if (DiagramContentValidator.Validate(request.ContentJson) is { } invalid)
            return Result<ScenarioDto>.Failure(invalid);

        try
        {
            // Check that the diagram exists
            var diagramExists = await diagramRepository.ExistsAsync(request.DiagramId, cancellationToken);
            if (!diagramExists)
                return Result<ScenarioDto>.Failure("Diagram not found");

            // Create the new scenario
            var scenario = new Scenario
            {
                DiagramId = request.DiagramId,
                Name = request.Name,
                VersionTag = request.VersionTag,
                ContentJson = request.ContentJson,
                ChangeLog = request.ChangeLog,
                ParentScenarioId = request.ParentScenarioId,
                IsSnapshot = request.IsSnapshot
            };

            var created = await scenarioRepository.AddAsync(scenario, cancellationToken);
            await scenarioRepository.SaveChangesAsync(cancellationToken);

            return Result<ScenarioDto>.Success(created.ToDto());
        }
        catch (Exception ex)
        {
            return Result<ScenarioDto>.Failure($"Error saving scenario: {ex.Message}");
        }
    }
}
