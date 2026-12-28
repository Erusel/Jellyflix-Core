/* ============================================================
   JELLYFLIX COMPAT - détection du mode d'affichage de Jellyfin 12.x
   Ajoute la classe  html.nf-modern  quand Jellyfin utilise le mode « Modern »
   (barre React / MUI, par défaut depuis la 12.0), sinon  html.nf-legacy.
   Les autres scripts s'en servent pour s'adapter. Aucun message n'est affiché.
   Chargé en premier par Jellyflix Core (avant tous les modules).
   ============================================================ */
(function () {
  "use strict";

  var html = document.documentElement;
  var pending = false;

  function browseRoute() {
    var h = location.hash;
    return h === "" || h === "#/" || /^#\/(home|movies|tv|music|list|details|search|livetv)/.test(h);
  }

  function detect() {
    pending = false;
    var legacy = document.querySelector(".skinHeader");
    var legacyVisible = !!legacy && legacy.getClientRects().length > 0 && getComputedStyle(legacy).visibility !== "hidden";
    var bar = document.querySelector(".MuiAppBar-root");
    // Modern = barre MUI présente ET ancien en-tête caché (les pages d'administration ne comptent pas)
    var modern = !!bar && !legacyVisible && browseRoute();
    html.classList.toggle("nf-modern", modern);
    html.classList.toggle("nf-legacy", !!legacy && legacyVisible);
  }
  function schedule() { if (!pending) { pending = true; setTimeout(detect, 120); } }

  window.nfLayout = { modern: function () { return html.classList.contains("nf-modern"); } };

  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", function () { setTimeout(schedule, 200); });
  setTimeout(detect, 600);
  setTimeout(detect, 2000);
})();
