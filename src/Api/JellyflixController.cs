using System;
using System.Collections.Generic;
using Jellyflix.Core.Bundle;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyflix.Core.Api;

/// <summary>Sert le bundle de scripts et la liste des modules.</summary>
[ApiController]
[Route("Jellyflix")]
public sealed class JellyflixController : ControllerBase
{
    private readonly ScriptBundle _bundle;

    public JellyflixController(ScriptBundle bundle)
    {
        _bundle = bundle;
    }

    /// <summary>Tous les scripts Jellyflix en un seul fichier (chargé aussi sur la page de connexion).</summary>
    /// <param name="v">Empreinte du bundle : quand elle correspond, le navigateur peut garder le fichier en cache.</param>
    [HttpGet("client.js")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public IActionResult GetClientScript([FromQuery] string? v)
    {
        Response.Headers.CacheControl = string.Equals(v, _bundle.Hash, StringComparison.Ordinal)
            ? "public, max-age=31536000, immutable"
            : "no-cache";
        return Content(_bundle.Script, "application/javascript; charset=utf-8");
    }

    /// <summary>Modules Jellyflix détectés, dans l'ordre de chargement.</summary>
    [HttpGet("Modules")]
    [Authorize(Policy = Policies.RequiresElevation)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult<IReadOnlyList<ModuleInfo>> GetModules()
    {
        return Ok(_bundle.Modules);
    }
}
