using System.Text.Json.Serialization;

namespace SystemDesign.Domain.Enums;

/// <summary>
/// Kiểu hành vi của một thành phần trên sơ đồ.
/// Engine mô phỏng chỉ dựa vào Kind; tên sản phẩm (EC2, Redis, ...) chỉ là nhãn trong catalog.
/// Danh sách này PHẢI khớp với src/shared/catalog/component-kinds.json
/// (được kiểm tra bởi ComponentCatalogTests).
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
