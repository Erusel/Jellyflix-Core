/* ============================================================
   JELLYFLIX CORE - page Réglages
   Remplace la page « Réglages » de Jellyfin (#/mypreferencesmenu) :
   - en tête : le profil (photo, nom, « Modifier le profil », « Se déconnecter ») ;
   - les réglages Jellyflix : couleur d'accent, taille des affiches, puis les options
     de chaque module installé (Jellyflix.settings), rangées par carte ;
   - les raccourcis (boutons des modules) et les touches du clavier.
   Toutes les pages de réglages (Profil, Affichage, Accueil, Lecture, Sous-titres,
   Contrôles, Connexion rapide) partagent un menu latéral ; sur petit écran, il devient
   la liste de la page Réglages, et chaque page a un lien « Réglages » pour revenir.
   Après un changement dans un formulaire, une barre « Sauvegarder » reste en bas de l'écran
   (elle clique le bouton de Jellyfin) : plus besoin de descendre tout en bas de la page.
   Les formulaires natifs de ces pages sont habillés par le thème Jellyflix.
   ============================================================ */
(function () {
  "use strict";

  var J = window.Jellyflix;
  function api() { return window.ApiClient; }
  function uid() { var a = api(); return (a && a.getCurrentUserId && a.getCurrentUserId()) || ""; }

  /* ---------- Pages de réglages ---------- */
  var PAGES = [
    { k: "menu", re: /^#!?\/mypreferencesmenu(\.html)?(\?|$)/, path: "mypreferencesmenu", label: "Jellyflix", icon: "" },
    { k: "profile", re: /^#!?\/userprofile(\.html)?(\?|$)/, path: "userprofile", label: "Profil", icon: "person", group: "Compte" },
    { k: "quickconnect", re: /^#!?\/quickconnect(\.html)?(\?|$)/, path: "quickconnect", label: "Connexion rapide", icon: "phonelink_lock", group: "Compte" },
    { k: "display", re: /^#!?\/mypreferencesdisplay(\.html)?(\?|$)/, path: "mypreferencesdisplay", label: "Affichage", icon: "tv", group: "Préférences" },
    { k: "home", re: /^#!?\/mypreferenceshome(\.html)?(\?|$)/, path: "mypreferenceshome", label: "Accueil", icon: "home", group: "Préférences" },
    { k: "playback", re: /^#!?\/mypreferencesplayback(\.html)?(\?|$)/, path: "mypreferencesplayback", label: "Lecture", icon: "play_circle_filled", group: "Préférences" },
    { k: "subtitles", re: /^#!?\/mypreferencessubtitles(\.html)?(\?|$)/, path: "mypreferencessubtitles", label: "Sous-titres", icon: "closed_caption", group: "Préférences" },
    { k: "controls", re: /^#!?\/mypreferencescontrols(\.html)?(\?|$)/, path: "mypreferencescontrols", label: "Contrôles", icon: "keyboard", group: "Préférences" }
  ];
  var ADMIN = [
    { k: "dashboard", href: "#/dashboard", label: "Tableau de bord", icon: "dashboard" },
    { k: "metadata", href: "#/metadata", label: "Métadonnées", icon: "mode_edit" }
  ];
  function current() {
    var h = location.hash;
    for (var i = 0; i < PAGES.length; i++) if (PAGES[i].re.test(h)) return PAGES[i];
    return null;
  }
  function href(p) { return "#/" + p.path + "?userId=" + uid(); }

  /* ---------- Styles ---------- */
  var css = `
  #nf-side, #nf-set, #nf-set-top, #nf-set-apply { --nfs-red: var(--nf-red, #e50914); --nfs-surface: var(--nf-surface, #181818);
    --nfs-border: #262626; --nfs-dim: var(--nf-text-dim, #b3b3b3); --nfs-muted: var(--nf-text-muted, #808080);
    font-family: var(--nf-font, Inter, "Helvetica Neue", Helvetica, Arial, sans-serif); color: #fff; box-sizing: border-box; }
  #nf-side *, #nf-set *, #nf-set-apply * { box-sizing: border-box; }

  /* --- Mise en page : menu latéral à gauche, contenu à droite --- */
  #nf-side { position: fixed; z-index: 5; top: calc(var(--nf-header-height, 68px) + 24px); left: var(--nf-gutter, 3.3%); bottom: 20px;
    width: 236px; display: none; flex-direction: column; overflow-y: auto; scrollbar-width: none; padding-bottom: .5rem; }
  #nf-side::-webkit-scrollbar { display: none; }
  body.nf-settings #nf-side { display: flex; }
  body.nf-video #nf-side { display: none !important; }
  body.nf-settings .userPreferencesPage:not(.hide) { padding-top: calc(var(--nf-header-height, 68px) + 24px) !important;
    padding-left: calc(var(--nf-gutter, 3.3%) + 236px + 3.5vw) !important; padding-right: var(--nf-gutter, 3.3%) !important; }
  body.nf-settings .userPreferencesPage:not(.hide) > .padded-left,
  body.nf-settings .userPreferencesPage:not(.hide) > div > .padded-left { padding-left: 0 !important; padding-right: 0 !important; padding-top: 0 !important; }
  body.nf-settings .userPreferencesPage:not(.hide) .readOnlyContent,
  body.nf-settings .userPreferencesPage:not(.hide) form,
  body.nf-settings .userPreferencesPage:not(.hide) > div > div { max-width: 860px !important; margin-left: 0 !important; margin-right: auto !important; }
  body.nf-settings #myPreferencesMenuPage .readOnlyContent { display: none !important; }

  .nf-side-user { display: flex; align-items: center; gap: .75rem; padding: 0 .6rem 1.1rem; margin-bottom: .6rem; border-bottom: 1px solid var(--nfs-border); }
  .nf-side-user b { display: block; font-size: 1rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nf-side-user small { display: block; color: var(--nfs-muted); font-size: .78rem; margin-top: .1rem; }
  .nf-av { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 6px;
    background: var(--nfs-red) center / cover no-repeat; color: #fff; font-weight: 800; font-size: 1.1rem; }
  .nf-side-h { margin: 1.1rem .6rem .35rem; color: var(--nfs-muted); font-size: .72rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  .nf-side-a { position: relative; display: flex; align-items: center; gap: .8rem; width: 100%; padding: .62rem .6rem; border: 0; border-radius: 6px;
    background: none; color: #d6d6d6 !important; font: inherit; font-size: .93rem; font-weight: 500; text-align: left; text-decoration: none !important;
    cursor: pointer; transition: background .15s, color .15s; }
  .nf-side-a:hover { background: rgba(255,255,255,.07); color: #fff !important; }
  .nf-side-a.on { background: rgba(255,255,255,.1); color: #fff !important; font-weight: 700; }
  .nf-side-a.on::before { content: ""; position: absolute; left: -.55rem; top: 22%; bottom: 22%; width: 3px; border-radius: 3px; background: var(--nfs-red); }
  .nf-side-a .material-icons { font-size: 1.3rem; color: var(--nfs-dim); }
  .nf-side-a.on .material-icons { color: #fff; }
  .nf-side-j { display: inline-flex; align-items: center; justify-content: center; width: 1.3rem; height: 1.3rem; border-radius: 4px;
    background: var(--nfs-red); color: #fff; font-family: var(--nf-font-display, "Bebas Neue", Impact, sans-serif); font-size: 1rem; line-height: 1; }
  .nf-side-out { margin-top: auto; color: var(--nfs-dim) !important; }
  .nf-side-sp { flex: 1 0 1.2rem; }

  /* --- Page Réglages --- */
  #nf-set { max-width: 860px; padding-bottom: 3rem; }
  .nf-set-head { display: flex; align-items: center; gap: 1.3rem; margin-bottom: 2.2rem; }
  .nf-set-head .nf-av { width: 84px; height: 84px; border-radius: 8px; font-size: 2.2rem; box-shadow: 0 10px 30px rgba(0,0,0,.5); }
  .nf-set-who { flex: 1; min-width: 0; }
  .nf-set-who h1 { margin: 0; font-size: 2rem; font-weight: 800; line-height: 1.15; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nf-set-who p { margin: .3rem 0 0; color: var(--nfs-dim); font-size: .92rem; }
  .nf-set-acts { display: flex; gap: .6rem; flex-wrap: wrap; }
  .nf-sbtn { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; padding: .55rem 1.05rem; border: 0; border-radius: 4px;
    background: #fff; color: #000 !important; font: inherit; font-size: .88rem; font-weight: 700; text-decoration: none !important; cursor: pointer;
    transition: background .15s, transform .1s; white-space: nowrap; }
  .nf-sbtn:hover { background: rgba(255,255,255,.78); }
  .nf-sbtn:active { transform: scale(.97); }
  .nf-sbtn.ghost { background: rgba(109,109,110,.45); color: #fff !important; }
  .nf-sbtn.ghost:hover { background: rgba(109,109,110,.7); }
  .nf-sbtn .material-icons { font-size: 1.15rem; }

  .nf-set-title { display: flex; align-items: baseline; gap: .8rem; flex-wrap: wrap; margin: 0 0 1rem; }
  .nf-set-title h2 { margin: 0; font-family: var(--nf-font-display, "Bebas Neue", Impact, sans-serif); font-size: 2.1rem; font-weight: 400;
    letter-spacing: 1.5px; color: var(--nfs-red); line-height: 1; }
  .nf-set-title span { color: var(--nfs-muted); font-size: .88rem; }

  .nf-scard { margin: 0 0 1.1rem; padding: 1.35rem 1.5rem; border: 1px solid var(--nfs-border); border-radius: 10px; background: var(--nfs-surface); }
  .nf-scard > h3 { margin: 0 0 .9rem; font-size: 1.05rem; font-weight: 700; }
  .nf-field { display: flex; align-items: center; justify-content: space-between; gap: 1.5rem; padding: .75rem 0; border-top: 1px solid var(--nfs-border); }
  .nf-scard > h3 + .nf-field, .nf-scard > h3 + .nf-tg { border-top: 0; padding-top: .2rem; }
  .nf-field-t b, .nf-tg-t b { display: block; font-size: .95rem; font-weight: 600; }
  .nf-field-t small, .nf-tg-t small { display: block; margin-top: .2rem; color: var(--nfs-muted); font-size: .82rem; line-height: 1.4; }

  .nf-swatches { display: flex; gap: .55rem; flex-wrap: wrap; align-items: center; justify-content: flex-end; }
  .nf-sw { position: relative; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; cursor: pointer; transition: transform .15s; }
  .nf-sw:hover { transform: scale(1.12); }
  .nf-sw.on { box-shadow: 0 0 0 2px var(--nfs-surface), 0 0 0 4px #fff; }
  .nf-sw-custom { overflow: hidden; background: conic-gradient(#e50914, #ff7a1a, #ffd60a, #1db954, #2e7cf6, #9b5cff, #ff3d8b, #e50914); }
  .nf-sw-custom input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; padding: 0; }
  .nf-seg { display: inline-flex; padding: 3px; border-radius: 6px; background: #262626; }
  .nf-seg button { padding: .45rem .95rem; border: 0; border-radius: 4px; background: none; color: var(--nfs-dim); font: inherit; font-size: .85rem;
    font-weight: 600; cursor: pointer; transition: background .15s, color .15s; }
  .nf-seg button:hover { color: #fff; }
  .nf-seg button.on { background: #fff; color: #000; }

  .nf-tg { display: flex; align-items: center; justify-content: space-between; gap: 1.5rem; padding: .8rem 0; border-top: 1px solid var(--nfs-border); cursor: pointer; }
  .nf-tg input { position: absolute; opacity: 0; width: 1px; height: 1px; pointer-events: none; }
  .nf-sw2 { flex: none; position: relative; width: 44px; height: 26px; border-radius: 999px; background: #4d4d4d; transition: background .2s; }
  .nf-sw2::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff;
    box-shadow: 0 1px 4px rgba(0,0,0,.4); transition: transform .2s; }
  .nf-tg input:checked + .nf-sw2 { background: var(--nfs-red); }
  .nf-tg input:checked + .nf-sw2::after { transform: translateX(18px); }
  .nf-tg input:focus-visible + .nf-sw2 { outline: 2px solid #fff; outline-offset: 2px; }
  .nf-tg-later { display: inline-block; margin-left: .45rem; padding: .05rem .4rem; border-radius: 3px; background: rgba(255,255,255,.1);
    color: var(--nfs-dim); font-size: .68rem; font-weight: 600; vertical-align: middle; }

  .nf-acts { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: .6rem; }
  .nf-act { display: flex; align-items: center; gap: .6rem; padding: .85rem 1rem; border: 1px solid var(--nfs-border); border-radius: 8px;
    background: #222; color: #fff; font: inherit; font-size: .9rem; font-weight: 600; text-align: left; cursor: pointer; transition: background .15s, border-color .15s; }
  .nf-act:hover { background: #2c2c2c; border-color: #3a3a3a; }
  .nf-keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: .55rem 1.2rem; color: #d6d6d6; font-size: .9rem; }
  .nf-keys kbd { display: inline-block; min-width: 1.9em; margin-right: .6rem; padding: .12rem .45rem; border: 1px solid #444; border-bottom-width: 2px;
    border-radius: 4px; background: #2a2a2a; color: #fff; font-family: inherit; font-size: .82rem; font-weight: 700; text-align: center; }
  .nf-set-foot { margin-top: 1.6rem; color: var(--nfs-muted); font-size: .8rem; line-height: 1.6; }

  /* --- Barre « appliquer » (options qui demandent un rechargement) --- */
  #nf-set-apply { position: fixed; left: 50%; bottom: calc(20px + env(safe-area-inset-bottom, 0px)); z-index: 9999; display: flex; align-items: center;
    gap: 1rem; max-width: calc(100vw - 24px); padding: .7rem .8rem .7rem 1.2rem; border: 1px solid #333; border-radius: 10px;
    background: rgba(24,24,24,.97); box-shadow: 0 16px 50px rgba(0,0,0,.7); font-size: .9rem; transform: translate(-50%, 140%);
    transition: transform .3s cubic-bezier(.2,.8,.2,1); }
  #nf-set-apply.in { transform: translate(-50%, 0); }

  /* --- Petits écrans : la liste remplace le menu latéral --- */
  #nf-set-top { margin: 0 0 1.4rem; }
  #nf-set-top h1 { margin: 0; color: #fff; font-family: var(--nf-font, Inter, sans-serif); font-size: 2rem; font-weight: 800; line-height: 1.15; }
  .nf-set-mnav { display: none; }
  #nf-set-back { display: none; }
  .userPreferencesPage .nf-show { display: inline-flex !important; }
  .userPreferencesPage .nf-dup { display: none !important; }
  #nf-savebar { box-sizing: border-box; position: fixed; z-index: 9999; left: calc(var(--nf-gutter, 3.3%) + 236px + 3.5vw); bottom: calc(18px + env(safe-area-inset-bottom, 0px));
    display: flex; align-items: center; justify-content: space-between; gap: 1rem; width: min(860px, calc(100vw - var(--nf-gutter, 3.3%) * 2 - 236px - 3.5vw));
    padding: .65rem .7rem .65rem 1.2rem; border: 1px solid #333; border-radius: 10px; background: rgba(24,24,24,.97); color: #fff;
    font-family: var(--nf-font, Inter, sans-serif); font-size: .92rem; font-weight: 600; box-shadow: 0 16px 50px rgba(0,0,0,.75);
    transform: translateY(160%); transition: transform .3s cubic-bezier(.2,.8,.2,1); }
  #nf-savebar.in { transform: none; }
  #nf-savebar::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--nf-red, #e50914); margin-right: -.4rem; }
  #nf-savebar span { flex: 1; }
  body:not(.nf-settings) #nf-savebar { display: none; }
  @media (max-width: 999px) {
    #nf-savebar { left: 3%; width: 94%; }
    body.nf-settings #nf-side { display: none; }
    body.nf-settings .userPreferencesPage:not(.hide) { padding-left: 4% !important; padding-right: 4% !important;
      padding-top: calc(var(--nf-header-height, 56px) + env(safe-area-inset-top, 0px) + 12px) !important; }
    .nf-set-mnav { display: block; margin-bottom: 2rem; }
    .nf-set-mnav .nf-side-h { margin-left: .2rem; }
    .nf-set-mnav .nf-side-a { padding: .8rem .7rem; background: var(--nfs-surface); border-radius: 0; border-bottom: 1px solid var(--nfs-border); }
    .nf-set-mnav .nf-grp { overflow: hidden; border: 1px solid var(--nfs-border); border-radius: 10px; }
    .nf-set-mnav .nf-grp .nf-side-a:last-child { border-bottom: 0; }
    .nf-set-mnav .nf-side-a::after { content: "chevron_right"; font-family: "Material Icons"; margin-left: auto; color: var(--nfs-muted); font-size: 1.3rem;
      -webkit-font-feature-settings: "liga"; font-feature-settings: "liga"; }
    .nf-set-mnav .nf-side-a.on::before { display: none; }
    #nf-set-top h1 { font-size: 1.6rem; }
    #nf-set-back { display: inline-flex; align-items: center; gap: .2rem; margin: 0 0 .6rem -.3rem; padding: .3rem .4rem; color: var(--nfs-dim) !important;
      font-size: .95rem; font-weight: 600; text-decoration: none !important; }
    #nf-set-back .material-icons { font-size: 1.4rem; }
    .nf-set-head { gap: 1rem; flex-wrap: wrap; }
    .nf-set-head .nf-av { width: 64px; height: 64px; font-size: 1.7rem; }
    .nf-set-who h1 { font-size: 1.5rem; }
    .nf-set-acts { width: 100%; }
    .nf-set-acts .nf-sbtn { flex: 1; }
    .nf-scard { padding: 1.1rem 1.1rem; }
    .nf-field { flex-direction: column; align-items: flex-start; gap: .7rem; }
    .nf-swatches { justify-content: flex-start; }
  }
  @media (hover: none) and (pointer: coarse) { .nf-scard-keys { display: none; } }
  `;
  var st = document.createElement("style");
  st.id = "nf-settings-style";
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- Utilisateur (toujours relu sur le serveur : le cache de Jellyfin peut être périmé) ---------- */
  var user = null, userAt = 0, loading = false, qcEnabled = null;
  function loadUser(force) {
    var a = api(), id = uid();
    if (!a || !id || loading) return;
    if (!force && user && user.Id === id && Date.now() - userAt < 30000) return;
    loading = true;
    a.getJSON(a.getUrl("Users/" + id)).then(function (u) {
      user = u; userAt = Date.now();
      refresh();
    }).catch(function () {}).then(function () { loading = false; });
    if (qcEnabled === null) {
      qcEnabled = false;
      a.getJSON(a.getUrl("QuickConnect/Enabled")).then(function (v) { qcEnabled = v === true || v === "true"; refresh(); }).catch(function () {});
    }
  }
  function isAdmin() { return !!(user && user.Policy && user.Policy.IsAdministrator); }
  function avatarHtml(size) {
    var a = api(), name = (user && user.Name) || "";
    var style = "";
    if (user && user.PrimaryImageTag && a) {
      style = " style=\"background-image:url('" + a.getUrl("Users/" + user.Id + "/Images/Primary", { tag: user.PrimaryImageTag, maxHeight: size * 2 }) + "')\"";
    }
    return '<span class="nf-av"' + style + ">" + (style ? "" : J.esc((name.charAt(0) || "?").toUpperCase())) + "</span>";
  }
  function serverName() {
    var a = api();
    try { var s = a && a.serverInfo && a.serverInfo(); if (s && s.Name) return s.Name; } catch (e) {}
    return "";
  }

  function logout() {
    var a = api();
    if (window.Dashboard && window.Dashboard.logout) { window.Dashboard.logout(); return; }
    var native = document.querySelector(".btnLogout");
    if (native) { native.click(); return; }
    if (a && a.logout) a.logout().then(function () { location.hash = "#/login"; location.reload(); });
  }

  /* ---------- Menu (latéral sur grand écran, liste sur petit écran) ---------- */
  function navHtml(cur, mobile) {
    function link(p) {
      var icon = p.k === "menu" ? '<span class="nf-side-j">J</span>' : '<span class="material-icons" aria-hidden="true">' + p.icon + "</span>";
      return '<a class="nf-side-a' + (cur && cur.k === p.k ? " on" : "") + '" href="' + href(p) + '">' + icon + "<span>" + p.label + "</span></a>";
    }
    var groups = [["", PAGES.filter(function (p) { return !p.group && !mobile; })], ["Compte", PAGES.filter(function (p) { return p.group === "Compte" && (p.k !== "quickconnect" || qcEnabled); })],
      ["Préférences", PAGES.filter(function (p) { return p.group === "Préférences"; })]];
    var h = "";
    groups.forEach(function (g) {
      if (!g[1].length) return;
      if (g[0]) h += '<div class="nf-side-h">' + g[0] + "</div>";
      h += '<div class="nf-grp">' + g[1].map(link).join("") + "</div>";
    });
    if (isAdmin()) {
      h += '<div class="nf-side-h">Administration</div><div class="nf-grp">' + ADMIN.map(function (x) {
        return '<a class="nf-side-a" href="' + x.href + '"><span class="material-icons" aria-hidden="true">' + x.icon + "</span><span>" + x.label + "</span></a>";
      }).join("") + "</div>";
    }
    return h;
  }

  var side = null;
  function renderSide(cur) {
    if (!side) {
      side = document.createElement("aside");
      side.id = "nf-side";
      side.setAttribute("aria-label", "Réglages");
      side.addEventListener("click", function (e) { if (e.target.closest(".nf-side-out")) logout(); });
      document.body.appendChild(side);
    }
    var key = (cur && cur.k) + "|" + (user ? user.Id + user.Name + user.PrimaryImageTag + isAdmin() : "") + "|" + qcEnabled;
    if (side.getAttribute("data-key") === key) return;
    side.setAttribute("data-key", key);
    side.innerHTML = '<div class="nf-side-user">' + avatarHtml(40) + "<div style='min-width:0'><b>" + J.esc((user && user.Name) || "") + "</b><small>" +
      (isAdmin() ? "Administrateur" : "Profil") + "</small></div></div>" + navHtml(cur, false) +
      '<div class="nf-side-sp"></div><button type="button" class="nf-side-a nf-side-out"><span class="material-icons" aria-hidden="true">exit_to_app</span><span>Se déconnecter</span></button>';
  }

  /* ---------- Contenu de la page Réglages ---------- */
  var dirty = false;
  function groupsOf(toggles) {
    var map = {}, order = [];
    toggles.forEach(function (t) {
      var g = t.group || "Fonctions";
      if (!map[g]) { map[g] = []; order.push(g); }
      map[g].push(t);
    });
    return order.map(function (g) { return [g, map[g]]; });
  }

  function settingsHtml() {
    var L = J.settings.list(), A = J.appearance;
    var name = (user && user.Name) || "", srv = serverName();
    var h = '<div class="nf-set-head">' + avatarHtml(84) + '<div class="nf-set-who"><h1>' + J.esc(name) + "</h1><p>" +
      (isAdmin() ? "Administrateur" : "Profil") + (srv ? " · " + J.esc(srv) : "") + '</p></div><div class="nf-set-acts">' +
      '<a class="nf-sbtn" href="' + href(PAGES[1]) + '"><span class="material-icons" aria-hidden="true">edit</span>Modifier le profil</a>' +
      '<button type="button" class="nf-sbtn ghost" data-a="logout"><span class="material-icons" aria-hidden="true">exit_to_app</span>Se déconnecter</button></div></div>';

    h += '<nav class="nf-set-mnav" aria-label="Réglages">' + navHtml(null, true) + "</nav>";

    h += '<div class="nf-set-title"><h2>Jellyflix</h2><span>Réglages de cet appareil (ce navigateur)</span></div>';

    // Apparence
    var cur = A.accent(), known = A.accents.some(function (x) { return x[1] === cur; });
    h += '<section class="nf-scard"><h3>Apparence</h3><div class="nf-field"><div class="nf-field-t"><b>Couleur d\'accent</b><small>Logo, boutons, liens actifs et barres de progression</small></div><div class="nf-swatches">' +
      A.accents.map(function (x) {
        return '<button type="button" class="nf-sw' + (x[1] === cur ? " on" : "") + '" data-c="' + x[1] + '" title="' + x[0] + '" aria-label="' + x[0] + '" style="background:' + x[1] + '"></button>';
      }).join("") +
      '<label class="nf-sw nf-sw-custom' + (known ? "" : " on") + '" title="Autre couleur"><input type="color" value="' + J.esc(cur) + '" aria-label="Autre couleur"></label></div></div>' +
      '<div class="nf-field"><div class="nf-field-t"><b>Taille des affiches</b><small>Dans les listes et les bibliothèques</small></div><div class="nf-seg" role="group">' +
      A.densities.map(function (d) { return '<button type="button" data-d="' + d[0] + '" class="' + (A.density() === d[0] ? "on" : "") + '">' + d[1] + "</button>"; }).join("") +
      "</div></div></section>";

    // Options des modules, une carte par groupe
    groupsOf(L.toggles).forEach(function (g) {
      h += '<section class="nf-scard"><h3>' + J.esc(g[0]) + "</h3>" + g[1].map(function (t) {
        var on = J.flag(t.key, t.def === false ? "0" : "1") !== "0";
        return '<label class="nf-tg"><span class="nf-tg-t"><b>' + t.label + (t.reload === false ? "" : '<span class="nf-tg-later" title="S\'applique en quittant les réglages">au rechargement</span>') + "</b>" +
          (t.desc ? "<small>" + t.desc + "</small>" : "") + '</span><input type="checkbox" data-k="' + J.esc(t.key) + '"' + (on ? " checked" : "") + '><span class="nf-sw2" aria-hidden="true"></span></label>';
      }).join("") + "</section>";
    });

    if (L.buttons.length) {
      h += '<section class="nf-scard"><h3>Raccourcis</h3><div class="nf-acts">' + L.buttons.map(function (b) {
        return '<button type="button" class="nf-act" data-b="' + J.esc(b.id) + '">' + b.label + "</button>";
      }).join("") + "</div></section>";
    }
    if (L.shortcuts.length) {
      h += '<section class="nf-scard nf-scard-keys"><h3>Raccourcis clavier</h3><div class="nf-keys">' + L.shortcuts.map(function (s) {
        return "<div><kbd>" + J.esc(s.key) + "</kbd>" + s.label + "</div>";
      }).join("") + "</div></section>";
    }
    var mods = (J.modules || []).map(function (m) { return J.esc(m.name) + " " + J.esc(String(m.version || "").replace(/\.\d+$/, "")); });
    h += '<p class="nf-set-foot">Ces réglages sont enregistrés dans ce navigateur : chaque appareil garde les siens.' + (mods.length ? "<br>Modules installés : " + mods.join(" · ") : "") + "</p>";
    return h;
  }

  function wire(box) {
    var A = J.appearance, L = J.settings.list();
    box.querySelectorAll(".nf-sw[data-c]").forEach(function (b) {
      b.addEventListener("click", function () {
        A.setAccent(b.getAttribute("data-c"));
        box.querySelectorAll(".nf-sw").forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });
    var custom = box.querySelector(".nf-sw-custom input");
    if (custom) custom.addEventListener("input", function () {
      A.setAccent(custom.value);
      box.querySelectorAll(".nf-sw").forEach(function (x) { x.classList.toggle("on", x === custom.parentNode); });
    });
    box.querySelectorAll(".nf-seg button[data-d]").forEach(function (b) {
      b.addEventListener("click", function () {
        A.setDensity(b.getAttribute("data-d"));
        box.querySelectorAll(".nf-seg button[data-d]").forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });
    box.querySelectorAll(".nf-tg input").forEach(function (inp) {
      inp.addEventListener("change", function () {
        var k = inp.getAttribute("data-k");
        J.setFlag(k, inp.checked ? "1" : "0");
        var t = L.toggles.filter(function (x) { return x.key === k; })[0];
        if (!t || t.reload !== false) { dirty = true; showApply(true); }
      });
    });
    box.querySelectorAll(".nf-act[data-b]").forEach(function (el) {
      var b = L.buttons.filter(function (x) { return x.id === el.getAttribute("data-b"); })[0];
      if (b) el.addEventListener("click", function () { b.onClick(); });
    });
    var lo = box.querySelector("[data-a='logout']");
    if (lo) lo.addEventListener("click", logout);
  }

  function showApply(on) {
    var bar = document.getElementById("nf-set-apply");
    if (!on) { if (bar) bar.classList.remove("in"); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "nf-set-apply";
      bar.innerHTML = "<span>Certains changements s'appliqueront en quittant les réglages.</span><button type='button' class='nf-sbtn'>Appliquer maintenant</button>";
      bar.querySelector("button").addEventListener("click", function () { location.reload(); });
      document.body.appendChild(bar);
    }
    requestAnimationFrame(function () { bar.classList.add("in"); });
  }

  function visiblePage() {
    var list = document.querySelectorAll(".userPreferencesPage");
    for (var i = 0; i < list.length; i++) if (!list[i].classList.contains("hide") && list[i].getClientRects().length) return list[i];
    return null;
  }

  var renderedKey = "";
  function renderMenu(page) {
    var host = page.querySelector(".readOnlyContent");
    host = host ? host.parentNode : page;
    var box = page.querySelector("#nf-set");
    var key = (user ? user.Id + user.Name + user.PrimaryImageTag + isAdmin() : "") + "|" + qcEnabled + "|" + JSON.stringify(J.settings.list().toggles.map(function (t) { return t.key; })) +
      "|" + J.settings.list().buttons.length;
    if (box && box.parentNode === host && renderedKey === key && box.getAttribute("data-fresh") === "1") return;
    if (!box) { box = document.createElement("div"); box.id = "nf-set"; }
    if (box.parentNode !== host) host.insertBefore(box, host.firstChild);
    box.innerHTML = settingsHtml();
    box.setAttribute("data-fresh", "1");
    renderedKey = key;
    wire(box);
  }

  // Titre de la page (« Lecture », « Profil »…) et, sur petit écran, lien « Réglages » pour revenir
  function renderTop(page, cur) {
    var top = document.getElementById("nf-set-top");
    if (!cur || cur.k === "menu" || !page) { if (top) top.remove(); return; }
    var host = page.firstElementChild || page;
    if (top && top.parentNode === host && top.getAttribute("data-k") === cur.k) return;
    if (!top) { top = document.createElement("div"); top.id = "nf-set-top"; }
    top.setAttribute("data-k", cur.k);
    top.innerHTML = '<a id="nf-set-back" href="' + href(PAGES[0]) + '"><span class="material-icons" aria-hidden="true">chevron_left</span>Réglages</a><h1>' + cur.label + "</h1>";
    host.insertBefore(top, host.firstChild);
  }

  // Profil : « Changer la photo » toujours proposé, et la photo elle-même est cliquable
  function enhanceProfile(page) {
    var input = page.querySelector("#uploadImage"), img = page.querySelector("#image"), add = page.querySelector("#btnAddImage, .btnAddImage");
    if (!input || !img) return;
    if (!img.hasAttribute("data-nf")) {
      img.setAttribute("data-nf", "1");
      img.setAttribute("role", "button");
      img.setAttribute("tabindex", "0");
      img.title = "Changer la photo";
      img.addEventListener("click", function () { input.click(); });
      img.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    }
    if (add) {
      var has = !!(page.querySelector("#btnDeleteImage") && !page.querySelector("#btnDeleteImage").classList.contains("hide"));
      var label = has ? "Changer la photo" : "Ajouter une photo";
      if (add.textContent.trim() !== label) add.textContent = label;
      add.classList.add("nf-show");
    }
  }

  /* ---------- Barre « Sauvegarder » ----------
     Apparaît dès qu'un champ change, tant que le bouton de Jellyfin n'est pas à l'écran. */
  var formDirty = false, saveIO = null, saveBtn = null, saveVisible = false;
  function nativeSave(page) {
    return page.querySelector("form .btnSave, form > .MuiStack-root > .MuiButton-containedPrimary, form button[type='submit'].button-submit");
  }
  function savebar() {
    var bar = document.getElementById("nf-savebar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "nf-savebar";
      bar.innerHTML = "<span>Modifications non enregistrées</span><button type='button' class='nf-sbtn'>Sauvegarder</button>";
      bar.querySelector("button").addEventListener("click", function () {
        if (saveBtn && document.contains(saveBtn)) saveBtn.click();
        formDirty = false;
        updateSavebar();
      });
      document.body.appendChild(bar);
    }
    return bar;
  }
  function updateSavebar() {
    var on = formDirty && !saveVisible && !!saveBtn && document.contains(saveBtn);
    var bar = document.getElementById("nf-savebar");
    if (!on && !bar) return;
    savebar().classList.toggle("in", on);
  }
  function watchSave(page, cur) {
    var btn = cur && cur.k !== "menu" && cur.k !== "profile" && cur.k !== "quickconnect" ? nativeSave(page) : null;
    if (btn === saveBtn) return;
    if (saveIO) { saveIO.disconnect(); saveIO = null; }
    saveBtn = btn; formDirty = false; saveVisible = false;
    if (btn && window.IntersectionObserver) {
      saveIO = new IntersectionObserver(function (es) { saveVisible = es[es.length - 1].isIntersecting; updateSavebar(); });
      saveIO.observe(btn);
    }
    updateSavebar();
  }
  function markDirty(e) {
    if (!current() || !saveBtn) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (e.type === "click") {
      if (saveBtn.contains(t)) { formDirty = false; updateSavebar(); return; }               // sauvegarde avec le bouton de Jellyfin
      if (!t.closest(".MuiMenuItem-root, .MuiAutocomplete-option")) return;                 // choix dans une liste MUI (page Affichage)
    } else if (!t.closest(".userPreferencesPage form")) return;
    formDirty = true;
    updateSavebar();
  }
  ["input", "change", "click"].forEach(function (ev) { document.addEventListener(ev, markDirty, true); });
  document.addEventListener("submit", function (e) { if (e.target.closest && e.target.closest(".userPreferencesPage")) { formDirty = false; updateSavebar(); } }, true);

  // Titre de la première section identique au titre de la page (« Sous-titres », « Connexion rapide ») : masqué
  function hideDupTitle(page, cur) {
    var first = page.querySelector("form .sectionTitle, form h2.MuiTypography-root");
    if (first && !first.classList.contains("nf-dup") && first.textContent.trim().toLowerCase() === cur.label.toLowerCase()) first.classList.add("nf-dup");
  }

  /* ---------- Boucle ---------- */
  var wasIn = false;
  function refresh() {
    var cur = current();
    document.body.classList.toggle("nf-settings", !!cur);
    if (!cur) {
      if (side) side.removeAttribute("data-key");
      var m = document.getElementById("nf-set");
      if (m) m.removeAttribute("data-fresh");      // redessiné à la prochaine visite (réglages relus)
      showApply(false);
      watchSave(document, null);
      return;
    }
    renderSide(cur);
    var page = visiblePage();
    if (!page) return;
    if (cur.k === "menu" && page.id === "myPreferencesMenuPage") renderMenu(page);
    renderTop(page, cur);
    if (cur.k === "profile") enhanceProfile(page);
    if (cur.k !== "menu") hideDupTitle(page, cur);
    watchSave(page, cur);
  }

  var pending = false;
  function tick() {
    pending = false;
    var cur = current();
    if (cur && !wasIn) loadUser(true); else if (cur) loadUser(false);
    if (wasIn && !cur && dirty) { location.reload(); return; }   // options « au rechargement » : on applique en sortant
    wasIn = !!cur;
    refresh();
  }
  function schedule() { if (!pending) { pending = true; requestAnimationFrame(tick); } }
  J.settings.onChange(function () { var m = document.getElementById("nf-set"); if (m) m.removeAttribute("data-fresh"); schedule(); });
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", function () { setTimeout(schedule, 60); });
  setTimeout(tick, 700);
})();
