using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Diagrams.Commands;

/// <summary>
/// Command to update a diagram owned by the guest
/// </summary>
public sealed record UpdateDiagramCommand(
    string OwnerId,
    Guid Id,
    string Name,
    string? Description,
    string JsonData
) : IRequest<Result<DiagramDto>>;

public sealed class UpdateDiagramHandler(IRepository<Diagram> repository)
    : IRequestHandler<UpdateDiagramCommand, Result<DiagramDto>>
{
    public async Task<Result<DiagramDto>> Handle(UpdateDiagramCommand request, CancellationToken cancellationToken)
    {
        if (TextLimits.Check(("Name", request.Name, TextLimits.Name, true), ("Description", request.Description, TextLimits.Description, false)) is { } tooLong)
            return Result<DiagramDto>.Failure(tooLong);
        if (DiagramContentValidator.Validate(request.JsonData) is { } invalid)
            return Result<DiagramDto>.Failure(invalid);

        try
        {
            var diagram = await OwnedDiagrams.FindAsync(repository, request.Id, request.OwnerId, cancellationToken);
            if (diagram is null)
                return Result<DiagramDto>.Failure(OwnedDiagrams.NotFound);

            diagram.Name = request.Name;
            diagram.Description = request.Description;
            diagram.JsonData = request.JsonData;
            diagram.Version++;
            diagram.UpdatedAt = DateTime.UtcNow;

            await repository.UpdateAsync(diagram, cancellationToken);
            await repository.SaveChangesAsync(cancellationToken);

            return Result<DiagramDto>.Success(diagram.ToDto());
        }
        catch (Exception ex)
        {
            return Result<DiagramDto>.Failure($"Error updating diagram: {ex.Message}");
        }
    }
}
