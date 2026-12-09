using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Scenarios.Commands;

/// <summary>
/// Command to save a new version (scenario) of a diagram owned by the guest
/// </summary>
public sealed record SaveScenarioCommand(
    string OwnerId,
    Guid DiagramId,
    string Name,
    string VersionTag,
    string ContentJson,
    string ChangeLog = "",
    Guid? ParentScenarioId = null,
    bool IsSnapshot = false
) : IRequest<Result<ScenarioDto>>;

public sealed class SaveScenarioHandler(IRepository<Scenario> scenarioRepository, IRepository<Diagram> diagramRepository)
    : IRequestHandler<SaveScenarioCommand, Result<ScenarioDto>>
{
    public async Task<Result<ScenarioDto>> Handle(SaveScenarioCommand request, CancellationToken cancellationToken)
    {
        if (TextLimits.Check(("Name", request.Name, TextLimits.Name, true), ("VersionTag", request.VersionTag, TextLimits.VersionTag, true),
                ("ChangeLog", request.ChangeLog, TextLimits.ChangeLog, false)) is { } tooLong)
            return Result<ScenarioDto>.Failure(tooLong);
        if (DiagramContentValidator.Validate(request.ContentJson) is { } invalid)
            return Result<ScenarioDto>.Failure(invalid);

        try
        {
            if (await OwnedDiagrams.FindAsync(diagramRepository, request.DiagramId, request.OwnerId, cancellationToken) is null)
                return Result<ScenarioDto>.Failure(OwnedDiagrams.NotFound);

            var count = await scenarioRepository.CountAsync(s => s.DiagramId == request.DiagramId && !s.IsDeleted, cancellationToken);
            if (count >= GuestQuotas.MaxVersionsPerDiagram)
                return Result<ScenarioDto>.Failure($"A project can have at most {GuestQuotas.MaxVersionsPerDiagram} versions.");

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
