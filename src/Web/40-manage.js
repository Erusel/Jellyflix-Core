/* ============================================================
   JELLYFLIX MANAGE - clic droit = menu de gestion NATIF de Jellyfin
   - clic droit (ou appui long sur mobile) sur une carte Jellyflix, l'aperçu au survol,
     la fiche en fenêtre, un épisode ou un titre similaire
   - ouvre le vrai menu de Jellyfin : modifier les métadonnées / images, identifier,
     actualiser, ajouter à une collection / playlist, supprimer, marquer comme vu…
     (les options affichées dépendent des permissions de l'utilisateur, comme d'origine)
   - bouton « ••• » dans l'aperçu et dans la fiche (pratique au doigt)
   - si le menu natif est introuvable : ouvre la page de l'élément et son menu « ••• »
   Jellyfin 10.11 à 12.3.
   ============================================================ */
(function () {
  "use strict";

  function api() { return window.ApiClient; }

  var css = `
  /* les menus / éditeurs natifs passent au-dessus de la fiche et de l'aperçu Jellyflix */
  .dialogBackdrop { z-index: 100005 !important; }
  .dialogContainer { z-index: 100010 !important; }
  #nf-ctx { position: fixed; left: 0; top: 0; width: 2px; height: 2px; opacity: 0; pointer-events: none; overflow: visible; }
  #nf-ctx > .card { width: 2px; height: 2px; margin: 0; padding: 0; }
  `;
  var st = document.createElement("style");
  st.id = "nf-manage-style";
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- Conteneur natif caché : Jellyfin y branche lui-même son menu contextuel ---------- */
  var host = null;
  function ensureHost() {
    if (host && host.isConnected) return host;
    var w = document.createElement("div");
    w.innerHTML = '<div id="nf-ctx" is="emby-itemscontainer" class="itemsContainer" data-multiselect="false" aria-hidden="true"></div>';
    host = w.firstChild;
    document.body.appendChild(host);
    return host;
  }
  setTimeout(ensureHost, 1500);   // créé à l'avance pour que Jellyfin ait le temps de l'activer

  function openNative(id, type, x, y) {
    var a = api();
    if (!a || !a.serverId) return false;
    var h = ensureHost();
    h.style.left = Math.round(x) + "px";
    h.style.top = Math.round(y) + "px";
    var folder = /^(Series|Season|BoxSet|Folder|CollectionFolder|MusicAlbum|Playlist)$/.test(type || "");
    h.innerHTML = '<div class="card" data-id="' + id + '" data-serverid="' + a.serverId() + '" data-type="' + (type || "") +
      '" data-isfolder="' + folder + '" data-action="none"></div>';
    var c = h.firstChild;
    var ev;
    try { ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2, view: window }); }
    catch (e) { return false; }
    ev._nfSynthetic = true;
    return !c.dispatchEvent(ev);   // Jellyfin annule l'événement quand il ouvre son menu
  }

  /* ---------- Repli : page de l'élément + clic sur son bouton « ••• » ---------- */
  function openViaDetails(id) {
    try { sessionStorage.setItem("nf_more", id + "|" + Date.now()); } catch (e) {}
    if (window.nfCloseModal) window.nfCloseModal(true);
    var a = api();
    window.location.hash = "#/details?id=" + id + "&serverId=" + a.serverId();
  }
  setInterval(function () {
    var v;
    try { v = sessionStorage.getItem("nf_more"); } catch (e) { return; }
    if (!v) return;
    var p = v.split("|");
    if (Date.now() - parseInt(p[1], 10) > 12000) { try { sessionStorage.removeItem("nf_more"); } catch (e) {} return; }
    if (location.hash.indexOf("#/details") !== 0 || location.hash.indexOf(p[0]) < 0) return;
    var btn = document.querySelector("#itemDetailPage:not(.hide) .btnMoreCommands:not(.hide)");
    if (btn && btn.getClientRects().length) {
      try { sessionStorage.removeItem("nf_more"); } catch (e) {}
      btn.click();
    }
  }, 400);

  function show(id, type, x, y) {
    if (!id) return;
    if (window.nfClosePop) window.nfClosePop();
    if (!openNative(id, type, x, y)) openViaDetails(id);
  }

  // utilisé par les boutons « ••• » (aperçu, fiche)
  window.nfItemMenu = function (id, type, rect) {
    var r = rect || { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
    show(id, type, r.left + r.width / 2, r.top + r.height / 2);
  };

  /* ---------- Clic droit / appui long sur les éléments Jellyflix ---------- */
  var SEL = ".nf-pop[data-id], .nf-card[data-id], .nf-t10-item[data-id], #nfm .nfm-ep[data-id], #nfm .nfm-sc[data-id], #nfm .nfm-card[data-id], #nfs .nfs-row[data-id]";
  document.addEventListener("contextmenu", function (e) {
    if (e._nfSynthetic) return;
    var t = e.target;
    if (!t || !t.closest || t.closest("#nf-ctx, input, textarea, select, .dialogContainer")) return;
    var el = t.closest(SEL);
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    show(el.getAttribute("data-id"), el.getAttribute("data-type"), e.clientX, e.clientY);
  }, true);
})();
