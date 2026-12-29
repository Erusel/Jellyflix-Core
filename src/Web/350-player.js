/* ============================================================
   JELLYFLIX PLAYER - lecteur vidéo façon Netflix
   Interface complète posée sur le moteur de lecture de Jellyfin (playbackManager) :
   lecture, transcodage, pistes, qualité, reprise et suivi de lecture restent ceux de Jellyfin,
   seule l'interface change (la barre native est masquée, pas modifiée).
   - barre de progression : miniatures au survol (trickplay) ou images des chapitres,
     repères de chapitres, tampon, glisser pour se déplacer
   - lecture / pause, ±10 s, volume, plein écran, Picture-in-Picture, capture d'écran
   - panneaux : Audio et sous-titres (taille, décalage), Épisodes (toutes les saisons),
     Vitesse, Réglages (qualité, format, image, minuteur de sommeil, options, raccourcis)
   - Passer l'intro / le résumé / le générique (segments de Jellyfin, sinon chapitres)
   - carte « Épisode suivant » avec compte à rebours, « Vous regardez toujours ? »
   - écran de pause (titre + résumé), statistiques de lecture
   - clavier, double-clic ou double tape sur les côtés (±10 s), interface tactile
   Repli : si le moteur de Jellyfin est introuvable, ou si « Lecteur Jellyflix » est désactivé
   dans les Réglages, c'est le lecteur de Jellyfin qui s'affiche (aux couleurs du thème).
   Fait partie de Jellyflix Core. Jellyfin 10.11 et 12.x, client web.
   ============================================================ */
(function () {
  "use strict";
  var J = window.Jellyflix;
  if (!J || !J.settings) return;

  /* ---------- Options (page Réglages → Jellyflix → Lecteur) ---------- */
  J.settings.toggle({ key: "nf_player", group: "Lecteur", order: 140, reload: false, label: "Lecteur Jellyflix",
    desc: "Interface de lecture façon Netflix. Désactivé : le lecteur de Jellyfin, aux couleurs du thème" });
  J.settings.toggle({ key: "nf_autoskip", group: "Lecteur", order: 141, reload: false, def: false, label: "Passer l'intro automatiquement",
    desc: "Intro et résumé passés sans cliquer, quand Jellyfin les connaît (segments ou chapitres)" });
  J.settings.toggle({ key: "nf_autonext", group: "Lecteur", order: 142, reload: false, label: "Enchaîner les épisodes",
    desc: "L'épisode suivant démarre à la fin du compte à rebours, pendant le générique" });
  J.settings.toggle({ key: "nf_stillwatch", group: "Lecteur", order: 143, reload: false, label: "« Vous regardez toujours ? »",
    desc: "Après 3 épisodes regardés d'affilée sans toucher à rien, on vous demande avant de lancer le suivant" });
  J.settings.toggle({ key: "nf_pausescreen", group: "Lecteur", order: 144, reload: false, label: "Écran de pause",
    desc: "Titre et résumé affichés après quelques secondes de pause" });

  /* ---------- Utilitaires ---------- */
  var LS = { get: J.flag, set: J.setFlag };
  function flagOn(k, d) { return LS.get(k, d === false ? "0" : "1") !== "0"; }
  function num(k, d) { var v = parseFloat(LS.get(k, String(d))); return isNaN(v) ? d : v; }
  function api() { return window.ApiClient; }
  function inPlayer() { return /^#!?\/video/.test(location.hash); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ":" + pad(m) : m) + ":" + pad(x);
  }
  function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }
  function escA(t) { return esc(t).replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function icon(n) { return '<span class="material-icons" aria-hidden="true">' + n + "</span>"; }
  function speedTxt(x) { return String(x).replace(".", ",") + "\u00d7"; }
  function mbps(b) { return b >= 1e6 ? (Math.round(b / 1e5) / 10).toString().replace(".", ",") + " Mb/s" : Math.round(b / 1e3) + " kb/s"; }
  function vid() {
    var vs = document.querySelectorAll("video.htmlvideoplayer, .videoPlayerContainer video");
    for (var i = vs.length - 1; i >= 0; i--) if (vs[i].getClientRects().length) return vs[i];
    return vs[0] || null;
  }
  // codes de langue ISO 639-2 (fre, ger…) → noms en français
  var LANG2 = { fre: "fr", fra: "fr", eng: "en", ger: "de", deu: "de", spa: "es", ita: "it", por: "pt", jpn: "ja", kor: "ko", chi: "zh", zho: "zh",
    rus: "ru", ara: "ar", dut: "nl", nld: "nl", swe: "sv", nor: "no", dan: "da", fin: "fi", pol: "pl", tur: "tr", gre: "el", ell: "el", heb: "he",
    hin: "hi", cze: "cs", ces: "cs", hun: "hu", rum: "ro", ron: "ro", tha: "th", vie: "vi", ukr: "uk", ind: "id", may: "ms", msa: "ms", cat: "ca" };
  var langNames = null;
  try { langNames = new Intl.DisplayNames(["fr"], { type: "language" }); } catch (e) {}
  function langName(code) {
    if (!code || code === "und") return "";
    var c = LANG2[String(code).toLowerCase()] || code;
    try { var n = langNames && langNames.of(c); if (n && n.toLowerCase() !== String(c).toLowerCase()) return n.charAt(0).toUpperCase() + n.slice(1); } catch (e) {}
    return "";
  }

  /* ---------- Moteur de lecture de Jellyfin ----------
     Jellyfin n'expose pas son playbackManager : on le retrouve parmi les modules de l'application
     (il est déjà chargé, on récupère l'instance en service, pas une copie). */
  var PM = null, pmTries = 0;
  function findPM() {
    if (PM || pmTries > 8) return PM;
    pmTries++;
    try {
      var key = Object.keys(window).filter(function (k) { return /^webpackChunk/.test(k) && window[k] && typeof window[k].push === "function"; })[0];
      if (!key) return null;
      var req = null;
      window[key].push([["jellyflix-player-" + Date.now()], {}, function (r) { req = r; }]);
      if (!req || !req.m) return null;
      Object.keys(req.m).some(function (id) {
        var src;
        try { src = Function.prototype.toString.call(req.m[id]); } catch (e) { return false; }
        if (src.indexOf("setAudioStreamIndex") < 0 || src.indexOf("getPlayerState") < 0 || src.indexOf("setSubtitleStreamIndex") < 0) return false;
        var ex;
        try { ex = req(id); } catch (e) { return false; }
        for (var k in ex) {
          var v;
          try { v = ex[k]; } catch (e) { continue; }
          if (v && typeof v === "object" && typeof v.getPlayerState === "function" && typeof v.seek === "function" && typeof v.getCurrentPlayer === "function") { PM = v; return true; }
        }
        return false;
      });
    } catch (e) {}
    return PM;
  }
  function player() { var m = findPM(); try { return m ? m.getCurrentPlayer() : null; } catch (e) { return null; } }
  // appel d'une fonction du moteur, le lecteur en cours en dernier argument (convention de Jellyfin)
  function call(fn) {
    var m = findPM(), p = player();
    if (!m || !p || typeof m[fn] !== "function") return undefined;
    var args = [].slice.call(arguments, 1);
    args.push(p);
    try { return m[fn].apply(m, args); } catch (e) { return undefined; }
  }

  /* ---------- État ---------- */
  var root = null, on = false;
  function blankCur() { return { id: null, item: null, segs: [], chapSegs: [], chapters: [], next: null, trick: null, seasons: null }; }
  var cur = blankCur();
  var S = {
    speed: 1, stats: false, sleepAt: 0, sleepEnd: false, sleepFading: false, lastSub: null,
    bright: num("nf_bright", 1), contrast: num("nf_contrast", 1), sat: num("nf_sat", 1), sub: num("nf_sub", 1)
  };
  var ui = {
    shown: false, idleT: 0, pop: null, popBtn: null, popPage: "main", hoverCtrl: false,
    dragging: false, dragPid: null, dragF: 0, hoverF: -1, remain: LS.get("nf_ptime", "rem") !== "tot",
    seekTo: null, seekUntil: 0, lastInput: Date.now(), touch: false, epsSeason: null, paused: false, cuesUp: null, cueN: 0
  };
  var introState = { pending: false, hold: false, last: 0 };
  var auto = { count: 0 };
  var nextState = { dismissed: null, went: null };
  var still = { open: false };
  var statsState = { at: 0, tc: null };
  var NEXT_COUNT = 12;   // secondes de compte à rebours avant l'épisode suivant

  /* ---------- Styles ---------- */
  var css = `
  #nfp { position: fixed; inset: 0; z-index: 999; display: none; overflow: hidden; color: #fff; touch-action: manipulation;
    font-family: var(--nf-font, "Inter", "Helvetica Neue", Arial, sans-serif); -webkit-user-select: none; user-select: none;
    -webkit-tap-highlight-color: transparent; }
  html.nfp-on #nfp { display: block; }
  #nfp button { font-family: inherit; color: inherit; }
  #nfp:not(.ui):not(.pausing) { cursor: none; }
  #nfp.intro { opacity: 0 !important; pointer-events: none !important; }
  #nfp.intro * { pointer-events: none !important; }
  .nfp-hit { position: absolute; inset: 0; }

  /* lecteur natif masqué (il continue de tourner dessous : c'est lui qui lit) */
  html.nfp-on .videoOsdBottom, html.nfp-on .osdHeader, html.nfp-on .skinHeader, html.nfp-on #nf-top,
  html.nfp-on .MuiAppBar-root, html.nfp-on .MuiDrawer-docked,
  html.nfp-on .upNextDialog, html.nfp-on .upNextContainer, html.nfp-on .upNextDialog-container,
  html.nfp-on .skip-button, html.nfp-on .skipIntro, html.nfp-on #skipIntro, html.nfp-on .btnSkipIntro, html.nfp-on .skip-segment {
    display: none !important; }
  html.nfp-ui .videoSubtitles { transform: translateY(-96px); transition: transform .3s ease; }
  body.nf-video #nfpl-remind, body.nf-video #nf-ntoast, body.nf-video .nfpl-toastmsg { display: none !important; }
  body.nf-video .upNextDialog, body.nf-video .upNextContainer { display: none !important; }

  /* bandeaux du haut et du bas */
  .nfp-top, .nfp-bottom, .nfp-mid { position: absolute; left: 0; right: 0; opacity: 0; pointer-events: none;
    transition: opacity .3s ease, transform .3s ease; }
  #nfp.ui .nfp-top, #nfp.ui .nfp-bottom, #nfp.ui .nfp-mid { opacity: 1; transform: none; }
  #nfp.ui .nfp-top > *, #nfp.ui .nfp-bottom > *, #nfp.ui .nfp-mid > * { pointer-events: auto; }
  .nfp-top { top: 0; display: flex; align-items: center; gap: .8rem; padding: 1rem 2.2% 3.5rem;
    background: linear-gradient(to bottom, rgba(0,0,0,.72), rgba(0,0,0,0)); transform: translateY(-6px); }
  .nfp-ttl { display: none; min-width: 0; }
  .nfp-bottom { bottom: 0; padding: 6rem 2.2% max(1rem, env(safe-area-inset-bottom));
    background: linear-gradient(to top, rgba(0,0,0,.88) 0%, rgba(0,0,0,.55) 45%, rgba(0,0,0,0) 100%); transform: translateY(6px); }
  #nfp.pausing .nfp-top, #nfp.pausing .nfp-bottom, #nfp.pausing .nfp-mid, #nfp.pausing .nfp-corner,
  #nfp.asking .nfp-top, #nfp.asking .nfp-bottom, #nfp.asking .nfp-mid, #nfp.asking .nfp-corner { opacity: 0 !important; pointer-events: none !important; }
  #nfp.pausing .nfp-top *, #nfp.pausing .nfp-bottom *, #nfp.pausing .nfp-corner * { pointer-events: none !important; }

  /* boutons ronds */
  .nfp-ic { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: .35rem; flex: none;
    width: 50px; height: 50px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer;
    transition: transform .15s ease, color .15s ease; }
  .nfp-ic[hidden] { display: none !important; }
  .nfp-ic .material-icons { font-size: 2.25rem; }
  .nfp-ic em { display: none; font-style: normal; }
  .nfp-ic:hover { transform: scale(1.2); }
  .nfp-ic:focus-visible, .nfp-seek:focus-visible, .nfp-time:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  .nfp-ic.on { color: var(--nf-red, #e50914); }
  .nfp-ic.act { transform: scale(1.15); }
  .nfp-top .nfp-ic .material-icons { font-size: 2.1rem; }

  /* barre de progression */
  .nfp-seekrow { display: flex; align-items: center; gap: 1rem; }
  .nfp-seek { position: relative; flex: 1; min-width: 0; height: 30px; display: flex; align-items: center; cursor: pointer;
    touch-action: none; outline: none; }
  .nfp-track { position: relative; width: 100%; height: 4px; background: rgba(255,255,255,.28); transition: height .12s ease; }
  .nfp-seek:hover .nfp-track, .nfp-seek.drag .nfp-track, .nfp-seek:focus-visible .nfp-track { height: 7px; }
  .nfp-track > i { position: absolute; top: 0; bottom: 0; left: 0; width: 0; }
  .nfp-buf { background: rgba(255,255,255,.3); }
  .nfp-hov { background: rgba(255,255,255,.35); }
  .nfp-fill { background: var(--nf-red, #e50914); }
  .nfp-chaps { position: absolute; inset: 0; pointer-events: none; }
  .nfp-chaps i { position: absolute; top: 0; bottom: 0; width: 3px; margin-left: -1px; background: rgba(0,0,0,.7); }
  .nfp-knob { position: absolute; top: 50%; left: 0; z-index: 2; width: 15px; height: 15px; margin: -7.5px 0 0 -7.5px; border-radius: 50%;
    background: var(--nf-red, #e50914); transition: transform .12s ease; }
  .nfp-seek:hover .nfp-knob, .nfp-seek.drag .nfp-knob { transform: scale(1.35); }
  .nfp-tip { position: absolute; bottom: calc(100% + 12px); left: 0; z-index: 3; display: none; flex-direction: column; align-items: center;
    gap: .4rem; transform: translateX(-50%); pointer-events: none; }
  .nfp-seek.hov .nfp-tip, .nfp-seek.drag .nfp-tip { display: flex; }
  .nfp-tip-img { display: none; width: 240px; height: 135px; border-radius: 4px; background: #141414 no-repeat;
    box-shadow: 0 0 0 2px rgba(255,255,255,.92), 0 10px 34px rgba(0,0,0,.75); }
  .nfp-tip.img .nfp-tip-img { display: block; }
  .nfp-tip-ch { max-width: 320px; overflow: hidden; font-size: .88rem; font-weight: 600; white-space: nowrap; text-overflow: ellipsis;
    text-shadow: 0 1px 4px #000; }
  .nfp-tip-ch:empty { display: none; }
  .nfp-tip-t { padding: .12rem .5rem; border-radius: 3px; background: rgba(0,0,0,.72); font-size: .95rem; font-weight: 700;
    font-variant-numeric: tabular-nums; }
  .nfp-time { flex: none; min-width: 66px; padding: 0; border: 0; background: none; cursor: pointer; text-align: right; font-size: 1rem;
    font-weight: 500; font-variant-numeric: tabular-nums; }

  /* ligne des boutons */
  .nfp-ctrls { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 1rem; margin-top: .3rem; }
  .nfp-l, .nfp-r { display: flex; align-items: center; gap: .6rem; min-width: 0; }
  .nfp-r { justify-content: flex-end; }
  .nfp-name, .nfp-ttl { overflow: hidden; font-size: 1.12rem; white-space: nowrap; text-overflow: ellipsis; }
  .nfp-name { max-width: 40vw; text-align: center; }
  .nfp-name b, .nfp-ttl b { font-weight: 700; }
  .nfp-name span, .nfp-ttl span { margin-left: .65rem; color: rgba(255,255,255,.72); }
  .nfp-vol { display: flex; align-items: center; }
  .nfp-vol-sl { display: flex; align-items: center; width: 0; overflow: hidden; transition: width .2s ease; }
  .nfp-vol:hover .nfp-vol-sl, .nfp-vol:focus-within .nfp-vol-sl { width: 116px; }
  .nfp-vol input { width: 100px; margin: 0 .6rem 0 .3rem; accent-color: var(--nf-red, #e50914); cursor: pointer; }

  /* centre : retour visuel, attente, ±10 s */
  .nfp-flash { position: absolute; left: 50%; top: 50%; display: flex; align-items: center; justify-content: center; width: 96px; height: 96px;
    margin: -48px 0 0 -48px; border-radius: 50%; background: rgba(0,0,0,.5); opacity: 0; pointer-events: none; }
  .nfp-flash .material-icons { font-size: 3.4rem; }
  .nfp-flash.go { animation: nfpFlash .65s ease-out; }
  @keyframes nfpFlash { 0% { opacity: .95; transform: scale(.7); } 100% { opacity: 0; transform: scale(1.3); } }
  .nfp-spin { position: absolute; left: 50%; top: 50%; display: none; width: 62px; height: 62px; margin: -31px 0 0 -31px; border-radius: 50%;
    border: 4px solid rgba(255,255,255,.18); border-top-color: var(--nf-red, #e50914); animation: nfpSpin .85s linear infinite; pointer-events: none; }
  #nfp.wait .nfp-spin { display: block; }
  @keyframes nfpSpin { to { transform: rotate(360deg); } }
  .nfp-fx { position: absolute; top: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .1rem;
    width: 130px; height: 130px; margin-top: -65px; border-radius: 50%; background: rgba(255,255,255,.16); font-weight: 700; opacity: 0;
    pointer-events: none; }
  .nfp-fx .material-icons { font-size: 2.4rem; }
  .nfp-fx.l { left: 9%; } .nfp-fx.r { right: 9%; }
  .nfp-fx.go { animation: nfpRipple .7s ease-out; }
  @keyframes nfpRipple { 0% { opacity: 1; transform: scale(.65); } 60% { opacity: 1; } 100% { opacity: 0; transform: scale(1.1); } }
  .nfp-mid { top: 50%; display: none; align-items: center; justify-content: center; gap: 11vw; transform: translateY(-50%); }
  #nfp.ui .nfp-mid { transform: translateY(-50%); }
  .nfp-mid .nfp-ic { width: 64px; height: 64px; }
  .nfp-mid .nfp-ic .material-icons { font-size: 2.9rem; }
  .nfp-mid [data-a=play] { width: 84px; height: 84px; }
  .nfp-mid [data-a=play] .material-icons { font-size: 4.2rem; }
  #nfp.wait .nfp-mid [data-a=play] { visibility: hidden; }

  /* coin bas droit : « Passer l'intro », « Épisode suivant » */
  .nfp-corner { position: absolute; right: 2.2%; bottom: 46px; z-index: 4; display: flex; flex-direction: column; align-items: flex-end;
    gap: .8rem; transition: bottom .3s ease; }
  #nfp.ui .nfp-corner { bottom: 150px; }
  .nfp-skip { display: none; padding: .8rem 1.7rem; border: 2px solid rgba(255,255,255,.85); border-radius: 4px; background: rgba(30,30,30,.62);
    cursor: pointer; font-size: 1.1rem; font-weight: 700; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
    transition: background .2s, color .2s; }
  .nfp-skip.on { display: block; animation: nfpIn .3s ease; }
  #nfp .nfp-skip:hover { background: #fff; color: #000; }
  @keyframes nfpIn { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: none; } }
  .nfp-next { display: none; width: 380px; max-width: 70vw; overflow: hidden; border-radius: 8px; background: rgba(24,24,24,.95);
    -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); box-shadow: 0 18px 50px rgba(0,0,0,.8); }
  .nfp-next.on { display: block; animation: nfpIn .35s ease; }
  .nfp-next-media { position: relative; aspect-ratio: 16 / 9; background: #000 center / cover no-repeat; cursor: pointer; }
  .nfp-next-media::after { content: ""; position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,.65), transparent 55%); }
  .nfp-next-play { position: absolute; left: 50%; top: 50%; z-index: 1; display: flex; align-items: center; justify-content: center;
    width: 58px; height: 58px; border: 2px solid #fff; border-radius: 50%; background: rgba(0,0,0,.45); transform: translate(-50%, -50%);
    transition: transform .2s, background .2s, border-color .2s; }
  .nfp-next-play .material-icons { font-size: 2.2rem; }
  .nfp-next-media:hover .nfp-next-play { transform: translate(-50%, -50%) scale(1.1); background: var(--nf-red, #e50914); border-color: var(--nf-red, #e50914); }
  .nfp-next-bar { position: absolute; left: 0; right: 0; bottom: 0; z-index: 1; height: 4px; background: rgba(255,255,255,.25); }
  .nfp-next-bar i { display: block; width: 0; height: 100%; background: var(--nf-red, #e50914); transition: width .3s linear; }
  .nfp-next-in { padding: .75rem .95rem .95rem; }
  .nfp-next-in small { color: rgba(255,255,255,.65); font-size: .8rem; font-weight: 600; }
  .nfp-next-in small b { color: #fff; }
  .nfp-next-in > b { display: block; margin: .15rem 0 .2rem; font-size: 1.05rem; }
  .nfp-next-in p { display: -webkit-box; margin: 0; overflow: hidden; color: rgba(255,255,255,.7); font-size: .82rem; line-height: 1.4;
    -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .nfp-next-acts { display: flex; gap: .5rem; margin-top: .75rem; }
  .nfp-next-acts button, .nfp-still-acts button { display: inline-flex; flex: 1; align-items: center; justify-content: center; gap: .3rem;
    padding: .55rem .6rem; border: 0; border-radius: 4px; cursor: pointer; font: inherit; font-weight: 700; }
  .nfp-next-acts .material-icons, .nfp-still-acts .material-icons { font-size: 1.25rem; }
  #nfp .go { background: #fff; color: #000; }
  #nfp .go:hover { background: rgba(255,255,255,.8); }
  #nfp .stay { background: rgba(109,109,110,.7); color: #fff; }
  #nfp .stay:hover { background: rgba(109,109,110,.45); }

  /* panneaux */
  .nfp-pop { position: absolute; z-index: 6; display: none; max-height: calc(100vh - 200px); overflow-x: hidden; overflow-y: auto;
    border-radius: 6px; background: rgba(36,36,36,.97); box-shadow: 0 18px 60px rgba(0,0,0,.8); overscroll-behavior: contain; }
  .nfp-pop.open { display: block; animation: nfpPop .18s ease; }
  @keyframes nfpPop { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  .nfp-pop h3 { margin: 0; padding: 1.05rem 1.4rem .55rem; font-size: 1.3rem; font-weight: 700; }
  .nfp-none, .nfp-loading { margin: 0; padding: .6rem 1.4rem 1rem; color: rgba(255,255,255,.55); font-size: .9rem; }
  .nfp-opt { display: flex; align-items: center; gap: .7rem; width: 100%; padding: .5rem 1.4rem; border: 0; background: none;
    color: rgba(255,255,255,.72) !important; cursor: pointer; text-align: left; font-size: 1rem; }
  .nfp-opt:hover { background: rgba(255,255,255,.08); color: #fff !important; }
  .nfp-opt > .material-icons { flex: none; width: 22px; font-size: 1.3rem; visibility: hidden; }
  .nfp-opt.on { color: #fff !important; }
  .nfp-opt.on > .material-icons { visibility: visible; }
  .nfp-opt b { font-weight: 600; }
  .nfp-opt.on b { font-weight: 800; }
  .nfp-opt small { display: block; margin-top: .1rem; color: rgba(255,255,255,.5); font-size: .78rem; }
  .nfp-av { display: grid; grid-template-columns: minmax(210px, 1fr) minmax(230px, 1fr); width: min(640px, 94vw); padding-bottom: .4rem; }
  .nfp-av-foot { display: flex; flex-wrap: wrap; align-items: center; gap: .8rem 2rem; grid-column: 1 / -1; margin-top: .5rem;
    padding: .9rem 1.4rem .7rem; border-top: 1px solid rgba(255,255,255,.1); }
  .nfp-mini { display: flex; align-items: center; gap: .6rem; color: rgba(255,255,255,.75); font-size: .9rem; }
  .nfp-mini output { min-width: 52px; text-align: center; font-variant-numeric: tabular-nums; color: #fff; }
  .nfp-chips { display: inline-flex; padding: 2px; border-radius: 5px; background: rgba(255,255,255,.08); }
  .nfp-chips button, .nfp-mbtn { padding: .32rem .7rem; border: 0; border-radius: 4px; background: none; cursor: pointer; font-size: .82rem;
    color: rgba(255,255,255,.78) !important; }
  .nfp-chips button.on { background: #fff; color: #000 !important; font-weight: 700; }
  .nfp-mbtn { min-width: 32px; background: rgba(255,255,255,.1); font-size: 1rem; font-weight: 700; }
  .nfp-mbtn:hover, .nfp-chips button:hover:not(.on) { background: rgba(255,255,255,.18); }

  .nfp-eps { width: min(640px, 94vw); }
  .nfp-eps-h { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 1rem;
    padding: .9rem 1.4rem .6rem; background: rgba(36,36,36,.98); }
  .nfp-eps-h h3 { overflow: hidden; padding: 0; white-space: nowrap; text-overflow: ellipsis; }
  .nfp-season { flex: none; padding: .38rem .7rem; border: 1px solid rgba(255,255,255,.25); border-radius: 4px; background: rgba(0,0,0,.35);
    color: #fff; font: inherit; font-size: .9rem; cursor: pointer; }
  .nfp-season[hidden] { display: none; }
  .nfp-ep { display: grid; grid-template-columns: 28px 150px 1fr; align-items: center; gap: .9rem; width: 100%; padding: .7rem 1.4rem;
    border: 0; background: none; cursor: pointer; text-align: left; }
  .nfp-ep:hover, .nfp-ep.cur { background: rgba(255,255,255,.07); }
  .nfp-ep-n { color: rgba(255,255,255,.55); font-size: 1.35rem; text-align: center; }
  .nfp-ep-img { position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; aspect-ratio: 16 / 9;
    border-radius: 4px; background: #111 center / cover no-repeat; }
  .nfp-ep-img .material-icons { font-size: 2.2rem; opacity: 0; transition: opacity .15s; text-shadow: 0 0 12px #000; }
  .nfp-ep:hover .nfp-ep-img .material-icons { opacity: 1; }
  .nfp-ep-img i { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--nf-red, #e50914); }
  .nfp-ep-t { display: flex; align-items: baseline; justify-content: space-between; gap: .6rem; }
  .nfp-ep-t b { font-weight: 700; }
  .nfp-ep-t small { flex: none; color: rgba(255,255,255,.55); font-size: .82rem; }
  .nfp-ep-t em { color: var(--nf-red, #e50914); font-style: normal; font-weight: 800; font-size: .72rem; letter-spacing: .5px; text-transform: uppercase; }
  .nfp-ep p { display: -webkit-box; margin: .25rem 0 0; overflow: hidden; color: rgba(255,255,255,.62); font-size: .82rem; line-height: 1.35;
    -webkit-line-clamp: 2; -webkit-box-orient: vertical; }

  .nfp-speed { width: min(620px, 94vw); padding-bottom: 1.5rem; }
  .nfp-sp { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); margin: 1.3rem 1rem .2rem; }
  .nfp-sp::before { content: ""; position: absolute; left: calc(100% / 14); right: calc(100% / 14); top: 10px; height: 2px; background: rgba(255,255,255,.3); }
  .nfp-sp button { position: relative; display: flex; flex-direction: column; align-items: center; gap: .75rem; min-width: 0; padding: 0;
    border: 0; background: none; cursor: pointer; color: rgba(255,255,255,.65) !important; font-size: .92rem; white-space: nowrap; }
  .nfp-sp button i { width: 22px; height: 22px; box-sizing: border-box; border: 2px solid rgba(255,255,255,.55); border-radius: 50%;
    background: #242424; transition: transform .15s ease; }
  .nfp-sp button:hover i { transform: scale(1.2); border-color: #fff; }
  .nfp-sp button.on { color: #fff !important; font-weight: 700; }
  .nfp-sp small { margin-top: -.55rem; color: rgba(255,255,255,.5); font-size: .72rem; font-weight: 400; }
  .nfp-sp button.on i { border-color: #fff; background: #fff; transform: scale(1.3); }

  .nfp-set { width: 350px; max-width: 94vw; padding: .35rem 0 .5rem; }
  .nfp-set-h { display: flex; align-items: center; gap: .3rem; padding: .45rem .8rem .35rem; font-size: 1.05rem; }
  .nfp-set-h .nfp-ic { width: 40px; height: 40px; }
  .nfp-set-h .nfp-ic .material-icons { font-size: 1.5rem; }
  .nfp-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; width: 100%; padding: .68rem 1.2rem; border: 0;
    background: none; cursor: pointer; text-align: left; font-size: .95rem; }
  .nfp-row:hover { background: rgba(255,255,255,.08); }
  .nfp-row .lbl { display: inline-flex; align-items: center; gap: .85rem; min-width: 0; }
  .nfp-row .lbl .material-icons { font-size: 1.35rem; color: rgba(255,255,255,.85); }
  .nfp-row .v { display: inline-flex; flex: none; align-items: center; gap: .15rem; color: rgba(255,255,255,.58); font-size: .86rem; }
  .nfp-row .v .material-icons { font-size: 1.25rem; }
  .nfp-row kbd, .nfp-keys kbd { display: inline-block; min-width: 1.5em; padding: .05rem .42rem; border: 1px solid rgba(255,255,255,.25);
    border-bottom-width: 2px; border-radius: 4px; font: inherit; font-size: .78rem; text-align: center; color: #fff; }
  .nfp-sw { position: relative; flex: none; width: 36px; height: 20px; border-radius: 10px; background: rgba(255,255,255,.28); transition: background .2s; }
  .nfp-sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff;
    transition: transform .2s; }
  .nfp-row.on .nfp-sw { background: var(--nf-red, #e50914); }
  .nfp-row.on .nfp-sw::after { transform: translateX(16px); }
  .nfp-sep { height: 1px; margin: .35rem 0; background: rgba(255,255,255,.1); }
  .nfp-sl { display: flex; align-items: center; gap: .8rem; padding: .55rem 1.2rem; font-size: .9rem; }
  .nfp-sl span { width: 92px; color: rgba(255,255,255,.75); }
  .nfp-sl input { flex: 1; accent-color: var(--nf-red, #e50914); cursor: pointer; }
  .nfp-sl output { width: 44px; text-align: right; color: rgba(255,255,255,.6); font-variant-numeric: tabular-nums; }
  .nfp-keys { display: grid; grid-template-columns: auto 1fr; gap: .5rem 1rem; align-items: center; padding: .4rem 1.2rem 1rem; font-size: .88rem;
    color: rgba(255,255,255,.8); }
  .nfp-keys b { font-weight: 400; white-space: nowrap; }

  /* écran de pause, « toujours là ? », aide, statistiques, messages */
  .nfp-paused { position: absolute; inset: 0; opacity: 0; pointer-events: none; transition: opacity .6s ease;
    background: linear-gradient(to right, rgba(0,0,0,.88) 0%, rgba(0,0,0,.45) 45%, transparent 72%); }
  #nfp.pausing .nfp-paused { opacity: 1; }
  .nfp-paused-in { position: absolute; left: 5%; top: 50%; max-width: min(580px, 52vw); transform: translateY(-58%); }
  .nfp-paused small { color: rgba(255,255,255,.65); font-size: 1.05rem; }
  .nfp-paused h2 { margin: .3rem 0 .45rem; font-size: 2.9rem; font-weight: 800; line-height: 1.05; text-shadow: 2px 2px 10px rgba(0,0,0,.8); }
  .nfp-paused h3 { margin: 0 0 .85rem; color: rgba(255,255,255,.85); font-size: 1.15rem; font-weight: 600; }
  .nfp-paused p { display: -webkit-box; margin: 0; overflow: hidden; color: rgba(255,255,255,.85); font-size: 1.1rem; line-height: 1.5;
    -webkit-line-clamp: 5; -webkit-box-orient: vertical; }
  .nfp-paused-tag { position: absolute; right: 4%; bottom: 7%; color: rgba(255,255,255,.75); font-size: 1.3rem; font-weight: 600; }
  .nfp-still, .nfp-help { position: absolute; inset: 0; z-index: 8; display: none; align-items: center; justify-content: center;
    background: rgba(0,0,0,.72); }
  .nfp-still.on, .nfp-help.on { display: flex; animation: nfpPop .25s ease; }
  .nfp-still-in { max-width: 560px; padding: 2rem; text-align: center; }
  .nfp-still-in h2 { margin: 0 0 1.5rem; font-size: 1.9rem; font-weight: 700; line-height: 1.25; text-wrap: balance; }
  .nfp-still-acts { display: flex; justify-content: center; gap: .8rem; }
  .nfp-still-acts button { flex: 0 1 200px; padding: .75rem 1rem; font-size: 1.05rem; }
  .nfp-help-in { max-width: min(760px, 94vw); max-height: 86vh; overflow: auto; padding: 1.4rem 1.6rem 1.2rem; border-radius: 10px;
    background: rgba(28,28,28,.97); box-shadow: 0 20px 60px rgba(0,0,0,.8); }
  .nfp-help-in h2 { margin: 0 0 1rem; font-size: 1.35rem; }
  .nfp-help-in .nfp-keys { grid-template-columns: auto 1fr auto 1fr; padding: 0; }
  .nfp-help-in p { margin: 1rem 0 0; color: rgba(255,255,255,.5); font-size: .82rem; }
  .nfp-stats { position: absolute; left: 2.2%; top: 84px; z-index: 5; display: none; min-width: 300px; padding: .75rem 1rem; border-radius: 8px;
    background: rgba(0,0,0,.8); color: #d7f5e6; font: 12px/1.7 ui-monospace, Menlo, Consolas, monospace; pointer-events: none; }
  .nfp-stats.on { display: block; }
  .nfp-stats b { display: block; margin-bottom: .2rem; color: #fff; font-family: var(--nf-font, sans-serif); font-size: .85rem; }
  .nfp-stats span { display: inline-block; width: 92px; color: rgba(255,255,255,.55); }
  .nfp-toast { position: absolute; top: 80px; left: 50%; z-index: 7; padding: .5rem 1.2rem; border-radius: 999px; background: rgba(20,20,20,.92);
    font-weight: 600; opacity: 0; transform: translateX(-50%); transition: opacity .25s; pointer-events: none; white-space: nowrap; }
  .nfp-toast.on { opacity: 1; }

  /* tactile (téléphone, tablette) : commandes au centre, boutons avec leur nom, panneaux en bas de l'écran */
  #nfp.touch .nfp-mid { display: flex; }
  #nfp.touch .nfp-ttl { display: block; }
  #nfp.touch .nfp-l, #nfp.touch .nfp-name { display: none; }
  #nfp.touch .nfp-ctrls { grid-template-columns: 1fr; margin-top: .2rem; }
  #nfp.touch .nfp-r { flex-wrap: wrap; justify-content: center; gap: .3rem 1rem; }
  #nfp.touch .nfp-r .nfp-ic { width: auto; height: 44px; padding: 0 .5rem; border-radius: 6px; }
  #nfp.touch .nfp-r .nfp-ic:hover { transform: none; }
  #nfp.touch .nfp-r .nfp-ic .material-icons { font-size: 1.6rem; }
  #nfp.touch .nfp-r .nfp-ic em { display: inline; font-size: .85rem; font-weight: 600; }
  #nfp.touch .nfp-r [data-a=set] em, #nfp.touch .nfp-r [data-a=fs] em { display: none; }
  #nfp.touch .nfp-bottom { padding-top: 4rem; }
  #nfp.touch .nfp-seek { height: 36px; }
  #nfp.touch .nfp-knob { transform: scale(1.2); }
  #nfp.touch.ui .nfp-corner { bottom: 140px; }
  #nfp.touch .nfp-pop { left: 0 !important; right: 0 !important; bottom: 0 !important; width: auto; max-height: 74vh;
    border-radius: 14px 14px 0 0; padding-bottom: env(safe-area-inset-bottom); }
  #nfp.touch .nfp-av, #nfp.touch .nfp-eps, #nfp.touch .nfp-speed, #nfp.touch .nfp-set { width: auto; max-width: none; }
  #nfp.touch .nfp-sp { margin-left: 1.2rem; margin-right: 1.2rem; }
  #nfp.touch .nfp-sp button span { font-size: .78rem; }
  #nfp.touch .nfp-paused-in { max-width: 82vw; }
  #nfp.touch .nfp-paused h2 { font-size: 1.8rem; }
  #nfp.touch .nfp-paused p { font-size: .95rem; -webkit-line-clamp: 3; }
  #nfp.touch .nfp-next { width: min(300px, 62vw); }
  #nfp.touch .nfp-next-in p { display: none; }
  @media (max-width: 600px) {
    .nfp-av { grid-template-columns: 1fr; }
    .nfp-ep { grid-template-columns: 22px 110px 1fr; gap: .7rem; padding: .6rem 1rem; }
    .nfp-help-in .nfp-keys { grid-template-columns: auto 1fr; }
    .nfp-sp button span { font-size: .7rem; }
  }
  /* téléphone en portrait : la vidéo occupe toute la hauteur, les sous-titres seraient énormes */
  @media (orientation: portrait) and (max-width: 760px) {
    html.nfp-on video::cue { font-size: calc(var(--nf-sub, 1) * 55%); }
  }
  @media (prefers-reduced-motion: reduce) {
    #nfp *, #nfp *::before, #nfp *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
  }
  `;
  var st = document.createElement("style");
  st.id = "nfp-style";
  st.textContent = css;
  document.head.appendChild(st);

  /* ---------- Interface ---------- */
  function btn(a, ic, label, key) {
    var t = label + (key ? " (" + key + ")" : "");
    return '<button type="button" class="nfp-ic" data-a="' + a + '" title="' + escA(t) + '" aria-label="' + escA(label) + '">' + icon(ic) + "<em>" + esc(label) + "</em></button>";
  }
  function $(s) { return root ? root.querySelector(s) : null; }
  function $$(s) { return root ? [].slice.call(root.querySelectorAll(s)) : []; }
  function setIcon(b, name) { var i = b && b.querySelector(".material-icons"); if (i && i.textContent !== name) i.textContent = name; }

  function build() {
    if (root) return;
    root = document.createElement("div");
    root.id = "nfp";
    root.setAttribute("aria-label", "Lecteur vidéo");
    root.innerHTML =
      '<div class="nfp-hit"></div>' +
      '<div class="nfp-spin" aria-hidden="true"></div>' +
      '<div class="nfp-flash" aria-hidden="true">' + icon("play_arrow") + "</div>" +
      '<div class="nfp-fx l" aria-hidden="true"></div><div class="nfp-fx r" aria-hidden="true"></div>' +
      '<div class="nfp-paused"><div class="nfp-paused-in"></div><div class="nfp-paused-tag">En pause</div></div>' +
      '<div class="nfp-top">' + btn("back", "arrow_back", "Retour") + '<div class="nfp-ttl"></div></div>' +
      '<div class="nfp-mid">' + btn("rew", "replay_10", "Reculer de 10 s", "←") + btn("play", "play_arrow", "Lecture", "Espace") + btn("fwd", "forward_10", "Avancer de 10 s", "→") + "</div>" +
      '<div class="nfp-corner"><button type="button" class="nfp-skip"></button><div class="nfp-next"></div></div>' +
      '<div class="nfp-bottom">' +
        '<div class="nfp-seekrow">' +
          '<div class="nfp-seek" tabindex="0" role="slider" aria-label="Position dans la vidéo" aria-valuemin="0">' +
            '<div class="nfp-track"><i class="nfp-buf"></i><i class="nfp-hov"></i><i class="nfp-fill"></i><span class="nfp-chaps"></span><span class="nfp-knob"></span></div>' +
            '<div class="nfp-tip"><div class="nfp-tip-img"></div><div class="nfp-tip-ch"></div><div class="nfp-tip-t"></div></div>' +
          "</div>" +
          '<button type="button" class="nfp-time" title="Temps restant ou écoulé"></button>' +
        "</div>" +
        '<div class="nfp-ctrls">' +
          '<div class="nfp-l">' + btn("play", "play_arrow", "Lecture", "Espace") + btn("rew", "replay_10", "Reculer de 10 s", "←") + btn("fwd", "forward_10", "Avancer de 10 s", "→") +
            '<div class="nfp-vol">' + btn("mute", "volume_up", "Son", "M") + '<div class="nfp-vol-sl"><input type="range" min="0" max="100" step="1" aria-label="Volume"></div></div>' +
          "</div>" +
          '<div class="nfp-name"></div>' +
          '<div class="nfp-r">' +
            btn("next", "skip_next", "Épisode suivant", "N") + btn("eps", "video_library", "Épisodes") + btn("subs", "subtitles", "Audio et sous-titres") +
            btn("speed", "speed", "Vitesse") + btn("set", "settings", "Réglages", "G") + btn("fs", "fullscreen", "Plein écran", "F") +
          "</div>" +
        "</div>" +
      "</div>" +
      '<div class="nfp-pop" role="dialog"></div>' +
      '<div class="nfp-still" role="dialog"></div>' +
      '<div class="nfp-help" role="dialog"></div>' +
      '<div class="nfp-stats" aria-hidden="true"></div>' +
      '<div class="nfp-toast" role="status" aria-live="polite"></div>';
    document.body.appendChild(root);
    if (!("pictureInPictureEnabled" in document) || !document.pictureInPictureEnabled) ui.noPip = true;
    wire();
  }

  function wire() {
    // boutons de la barre
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-a]");
      if (!b || !root.contains(b)) return;
      if (e.detail) b.blur();   // au clic, le focus ne reste pas sur le bouton (Espace = lecture / pause)
      act(b.getAttribute("data-a"), b);
    });
    // zone de la vidéo : clic = lecture / pause, double-clic = ±10 s sur les côtés, plein écran au centre
    var hit = $(".nfp-hit"), lastPT = "mouse", tap = { t: 0, side: "", timer: 0 }, clickT = 0;
    hit.addEventListener("pointerdown", function (e) { lastPT = e.pointerType || "mouse"; });
    hit.addEventListener("click", function () {
      if (lastPT === "touch") return;
      if (ui.pop || helpOpen()) { closePop(); help(false); activity(); return; }
      input();
      // un court délai : un double-clic ne met pas en pause au passage
      clearTimeout(clickT);
      clickT = setTimeout(function () { playPause(true); }, 230);
    });
    hit.addEventListener("dblclick", function (e) {
      if (lastPT === "touch") return;
      clearTimeout(clickT);
      var x = e.clientX / window.innerWidth;
      if (x < 0.3) seekBy(-10, "l"); else if (x > 0.7) seekBy(10, "r"); else fullscreen();
    });
    // tactile : un tap montre / cache les commandes, deux taps sur un côté = ±10 s (on peut enchaîner)
    hit.addEventListener("pointerup", function (e) {
      if (e.pointerType !== "touch") return;
      var x = e.clientX / window.innerWidth, side = x < 0.33 ? "l" : x > 0.67 ? "r" : "c", now = Date.now();
      if (ui.pop) { closePop(); tap.t = 0; return; }
      if (side !== "c" && side === tap.side && now - tap.t < 320) {
        clearTimeout(tap.timer);
        tap.t = now;
        markInput();
        seekBy(side === "l" ? -10 : 10, side);
        return;
      }
      tap.t = now; tap.side = side;
      clearTimeout(tap.timer);
      if (!ui.shown) input();
      else tap.timer = setTimeout(hideUI, 300);
    });
    $(".nfp-time").addEventListener("click", function () {
      ui.remain = !ui.remain;
      LS.set("nf_ptime", ui.remain ? "rem" : "tot");
      render();
    });
    $(".nfp-skip").addEventListener("click", function () { input(); skipNow(); });
    $(".nfp-next").addEventListener("click", function (e) {
      input();
      if (e.target.closest("[data-nx=stay]")) { nextState.dismissed = cur.id; hideNext(); return; }
      if (e.target.closest("[data-nx=go]") || e.target.closest(".nfp-next-media")) goNext(false);
    });
    var vol = $(".nfp-vol input");
    vol.addEventListener("input", function () { input(); setVol(parseInt(vol.value, 10)); });
    vol.addEventListener("pointerup", function () { vol.blur(); });
    var pop = $(".nfp-pop");
    pop.addEventListener("click", onPopClick);
    pop.addEventListener("input", onPopInput);
    pop.addEventListener("change", onPopChange);
    // la souris sur les commandes : elles restent affichées
    $$(".nfp-top, .nfp-seekrow, .nfp-ctrls, .nfp-pop, .nfp-corner, .nfp-mid").forEach(function (el) {
      el.addEventListener("mouseenter", function () { ui.hoverCtrl = true; });
      el.addEventListener("mouseleave", function () { ui.hoverCtrl = false; wake(); });
    });
    // survol de « Épisode suivant » : aperçu
    var nb = $(".nfp-r [data-a=next]");
    nb.addEventListener("mouseenter", function () { if (!ui.touch && cur.next && (!ui.pop || ui.pop === "nexthov")) openPop("nexthov", nb); });
    nb.addEventListener("mouseleave", function () { if (ui.pop === "nexthov") closePop(); });
    $(".nfp-still").addEventListener("click", function (e) {
      var b = e.target.closest("[data-still]");
      if (!b) return;
      input();
      closeStill(b.getAttribute("data-still") === "go");
    });
    $(".nfp-help").addEventListener("click", function () { help(false); });
    bindSeek($(".nfp-seek"));
  }

  function act(a, b) {
    input();
    if (a === "back") return goBack();
    if (a === "play") return playPause(false);
    if (a === "rew") return seekBy(-10, "l");
    if (a === "fwd") return seekBy(10, "r");
    if (a === "mute") return toggleMute();
    if (a === "next") return goNext(false);
    if (a === "fs") return fullscreen();
    if (a === "eps" || a === "subs" || a === "speed" || a === "set") return togglePop(a, b);
  }

  /* ---------- Affichage des commandes ---------- */
  function markInput() { ui.lastInput = Date.now(); auto.count = 0; hidePaused(); }
  function activity() { ui.lastInput = Date.now(); hidePaused(); wake(); }   // mouvement de souris : pas une « vraie » action
  function input() { auto.count = 0; activity(); }
  function wake() {
    if (!root) return;
    if (!ui.shown) { ui.shown = true; root.classList.add("ui"); document.documentElement.classList.add("nfp-ui"); }
    clearTimeout(ui.idleT);
    ui.idleT = setTimeout(maybeHide, 3200);
  }
  function maybeHide() {
    if (ui.pop || ui.dragging || ui.hoverCtrl || helpOpen() || still.open || (ui.paused && !root.classList.contains("pausing")) || root.classList.contains("wait")) {
      ui.idleT = setTimeout(maybeHide, 800);
      return;
    }
    hideUI();
  }
  // les sous-titres (pistes de texte du navigateur) remontent au-dessus des commandes quand elles sont affichées
  function liftCues(up) {
    var v = vid(), sr = $(".nfp-seekrow");
    if (!v || !v.textTracks || !sr) return;
    // combien de lignes remonter pour passer au-dessus de la barre de progression
    var r = v.getBoundingClientRect(), lineH = Math.max(8, r.height * 0.061 * (S.sub || 1) * (r.height > r.width ? 0.55 : 1));
    var need = up ? Math.ceil(Math.max(0, r.bottom - sr.getBoundingClientRect().top + 8) / lineH) + 1 : 0;
    for (var i = 0; i < v.textTracks.length; i++) {
      var tt = v.textTracks[i];
      if (tt.mode !== "showing" || !tt.cues) continue;
      for (var j = 0; j < tt.cues.length; j++) {
        var c = tt.cues[j];
        if (c.snapToLines === false) continue;
        if (c._nfLine === undefined) c._nfLine = c.line;
        var o = c._nfLine, want = o;
        if (up && need > 1) want = typeof o === "number" ? (o < 0 ? Math.min(o, -need) : o) : -need;
        if (c.line !== want) { try { c.line = want; } catch (e) {} }
      }
    }
  }
  function hideUI() {
    ui.shown = false;
    if (root) root.classList.remove("ui");
    document.documentElement.classList.remove("nfp-ui");
    closePop();
  }
  function toast(msg) {
    var t = $(".nfp-toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(ui.toastT);
    ui.toastT = setTimeout(function () { t.classList.remove("on"); }, 1600);
  }
  function flash(name) {
    var f = $(".nfp-flash");
    if (!f) return;
    setIcon(f, name);
    f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
  }
  var fxAcc = { side: "", v: 0, t: 0 };
  function fx(side, d) {
    var el = $(".nfp-fx." + side), now = Date.now();
    if (!el) return;
    if (fxAcc.side !== side || now - fxAcc.t > 900) fxAcc.v = 0;
    fxAcc.v += Math.abs(d); fxAcc.t = now; fxAcc.side = side;
    el.innerHTML = icon(side === "l" ? "fast_rewind" : "fast_forward") + "<span>" + fxAcc.v + " s</span>";
    el.classList.remove("go"); void el.offsetWidth; el.classList.add("go");
  }
  function layout() {
    if (!root) return;
    ui.touch = (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || window.innerWidth < 760;
    root.classList.toggle("touch", ui.touch);
  }

  /* ---------- Actions ---------- */
  function isPaused() { var r = call("paused"); return r === undefined ? true : !!r; }
  function posSec() { var ms = call("currentTime"); return ms > 0 ? ms / 1000 : 0; }
  function durSec() {
    var t = call("duration");
    if (t > 0) return t / 1e7;
    if (cur.item && cur.item.RunTimeTicks) return cur.item.RunTimeTicks / 1e7;
    var v = vid();
    return v && isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
  }
  // position affichée : la cible d'un déplacement en cours tant que la vidéo ne l'a pas rejointe
  function shownPos() {
    var p = posSec();
    if (ui.seekTo != null) {
      if (Date.now() > ui.seekUntil || Math.abs(p - ui.seekTo) < 1.2) ui.seekTo = null;
      else return ui.seekTo;
    }
    return p;
  }
  function seekTo(sec) {
    var d = durSec();
    sec = Math.max(0, d ? Math.min(d - 0.5, sec) : sec);
    ui.seekTo = sec; ui.seekUntil = Date.now() + 2500;
    call("seek", Math.round(sec * 1e7));
    hidePaused();
    render();
  }
  function seekBy(d, side) {
    seekTo((ui.seekTo != null ? ui.seekTo : posSec()) + d);
    if (side) fx(side, d);
  }
  function playPause(withFlash) {
    var was = isPaused();
    if (findPM() && player()) call("playPause");
    else { var v = vid(); if (v) { if (v.paused) v.play(); else v.pause(); } }
    if (withFlash) flash(was ? "play_arrow" : "pause");
    setTimeout(render, 60);
  }
  function getVol() { var v = call("getVolume"); return typeof v === "number" ? Math.round(v) : 100; }
  function isMuted() { return !!call("isMuted"); }
  function setVol(v) {
    v = Math.max(0, Math.min(100, Math.round(v)));
    call("setVolume", v);
    if (v > 0 && isMuted()) call("setMute", false);
    render();
  }
  function toggleMute() {
    var m = !isMuted();
    call("setMute", m);
    toast(m ? "Son coupé" : "Son rétabli");
    render();
  }
  function isFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function fullscreen() {
    var m = findPM();
    if (m && typeof m.toggleFullscreen === "function") { call("toggleFullscreen"); return; }
    try {
      if (isFs()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement);
    } catch (e) {}
  }
  function setSpeed(x) {
    x = Math.max(0.25, Math.min(3, Math.round(x * 100) / 100));
    S.speed = x;
    call("setPlaybackRate", x);
    var v = vid();
    if (v && Math.abs(v.playbackRate - x) > 0.01) v.playbackRate = x;
    toast("Vitesse " + speedTxt(x) + (x === 1 ? " (normale)" : ""));
    if (ui.pop === "speed") drawPop();
    render();
  }
  function toggleSubs() {
    var si = call("getSubtitleStreamIndex"), subs = call("subtitleTracks") || [];
    if (!subs.length) { toast("Aucun sous-titre"); return; }
    if (si != null && si >= 0) { S.lastSub = si; call("setSubtitleStreamIndex", -1); toast("Sous-titres désactivés"); }
    else {
      var t = subs.filter(function (x) { return x.Index === S.lastSub; })[0] || subs[0];
      call("setSubtitleStreamIndex", t.Index);
      toast("Sous-titres : " + trackName(t));
    }
    if (ui.pop === "subs") setTimeout(drawPop, 400);
  }
  function cycleAspect() {
    var list = call("getSupportedAspectRatios") || [], c = call("getAspectRatio");
    if (!list.length) return;
    var i = list.map(function (x) { return x.id; }).indexOf(c), n = list[(i + 1) % list.length];
    call("setAspectRatio", n.id);
    toast("Format : " + n.name);
  }
  function pip() {
    var m = findPM();
    if (m && typeof m.togglePictureInPicture === "function") { call("togglePictureInPicture"); return; }
    var v = vid();
    try { if (document.pictureInPictureElement) document.exitPictureInPicture(); else if (v && v.requestPictureInPicture) v.requestPictureInPicture(); }
    catch (e) { toast("Picture-in-Picture indisponible"); }
  }
  function shot() {
    var v = vid();
    if (!v || !v.videoWidth) { toast("Capture impossible"); return; }
    try {
      var c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0);
      c.toBlob(function (b) {
        if (!b) { toast("Capture impossible"); return; }
        var u = URL.createObjectURL(b), a = document.createElement("a");
        var it = cur.item, base = it ? (it.SeriesName ? it.SeriesName + " " + epCode(it) : it.Name) : "capture";
        a.href = u;
        a.download = ("Jellyflix - " + base + " - " + fmt(posSec()).replace(/:/g, "-") + ".png").replace(/[\\/:*?"<>|]/g, "_");
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
        toast("Capture enregistrée");
      }, "image/png");
    } catch (e) { toast("Capture impossible"); }
  }
  function goBack() {
    var h = location.hash;
    try { history.back(); } catch (e) {}
    setTimeout(function () { if (location.hash === h && inPlayer()) { call("stop"); location.hash = "#/home"; } }, 700);
  }
  function applyImg() {
    document.documentElement.style.setProperty("--nf-sub", S.sub);
    var v = vid();
    if (!v) return;
    var f = (S.bright !== 1 || S.contrast !== 1 || S.sat !== 1) ? "brightness(" + S.bright + ") contrast(" + S.contrast + ") saturate(" + S.sat + ")" : "";
    if (v.style.filter !== f) v.style.filter = f;
  }

  /* ---------- Panneaux ---------- */
  function togglePop(kind, b) { if (ui.pop === kind) closePop(); else openPop(kind, b); }
  function openPop(kind, b) {
    ui.pop = kind; ui.popBtn = b; ui.popPage = "main";
    var pop = $(".nfp-pop");
    pop.className = "nfp-pop open nfp-pop-" + kind;
    drawPop();
    $$(".nfp-r .nfp-ic").forEach(function (x) { x.classList.toggle("act", x === b && kind !== "nexthov"); });
    wake();
  }
  function closePop() {
    if (!ui.pop || !root) { ui.pop = null; return; }
    ui.pop = null; ui.popBtn = null;
    var pop = $(".nfp-pop");
    pop.className = "nfp-pop";
    pop.innerHTML = "";
    $$(".nfp-r .nfp-ic").forEach(function (x) { x.classList.remove("act"); });
  }
  function drawPop() {
    var k = ui.pop, pop = $(".nfp-pop");
    if (!k || !pop) return;
    var keep = pop.scrollTop;
    pop.innerHTML = k === "subs" ? subsHtml() : k === "speed" ? speedHtml() : k === "set" ? setHtml() : k === "eps" ? epsHtml() : k === "nexthov" ? nextHovHtml() : "";
    if (k === "eps") loadEps();
    if (k === "subs" || k === "set") pop.scrollTop = keep;
    place();
  }
  function place() {
    var pop = $(".nfp-pop"), b = ui.popBtn;
    if (!pop || !b || !ui.pop) return;
    if (ui.touch) { pop.style.left = pop.style.right = pop.style.bottom = ""; return; }
    var r = b.getBoundingClientRect(), top = $(".nfp-seekrow").getBoundingClientRect().top, w = pop.offsetWidth;
    var right = Math.max(12, window.innerWidth - r.right - 4);
    if (window.innerWidth - right - w < 12) right = Math.max(12, window.innerWidth - w - 12);
    pop.style.left = "auto";
    pop.style.right = right + "px";
    pop.style.bottom = Math.max(12, window.innerHeight - top + 6) + "px";
  }
  function optBtn(k, v, label, small, isOn) {
    return '<button type="button" class="nfp-opt' + (isOn ? " on" : "") + '" data-k="' + k + '" data-v="' + escA(v) + '">' + icon("check") +
      "<span><b>" + esc(label) + "</b>" + (small ? "<small>" + esc(small) + "</small>" : "") + "</span></button>";
  }

  // Audio et sous-titres
  var SUBSIZES = [[0.8, "Petite"], [1, "Normale"], [1.3, "Grande"], [1.6, "Très grande"]];
  function trackName(t) {
    if (!t) return "";
    var title = t.Title && !/^(track|piste)\s*\d*$/i.test(t.Title) ? t.Title : "";
    return title || langName(t.Language) || t.DisplayTitle || ("Piste " + t.Index);
  }
  function chanTxt(t) {
    var l = (t.ChannelLayout || "").toLowerCase();
    if (l === "mono" || t.Channels === 1) return "Mono";
    if (l === "stereo" || t.Channels === 2) return "Stéréo";
    return t.ChannelLayout || (t.Channels ? t.Channels + " canaux" : "");
  }
  function codecTxt(c) { c = String(c || "").toUpperCase(); return { SUBRIP: "SRT", TRUEHD: "TrueHD", EAC3: "E-AC3", PGSSUB: "PGS", DVD_SUBTITLE: "VobSub", WEBVTT: "WebVTT" }[c] || c; }
  function subsHtml() {
    var aus = call("audioTracks") || [], subs = call("subtitleTracks") || [];
    var ai = call("getAudioStreamIndex"), si = call("getSubtitleStreamIndex");
    if (si == null) si = -1;
    var h = '<div class="nfp-av"><div class="nfp-col"><h3>Audio</h3>' +
      (aus.length ? aus.map(function (t) {
        var n = trackName(t), lang = langName(t.Language);
        return optBtn("aud", t.Index, n, [lang && lang !== n ? lang : "", codecTxt(t.Codec), chanTxt(t)].filter(Boolean).join(" · "), t.Index === ai);
      }).join("") : '<p class="nfp-none">Piste d\'origine</p>') + "</div>" +
      '<div class="nfp-col"><h3>Sous-titres</h3>' + optBtn("sub", -1, "Désactivés", "", si === -1) +
      subs.map(function (t) {
        var n = trackName(t), lang = langName(t.Language);
        return optBtn("sub", t.Index, n, [lang && lang !== n ? lang : "", t.IsForced ? "Forcés" : "", t.IsHearingImpaired ? "Malentendants" : "", codecTxt(t.Codec), t.IsExternal ? "Externe" : ""].filter(Boolean).join(" · "), t.Index === si);
      }).join("") + "</div>";
    h += '<div class="nfp-av-foot"><div class="nfp-mini"><span>Taille</span><span class="nfp-chips">' + SUBSIZES.map(function (s) {
      return '<button type="button" data-k="subsize" data-v="' + s[0] + '" class="' + (Math.abs(S.sub - s[0]) < 0.01 ? "on" : "") + '">' + s[1] + "</button>";
    }).join("") + "</span></div>";
    if (si >= 0 && call("supportSubtitleOffset") && call("canHandleOffsetOnCurrentSubtitle")) {
      var off = call("getPlayerSubtitleOffset") || 0;
      h += '<div class="nfp-mini"><span>Décalage</span><button type="button" class="nfp-mbtn" data-k="suboff" data-v="-0.25" aria-label="Plus tôt">−</button><output>' +
        offTxt(off) + '</output><button type="button" class="nfp-mbtn" data-k="suboff" data-v="0.25" aria-label="Plus tard">+</button></div>';
    }
    return h + "</div></div>";
  }
  function offTxt(o) { o = Math.round((o || 0) * 100) / 100; return (o > 0 ? "+" : o < 0 ? "−" : "") + String(Math.abs(o)).replace(".", ",") + " s"; }

  // Vitesse
  var SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  function speedHtml() {
    return '<div class="nfp-speed"><h3>Vitesse de lecture</h3><div class="nfp-sp">' + SPEEDS.map(function (x) {
      return '<button type="button" data-k="speed" data-v="' + x + '" class="' + (Math.abs(x - S.speed) < 0.01 ? "on" : "") + '"><i></i><span>' +
        speedTxt(x) + "</span>" + (x === 1 ? "<small>Normale</small>" : "") + "</button>";
    }).join("") + "</div></div>";
  }

  // Réglages : une liste, et une sous-page par réglage
  var QUAL = [[120e6, "4K"], [80e6, "4K"], [60e6, "1080p"], [40e6, "1080p"], [20e6, "1080p"], [15e6, "1080p"], [10e6, "1080p"],
    [8e6, "720p"], [6e6, "720p"], [4e6, "720p"], [3e6, "480p"], [1.5e6, "480p"], [720e3, "360p"], [420e3, "360p"]];
  var RES = ["4K", "1080p", "720p", "480p", "360p"];
  var SLEEP = [["off", "Désactivé"], [15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 h"], [90, "1 h 30"], ["end", "Fin de l'épisode"]];
  function srcVideo() { var ms = call("currentMediaSource"); return ms && (ms.MediaStreams || []).filter(function (s) { return s.Type === "Video"; })[0]; }
  function qualityList() {
    var v = srcVideo(), w = (v && v.Width) || 1920;
    var top = w > 1920 ? 0 : w > 1280 ? 1 : w > 854 ? 2 : w > 640 ? 3 : 4;
    return QUAL.filter(function (q) { return RES.indexOf(q[1]) >= top; });
  }
  function qualityAuto() { return call("enableAutomaticBitrateDetection") !== false; }
  function qualityLabel() {
    if (qualityAuto()) return "Auto";
    var b = call("getMaxStreamingBitrate"), q = QUAL.filter(function (x) { return x[0] === b; })[0];
    return q ? q[1] + " · " + mbps(q[0]) : (b ? mbps(b) : "Auto");
  }
  function methodTxt() { var m = call("playMethod"); return m === "Transcode" ? "Transcodage" : m === "DirectStream" ? "Flux direct" : m ? "Lecture directe" : ""; }
  function aspectLabel() {
    var list = call("getSupportedAspectRatios") || [], c = call("getAspectRatio");
    var x = list.filter(function (a) { return a.id === c; })[0];
    return x ? x.name : "Auto";
  }
  function imgLabel() { return (S.bright !== 1 || S.contrast !== 1 || S.sat !== 1) ? "Ajustée" : "D'origine"; }
  function sleepLabel() {
    if (S.sleepEnd) return "Fin de l'épisode";
    if (S.sleepAt) return Math.max(1, Math.ceil((S.sleepAt - Date.now()) / 60000)) + " min";
    return "Désactivé";
  }
  function row(k, v, ic, label, val) {
    return '<button type="button" class="nfp-row" data-k="' + k + '" data-v="' + escA(v) + '"><span class="lbl">' + icon(ic) + esc(label) + '</span><span class="v">' +
      val + (k === "page" ? icon("chevron_right") : "") + "</span></button>";
  }
  function tgRow(key, ic, label, isOn) {
    return '<button type="button" class="nfp-row' + (isOn ? " on" : "") + '" data-k="tg" data-v="' + key + '" role="switch" aria-checked="' + (isOn ? "true" : "false") +
      '"><span class="lbl">' + icon(ic) + esc(label) + '</span><span class="nfp-sw"></span></button>';
  }
  function subPage(title, body) {
    return '<div class="nfp-set"><div class="nfp-set-h"><button type="button" class="nfp-ic" data-k="page" data-v="main" aria-label="Retour">' + icon("arrow_back") +
      "</button><b>" + esc(title) + "</b></div>" + body + "</div>";
  }
  function slider(k, label, min, max, step, val) {
    return '<label class="nfp-sl"><span>' + label + '</span><input type="range" data-k="img" data-v="' + k + '" min="' + min + '" max="' + max + '" step="' + step +
      '" value="' + val + '"><output>' + Math.round(val * 100) + " %</output></label>";
  }
  var KEYS = [["Espace", "Lecture / pause"], ["← →", "−10 s / +10 s"], ["J L", "−10 s / +10 s"], ["↑ ↓", "Volume"], ["M", "Couper le son"],
    ["F", "Plein écran"], ["S", "Passer l'intro, le résumé…"], ["N", "Épisode suivant"], ["C", "Sous-titres oui / non"], ["[ ]", "Vitesse − / +"],
    ["\\", "Vitesse normale"], ["Z", "Format de l'image"], ["0 … 9", "Aller à 0 … 90 %"], ["I", "Statistiques"], ["P", "Picture-in-Picture"],
    ["Maj S", "Capture d'écran"], ["G", "Réglages du lecteur"], ["?", "Raccourcis"]];
  function keysHtml() {
    return '<div class="nfp-keys">' + KEYS.map(function (k) {
      return "<span>" + k[0].split(" ").map(function (x) { return "<kbd>" + esc(x) + "</kbd>"; }).join(" ") + "</span><b>" + esc(k[1]) + "</b>";
    }).join("") + "</div>";
  }
  function setHtml() {
    var p = ui.popPage;
    if (p === "q") {
      var isAuto = qualityAuto(), b = call("getMaxStreamingBitrate");
      return subPage("Qualité", optBtn("q", 0, "Auto", "Selon la connexion" + (methodTxt() ? " · " + methodTxt() : ""), isAuto) +
        qualityList().map(function (q) { return optBtn("q", q[0], q[1] + " · " + mbps(q[0]), "", !isAuto && q[0] === b); }).join(""));
    }
    if (p === "ar") {
      var c = call("getAspectRatio");
      return subPage("Format de l'image", (call("getSupportedAspectRatios") || []).map(function (a) { return optBtn("ar", a.id, a.name, "", a.id === c); }).join(""));
    }
    if (p === "img") {
      return subPage("Image", slider("bright", "Luminosité", 0.5, 1.5, 0.05, S.bright) + slider("contrast", "Contraste", 0.5, 1.5, 0.05, S.contrast) +
        slider("sat", "Saturation", 0, 2, 0.05, S.sat) + '<div class="nfp-sep"></div>' + row("imgreset", 1, "restart_alt", "Réinitialiser", ""));
    }
    if (p === "sleep") {
      return subPage("Minuteur de sommeil", SLEEP.map(function (s) {
        var isOn = (s[0] === "off" && !S.sleepAt && !S.sleepEnd) || (s[0] === "end" && S.sleepEnd) || (S.sleepAt && S.sleepMin === s[0]);
        return optBtn("sleep", s[0], s[1], s[0] === "end" ? "Pause au début du générique" : "", isOn);
      }).join(""));
    }
    if (p === "keys") return subPage("Raccourcis clavier", keysHtml());
    var m = methodTxt();
    return '<div class="nfp-set">' +
      row("page", "q", "high_quality", "Qualité", esc(qualityLabel()) + (m ? " · " + esc(m) : "")) +
      row("page", "ar", "aspect_ratio", "Format de l'image", esc(aspectLabel())) +
      row("page", "img", "tune", "Image", esc(imgLabel())) +
      row("page", "sleep", "bedtime", "Minuteur de sommeil", esc(sleepLabel())) +
      '<div class="nfp-sep"></div>' +
      tgRow("nf_autoskip", "fast_forward", "Passer l'intro automatiquement", flagOn("nf_autoskip", false)) +
      tgRow("nf_autonext", "playlist_play", "Enchaîner les épisodes", flagOn("nf_autonext")) +
      tgRow("stats", "insights", "Statistiques", S.stats) +
      '<div class="nfp-sep"></div>' +
      row("tool", "shot", "photo_camera", "Capture d'écran", "<kbd>Maj</kbd> <kbd>S</kbd>") +
      (ui.noPip ? "" : row("tool", "pip", "picture_in_picture_alt", "Picture-in-Picture", "<kbd>P</kbd>")) +
      row("page", "keys", "keyboard", "Raccourcis clavier", "<kbd>?</kbd>") +
      (trick.admin && cur.item && !cur.trick ? row("trick", 1, "burst_mode", "Miniatures de la barre", "À générer" + icon("chevron_right")) : "") +
      "</div>";
  }

  // Épisodes : la saison en cours, les autres au choix
  function epsHtml() {
    var it = cur.item || {};
    return '<div class="nfp-eps"><div class="nfp-eps-h"><h3>' + esc(it.SeriesName || "Épisodes") + '</h3><select class="nfp-season" aria-label="Saison" hidden></select></div>' +
      '<div class="nfp-eps-list"><p class="nfp-loading">Chargement…</p></div></div>';
  }
  function loadEps() {
    var it = cur.item, a = api();
    if (!it || !it.SeriesId || !a) return;
    var uid = a.getCurrentUserId(), sid = ui.epsSeason || it.SeasonId, serie = it.SeriesId;
    var seasons = cur.seasons ? Promise.resolve(cur.seasons) : a.getJSON(a.getUrl("Shows/" + serie + "/Seasons", { UserId: uid })).then(function (r) { return (cur.seasons = r.Items || []); });
    seasons.then(function (list) {
      if (ui.pop !== "eps") return null;
      if (!sid && list[0]) sid = list[0].Id;
      ui.epsSeason = sid;
      var sel = $(".nfp-season");
      if (sel) {
        sel.innerHTML = list.map(function (s) { return '<option value="' + escA(s.Id) + '"' + (s.Id === sid ? " selected" : "") + ">" + esc(s.Name) + "</option>"; }).join("");
        sel.hidden = list.length < 2;
      }
      return a.getJSON(a.getUrl("Shows/" + serie + "/Episodes", { UserId: uid, SeasonId: sid, Fields: "Overview", ImageTypeLimit: 1, EnableImageTypes: "Primary,Thumb,Backdrop" }));
    }).then(function (r) {
      if (!r || ui.pop !== "eps") return;
      var box = $(".nfp-eps-list");
      if (!box) return;
      box.innerHTML = (r.Items || []).map(epRow).join("") || '<p class="nfp-loading">Aucun épisode</p>';
      var c = box.querySelector(".cur");
      if (c) c.scrollIntoView({ block: "center" });
      place();
    }).catch(function () { var b = $(".nfp-eps-list"); if (b) b.innerHTML = '<p class="nfp-loading">Épisodes indisponibles</p>'; });
  }
  function epImg(e) {
    var a = api();
    if (e.ImageTags && e.ImageTags.Primary) return a.getImageUrl(e.Id, { type: "Primary", maxWidth: 360, tag: e.ImageTags.Primary });
    if (e.ImageTags && e.ImageTags.Thumb) return a.getImageUrl(e.Id, { type: "Thumb", maxWidth: 360, tag: e.ImageTags.Thumb });
    var sid = e.SeriesId || (cur.item && cur.item.SeriesId);
    return sid ? a.getImageUrl(sid, { type: "Backdrop", maxWidth: 360 }) : "";
  }
  function epRow(e) {
    var ud = e.UserData || {}, pct = ud.Played ? 100 : Math.round(ud.PlayedPercentage || 0), isCur = e.Id === cur.id;
    var mins = e.RunTimeTicks ? Math.max(1, Math.round(e.RunTimeTicks / 6e8)) + " min" : "";
    var pos = ud.PlaybackPositionTicks && !ud.Played ? ud.PlaybackPositionTicks : 0;
    return '<button type="button" class="nfp-ep' + (isCur ? " cur" : "") + '" data-k="ep" data-v="' + escA(e.Id) + '" data-pos="' + pos + '">' +
      '<span class="nfp-ep-n">' + (e.IndexNumber != null ? e.IndexNumber : "") + "</span>" +
      '<span class="nfp-ep-img" style="background-image:url(&quot;' + escA(epImg(e)) + '&quot;)">' + icon(isCur ? "equalizer" : "play_circle_outline") +
        (pct ? '<i style="width:' + pct + '%"></i>' : "") + "</span>" +
      '<span class="nfp-ep-txt"><span class="nfp-ep-t"><b>' + esc(e.Name) + "</b><small>" + (isCur ? "<em>En cours</em>" : mins) + "</small></span>" +
        (e.Overview ? "<p>" + esc(e.Overview) + "</p>" : "") + "</span></button>";
  }
  function nextHovHtml() {
    var n = cur.next;
    if (!n) return "";
    return '<div class="nfp-next on" style="display:block;animation:none;box-shadow:none;background:none"><div class="nfp-next-media" style="background-image:url(&quot;' +
      escA(epImg(n)) + '&quot;)"></div><div class="nfp-next-in"><small>Épisode suivant</small><b>' + esc(epCode(n) + " · " + n.Name) + "</b>" +
      (n.Overview ? "<p>" + esc(n.Overview) + "</p>" : "") + "</div></div>";
  }

  function onPopClick(e) {
    var b = e.target.closest("button");
    if (!b) return;
    e.stopPropagation();
    if (e.detail) b.blur();
    input();
    var k = b.getAttribute("data-k"), v = b.getAttribute("data-v");
    if (k === "aud") { call("setAudioStreamIndex", parseInt(v, 10)); toast("Audio : " + b.querySelector("b").textContent); setTimeout(drawPop, 500); return; }
    if (k === "sub") {
      var si = parseInt(v, 10);
      if (si < 0) { var c = call("getSubtitleStreamIndex"); if (c != null && c >= 0) S.lastSub = c; }
      call("setSubtitleStreamIndex", si);
      toast(si < 0 ? "Sous-titres désactivés" : "Sous-titres : " + b.querySelector("b").textContent);
      setTimeout(drawPop, 400);
      return;
    }
    if (k === "subsize") { S.sub = parseFloat(v); LS.set("nf_sub", S.sub); applyImg(); drawPop(); return; }
    if (k === "suboff") {
      var off = (call("getPlayerSubtitleOffset") || 0) + parseFloat(v);
      off = Math.round(off * 100) / 100;
      call("setSubtitleOffset", off);
      var o = b.parentNode.querySelector("output");
      if (o) o.textContent = offTxt(off);
      return;
    }
    if (k === "speed") { setSpeed(parseFloat(v)); return; }
    if (k === "page") { ui.popPage = v; drawPop(); return; }
    if (k === "q") {
      var br = parseInt(v, 10);
      call("setMaxStreamingBitrate", { enableAutomaticBitrateDetection: !br, maxBitrate: br });
      toast("Qualité : " + (br ? b.querySelector("b").textContent : "Auto"));
      ui.popPage = "main";
      setTimeout(drawPop, 300);
      return;
    }
    if (k === "ar") { call("setAspectRatio", v); toast("Format : " + b.querySelector("b").textContent); ui.popPage = "main"; drawPop(); return; }
    if (k === "sleep") { setSleep(v === "off" || v === "end" ? v : parseInt(v, 10)); ui.popPage = "main"; drawPop(); return; }
    if (k === "imgreset") {
      S.bright = S.contrast = S.sat = 1;
      LS.set("nf_bright", 1); LS.set("nf_contrast", 1); LS.set("nf_sat", 1);
      applyImg(); drawPop();
      return;
    }
    if (k === "tg") {
      if (v === "stats") setStats(!S.stats);
      else { var now = !flagOn(v, v === "nf_autoskip" ? false : true); LS.set(v, now ? "1" : "0"); }
      drawPop();
      return;
    }
    if (k === "trick") { closePop(); if (!isPaused()) call("pause"); openTrick(); return; }
    if (k === "tool") { closePop(); if (v === "shot") shot(); else if (v === "pip") pip(); return; }
    if (k === "ep") { playId(v, parseInt(b.getAttribute("data-pos"), 10) || 0); return; }
  }
  function onPopInput(e) {
    var r = e.target;
    if (r.getAttribute("data-k") !== "img") return;
    var k = r.getAttribute("data-v"), val = parseFloat(r.value);
    S[k] = val;
    LS.set(k === "bright" ? "nf_bright" : k === "contrast" ? "nf_contrast" : "nf_sat", val);
    var o = r.parentNode.querySelector("output");
    if (o) o.textContent = Math.round(val * 100) + " %";
    applyImg();
    activity();
  }
  function onPopChange(e) {
    if (!e.target.classList.contains("nfp-season")) return;
    ui.epsSeason = e.target.value;
    var b = $(".nfp-eps-list");
    if (b) b.innerHTML = '<p class="nfp-loading">Chargement…</p>';
    loadEps();
  }
  function playId(id, pos) {
    var m = findPM(), a = api();
    closePop();
    if (!m || !a || id === cur.id) return;
    try { m.play({ ids: [id], serverId: a.serverId(), startPositionTicks: pos || 0 }); } catch (e) { toast("Lecture impossible"); }
  }
  function helpOpen() { var h = $(".nfp-help"); return !!(h && h.classList.contains("on")); }
  function help(show) {
    var h = $(".nfp-help");
    if (!h) return;
    if (show) {
      h.innerHTML = '<div class="nfp-help-in"><h2>Raccourcis clavier</h2>' + keysHtml() +
        "<p>Double-clic sur les côtés de l'image : −10 s / +10 s. Double-clic au centre : plein écran. Sur un écran tactile : deux taps sur un côté.</p></div>";
      closePop();
    }
    h.classList.toggle("on", !!show);
  }
  function setStats(v) {
    S.stats = v;
    var el = $(".nfp-stats");
    if (el) el.classList.toggle("on", v);
    if (v) { statsState.at = 0; stats(); }
  }

  /* ---------- Ce qui est en lecture ---------- */
  function epCode(it) { return (it.ParentIndexNumber != null ? "S" + it.ParentIndexNumber + ":" : "") + "É" + (it.IndexNumber != null ? it.IndexNumber : "?"); }
  function titles() {
    var it = cur.item;
    if (!it || !root) return;
    var isEp = it.Type === "Episode", main = isEp ? (it.SeriesName || it.Name) : it.Name;
    var h = "<b>" + esc(main) + "</b>" + (isEp ? "<span>" + esc(epCode(it)) + "</span>" + (it.Name && it.Name !== main ? "<span>" + esc(it.Name) + "</span>" : "") :
      (it.ProductionYear ? "<span>" + it.ProductionYear + "</span>" : ""));
    $(".nfp-name").innerHTML = h;
    $(".nfp-ttl").innerHTML = h;
  }
  function loadItem(it) {
    var id = it.Id, a = api();
    cur = blankCur();
    cur.id = id; cur.item = it;
    ui.epsSeason = null; ui.seekTo = null;
    closePop(); hidePaused(); hideSkip(); hideNext();
    S.speed = 1;
    introState.pending = true;
    titles();
    $(".nfp-chaps").innerHTML = "";
    if (!a) return;
    a.getItem(a.getCurrentUserId(), id).then(function (full) {
      if (cur.id !== id) return;
      cur.item = full;
      var dur = full.RunTimeTicks ? full.RunTimeTicks / 1e7 : durSec();
      cur.chapters = (full.Chapters || []).map(function (c, i) { return { Name: c.Name, start: c.StartPositionTicks / 1e7, ImageTag: c.ImageTag, i: i }; });
      cur.chapSegs = chapterSegs(cur.chapters, dur);
      cur.trick = trickOf(full);
      if (cur.trick) { var im = new Image(); im.src = cur.trick.url(0); }   // première planche de miniatures en avance
      $(".nfp-chaps").innerHTML = dur ? cur.chapters.filter(function (c) { return c.start > 1 && c.start < dur - 1; }).map(function (c) {
        return '<i style="left:' + (c.start / dur * 100).toFixed(3) + '%"></i>';
      }).join("") : "";
      titles();
      if (full.Type === "Episode" && full.SeriesId) {
        a.getJSON(a.getUrl("Shows/" + full.SeriesId + "/Episodes", { UserId: a.getCurrentUserId(), StartItemId: id, Limit: 2, ImageTypeLimit: 1, EnableImageTypes: "Primary,Thumb", Fields: "Overview" }))
          .then(function (r) { var n = r && r.Items && r.Items[1]; if (cur.id === id && n && n.Id !== id) { cur.next = n; render(); } })
          .catch(function () {});
      }
    }).catch(function () {});
    a.getJSON(a.getUrl("MediaSegments/" + id)).then(function (r) {
      if (cur.id !== id) return;
      cur.segs = (r.Items || []).map(function (x) { return { type: x.Type, start: x.StartTicks / 1e7, end: x.EndTicks / 1e7 }; })
        .filter(function (x) { return x.end > x.start; });
    }).catch(function () {});
  }
  // repli sans segments : chapitres nommés « Intro », « Résumé », « Générique »…
  function chapterSegs(chs, dur) {
    var out = [];
    chs.forEach(function (c, i) {
      var end = chs[i + 1] ? chs[i + 1].start : dur;
      if (!end || end <= c.start) return;
      var n = String(c.Name || "").toLowerCase(), type = null;
      if (/\b(intro|opening)\b|ouverture|g[eé]n[eé]rique (de )?d[eé]but|^op\b/.test(n)) type = "Intro";
      else if (/r[eé]sum[eé]|\brecap|previously|pr[eé]c[eé]demment/.test(n)) type = "Recap";
      else if (/g[eé]n[eé]rique|\bcredits|\boutro|\bending\b|^ed\b/.test(n) && c.start > dur * 0.5) type = "Outro";
      if (type) out.push({ type: type, start: c.start, end: end });
    });
    return out;
  }
  function trickOf(it) {
    var t = it.Trickplay, a = api();
    if (!t || !a) return null;
    var ms = call("currentMediaSource"), msId = ms && t[ms.Id] ? ms.Id : Object.keys(t)[0];
    var byW = msId && t[msId];
    if (!byW) return null;
    var widths = Object.keys(byW).map(Number).sort(function (x, y) { return x - y; });
    if (!widths.length) return null;
    var w = widths.filter(function (x) { return x >= 240; })[0] || widths[widths.length - 1], info = byW[w];
    if (!info || !info.ThumbnailCount) return null;
    return {
      w: info.Width, h: info.Height, tw: info.TileWidth, th: info.TileHeight, count: info.ThumbnailCount, interval: info.Interval || 10000,
      url: function (tile) { return a.getUrl("Videos/" + it.Id + "/Trickplay/" + w + "/" + tile + ".jpg", { MediaSourceId: msId, ApiKey: a.accessToken() }); }
    };
  }
  function chapterAt(sec) {
    var c = null;
    for (var i = 0; i < cur.chapters.length; i++) { if (cur.chapters[i].start <= sec + 0.01) c = cur.chapters[i]; else break; }
    return c;
  }

  /* ---------- Barre de progression ---------- */
  function fracAt(e) {
    var r = $(".nfp-track").getBoundingClientRect();
    return r.width ? Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) : 0;
  }
  // largeur de l'aperçu : comme Netflix ou YouTube, plus grand sur un grand écran
  function tipW() { return ui.touch ? 176 : Math.round(Math.max(200, Math.min(320, window.innerWidth * 0.18))); }
  var tilesSeen = {};
  function preloadTile(T, tile) {
    if (tile < 0 || tile * T.tw * T.th >= T.count) return;
    var u = T.url(tile);
    if (tilesSeen[u]) return;
    tilesSeen[u] = 1;
    var im = new Image(); im.src = u;
  }
  function thumbInto(el, sec, ch) {
    var T = cur.trick, a = api(), W = tipW();
    el.style.width = W + "px";
    if (T) {
      var i = Math.max(0, Math.min(T.count - 1, Math.floor(sec * 1000 / T.interval))), per = T.tw * T.th, tile = Math.floor(i / per), k = i % per;
      var sc = W / T.w, url = 'url("' + T.url(tile) + '")';
      el.style.height = Math.round(T.h * sc) + "px";
      if (el.style.backgroundImage !== url) { el.style.backgroundImage = url; preloadTile(T, tile + 1); preloadTile(T, tile - 1); }
      el.style.backgroundSize = (T.tw * T.w * sc) + "px " + (T.th * T.h * sc) + "px";
      el.style.backgroundPosition = -((k % T.tw) * T.w * sc) + "px " + -(Math.floor(k / T.tw) * T.h * sc) + "px";
      return true;
    }
    if (ch && ch.ImageTag && a) {
      el.style.height = Math.round(W * 9 / 16) + "px";
      el.style.backgroundImage = 'url("' + a.getImageUrl(cur.id, { type: "Chapter", index: ch.i, maxWidth: 640, tag: ch.ImageTag }) + '")';
      el.style.backgroundSize = "cover";
      el.style.backgroundPosition = "center";
      return true;
    }
    return false;
  }
  function paintSeek(pos, dur) {
    if (!root) return;
    var f = ui.dragging ? ui.dragF : (dur ? Math.min(1, Math.max(0, pos / dur)) : 0);
    $(".nfp-fill").style.width = f * 100 + "%";
    $(".nfp-knob").style.left = f * 100 + "%";
    var br = call("getBufferedRanges"), end = 0, tk = pos * 1e7;
    if (br && br.length) br.forEach(function (r) { if (r.start <= tk + 3e7 && r.end > end) end = r.end; });
    $(".nfp-buf").style.width = (dur ? Math.min(100, end / 1e7 / dur * 100) : 0) + "%";
    var sk = $(".nfp-seek");
    sk.setAttribute("aria-valuemax", String(Math.round(dur)));
    sk.setAttribute("aria-valuenow", String(Math.round(pos)));
    sk.setAttribute("aria-valuetext", fmt(pos) + " sur " + fmt(dur));
    var hf = ui.dragging ? ui.dragF : ui.hoverF;
    sk.classList.toggle("hov", hf >= 0);
    sk.classList.toggle("drag", ui.dragging);
    $(".nfp-hov").style.width = (hf >= 0 ? hf * 100 : 0) + "%";
    if (hf >= 0 && dur) {
      var sec = hf * dur, tip = $(".nfp-tip"), w = $(".nfp-track").clientWidth, ch = chapterAt(sec);
      $(".nfp-tip-t").textContent = fmt(sec);
      $(".nfp-tip-ch").textContent = ch && cur.chapters.length > 1 ? ch.Name || "" : "";
      var img = thumbInto($(".nfp-tip-img"), sec, ch);
      tip.classList.toggle("img", img);
      var half = img ? tipW() / 2 + 2 : 40;
      tip.style.left = Math.max(half - 20, Math.min(w - half + 20, hf * w)) + "px";
    }
  }
  function bindSeek(el) {
    el.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      input();
      ui.dragging = true; ui.dragPid = e.pointerId; ui.dragF = fracAt(e);
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      paintSeek(shownPos(), durSec());
      dragTime();
    });
    el.addEventListener("pointermove", function (e) {
      if (ui.dragging && e.pointerId === ui.dragPid) { ui.dragF = fracAt(e); dragTime(); }
      else if (e.pointerType === "mouse") ui.hoverF = fracAt(e);
      else return;
      paintSeek(shownPos(), durSec());
    });
    el.addEventListener("pointerleave", function () { if (!ui.dragging) { ui.hoverF = -1; paintSeek(shownPos(), durSec()); } });
    function end(e) {
      if (!ui.dragging || (e.pointerId != null && e.pointerId !== ui.dragPid)) return;
      ui.dragging = false;
      try { el.releasePointerCapture(ui.dragPid); } catch (x) {}
      var d = durSec();
      if (d && e.type !== "pointercancel") seekTo(ui.dragF * d);
      ui.hoverF = e.pointerType === "mouse" && e.type === "pointerup" ? fracAt(e) : -1;
      paintSeek(shownPos(), d);
      wake();
    }
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("lostpointercapture", function (e) { if (ui.dragging) end(e); });
  }
  function dragTime() {
    var d = durSec(), s = ui.dragF * d, t = $(".nfp-time");
    if (t && d) t.textContent = ui.remain ? "-" + fmt(d - s) : fmt(s) + " / " + fmt(d);
  }

  /* ---------- Rafraîchissement ---------- */
  function render() {
    if (!on || !root) return;
    var paused = isPaused(), pos = shownPos(), dur = durSec(), it = cur.item;
    ui.paused = paused;
    $$("[data-a=play]").forEach(function (b) {
      setIcon(b, paused ? "play_arrow" : "pause");
      var t = (paused ? "Lecture" : "Pause") + " (Espace)";
      if (b.title !== t) { b.title = t; b.setAttribute("aria-label", paused ? "Lecture" : "Pause"); }
    });
    if (!ui.dragging) {
      var txt = dur ? (ui.remain ? "-" + fmt(dur - pos) : fmt(pos) + " / " + fmt(dur)) : (pos ? fmt(pos) : "");
      var tm = $(".nfp-time");
      if (tm.textContent !== txt) tm.textContent = txt;
      paintSeek(pos, dur);
    }
    var vol = getVol(), muted = isMuted(), vi = $(".nfp-vol input");
    setIcon($(".nfp-vol [data-a=mute]"), muted || vol === 0 ? "volume_off" : vol < 50 ? "volume_down" : "volume_up");
    if (document.activeElement !== vi && +vi.value !== (muted ? 0 : vol)) vi.value = muted ? 0 : vol;
    setIcon($(".nfp-r [data-a=fs]"), isFs() ? "fullscreen_exit" : "fullscreen");
    var isEp = it && it.Type === "Episode";
    $(".nfp-r [data-a=next]").hidden = !cur.next;
    $(".nfp-r [data-a=eps]").hidden = !(isEp && it.SeriesId);
    $(".nfp-r [data-a=speed]").classList.toggle("on", S.speed !== 1);
    var spd = $(".nfp-r [data-a=speed] em");
    if (spd) spd.textContent = "Vitesse (" + speedTxt(S.speed) + ")";
    // attente : rien en lecture, ou image qui charge
    var v = vid(), waiting = !introState.hold && (!it || !player() || (v && !paused && v.readyState < 3));
    if (waiting) { if (!ui.waitSince) ui.waitSince = Date.now(); } else ui.waitSince = 0;
    root.classList.toggle("wait", !!ui.waitSince && Date.now() - ui.waitSince > 350);
  }

  /* ---------- Passer l'intro, le résumé, le générique ---------- */
  var SEGTXT = { Intro: "Passer l'intro", Recap: "Passer le résumé", Outro: "Passer le générique", Preview: "Passer l'aperçu", Commercial: "Passer la pub" };
  var activeSeg = null;
  function segList() { return cur.segs.length ? cur.segs : cur.chapSegs; }
  function segTick(t) {
    var segs = segList(), hit = null;
    for (var i = 0; i < segs.length; i++) if (t >= segs[i].start - 0.2 && t < segs[i].end - 0.8) { hit = segs[i]; break; }
    if (hit && flagOn("nf_autoskip", false) && !hit.done && (hit.type === "Intro" || hit.type === "Recap") && Date.now() - ui.lastInput > 800) {
      hit.done = true;
      seekTo(hit.end);
      toast(hit.type === "Intro" ? "Intro passée" : "Résumé passé");
      hit = null;
    }
    if (hit && hit.type === "Outro" && cur.next) hit = null;   // la carte « Épisode suivant » s'en occupe
    var b = $(".nfp-skip");
    if (hit) {
      if (activeSeg !== hit) { activeSeg = hit; b.textContent = SEGTXT[hit.type] || "Passer"; }
      b.classList.add("on");
    } else hideSkip();
  }
  function hideSkip() { activeSeg = null; var b = $(".nfp-skip"); if (b) b.classList.remove("on"); }
  function skipNow() {
    if (activeSeg) { var s = activeSeg; s.done = true; hideSkip(); seekTo(s.end); }
    else toast("Rien à passer ici");
  }

  /* ---------- Épisode suivant ---------- */
  // la carte apparaît au début du générique (segment ou chapitre), sinon peu avant la fin
  function nextFrom(dur) {
    var segs = segList();
    for (var i = 0; i < segs.length; i++) if (segs[i].type === "Outro" && segs[i].start > dur * 0.5) return { at: segs[i].start, outro: true };
    return { at: Math.max(0, dur - (dur > 600 ? 25 : 15)), outro: false };
  }
  function nextTick(t, dur) {
    var box = $(".nfp-next"), n = cur.next;
    var show = !!n && dur > 60 && nextState.dismissed !== cur.id && !introState.hold && !still.open;
    var f = show ? nextFrom(dur) : null;
    if (show && (t < f.at || dur - t <= 0.4)) show = false;
    if (!show) { if (box.classList.contains("on")) hideNext(); return; }
    if (S.sleepEnd && !isPaused()) { call("pause"); setSleep("off", true); toast("Bonne nuit"); return; }
    if (box.getAttribute("data-id") !== n.Id) {
      box.innerHTML =
        '<div class="nfp-next-media" style="background-image:url(&quot;' + escA(epImg(n)) + '&quot;)"><span class="nfp-next-play">' + icon("play_arrow") + "</span>" +
          '<div class="nfp-next-bar"><i></i></div></div>' +
        '<div class="nfp-next-in"><small class="nfp-next-cd">Épisode suivant</small><b>' + esc(epCode(n) + " · " + n.Name) + "</b>" +
          (n.Overview ? "<p>" + esc(n.Overview) + "</p>" : "") +
          '<div class="nfp-next-acts"><button type="button" class="go" data-nx="go">' + icon("skip_next") + "Épisode suivant</button>" +
          '<button type="button" class="stay" data-nx="stay">' + (f.outro ? "Regarder le générique" : "Masquer") + "</button></div></div>";
      box.setAttribute("data-id", n.Id);
    }
    box.classList.add("on");
    var autoOn = flagOn("nf_autonext"), total = Math.min(NEXT_COUNT, Math.max(1, dur - f.at - 0.5));
    var left = Math.max(0, Math.ceil(total - (t - f.at)));
    var bar = box.querySelector(".nfp-next-bar i"), cd = box.querySelector(".nfp-next-cd");
    if (bar) bar.style.width = (autoOn ? Math.min(100, (t - f.at) / total * 100) : 0) + "%";
    if (cd) cd.innerHTML = autoOn ? (left > 0 ? "Épisode suivant dans <b>" + left + " s</b>" : "Lancement…") : "Épisode suivant";
    if (autoOn && left <= 0 && !isPaused() && nextState.went !== cur.id) {
      // déjà deux épisodes lancés tout seuls, sans que personne ne touche à rien : on demande avant le suivant
      if (auto.count >= 2 && flagOn("nf_stillwatch")) askStill(); else goNext(true);
    }
  }
  function hideNext() {
    var b = $(".nfp-next");
    if (b) { b.classList.remove("on"); b.removeAttribute("data-id"); }
  }
  function goNext(isAuto) {
    var n = cur.next, m = findPM(), p = player(), a = api();
    if (!n || !m || !a) { toast("Pas d'épisode suivant"); return; }
    nextState.went = cur.id;
    if (isAuto) auto.count++; else auto.count = 0;
    hideNext();
    function direct() { try { m.play({ ids: [n.Id], serverId: a.serverId() }); } catch (e) { toast("Impossible de passer au suivant"); } }
    // l'épisode suivant est déjà dans la file de Jellyfin : on avance dans la file
    try {
      Promise.resolve(m.getPlaylist(p)).then(function (pl) {
        var i = m.getCurrentPlaylistIndex(p);
        if (pl && i >= 0 && pl[i + 1] && pl[i + 1].Id === n.Id) m.nextTrack(p); else direct();
      }).catch(direct);
    } catch (e) { direct(); }
  }

  /* ---------- « Vous regardez toujours ? » ---------- */
  function askStill() {
    nextState.went = cur.id;
    hideNext();
    call("pause");
    var it = cur.item, name = it ? (it.SeriesName || it.Name) : "";
    var el = $(".nfp-still");
    el.innerHTML = '<div class="nfp-still-in"><h2>Vous regardez toujours «\u00a0' + esc(name) + "\u00a0»\u00a0?</h2>" +
      '<div class="nfp-still-acts"><button type="button" class="go" data-still="go">' + icon("play_arrow") + "Continuer</button>" +
      '<button type="button" class="stay" data-still="back">Retour</button></div></div>';
    el.classList.add("on");
    root.classList.add("asking");
    still.open = true;
    hidePaused();
    setTimeout(function () { var b = el.querySelector(".go"); if (b) b.focus(); }, 50);
  }
  function closeStill(goOn) {
    var el = $(".nfp-still");
    if (el) el.classList.remove("on");
    if (root) root.classList.remove("asking");
    still.open = false;
    auto.count = 0;
    if (!goOn) { goBack(); return; }
    if (cur.next) goNext(false); else call("unpause");
  }

  /* ---------- Écran de pause ---------- */
  function pauseTick(paused, t) {
    if (!paused) { hidePaused(); return; }
    if (root.classList.contains("pausing") || !flagOn("nf_pausescreen") || introState.hold || still.open || ui.pop || ui.dragging || helpOpen()) return;
    if (!cur.item || t < 1 || Date.now() - ui.lastInput < 5000) return;
    var it = cur.item, isEp = it.Type === "Episode";
    var title = isEp ? (it.SeriesName || it.Name) : it.Name;
    var sub = isEp ? epCode(it) + " · " + it.Name : [it.ProductionYear, it.OfficialRating].filter(Boolean).join(" · ");
    $(".nfp-paused-in").innerHTML = "<small>Vous regardez</small><h2>" + esc(title) + "</h2>" + (sub ? "<h3>" + esc(sub) + "</h3>" : "") +
      (it.Overview ? "<p>" + esc(it.Overview) + "</p>" : "");
    root.classList.add("pausing");
    closePop();
  }
  function hidePaused() { if (root) root.classList.remove("pausing"); }

  /* ---------- Minuteur de sommeil ---------- */
  function setSleep(mode, silent) {
    S.sleepAt = 0; S.sleepEnd = false; S.sleepFading = false; S.sleepMin = null;
    if (typeof mode === "number") { S.sleepAt = Date.now() + mode * 60000; S.sleepMin = mode; if (!silent) toast("Pause dans " + (mode >= 60 ? SLEEP.filter(function (s) { return s[0] === mode; })[0][1] : mode + " min")); }
    else if (mode === "end") { S.sleepEnd = true; if (!silent) toast("Pause à la fin de l'épisode"); }
    else if (!silent) toast("Minuteur désactivé");
  }
  function sleepTick(t, dur) {
    if (S.sleepAt && Date.now() >= S.sleepAt && !S.sleepFading) {
      S.sleepFading = true;
      var v0 = getVol(), n = 0;
      var iv = setInterval(function () {
        n++;
        call("setVolume", Math.round(v0 * (1 - n / 20)));
        if (n >= 20) { clearInterval(iv); call("pause"); call("setVolume", v0); setSleep("off", true); toast("Bonne nuit"); }
      }, 250);
    } else if (S.sleepEnd && !cur.next && dur && dur - t < 1.5 && !isPaused()) { call("pause"); setSleep("off", true); toast("Bonne nuit"); }
  }

  /* ---------- Statistiques ---------- */
  var REASONS = { ContainerNotSupported: "conteneur", VideoCodecNotSupported: "codec vidéo", AudioCodecNotSupported: "codec audio",
    SubtitleCodecNotSupported: "sous-titres", AudioIsExternal: "audio externe", SecondaryAudioNotSupported: "piste audio",
    VideoBitrateNotSupported: "débit vidéo", AudioBitrateNotSupported: "débit audio", ContainerBitrateExceedsLimit: "débit (limite de qualité)",
    AudioChannelsNotSupported: "canaux audio", VideoResolutionNotSupported: "résolution", VideoRangeTypeNotSupported: "HDR",
    VideoFramerateNotSupported: "images/s", DirectPlayError: "erreur de lecture directe" };
  function stats() {
    var el = $(".nfp-stats");
    if (!el || !S.stats) return;
    var ms = call("currentMediaSource") || {}, streams = ms.MediaStreams || [], v = vid(), ai = call("getAudioStreamIndex");
    var vs = streams.filter(function (s) { return s.Type === "Video"; })[0] || {};
    var as = streams.filter(function (s) { return s.Index === ai; })[0] || streams.filter(function (s) { return s.Type === "Audio"; })[0] || {};
    var method = call("playMethod"), q = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null, tc = statsState.tc;
    var t = posSec(), dur = durSec(), end = new Date(Date.now() + Math.max(0, dur - t) / (S.speed || 1) * 1000), ahead = 0;
    (call("getBufferedRanges") || []).forEach(function (r) { if (r.start / 1e7 <= t + 1 && r.end / 1e7 > t) ahead = Math.max(ahead, r.end / 1e7 - t); });
    var L = [
      ["Lecture", method === "Transcode" ? "Transcodage" : method === "DirectStream" ? "Flux direct (remuxage)" : "Lecture directe"],
      tc && tc.TranscodeReasons && tc.TranscodeReasons.length ? ["Raison", tc.TranscodeReasons.map(function (r) { return REASONS[r] || r; }).join(", ")] : null,
      ["Conteneur", String(ms.Container || "?").toUpperCase() + (ms.Bitrate ? " · " + mbps(ms.Bitrate) : "")],
      ["Vidéo", [codecTxt(vs.Codec), vs.Width ? vs.Width + "×" + vs.Height : "", vs.VideoRangeType || vs.VideoRange || "",
        vs.RealFrameRate ? String(Math.round(vs.RealFrameRate * 100) / 100).replace(".", ",") + " i/s" : ""].filter(Boolean).join(" · ")],
      tc ? ["Transcodé", [codecTxt(tc.VideoCodec), codecTxt(tc.AudioCodec), tc.Bitrate ? mbps(tc.Bitrate) : "", tc.Framerate ? tc.Framerate + " i/s" : "",
        tc.CompletionPercentage ? Math.round(tc.CompletionPercentage) + " % prêt" : ""].filter(Boolean).join(" · ")] : null,
      ["Audio", [codecTxt(as.Codec), chanTxt(as), langName(as.Language)].filter(Boolean).join(" · ")],
      ["Image", v ? v.videoWidth + "×" + v.videoHeight + " → " + v.clientWidth + "×" + v.clientHeight : "?"],
      q ? ["Images", q.droppedVideoFrames + " perdues / " + q.totalVideoFrames] : null,
      ["Tampon", ahead.toFixed(1).replace(".", ",") + " s"],
      ["Vitesse", speedTxt(S.speed)],
      ["Position", fmt(t) + " / " + fmt(dur)],
      ["Miniatures", cur.trick ? "trickplay " + cur.trick.w + " px" : cur.chapters.some(function (c) { return c.ImageTag; }) ? "images des chapitres" : "aucune (à générer sur le serveur)"],
      ["Fin à", pad(end.getHours()) + ":" + pad(end.getMinutes())]
    ].filter(Boolean);
    el.innerHTML = "<b>Statistiques</b>" + L.map(function (l) { return "<div><span>" + l[0] + "</span>" + esc(l[1]) + "</div>"; }).join("");
    var a = api();
    if (a && Date.now() - statsState.at > 3000) {
      statsState.at = Date.now();
      a.getJSON(a.getUrl("Sessions", { DeviceId: a.deviceId() })).then(function (list) {
        var s = (list || []).filter(function (x) { return x.NowPlayingItem; })[0];
        statsState.tc = s && s.TranscodingInfo ? s.TranscodingInfo : null;
      }).catch(function () {});
    }
  }

  /* ---------- Intro JELLYFLIX au lancement d'un film ou d'un épisode ---------- */
  function maybeIntro() {
    if (LS.get("nf_intro_play", "1") === "0" || !window.nfPlayIntro) return;
    if (posSec() > 30) return;                                   // reprise en cours de route : pas d'intro
    var now = Date.now();
    if (now - introState.last < 30000) return;                   // pas deux fois de suite
    introState.last = now;
    introState.hold = true;
    call("pause");
    var v = vid();
    window.nfPlayIntro({ mode: "play", container: v ? v.parentElement : null, onDone: function () {
      introState.hold = false;
      if (on) call("unpause");
    } });
  }

  /* ---------- Clavier ---------- */
  function onKey(e) {
    if (!on || e.ctrlKey || e.metaKey || e.altKey || trickOpen()) return;
    var t = e.target, k = e.key, low = k && k.length === 1 ? k.toLowerCase() : k;
    if (t && (/^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === "INPUT" && t.type !== "range") || t.isContentEditable)) return;
    if (document.querySelector(".dialogContainer .dialog, .actionSheet")) return;        // une fenêtre de Jellyfin est ouverte
    if ((k === " " || k === "Enter") && t && t.closest && t.closest("#nfp button")) return;  // bouton choisi au clavier
    if (still.open) { if (k === "Escape") { e.preventDefault(); closeStill(false); } return; }
    var done = true;
    if (k === "Escape") { if (helpOpen()) help(false); else if (ui.pop) closePop(); else done = false; }
    else if (k === " " || low === "k") { input(); playPause(true); }
    else if (k === "ArrowLeft" || low === "j") { input(); seekBy(-10, "l"); }
    else if (k === "ArrowRight" || low === "l") { input(); seekBy(10, "r"); }
    else if (k === "ArrowUp" || k === "ArrowDown") {
      if (ui.pop) { done = false; }
      else { input(); setVol(getVol() + (k === "ArrowUp" ? 5 : -5)); toast("Volume " + getVol() + " %"); }
    }
    else if (low === "m") { input(); toggleMute(); }
    else if (low === "f") { input(); fullscreen(); }
    else if (low === "s" && e.shiftKey) { shot(); }
    else if (low === "s") { input(); skipNow(); }
    else if (low === "n") { input(); if (cur.next) goNext(false); else toast("Pas d'épisode suivant"); }
    else if (low === "c") { input(); toggleSubs(); }
    else if (k === "[" ) { input(); setSpeed(S.speed - 0.25); }
    else if (k === "]") { input(); setSpeed(S.speed + 0.25); }
    else if (k === "\\") { input(); setSpeed(1); }
    else if (low === "z") { input(); cycleAspect(); }
    else if (/^[0-9]$/.test(k)) { var d = durSec(); if (d) { input(); seekTo(d * parseInt(k, 10) / 10); toast(parseInt(k, 10) * 10 + " %"); } }
    else if (k === "Home") { input(); seekTo(0); }
    else if (k === "End") { var d2 = durSec(); if (d2) { input(); seekTo(d2 - 3); } }
    else if (low === "i") setStats(!S.stats);
    else if (low === "p") pip();
    else if (low === "g") { var b = $(".nfp-r [data-a=set]"); togglePop("set", b); }
    else if (k === "?") help(!helpOpen());
    else done = false;
    if (done) { e.preventDefault(); e.stopImmediatePropagation(); }
    else activity();
  }


  /* ---------- Miniatures de la barre (administrateurs) ----------
     L'aperçu au survol de la barre vient des images « trickplay » de Jellyfin, désactivées par défaut
     dans chaque bibliothèque. Ce panneau les active et lance leur génération (tâche planifiée de Jellyfin).
     Accès : menu du tableau de bord (section Jellyflix), ou réglages du lecteur quand la vidéo n'en a pas. */
  var trick = { admin: false, uid: null, box: null, poll: 0, libs: [], task: null, busy: false };
  var VIDEO_LIBS = { movies: "Films", tvshows: "Séries", homevideos: "Vidéos personnelles", musicvideos: "Clips", mixed: "Contenu mixte" };
  var TASK_STATUS = { Completed: "terminée", Failed: "échec", Cancelled: "arrêtée", Aborted: "interrompue" };
  var TRICK_CSS = [
    "#nf-trick { position: fixed; inset: 0; z-index: 1350; display: none; align-items: center; justify-content: center; padding: 1rem; background: rgba(0,0,0,.72); color: #fff; }",
    "#nf-trick.on { display: flex; }",
    "#nf-trick .nft-card { position: relative; width: min(560px, 100%); max-height: calc(100vh - 2rem); overflow: auto; padding: 1.8rem 1.8rem 1.4rem; border-radius: 8px; background: #181818; box-shadow: 0 20px 60px rgba(0,0,0,.7); }",
    "#nf-trick h2 { margin: 0 2.4rem .6rem 0; font-size: 1.4rem; font-weight: 700; }",
    "#nf-trick p { margin: 0 0 1rem; color: rgba(255,255,255,.75); font-size: .95rem; line-height: 1.5; }",
    "#nf-trick .nft-x { position: absolute; top: .8rem; right: .8rem; display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 0; border-radius: 50%; background: none; color: #fff; cursor: pointer; }",
    "#nf-trick .nft-x:hover { background: rgba(255,255,255,.1); }",
    "#nf-trick .nft-libs { display: flex; flex-direction: column; margin: 0 0 1.2rem; border-top: 1px solid rgba(255,255,255,.08); }",
    "#nf-trick .nft-lib { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .8rem 0; border: 0; border-bottom: 1px solid rgba(255,255,255,.08); background: none; color: #fff; font: inherit; text-align: left; cursor: pointer; }",
    "#nf-trick .nft-lib span { display: flex; flex-direction: column; }",
    "#nf-trick .nft-lib b { font-weight: 600; }",
    "#nf-trick .nft-lib small { color: rgba(255,255,255,.5); font-size: .8rem; }",
    "#nf-trick .nft-sw { position: relative; flex: none; width: 40px; height: 22px; border-radius: 11px; background: #4d4d4d; transition: background .2s; }",
    "#nf-trick .nft-sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .2s; }",
    "#nf-trick .nft-lib.on .nft-sw { background: var(--nf-red, #e50914); }",
    "#nf-trick .nft-lib.on .nft-sw::after { transform: translateX(18px); }",
    "#nf-trick .nft-bar { height: 4px; margin: 0 0 .6rem; overflow: hidden; border-radius: 2px; background: rgba(255,255,255,.15); }",
    "#nf-trick .nft-bar i { display: block; height: 100%; background: var(--nf-red, #e50914); transition: width .4s; }",
    "#nf-trick .nft-acts { display: flex; flex-wrap: wrap; gap: .6rem; margin: .2rem 0 .4rem; }",
    "#nf-trick .nft-btn { display: inline-flex; align-items: center; gap: .35rem; padding: .55rem 1.2rem; border: 0; border-radius: 4px; background: rgba(109,109,110,.7); color: #fff; font: inherit; font-weight: 600; cursor: pointer; }",
    "#nf-trick .nft-btn.go { background: #fff; color: #000; }",
    "#nf-trick .nft-btn:disabled { opacity: .45; cursor: default; }",
    "#nf-trick .nft-btn .material-icons { font-size: 1.3rem; }",
    "#nf-trick .nft-hint { color: rgba(255,255,255,.5); font-size: .8rem; }",
    "#nf-trick .nft-note { margin: 1rem 0 0; color: rgba(255,255,255,.5); font-size: .82rem; }",
    "#nf-trick button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }"
  ].join("\n");
  function trickAdmin() {
    var a = api(), u = a && a.getCurrentUserId && a.getCurrentUserId();
    if (!u || u === trick.uid || !a.getCurrentUser) return;
    trick.uid = u; trick.admin = false;
    Promise.resolve(a.getCurrentUser()).then(function (usr) {
      if (trick.uid !== u) return;
      trick.admin = !!(usr && usr.Policy && usr.Policy.IsAdministrator);
      if (trick.admin && J.dashboard) J.dashboard.link({ id: "nfp-dash-trick", label: "Miniatures du lecteur", icon: "burst_mode", order: 20, run: openTrick });
    }).catch(function () { trick.uid = null; });
  }
  function trickOpen() { return !!(trick.box && trick.box.classList.contains("on")); }
  function openTrick() {
    if (!api() || !trick.admin) return;
    if (!trick.box) {
      var st = document.createElement("style");
      st.id = "nf-trick-style";
      st.textContent = TRICK_CSS;
      document.head.appendChild(st);
      trick.box = document.createElement("div");
      trick.box.id = "nf-trick";
      trick.box.setAttribute("role", "dialog");
      trick.box.setAttribute("aria-modal", "true");
      trick.box.setAttribute("aria-label", "Miniatures du lecteur");
      document.body.appendChild(trick.box);
      trick.box.addEventListener("click", onTrickClick);
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && trickOpen()) { e.preventDefault(); e.stopImmediatePropagation(); closeTrick(); }
      }, true);
    }
    trick.box.innerHTML = '<div class="nft-card"><p>Chargement…</p></div>';
    trick.box.classList.add("on");
    loadTrick();
    clearInterval(trick.poll);
    trick.poll = setInterval(function () { if (trickOpen()) loadTask(); else clearInterval(trick.poll); }, 2500);
  }
  function closeTrick() {
    if (trick.box) { trick.box.classList.remove("on"); trick.box.innerHTML = ""; }
    clearInterval(trick.poll);
    // la vidéo en cours a peut-être reçu ses miniatures entre-temps
    var a = api(), id = cur.id;
    if (on && id && !cur.trick && a) a.getItem(a.getCurrentUserId(), id).then(function (full) { if (cur.id === id) cur.trick = trickOf(full); }).catch(function () {});
  }
  function taskOf(list) { return (list || []).filter(function (x) { return x.Key === "RefreshTrickplayImages"; })[0] || null; }
  function loadTrick() {
    var a = api();
    Promise.all([a.getJSON(a.getUrl("Library/VirtualFolders")), a.getJSON(a.getUrl("ScheduledTasks"))]).then(function (r) {
      trick.libs = (r[0] || []).filter(function (l) { return VIDEO_LIBS[l.CollectionType || "mixed"]; });
      trick.task = taskOf(r[1]);
      if (trickOpen()) drawTrick();
    }).catch(function () {
      if (trickOpen()) trick.box.innerHTML = '<div class="nft-card"><p>Impossible de lire les bibliothèques du serveur.</p><div class="nft-acts"><button type="button" class="nft-btn" data-t="close">Fermer</button></div></div>';
    });
  }
  function loadTask() {
    var a = api();
    a.getJSON(a.getUrl("ScheduledTasks")).then(function (l) { trick.task = taskOf(l); drawTask(); }).catch(function () {});
  }
  function libOn(l) { return !!(l.LibraryOptions && l.LibraryOptions.EnableTrickplayImageExtraction); }
  function drawTrick() {
    trick.box.innerHTML = '<div class="nft-card">' +
      '<button type="button" class="nft-x" data-t="close" aria-label="Fermer">' + icon("close") + "</button>" +
      "<h2>Miniatures de la barre de lecture</h2>" +
      "<p>Au survol de la barre de temps, le lecteur montre l'image du moment visé, comme sur Netflix ou YouTube. " +
      "Jellyfin doit d'abord fabriquer ces miniatures (« trickplay ») pour chaque vidéo : activez-les pour vos bibliothèques, puis lancez la génération.</p>" +
      '<div class="nft-libs">' + (trick.libs.length ? trick.libs.map(function (l) {
        var isOn = libOn(l), kind = VIDEO_LIBS[l.CollectionType || "mixed"];
        return '<button type="button" class="nft-lib' + (isOn ? " on" : "") + '" data-t="lib" data-id="' + escA(l.ItemId) + '" role="switch" aria-checked="' + isOn + '">' +
          "<span><b>" + esc(l.Name) + "</b>" + (kind.toLowerCase() !== String(l.Name).toLowerCase() ? "<small>" + kind + "</small>" : "") + '</span><i class="nft-sw"></i></button>';
      }).join("") : "<p>Aucune bibliothèque de vidéos.</p>") + "</div>" +
      '<div class="nft-task"></div>' +
      '<p class="nft-note">La première génération est longue : chaque vidéo est parcourue en entier (plus rapide avec l\'accélération matérielle). ' +
      "Ensuite, les vidéos ajoutées sont traitées pendant les analyses de la bibliothèque.</p></div>";
    drawTask();
  }
  function drawTask() {
    var el = trick.box && trick.box.querySelector(".nft-task");
    if (!el) return;
    var tk = trick.task, anyOn = trick.libs.some(libOn);
    if (!tk) { el.innerHTML = "<p>Tâche « Générer les images trickplay » introuvable sur ce serveur.</p>"; return; }
    var running = tk.State === "Running" || tk.State === "Cancelling", pct = Math.round(tk.CurrentProgressPercentage || 0), last = tk.LastExecutionResult, txt;
    if (running) txt = tk.State === "Cancelling" ? "Arrêt en cours…" : "Génération en cours : <b>" + pct + " %</b>";
    else if (last && last.EndTimeUtc) {
      txt = "Dernière génération : " + esc(new Date(last.EndTimeUtc).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })) +
        (last.Status && last.Status !== "Completed" ? " (" + (TASK_STATUS[last.Status] || esc(last.Status)) + ")" : "");
    } else txt = "Génération jamais lancée.";
    el.innerHTML = (running ? '<div class="nft-bar"><i style="width:' + pct + '%"></i></div>' : "") + "<p>" + txt + "</p>" +
      '<div class="nft-acts">' + (running ? '<button type="button" class="nft-btn" data-t="stop">' + icon("stop") + "Arrêter</button>" :
        '<button type="button" class="nft-btn go" data-t="run"' + (anyOn ? "" : " disabled") + ">" + icon("play_arrow") + "Lancer la génération</button>") +
      '<button type="button" class="nft-btn" data-t="close">Fermer</button></div>' +
      (anyOn || running ? "" : '<small class="nft-hint">Activez au moins une bibliothèque.</small>');
  }
  function onTrickClick(e) {
    if (e.target === trick.box) { closeTrick(); return; }
    var b = e.target.closest("[data-t]"), a = api();
    if (!b || !a) return;
    var k = b.getAttribute("data-t");
    if (k === "close") { closeTrick(); return; }
    if (trick.busy) return;
    if (k === "lib") {
      var l = trick.libs.filter(function (x) { return x.ItemId === b.getAttribute("data-id"); })[0];
      if (!l) return;
      var now = !libOn(l), opts = Object.assign({}, l.LibraryOptions, { EnableTrickplayImageExtraction: now, ExtractTrickplayImagesDuringLibraryScan: now });
      trick.busy = true;
      b.classList.toggle("on", now);
      b.setAttribute("aria-checked", String(now));
      Promise.resolve(a.ajax({ type: "POST", url: a.getUrl("Library/VirtualFolders/LibraryOptions"), data: JSON.stringify({ Id: l.ItemId, LibraryOptions: opts }), contentType: "application/json" }))
        .then(function () { l.LibraryOptions = opts; })
        .catch(function () { b.classList.toggle("on", !now); b.setAttribute("aria-checked", String(!now)); if (J.toast) J.toast("Réglage non enregistré"); })
        .then(function () { trick.busy = false; drawTask(); });
      return;
    }
    if ((k === "run" || k === "stop") && trick.task) {
      trick.busy = true;
      Promise.resolve(a.ajax({ type: k === "run" ? "POST" : "DELETE", url: a.getUrl("ScheduledTasks/Running/" + trick.task.Id) }))
        .catch(function () { if (J.toast) J.toast(k === "run" ? "Impossible de lancer la génération" : "Impossible d'arrêter la génération"); })
        .then(function () { trick.busy = false; setTimeout(loadTask, 500); });
    }
  }

  /* ---------- Mise en route ---------- */
  function activate() {
    build();
    layout();
    on = true;
    document.documentElement.classList.add("nfp-on");
    ui.lastInput = Date.now();
    wake();
  }
  function deactivate() {
    on = false;
    document.documentElement.classList.remove("nfp-on", "nfp-ui");
    if (root) {
      closePop(); help(false); hidePaused(); hideSkip(); hideNext();
      root.classList.remove("ui", "wait", "asking", "intro");
      $(".nfp-still").classList.remove("on");
    }
    ui.shown = false; still.open = false;
    cur = blankCur();
    S.speed = 1; S.sleepAt = 0; S.sleepEnd = false;
    nextState = { dismissed: null, went: null };
  }
  var statN = 0;
  function tick() {
    var inP = inPlayer();
    document.body.classList.toggle("nf-video", inP);
    trickAdmin();
    var want = inP && flagOn("nf_player") && !!findPM();
    if (want && !on) activate();
    else if (!want && on) deactivate();
    if (!on) return;
    var it = null;
    if (player()) { it = call("currentItem"); }
    if (it && it.Id && it.Id !== cur.id) loadItem(it);
    if (it && cur.id) {
      var t = posSec(), dur = durSec(), paused = isPaused();
      if (introState.pending && !paused && t > 0.05) { introState.pending = false; maybeIntro(); }
      root.classList.toggle("intro", introState.hold);
      segTick(t);
      nextTick(t, dur);
      sleepTick(t, dur);
      pauseTick(paused, t);
      if (S.stats && ++statN % 4 === 0) stats();
      if (ui.shown !== ui.cuesUp || ++ui.cueN % 8 === 0) { ui.cuesUp = ui.shown; liftCues(ui.shown && !root.classList.contains("pausing")); }
      applyImg();
    }
    render();
  }

  window.addEventListener("keydown", onKey, true);
  document.addEventListener("pointermove", function (e) { if (on && e.pointerType === "mouse") activity(); }, true);
  document.addEventListener("fullscreenchange", function () { if (on) { render(); setTimeout(place, 50); } });
  window.addEventListener("resize", function () { if (on) { layout(); place(); } });
  window.addEventListener("hashchange", function () { setTimeout(tick, 30); });
  setInterval(tick, 250);

  // pour les autres modules et les tests
  window.nfPlayer = { active: function () { return on; }, engine: findPM, help: help, thumbnails: openTrick, state: function () { return { auto: auto, cur: cur, ui: ui, S: S }; } };
})();
