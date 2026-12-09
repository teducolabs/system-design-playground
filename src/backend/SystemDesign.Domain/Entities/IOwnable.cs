namespace SystemDesign.Domain.Entities;

/// <summary>
/// Interface for resources that have an owner
/// </summary>
public interface IOwnable
{
    string OwnerId { get; }
}