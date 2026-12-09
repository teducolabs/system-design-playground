using System.Linq.Expressions;
using FluentAssertions;
using SystemDesign.Application.Common;
using SystemDesign.Application.Features.Diagrams.Commands;
using SystemDesign.Application.Features.Diagrams.Queries;
using SystemDesign.Application.Features.Scenarios.Queries;
using SystemDesign.Domain;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Tests.Guests;

/// <summary>A guest only ever sees and changes its own diagrams and versions</summary>
public class OwnershipTests
{
    private const string Alice = "guest-11111111-1111-4111-8111-111111111111";
    private const string Bob = "guest-22222222-2222-4222-8222-222222222222";
    private const string Content = """{"schemaVersion":2,"nodes":[],"edges":[]}""";

    private sealed class InMemoryRepository<T> : IRepository<T> where T : BaseEntity
    {
        public readonly List<T> Items = [];
        public Task<T?> GetByIdAsync(Guid id, CancellationToken ct = default) => Task.FromResult(Items.FirstOrDefault(e => e.Id == id));
        public Task<IEnumerable<T>> GetAllAsync(CancellationToken ct = default) => Task.FromResult<IEnumerable<T>>(Items);
        public Task<IEnumerable<T>> FindAsync(Expression<Func<T, bool>> p, CancellationToken ct = default) => Task.FromResult<IEnumerable<T>>(Items.Where(p.Compile()).ToList());
        public Task<bool> ExistsAsync(Guid id, CancellationToken ct = default) => Task.FromResult(Items.Any(e => e.Id == id));
        public Task<int> CountAsync(Expression<Func<T, bool>> p, CancellationToken ct = default) => Task.FromResult(Items.Count(p.Compile()));
        public Task<T> AddAsync(T entity, CancellationToken ct = default) { Items.Add(entity); return Task.FromResult(entity); }
        public Task UpdateAsync(T entity, CancellationToken ct = default) => Task.CompletedTask;
        public Task DeleteAsync(T entity, CancellationToken ct = default) { Items.Remove(entity); return Task.CompletedTask; }
        public Task<int> SaveChangesAsync(CancellationToken ct = default) => Task.FromResult(0);
    }

    private readonly InMemoryRepository<Diagram> _diagrams = new();
    private readonly InMemoryRepository<Scenario> _scenarios = new();

    private Diagram AddDiagram(string owner)
    {
        var diagram = new Diagram { OwnerId = owner, Name = "d", JsonData = Content };
        _diagrams.Items.Add(diagram);
        return diagram;
    }

    [Fact]
    public async Task Lists_only_the_guests_own_diagrams()
    {
        AddDiagram(Alice);
        AddDiagram(Bob);

        var result = await new GetDiagramsByOwnerHandler(_diagrams).Handle(new GetDiagramsByOwnerQuery(Alice), default);

        result.Value.Should().ContainSingle();
    }

    [Fact]
    public async Task Another_guests_diagram_looks_missing_for_read_update_and_delete()
    {
        var bobs = AddDiagram(Bob);

        (await new GetDiagramByIdHandler(_diagrams).Handle(new GetDiagramByIdQuery(Alice, bobs.Id), default)).Error.Should().Be(OwnedDiagrams.NotFound);
        (await new UpdateDiagramHandler(_diagrams).Handle(new UpdateDiagramCommand(Alice, bobs.Id, "hacked", null, Content), default)).Error.Should().Be(OwnedDiagrams.NotFound);
        (await new DeleteDiagramHandler(_diagrams).Handle(new DeleteDiagramCommand(Alice, bobs.Id), default)).Error.Should().Be(OwnedDiagrams.NotFound);

        bobs.Name.Should().Be("d");
        bobs.IsDeleted.Should().BeFalse();
    }

    [Fact]
    public async Task Another_guests_versions_are_not_readable()
    {
        var bobs = AddDiagram(Bob);
        var version = new Scenario { DiagramId = bobs.Id, Name = "v", VersionTag = "1", ContentJson = Content };
        _scenarios.Items.Add(version);

        (await new GetScenarioByIdHandler(_scenarios, _diagrams).Handle(new GetScenarioByIdQuery(Alice, version.Id), default)).IsSuccess.Should().BeFalse();
        (await new GetScenariosByDiagramHandler(_scenarios, _diagrams).Handle(new GetScenariosByDiagramQuery(Alice, bobs.Id), default)).IsSuccess.Should().BeFalse();
        (await new GetScenarioByIdHandler(_scenarios, _diagrams).Handle(new GetScenarioByIdQuery(Bob, version.Id), default)).IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task Creating_stops_at_the_per_guest_quota()
    {
        for (var i = 0; i < GuestQuotas.MaxDiagramsPerOwner; i++) AddDiagram(Alice);

        var result = await new CreateDiagramHandler(_diagrams).Handle(new CreateDiagramCommand(Alice, "one more", null, Content), default);

        result.IsSuccess.Should().BeFalse();
        (await new CreateDiagramHandler(_diagrams).Handle(new CreateDiagramCommand(Bob, "bob's first", null, Content), default)).IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task Rejects_oversized_text_and_content()
    {
        var longName = new string('x', TextLimits.Name + 1);
        (await new CreateDiagramHandler(_diagrams).Handle(new CreateDiagramCommand(Alice, longName, null, Content), default)).IsSuccess.Should().BeFalse();

        var huge = Content.Replace("[]", "[" + new string(' ', GuestQuotas.MaxContentLength) + "]");
        (await new CreateDiagramHandler(_diagrams).Handle(new CreateDiagramCommand(Alice, "ok", null, huge), default)).IsSuccess.Should().BeFalse();
    }
}
