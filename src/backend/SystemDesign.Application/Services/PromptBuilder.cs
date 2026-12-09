using System.Globalization;
using System.Text;
using SystemDesign.Domain.Enums;
using SystemDesign.Domain.Models;

namespace SystemDesign.Application.Services;

/// <summary>
/// Builds a text description of a diagram (schema v2) to send to the AI.
/// Includes: the component list with parameters, request flow, load sources and a few precomputed
/// structural notes (single points of failure, unconnected components, zones) so the AI does not have to infer them.
/// </summary>
public class PromptBuilder
{
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;

    /// <summary>Short behavior description per kind, so the AI understands the role instead of guessing from the product name</summary>
    private static readonly Dictionary<ComponentKind, string> KindDescriptions = new()
    {
        [ComponentKind.TrafficSource] = "traffic source (clients sending requests)",
        [ComponentKind.Dns] = "DNS resolver",
        [ComponentKind.Cdn] = "CDN (serves cache hits at the edge, forwards misses)",
        [ComponentKind.LoadBalancer] = "load balancer (splits traffic across targets)",
        [ComponentKind.ApiGateway] = "API gateway (rate limit, routing)",
        [ComponentKind.Server] = "single server / VM / container",
        [ComponentKind.ServerGroup] = "auto-scaling server group",
        [ComponentKind.Worker] = "background worker consuming messages",
        [ComponentKind.ServerlessFunction] = "serverless function (scales per request, cold starts)",
        [ComponentKind.RelationalDb] = "relational database",
        [ComponentKind.DocumentDb] = "document database",
        [ComponentKind.KeyValueDb] = "key-value database",
        [ComponentKind.WideColumnDb] = "wide-column database",
        [ComponentKind.Cache] = "cache (cache-aside in front of a data store)",
        [ComponentKind.Queue] = "message queue (asynchronous)",
        [ComponentKind.PubSub] = "pub/sub topic (asynchronous fan-out)",
        [ComponentKind.EventStream] = "event stream / log (asynchronous, partitioned)",
        [ComponentKind.ObjectStorage] = "object storage",
        [ComponentKind.SearchEngine] = "search engine",
        [ComponentKind.Analytics] = "analytics / data warehouse",
        [ComponentKind.ExternalApi] = "third-party API (outside our control)",
    };

    private static readonly HashSet<ComponentKind> Messaging = [ComponentKind.Queue, ComponentKind.PubSub, ComponentKind.EventStream];

    /// <summary>Kinds that run on exactly one machine unless a replication parameter is set</summary>
    private static readonly HashSet<ComponentKind> SingleMachineKinds = [ComponentKind.Server, ComponentKind.Worker, ComponentKind.RelationalDb, ComponentKind.DocumentDb];

    public string BuildFromDiagram(DiagramContent diagram)
    {
        var nodes = diagram.Nodes ?? [];
        var edges = (diagram.Edges ?? []).Where(e => e.Source != e.Target).ToList();
        var byId = nodes.GroupBy(n => n.Id).ToDictionary(g => g.Key, g => g.First());
        string Name(string id) => byId.TryGetValue(id, out var n) ? n.Label : id;

        var sb = new StringBuilder();
        sb.AppendLine("=== SYSTEM ARCHITECTURE ===");
        sb.AppendLine($"Components: {nodes.Count}, connections: {edges.Count}");
        sb.AppendLine();

        var sources = nodes.Where(n => n.Kind == ComponentKind.TrafficSource).ToList();
        sb.AppendLine("--- LOAD ---");
        if (sources.Count == 0)
        {
            sb.AppendLine("No traffic source is defined.");
        }
        foreach (var source in sources)
        {
            var targets = edges.Where(e => e.Source == source.Id).Select(e => Name(e.Target)).ToList();
            sb.AppendLine(
                $"- {source.Label}: {Format(Param(source, "requestsPerSecond"))} req/s from {Format(Param(source, "users"))} concurrent users, " +
                $"client timeout {Format(Param(source, "timeoutMs"))} ms -> {(targets.Count > 0 ? string.Join(", ", targets) : "not connected")}");
        }
        sb.AppendLine();

        sb.AppendLine("--- COMPONENTS ---");
        foreach (var node in nodes.Where(n => n.Kind != ComponentKind.TrafficSource))
        {
            var description = KindDescriptions.GetValueOrDefault(node.Kind, node.Kind.ToString());
            var zone = string.IsNullOrWhiteSpace(node.Zone) ? "" : $", zone {node.Zone.ToUpperInvariant()}";
            sb.AppendLine($"- {node.Label} [{node.Id}]: {description}; product: {node.ComponentId}{zone}");
            if (node.Params is { Count: > 0 })
            {
                sb.AppendLine($"  params: {string.Join(", ", node.Params.OrderBy(p => p.Key, StringComparer.Ordinal).Select(p => $"{p.Key}={Format(p.Value)}"))}");
            }
        }
        sb.AppendLine();

        sb.AppendLine("--- REQUEST FLOW ---");
        foreach (var edge in edges)
        {
            var asynchronous = byId.TryGetValue(edge.Source, out var from) && Messaging.Contains(from.Kind);
            var extras = new List<string>();
            if (asynchronous) extras.Add("async");
            if (edge.Weight is > 0 and not 1) extras.Add($"weight {Format(edge.Weight.Value)}");
            if (edge.LatencyMs is > 0) extras.Add($"+{Format(edge.LatencyMs.Value)} ms network");
            sb.AppendLine($"- {Name(edge.Source)} -> {Name(edge.Target)}{(extras.Count > 0 ? $" ({string.Join(", ", extras)})" : "")}");
        }
        sb.AppendLine();

        sb.AppendLine("--- STRUCTURAL NOTES ---");
        foreach (var note in StructuralNotes(nodes, edges))
        {
            sb.AppendLine($"- {note}");
        }

        return sb.ToString();
    }

    /// <summary>Precomputed structural notes: single points of failure, components receiving no traffic, zones</summary>
    public static IReadOnlyList<string> StructuralNotes(IReadOnlyList<DiagramNode> nodes, IReadOnlyList<DiagramEdge> edges)
    {
        var notes = new List<string>();
        var reachable = ReachableFromSources(nodes, edges);

        var singleMachines = nodes
            .Where(n => SingleMachineKinds.Contains(n.Kind) && reachable.Contains(n.Id))
            .Where(n => !(n.Kind == ComponentKind.RelationalDb && Param(n, "readReplicas") > 0))
            .Select(n => n.Label)
            .ToList();
        if (singleMachines.Count > 0)
        {
            notes.Add($"Single-instance components on the request path (no redundancy): {string.Join(", ", singleMachines)}");
        }

        var unreachable = nodes
            .Where(n => n.Kind != ComponentKind.TrafficSource && !reachable.Contains(n.Id))
            .Select(n => n.Label)
            .ToList();
        if (unreachable.Count > 0)
        {
            notes.Add($"Components that receive no traffic from any source: {string.Join(", ", unreachable)}");
        }

        var zones = nodes.Where(n => !string.IsNullOrWhiteSpace(n.Zone)).Select(n => n.Zone!.ToUpperInvariant()).Distinct().OrderBy(z => z).ToList();
        notes.Add(zones.Count switch
        {
            0 => "No availability zones are assigned.",
            1 => $"All zoned components are in zone {zones[0]} - a zone outage takes them all down.",
            _ => $"Components are spread across zones {string.Join(", ", zones)}.",
        });

        if (!nodes.Any(n => n.Kind == ComponentKind.Cache || n.Kind == ComponentKind.Cdn))
        {
            notes.Add("There is no cache or CDN.");
        }

        return notes;
    }

    private static HashSet<string> ReachableFromSources(IReadOnlyList<DiagramNode> nodes, IReadOnlyList<DiagramEdge> edges)
    {
        var outgoing = edges.GroupBy(e => e.Source).ToDictionary(g => g.Key, g => g.Select(e => e.Target).ToList());
        var seen = new HashSet<string>();
        var stack = new Stack<string>(nodes.Where(n => n.Kind == ComponentKind.TrafficSource).Select(n => n.Id));
        while (stack.Count > 0)
        {
            var id = stack.Pop();
            if (!seen.Add(id)) continue;
            foreach (var next in outgoing.GetValueOrDefault(id, []))
            {
                stack.Push(next);
            }
        }
        return seen;
    }

    private static double Param(DiagramNode node, string key) =>
        node.Params is not null && node.Params.TryGetValue(key, out var value) ? value : 0;

    private static string Format(double value) =>
        value.ToString(value == Math.Floor(value) ? "0" : "0.###", Invariant);
}
