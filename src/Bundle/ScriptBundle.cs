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
/// « Jellyflix.web.*.js ». Tous les fichiers de tous les modules sont triés ensemble
/// par le numéro qui commence leur nom (010-base.js, 350-player.js, 900-motion.js…).
/// Un plugin peut déclarer, dans sa propriété publique « JellyflixReplaces », les
/// anciens modules qu'il remplace : leurs scripts sont alors ignorés.
/// Le bundle est calculé une fois par démarrage (installer ou retirer un plugin
/// demande de toute façon un redémarrage).
/// </summary>
public sealed class ScriptBundle
{
    private const string ResourcePrefix = "Jellyflix.web.";
    private const int DefaultNumber = 500;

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

    /// <summary>Modules détectés : d'abord ceux qui sont chargés, puis ceux qui sont remplacés.</summary>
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
        var found = new List<Module>();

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

            string[] files = resources.Select(r => r.Substring(ResourcePrefix.Length)).ToArray();
            var info = new ModuleInfo
            {
                Key = key,
                Name = plugin.Name,
                Version = plugin.Version.ToString(),
                Order = files.Min(NumberOf),
                Files = files
            };
            found.Add(new Module(info, assembly, resources, ReplacesOf(instance)));
        }

        // Modules remplacés par un autre (par exemple les anciens Intro, Navigation… réunis dans Interface)
        var replacedBy = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (Module module in found)
        {
            foreach (string old in module.Replaces.Where(r => r != module.Info.Key))
            {
                replacedBy[old] = module.Info.Name;
            }
        }

        var active = new List<Module>();
        var replaced = new List<ModuleInfo>();
        foreach (Module module in found)
        {
            if (replacedBy.TryGetValue(module.Info.Key, out string? by))
            {
                module.Info.ReplacedBy = by;
                replaced.Add(module.Info);
                _logger.LogWarning(
                    "Jellyflix : {Old} est remplacé par {New}, ses scripts ne sont pas chargés. Désinstallez {Old}.",
                    module.Info.Name,
                    by,
                    module.Info.Name);
            }
            else
            {
                active.Add(module);
            }
        }

        static int CompareModules(ModuleInfo a, ModuleInfo b)
        {
            int c = a.Order.CompareTo(b.Order);
            return c != 0 ? c : string.CompareOrdinal(a.Key, b.Key);
        }

        var activeInfos = active.Select(m => m.Info).ToList();
        activeInfos.Sort(CompareModules);
        replaced.Sort(CompareModules);

        // Tous les fichiers de tous les modules, triés par leur numéro
        var scripts = active
            .SelectMany(m => m.Resources.Select(r => (Module: m, Resource: r, File: r.Substring(ResourcePrefix.Length))))
            .OrderBy(s => NumberOf(s.File))
            .ThenBy(s => s.Module.Info.Key, StringComparer.Ordinal)
            .ThenBy(s => s.File, StringComparer.Ordinal)
            .ToList();

        var sb = new StringBuilder();
        sb.Append("/* Jellyflix - scripts assemblés par Jellyflix Core. Ne pas modifier : ce fichier est généré. */\n");
        sb.Append("window.Jellyflix = window.Jellyflix || {};\n");
        sb.Append("window.Jellyflix.modules = ").Append(JsonSerializer.Serialize(activeInfos)).Append(";\n");

        foreach (var (module, resource, file) in scripts)
        {
            string code = ReadResource(module.Assembly, resource);
            string label = module.Info.Key + "/" + file;
            sb.Append("\n/* ==== ").Append(label).Append(" (").Append(module.Info.Name).Append(' ').Append(module.Info.Version).Append(") ==== */\n");
            sb.Append("try {\n").Append(code).Append("\n} catch (e) { console.error(\"[Jellyflix] ")
                .Append(label).Append("\", e); }\n");
        }

        string script = sb.ToString();
        string hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(script)))
            .Substring(0, 16)
            .ToLowerInvariant();

        _logger.LogInformation(
            "Jellyflix : {Count} module(s) chargé(s) : {Modules}",
            activeInfos.Count,
            string.Join(", ", activeInfos.Select(m => m.Name + " " + m.Version)));

        return new Built(script, hash, activeInfos.Concat(replaced).ToList());
    }

    /// <summary>Numéro au début du nom de fichier (« 350-player.js » → 350), 500 s'il n'y en a pas.</summary>
    private static int NumberOf(string file)
    {
        int n = 0;
        while (n < file.Length && char.IsAsciiDigit(file[n]))
        {
            n++;
        }

        return n > 0 && int.TryParse(file.AsSpan(0, n), out int number) ? number : DefaultNumber;
    }

    private static string KeyOf(Assembly assembly)
    {
        string name = assembly.GetName().Name ?? "module";
        int dot = name.LastIndexOf('.');
        return (dot >= 0 ? name.Substring(dot + 1) : name).ToLowerInvariant();
    }

    private static string[] ReplacesOf(IPlugin instance)
    {
        PropertyInfo? property = instance.GetType().GetProperty("JellyflixReplaces", BindingFlags.Public | BindingFlags.Instance);
        return property?.GetValue(instance) is IEnumerable<string> keys
            ? keys.Select(k => k.ToLowerInvariant()).ToArray()
            : [];
    }

    private static string ReadResource(Assembly assembly, string name)
    {
        using Stream stream = assembly.GetManifestResourceStream(name)
            ?? throw new InvalidOperationException("Ressource introuvable : " + name);
        using var reader = new StreamReader(stream, Encoding.UTF8);
        return reader.ReadToEnd();
    }

    private sealed record Module(ModuleInfo Info, Assembly Assembly, List<string> Resources, string[] Replaces);

    private sealed record Built(string Script, string Hash, IReadOnlyList<ModuleInfo> Modules);
}
