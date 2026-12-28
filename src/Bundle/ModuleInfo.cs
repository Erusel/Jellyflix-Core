using System.Text.Json.Serialization;

namespace Jellyflix.Core.Bundle;

/// <summary>Un plugin Jellyflix détecté (visible dans window.Jellyflix.modules et sur /Jellyflix/Modules).</summary>
public sealed class ModuleInfo
{
    /// <summary>Identifiant court : fin du nom de la DLL en minuscules (Jellyflix.Accueil → accueil).</summary>
    [JsonPropertyName("key")]
    public string Key { get; init; } = string.Empty;

    [JsonPropertyName("name")]
    public string Name { get; init; } = string.Empty;

    [JsonPropertyName("version")]
    public string Version { get; init; } = string.Empty;

    [JsonPropertyName("order")]
    public int Order { get; init; }

    [JsonPropertyName("files")]
    public string[] Files { get; init; } = [];
}
