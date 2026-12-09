using System.Text.Json.Serialization;

namespace SystemDesign.Domain.Enums;

/// <summary>
/// Behavior kind of a component on the diagram.
/// The simulation engine relies only on Kind; product names (EC2, Redis, ...) are just catalog labels.
/// This list MUST match src/shared/catalog/component-kinds.json
/// (verified by ComponentCatalogTests).
/// </summary>
[JsonConverter(typeof(JsonStringEnumConverter<ComponentKind>))]
public enum ComponentKind
{
    [JsonStringEnumMemberName("trafficSource")] TrafficSource,
    [JsonStringEnumMemberName("dns")] Dns,
    [JsonStringEnumMemberName("cdn")] Cdn,
    [JsonStringEnumMemberName("loadBalancer")] LoadBalancer,
    [JsonStringEnumMemberName("apiGateway")] ApiGateway,
    [JsonStringEnumMemberName("server")] Server,
    [JsonStringEnumMemberName("serverGroup")] ServerGroup,
    [JsonStringEnumMemberName("worker")] Worker,
    [JsonStringEnumMemberName("serverlessFunction")] ServerlessFunction,
    [JsonStringEnumMemberName("relationalDb")] RelationalDb,
    [JsonStringEnumMemberName("documentDb")] DocumentDb,
    [JsonStringEnumMemberName("keyValueDb")] KeyValueDb,
    [JsonStringEnumMemberName("wideColumnDb")] WideColumnDb,
    [JsonStringEnumMemberName("cache")] Cache,
    [JsonStringEnumMemberName("queue")] Queue,
    [JsonStringEnumMemberName("pubSub")] PubSub,
    [JsonStringEnumMemberName("eventStream")] EventStream,
    [JsonStringEnumMemberName("objectStorage")] ObjectStorage,
    [JsonStringEnumMemberName("searchEngine")] SearchEngine,
    [JsonStringEnumMemberName("analytics")] Analytics,
    [JsonStringEnumMemberName("externalApi")] ExternalApi
}
