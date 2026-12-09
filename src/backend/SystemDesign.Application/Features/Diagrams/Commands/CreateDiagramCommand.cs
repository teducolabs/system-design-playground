using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Diagrams.Commands;

/// <summary>
/// Command to create a new diagram for a guest
/// </summary>
public sealed record CreateDiagramCommand(
    string OwnerId,
    string Name,
    string? Description,
    string JsonData
) : IRequest<Result<DiagramDto>>;

public sealed class CreateDiagramHandler(IRepository<Diagram> repository)
    : IRequestHandler<CreateDiagramCommand, Result<DiagramDto>>
{
    public async Task<Result<DiagramDto>> Handle(CreateDiagramCommand request, CancellationToken cancellationToken)
    {
        if (TextLimits.Check(("Name", request.Name, TextLimits.Name, true), ("Description", request.Description, TextLimits.Description, false)) is { } tooLong)
            return Result<DiagramDto>.Failure(tooLong);
        if (DiagramContentValidator.Validate(request.JsonData) is { } invalid)
            return Result<DiagramDto>.Failure(invalid);

        try
        {
            var count = await repository.CountAsync(d => d.OwnerId == request.OwnerId && !d.IsDeleted, cancellationToken);
            if (count >= GuestQuotas.MaxDiagramsPerOwner)
                return Result<DiagramDto>.Failure($"You can keep at most {GuestQuotas.MaxDiagramsPerOwner} projects. Delete some to create new ones.");

            var diagram = new Diagram
            {
                OwnerId = request.OwnerId,
                Name = request.Name,
                Description = request.Description,
                JsonData = request.JsonData
            };

            var created = await repository.AddAsync(diagram, cancellationToken);
            await repository.SaveChangesAsync(cancellationToken);

            return Result<DiagramDto>.Success(created.ToDto());
        }
        catch (Exception ex)
        {
            return Result<DiagramDto>.Failure($"Error creating diagram: {ex.Message}");
        }
    }
}
