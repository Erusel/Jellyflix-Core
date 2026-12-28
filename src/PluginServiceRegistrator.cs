using Jellyflix.Core.Bundle;
using Jellyflix.Core.Injection;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyflix.Core;

/// <summary>Enregistre le bundle de scripts et l'injection dans la page du client web.</summary>
public sealed class PluginServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddSingleton<ScriptBundle>();
        serviceCollection.AddTransient<IStartupFilter, InjectionStartupFilter>();
    }
}
