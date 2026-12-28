using MediaBrowser.Model.Plugins;

namespace Jellyflix.Core.Configuration;

/// <summary>
/// Aucune option côté serveur : chaque utilisateur règle Jellyflix dans la page Réglages du site.
/// (Jellyfin a besoin d'une classe de configuration pour initialiser le plugin.)
/// </summary>
public sealed class PluginConfiguration : BasePluginConfiguration
{
}
