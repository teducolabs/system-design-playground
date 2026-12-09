using MediatR;
using SystemDesign.Application.Common;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Features.Diagrams.Commands;

/// <summary>
/// Command to soft-delete a diagram owned by the guest
/// </summary>
public sealed record DeleteDiagramCommand(string OwnerId, Guid Id) : IRequest<Result>;

public sealed class DeleteDiagramHandler(IRepository<Diagram> repository)
    : IRequestHandler<DeleteDiagramCommand, Result>
{
    public async Task<Result> Handle(DeleteDiagramCommand request, CancellationToken cancellationToken)
    {
        try
        {
            var diagram = await OwnedDiagrams.FindAsync(repository, request.Id, request.OwnerId, cancellationToken);
            if (diagram is null)
                return Result.Failure(OwnedDiagrams.NotFound);

            diagram.IsDeleted = true;
            diagram.UpdatedAt = DateTime.UtcNow;

            await repository.UpdateAsync(diagram, cancellationToken);
            await repository.SaveChangesAsync(cancellationToken);

            return Result.Success();
        }
        catch (Exception ex)
        {
            return Result.Failure($"Error deleting diagram: {ex.Message}");
        }
    }
}
