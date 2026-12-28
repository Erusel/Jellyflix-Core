using System;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;

namespace Jellyflix.Core.Injection;

/// <summary>Place <see cref="InjectionMiddleware"/> tout au début du pipeline HTTP de Jellyfin.</summary>
public sealed class InjectionStartupFilter : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        return app =>
        {
            app.UseMiddleware<InjectionMiddleware>();
            next(app);
        };
    }
}
