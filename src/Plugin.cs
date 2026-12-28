using System;
using System.Collections.Generic;
using Jellyflix.Core.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyflix.Core;

/// <summary>
/// Jellyflix Core : injecte les scripts Jellyflix dans le client web et fournit
/// les outils partagés (panneau ⚙, réglages, bandes-annonces, menu de gestion).
/// </summary>
public sealed class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
    }

    public override string Name => "Jellyflix Core";

    public override Guid Id => Guid.Parse("dcad1323-649b-4b52-bdc1-303179689b9e");

    public override string Description =>
        "Base de Jellyflix : charge les modules Jellyflix dans le client web et ajoute le panneau de réglages.";

    /// <summary>Ordre de chargement dans le bundle (Core passe en premier).</summary>
    public int JellyflixOrder => 0;

    public IEnumerable<PluginPageInfo> GetPages()
    {
        yield return new PluginPageInfo
        {
            Name = "Jellyflix",
            EmbeddedResourcePath = "Jellyflix.Core.config.html"
        };
    }
}
