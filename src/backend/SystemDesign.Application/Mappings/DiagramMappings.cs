using SystemDesign.Application.DTOs;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Application.Mappings;

/// <summary>
/// Extension methods to map the Diagram entity to DTOs
/// </summary>
public static class DiagramMappings
{
    public static DiagramDto ToDto(this Diagram diagram)
    {
        return new DiagramDto
        {
            Id = diagram.Id,
            Name = diagram.Name,
            Description = diagram.Description,
            JsonData = diagram.JsonData,
            Version = diagram.Version,
            CreatedAt = diagram.CreatedAt,
            UpdatedAt = diagram.UpdatedAt
        };
    }

    public static IEnumerable<DiagramDto> ToDto(this IEnumerable<Diagram> diagrams)
    {
        return diagrams.Select(d => d.ToDto());
    }
}
