using System.Text.Json;
using FluentAssertions;
using SystemDesign.Domain.Configuration;
using SystemDesign.Domain.Enums;
using SystemDesign.Domain.Models;

namespace SystemDesign.Tests.Catalog;

/// <summary>
/// Đảm bảo enum ComponentKind ở backend luôn khớp với catalog dùng chung ở src/shared/catalog
/// </summary>
public class ComponentCatalogTests
{
    private static string FindCatalogFile(string fileName)
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null)
        {
            var candidate = Path.Combine(directory.FullName, "src", "shared", "catalog", fileName);
            if (File.Exists(candidate))
            {
                return candidate;
            }
            directory = directory.Parent;
        }

        throw new FileNotFoundException($"Không tìm thấy src/shared/catalog/{fileName} khi đi ngược từ {AppContext.BaseDirectory}");
    }

    private static string ToJsonName(ComponentKind kind) =>
        JsonSerializer.Serialize(kind).Trim('"');

    [Fact]
    public void ComponentKindEnum_ShouldMatchSharedCatalog()
    {
        using var document = JsonDocument.Parse(File.ReadAllText(FindCatalogFile("component-kinds.json")));
        var catalogKinds = document.RootElement.GetProperty("kinds")
            .EnumerateArray()
            .Select(k => k.GetProperty("id").GetString())
            .ToList();

        var enumKinds = Enum.GetValues<ComponentKind>().Select(ToJsonName).ToList();

        enumKinds.Should().BeEquivalentTo(catalogKinds);
    }

    [Fact]
    public void EveryCatalogComponent_ShouldUseKnownKind()
    {
        using var document = JsonDocument.Parse(File.ReadAllText(FindCatalogFile("components.json")));
        var knownKinds = Enum.GetValues<ComponentKind>().Select(ToJsonName).ToHashSet();

        var unknown = document.RootElement.GetProperty("components")
            .EnumerateArray()
            .Select(c => c.GetProperty("kind").GetString())
            .Where(kind => kind is null || !knownKinds.Contains(kind))
            .ToList();

        unknown.Should().BeEmpty();
    }

    [Fact]
    public void NodeMetadata_ShouldRoundTripKindAndParams()
    {
        const string json = """
            {
              "label": "Primary DB",
              "category": "Storage",
              "specs": { "latencyBase": 5, "maxThroughput": 1000, "reliability": 0.99 },
              "kind": "relationalDb",
              "componentId": "aws-rds",
              "params": { "vcpu": 4, "queryMs": 5.5, "maxConnections": 200 }
            }
            """;

        var metadata = JsonSerializer.Deserialize<NodeMetadata>(json, JsonConfig.CompactOptions);

        metadata.Should().NotBeNull();
        metadata!.Kind.Should().Be(ComponentKind.RelationalDb);
        metadata.ComponentId.Should().Be("aws-rds");
        metadata.Params.Should().ContainKey("queryMs").WhoseValue.Should().Be(5.5);

        var roundTrip = JsonSerializer.Serialize(metadata, JsonConfig.CompactOptions);
        roundTrip.Should().Contain("\"kind\":\"relationalDb\"");
    }

    [Fact]
    public void NodeMetadata_WithoutKind_ShouldStillDeserialize()
    {
        const string legacyJson = """
            { "label": "Old node", "category": "Compute", "specs": { "latencyBase": 10, "maxThroughput": 1000, "reliability": 0.99 } }
            """;

        var metadata = JsonSerializer.Deserialize<NodeMetadata>(legacyJson, JsonConfig.CompactOptions);

        metadata.Should().NotBeNull();
        metadata!.Kind.Should().BeNull();
        metadata.Params.Should().BeNull();
    }
}
