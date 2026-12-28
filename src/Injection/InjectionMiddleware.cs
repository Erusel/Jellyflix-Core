using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using Jellyflix.Core.Bundle;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Net.Http.Headers;

namespace Jellyflix.Core.Injection;

/// <summary>
/// Ajoute la balise &lt;script&gt; de Jellyflix dans index.html du client web.
/// Seule la page index.html est touchée : tout le reste passe sans modification.
/// Compatible avec File Transformation / JS Injector, quel que soit l'ordre des deux.
/// </summary>
public sealed class InjectionMiddleware
{
    private static readonly UTF8Encoding Utf8 = new(false);

    private readonly RequestDelegate _next;
    private readonly ScriptBundle _bundle;
    private readonly ILogger<InjectionMiddleware> _logger;

    public InjectionMiddleware(RequestDelegate next, ScriptBundle bundle, ILogger<InjectionMiddleware> logger)
    {
        _next = next;
        _bundle = bundle;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (!IsIndexRequest(context.Request))
        {
            await _next(context).ConfigureAwait(false);
            return;
        }

        // On veut la page en clair et complète (pas de 304, pas de gzip) pour pouvoir la modifier.
        context.Request.Headers.Remove(HeaderNames.AcceptEncoding);
        context.Request.Headers.Remove(HeaderNames.IfNoneMatch);
        context.Request.Headers.Remove(HeaderNames.IfModifiedSince);

        Stream original = context.Response.Body;
        using var buffer = new MemoryStream();
        context.Response.Body = buffer;
        try
        {
            await _next(context).ConfigureAwait(false);
        }
        finally
        {
            context.Response.Body = original;
        }

        buffer.Position = 0;
        if (context.Response.StatusCode == StatusCodes.Status200OK
            && (context.Response.ContentType ?? string.Empty).Contains("text/html", StringComparison.OrdinalIgnoreCase)
            && context.Response.Headers.ContentEncoding.Count == 0)
        {
            try
            {
                string html;
                using (var reader = new StreamReader(buffer, Utf8, true, 4096, leaveOpen: true))
                {
                    html = await reader.ReadToEndAsync().ConfigureAwait(false);
                }

                byte[] bytes = Utf8.GetBytes(_bundle.Inject(html));
                context.Response.ContentLength = bytes.Length;
                context.Response.Headers.CacheControl = "no-cache";
                context.Response.Headers.Remove(HeaderNames.ETag);
                context.Response.Headers.Remove(HeaderNames.LastModified);
                await original.WriteAsync(bytes).ConfigureAwait(false);
                return;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Jellyflix : impossible d'injecter le script dans index.html");
                buffer.Position = 0;
            }
        }

        await buffer.CopyToAsync(original).ConfigureAwait(false);
    }

    private static bool IsIndexRequest(HttpRequest request)
    {
        if (!HttpMethods.IsGet(request.Method))
        {
            return false;
        }

        string path = request.Path.Value ?? string.Empty;
        return path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase);
    }
}
