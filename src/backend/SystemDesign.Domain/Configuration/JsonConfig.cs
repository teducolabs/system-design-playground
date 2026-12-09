using System.Text.Json;
using System.Text.Json.Serialization;

namespace SystemDesign.Domain.Configuration;

/// <summary>
/// Project-wide JSON serialization options - uses camelCase
/// </summary>
public static class JsonConfig
{
    /// <summary>
    /// Default options with camelCase naming policy
    /// </summary>
    public static JsonSerializerOptions DefaultOptions => new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        WriteIndented = true,
        Converters =
        {
            new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)
        }
    };
    
    /// <summary>
    /// Compact options - no indentation
    /// </summary>
    public static JsonSerializerOptions CompactOptions => new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        WriteIndented = false,
        Converters =
        {
            new JsonStringEnumConverter(JsonNamingPolicy.CamelCase)
        }
    };
}
