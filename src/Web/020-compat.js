/* ============================================================
   JELLYFLIX COMPAT - détection du mode d'affichage de Jellyfin 12.x
   Ajoute la classe  html.nf-modern  quand Jellyfin utilise le mode « Modern »
   (barre React / MUI, par défaut depuis la 12.0), sinon  html.nf-legacy.
   Toutes les pages de l'utilisateur comptent (accueil, bibliothèques, recherche, réglages,
   profil…) ; pas le tableau de bord, le lecteur ni les pages de connexion.
   Les autres scripts s'en servent pour s'adapter. Aucun message n'est affiché.
   Chargé en premier par Jellyflix Core (avant tous les modules).
   ============================================================ */
(function () {
  "use strict";

  var html = document.documentElement;
  var pending = false;

  // Pages qui n'ont pas la barre de l'utilisateur : connexion, assistant, lecteur, administration
  function userRoute() {
    var h = location.hash;
    if (/^#!?\/(video|login|selectserver|addserver|forgotpassword|wizard|start|dashboard|configurationpage)/.test(h)) return false;
    return !document.body.classList.contains("dashboardDocument");
  }

  function detect() {
    pending = false;
    var legacy = document.querySelector(".skinHeader");
    var legacyVisible = !!legacy && legacy.getClientRects().length > 0 && getComputedStyle(legacy).visibility !== "hidden";
    var bar = document.querySelector(".MuiAppBar-root");
    // Modern = barre MUI présente ET ancien en-tête caché (les pages d'administration ne comptent pas)
    var modern = !!bar && !legacyVisible && userRoute();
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
