/* ============================================================
   JELLYFLIX CORE - outils partagés par tous les modules Jellyflix
   Expose window.Jellyflix :
   - flag / setFlag : réglages enregistrés dans le navigateur (localStorage)
   - api, esc, has : client Jellyfin, échappement HTML, module installé ?
   - yt : bandes-annonces YouTube sans interface (accueil, aperçu, fiche)
   - settings : registre des options de la page Réglages (chaque module y ajoute les siennes)
   Jellyflix.modules (liste des modules installés) est rempli par le serveur.
   ============================================================ */
(function () {
  "use strict";

  var J = window.Jellyflix = window.Jellyflix || {};
  J.modules = J.modules || [];

  J.flag = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  J.setFlag = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  J.api = function () { return window.ApiClient; };
  J.esc = function (t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; };
  J.has = function (key) { return J.modules.some(function (m) { return m.key === key; }); };

  /* ---------- Bandes-annonces YouTube sans interface ---------- */
  function ytId(it) {
    var t = (it && it.RemoteTrailers) || [];
    for (var i = 0; i < t.length; i++) {
      var m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/)|youtu\.be\/)([\w-]{11})/.exec(t[i].Url || "");
      if (m) return m[1];
    }
    return null;
  }
  function ytCmd(f, fn, args) {
    try { f.contentWindow.postMessage(JSON.stringify({ event: "command", func: fn, args: args || [] }), "*"); } catch (e) {}
  }
  function ytFrame(id) {
    var f = document.createElement("iframe");
    f.className = "nfy";
    f.setAttribute("allow", "autoplay; encrypted-media");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.setAttribute("tabindex", "-1");
    f.setAttribute("aria-hidden", "true");
    f.src = "https://www.youtube-nocookie.com/embed/" + id +
      "?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&playsinline=1&rel=0&cc_load_policy=0&hl=fr" +
      "&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
    f.addEventListener("load", function () {
      try { f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*"); } catch (e) {}
      ytCmd(f, "unloadModule", ["captions"]); ytCmd(f, "unloadModule", ["cc"]);
    });
    return f;
  }
  // L'interface de YouTube (titre en haut, barre de commandes en bas) a une taille fixe en pixels.
  // On agrandit donc la vidéo de ~120 px en haut et en bas, et le conteneur (overflow:hidden) les rogne.
  function ytSize(f, box) {
    var w = box.clientWidth || 640, h = box.clientHeight || 360, M = 120;
    var ih = h + 2 * M, iw = ih * 16 / 9;
    if (iw < w) { iw = w; ih = iw * 9 / 16; }
    f.style.width = iw + "px";
    f.style.height = ih + "px";
  }
  // L'image n'apparaît que quand YouTube lit vraiment la vidéo (sinon on garde le visuel d'origine)
  window.addEventListener("message", function (e) {
    if (!/youtube/.test(e.origin || "")) return;
    var d;
    try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    if (!d) return;
    var state = d.event === "onStateChange" ? d.info : (d.info && d.info.playerState);
    if (state === undefined || state === null) return;
    document.querySelectorAll("iframe.nfy").forEach(function (f) {
      if (f.contentWindow !== e.source) return;
      f._st = state;
      clearTimeout(f._ot);
      if (state === 1) {
        ytCmd(f, "unloadModule", ["captions"]); ytCmd(f, "unloadModule", ["cc"]);
        // YouTube dessine une icône lecture/pause au démarrage, qui disparaît en ~1 s : on attend avant d'afficher la vidéo
        f._ot = setTimeout(function () { if (f._st === 1) { f.classList.add("on"); f._seen = true; } }, f._seen ? 250 : 450);
      } else if (state === 3) {
        /* mise en mémoire tampon : on garde l'image telle quelle */
      } else {
        f.classList.remove("on");
        if (state === 2 || state === 0) {   // pause ou fin : on relance (jamais au tout début, pour ne pas provoquer l'icône)
          if (state === 0) ytCmd(f, "seekTo", [0, true]);
          ytCmd(f, "playVideo");
        }
      }
    });
  });
  J.yt = { id: ytId, frame: ytFrame, cmd: ytCmd, size: ytSize };

  /* ---------- Registre de la page Réglages (Réglages Jellyfin → Jellyflix) ----------
     toggle   : { key, label, desc, group, order, reload, def }  interrupteur ; group = titre de la carte
                (« Fonctions » par défaut), desc = texte d'aide ; reload: false = s'applique tout de suite,
                sinon au moment où l'on quitte les réglages (la page est rechargée) ; def: false = désactivé
                tant que l'utilisateur n'y a pas touché (sinon activé)
     button   : { id, label, order, onClick }  bouton de la carte « Raccourcis »
     shortcut : { key, label, order, run }     touche clavier (affichée dans « Raccourcis clavier »)
     Une clé déjà enregistrée par un autre module est ignorée.
     settings.open() ouvre la page Réglages. */
  var reg = { toggle: [], button: [], shortcut: [] }, listeners = [], notifyT = null;
  function add(kind, idKey, o) {
    if (!o || !o[idKey] || reg[kind].some(function (x) { return x[idKey] === o[idKey]; })) return;
    reg[kind].push(o);
    clearTimeout(notifyT);
    notifyT = setTimeout(function () { listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); }, 0);
  }
  function sorted(list) { return list.slice().sort(function (a, b) { return (a.order || 500) - (b.order || 500); }); }
  J.settings = {
    toggle: function (o) { add("toggle", "key", o); },
    button: function (o) { add("button", "id", o); },
    shortcut: function (o) { add("shortcut", "key", o); },
    list: function () { return { toggles: sorted(reg.toggle), buttons: sorted(reg.button), shortcuts: sorted(reg.shortcut) }; },
    onChange: function (fn) { listeners.push(fn); },
    open: function () {
      var a = J.api(), uid = a && a.getCurrentUserId && a.getCurrentUserId();
      location.hash = "#/mypreferencesmenu" + (uid ? "?userId=" + uid : "");
    }
  };
})();
