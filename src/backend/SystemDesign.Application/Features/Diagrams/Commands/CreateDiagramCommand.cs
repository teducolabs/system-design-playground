using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Application.DTOs;
using SystemDesign.Application.Mappings;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Diagrams.Commands;

/// <summary>
/// Command to create a new diagram
/// </summary>
public sealed record CreateDiagramCommand(
    string Name,
    string? Description,
    string JsonData,
    string? CreatedBy
) : IRequest<Result<DiagramDto>>;

/// <summary>
/// Handler for CreateDiagramCommand - uses a primary constructor
/// </summary>
public sealed class CreateDiagramHandler(IRepository<Diagram> repository) 
    : IRequestHandler<CreateDiagramCommand, Result<DiagramDto>>
{
    public async Task<Result<DiagramDto>> Handle(CreateDiagramCommand request, CancellationToken cancellationToken)
    {
        if (DiagramContentValidator.Validate(request.JsonData) is { } invalid)
            return Result<DiagramDto>.Failure(invalid);

        // OwnerId is a NOT NULL column and the "my diagrams" filter key; the endpoint passes the userId from the JWT into CreatedBy
        if (string.IsNullOrWhiteSpace(request.CreatedBy))
            return Result<DiagramDto>.Failure("Missing diagram creator information");

        try
        {
            var diagram = new Diagram
            {
                Name = request.Name,
                Description = request.Description,
                JsonData = request.JsonData,
                CreatedBy = request.CreatedBy,
                OwnerId = request.CreatedBy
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
