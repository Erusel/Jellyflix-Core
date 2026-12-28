using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using Microsoft.Extensions.Logging;

namespace Jellyflix.Core.Bundle;

/// <summary>
/// Assemble en un seul fichier les scripts de tous les plugins Jellyflix installés.
/// Un plugin Jellyflix est un plugin actif dont la DLL contient des ressources
/// « Jellyflix.web.*.js ». Son ordre de chargement est lu dans sa propriété publique
/// « JellyflixOrder » (500 si absente). Le bundle est calculé une fois par démarrage
/// (installer ou retirer un plugin demande de toute façon un redémarrage).
/// </summary>
public sealed class ScriptBundle
{
    private const string ResourcePrefix = "Jellyflix.web.";
    private const int DefaultOrder = 500;

    private readonly IPluginManager _pluginManager;
    private readonly ILogger<ScriptBundle> _logger;
    private readonly Lazy<Built> _built;

    public ScriptBundle(IPluginManager pluginManager, ILogger<ScriptBundle> logger)
    {
        _pluginManager = pluginManager;
        _logger = logger;
        _built = new Lazy<Built>(Build, LazyThreadSafetyMode.ExecutionAndPublication);
    }

    /// <summary>Le JavaScript complet servi sur /Jellyflix/client.js.</summary>
    public string Script => _built.Value.Script;

    /// <summary>Empreinte du bundle, utilisée pour invalider le cache du navigateur.</summary>
    public string Hash => _built.Value.Hash;

    /// <summary>Modules détectés, dans l'ordre de chargement.</summary>
    public IReadOnlyList<ModuleInfo> Modules => _built.Value.Modules;

    /// <summary>Ajoute la balise script avant &lt;/body&gt; (une seule fois).</summary>
    public string Inject(string html)
    {
        if (html.Contains("data-jellyflix", StringComparison.Ordinal))
        {
            return html;
        }

        string tag = "<script defer data-jellyflix src=\"../Jellyflix/client.js?v=" + Hash + "\"></script>";
        int i = html.LastIndexOf("</body>", StringComparison.OrdinalIgnoreCase);
        return i < 0 ? html + tag : html.Insert(i, tag);
    }

    private Built Build()
    {
        var found = new List<(ModuleInfo Info, Assembly Assembly, List<string> Resources)>();

        foreach (LocalPlugin plugin in _pluginManager.Plugins)
        {
            IPlugin? instance = plugin.Instance;
            if (instance is null || plugin.Manifest.Status != PluginStatus.Active)
            {
                continue;
            }

            Assembly assembly = instance.GetType().Assembly;
            List<string> resources = assembly.GetManifestResourceNames()
                .Where(n => n.StartsWith(ResourcePrefix, StringComparison.Ordinal)
                    && n.EndsWith(".js", StringComparison.OrdinalIgnoreCase))
                .OrderBy(n => n, StringComparer.Ordinal)
                .ToList();
            if (resources.Count == 0)
            {
                continue;
            }

            string key = KeyOf(assembly);
            if (found.Any(f => f.Info.Key == key))
            {
                continue;
            }

            var info = new ModuleInfo
            {
                Key = key,
                Name = plugin.Name,
                Version = plugin.Version.ToString(),
                Order = OrderOf(instance),
                Files = resources.Select(r => r.Substring(ResourcePrefix.Length)).ToArray()
            };
            found.Add((info, assembly, resources));
        }

        found.Sort((a, b) =>
        {
            int c = a.Info.Order.CompareTo(b.Info.Order);
            return c != 0 ? c : string.CompareOrdinal(a.Info.Key, b.Info.Key);
        });

        var modules = found.Select(f => f.Info).ToList();
        var sb = new StringBuilder();
        sb.Append("/* Jellyflix - scripts assemblés par Jellyflix Core. Ne pas modifier : ce fichier est généré. */\n");
        sb.Append("window.Jellyflix = window.Jellyflix || {};\n");
        sb.Append("window.Jellyflix.modules = ").Append(JsonSerializer.Serialize(modules)).Append(";\n");

        foreach (var (info, assembly, resources) in found)
        {
            foreach (string resource in resources)
            {
                string file = resource.Substring(ResourcePrefix.Length);
                string code = ReadResource(assembly, resource);
                string label = info.Key + "/" + file;
                sb.Append("\n/* ==== ").Append(label).Append(" (").Append(info.Name).Append(' ').Append(info.Version).Append(") ==== */\n");
                sb.Append("try {\n").Append(code).Append("\n} catch (e) { console.error(\"[Jellyflix] ")
                    .Append(label).Append("\", e); }\n");
            }
        }

        string script = sb.ToString();
        string hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(script)))
            .Substring(0, 16)
            .ToLowerInvariant();

        _logger.LogInformation(
            "Jellyflix : {Count} module(s) chargé(s) : {Modules}",
            modules.Count,
            string.Join(", ", modules.Select(m => m.Name + " " + m.Version)));

        return new Built(script, hash, modules);
    }

    private static string KeyOf(Assembly assembly)
    {
        string name = assembly.GetName().Name ?? "module";
        int dot = name.LastIndexOf('.');
        return (dot >= 0 ? name.Substring(dot + 1) : name).ToLowerInvariant();
    }

    private static int OrderOf(IPlugin instance)
    {
        PropertyInfo? property = instance.GetType().GetProperty("JellyflixOrder", BindingFlags.Public | BindingFlags.Instance);
        return property?.GetValue(instance) is int order ? order : DefaultOrder;
    }

    private static string ReadResource(Assembly assembly, string name)
    {
        using Stream stream = assembly.GetManifestResourceStream(name)
            ?? throw new InvalidOperationException("Ressource introuvable : " + name);
        using var reader = new StreamReader(stream, Encoding.UTF8);
        return reader.ReadToEnd();
    }

    private sealed record Built(string Script, string Hash, IReadOnlyList<ModuleInfo> Modules);
}
