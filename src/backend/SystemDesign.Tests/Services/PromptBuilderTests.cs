using FluentAssertions;
using SystemDesign.Application.Services;
using SystemDesign.Domain.Enums;
using SystemDesign.Domain.Models;

namespace SystemDesign.Tests.Services;

public class PromptBuilderTests
{
    private readonly PromptBuilder _builder = new();

    private static DiagramNode Node(string id, ComponentKind kind, string label, Dictionary<string, double>? parameters = null, string? zone = null) =>
        new(id, kind, id, label, parameters ?? [], zone);

    private static DiagramContent Starter() => new(
        DiagramContent.CurrentSchemaVersion,
        [
            Node("users", ComponentKind.TrafficSource, "Users", new() { ["users"] = 100, ["requestsPerSecond"] = 250, ["timeoutMs"] = 30000 }),
            Node("lb", ComponentKind.LoadBalancer, "ALB", new() { ["maxConnections"] = 5000, ["overheadMs"] = 1 }, "a"),
            Node("app", ComponentKind.Server, "App server", new() { ["vcpu"] = 2, ["cpuMsPerRequest"] = 12.5 }, "a"),
            Node("db", ComponentKind.RelationalDb, "Postgres", new() { ["vcpu"] = 4, ["readReplicas"] = 0 }, "a"),
            Node("orphan", ComponentKind.Worker, "Report worker"),
        ],
        [
            new DiagramEdge("e1", "users", "lb"),
            new DiagramEdge("e2", "lb", "app", LatencyMs: 2),
            new DiagramEdge("e3", "app", "db"),
        ]);

    [Fact]
    public void BuildFromDiagram_DescribesLoadComponentsAndFlow()
    {
        var prompt = _builder.BuildFromDiagram(Starter());

        prompt.Should().Contain("Components: 5, connections: 3");
        prompt.Should().Contain("Users: 250 req/s from 100 concurrent users, client timeout 30000 ms -> ALB");
        prompt.Should().Contain("App server [app]: single server / VM / container");
        prompt.Should().Contain("cpuMsPerRequest=12.5, vcpu=2");
        prompt.Should().Contain("ALB -> App server (+2 ms network)");
        prompt.Should().Contain("App server -> Postgres");
    }

    [Fact]
    public void StructuralNotes_FlagSinglePointsOfFailureAndOrphans()
    {
        var diagram = Starter();
        var notes = PromptBuilder.StructuralNotes(diagram.Nodes, diagram.Edges);

        notes.Should().Contain(n => n.Contains("no redundancy") && n.Contains("App server") && n.Contains("Postgres"));
        notes.Should().Contain(n => n.Contains("receive no traffic") && n.Contains("Report worker"));
        notes.Should().Contain(n => n.Contains("zone A"));
        notes.Should().Contain("There is no cache or CDN.");
    }

    [Fact]
    public void StructuralNotes_ReplicaDatabaseIsNotSinglePoint()
    {
        var diagram = Starter();
        var nodes = diagram.Nodes.Select(n => n.Id == "db" ? n with { Params = new() { ["readReplicas"] = 2 } } : n).ToList();

        var notes = PromptBuilder.StructuralNotes(nodes, diagram.Edges);

        notes.Single(n => n.Contains("no redundancy")).Should().NotContain("Postgres");
    }

    [Fact]
    public void BuildFromDiagram_MarksAsyncEdgesFromMessaging()
    {
        var diagram = new DiagramContent(2,
            [
                Node("q", ComponentKind.Queue, "Orders queue"),
                Node("w", ComponentKind.Worker, "Worker"),
            ],
            [new DiagramEdge("e", "q", "w")]);

        _builder.BuildFromDiagram(diagram).Should().Contain("Orders queue -> Worker (async)");
    }

    [Fact]
    public void BuildFromDiagram_EmptyDiagram_DoesNotThrow()
    {
        var prompt = _builder.BuildFromDiagram(new DiagramContent(2, [], []));

        prompt.Should().Contain("No traffic source is defined.");
    }
}
