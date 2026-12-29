/* ============================================================
   JELLYFLIX CORE - comportements communs
   - apparence : couleur d'accent et taille des affiches (Jellyflix.appearance),
     choisies dans Réglages → Jellyflix
   - petit message en bas de l'écran : Jellyflix.toast("…")
   - raccourcis clavier : / (rechercher), H (accueil), ? (réglages) + ceux des modules
   - barre du haut qui devient opaque au scroll (body.nf-scrolled)
   - body.nf-video pendant la lecture d'une vidéo
   - une seule barre de défilement : quand une surcouche plein écran qui défile elle-même
     est ouverte (accueil Jellyflix, fiche, planning…), la page du dessous ne défile plus
   (repris de l'ancien jellyflix-plus.js)
   ============================================================ */
(function () {
  "use strict";

  var J = window.Jellyflix;
  function toast(msg) {
    var t = document.createElement("div");
    t.className = "nf-toast";
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add("in"); });
    setTimeout(function () { t.classList.remove("in"); setTimeout(function () { t.remove(); }, 300); }, 2200);
  }
  J.toast = toast;

  /* ---------- Styles ---------- */
  var css = `
  .nf-toast { position: fixed; left: 50%; bottom: 40px; transform: translate(-50%, 20px); z-index: 100000;
    background: #fff; color: #000; font-weight: 600; padding: .7rem 1.4rem; border-radius: 6px;
    opacity: 0; transition: opacity .3s, transform .3s; box-shadow: 0 8px 30px rgba(0,0,0,.6); }
  .nf-toast.in { opacity: 1; transform: translate(-50%, 0); }
  html.nf-lock, html.nf-lock body { overflow: hidden !important; }
  `;
  var st = document.createElement("style");
  st.id = "nf-plus-style";
  st.textContent = css;
  document.head.appendChild(st);

  /* ============================================================
     APPARENCE : accent + taille des affiches
     ============================================================ */
  var ACCENTS = [
    ["Rouge", "#e50914"], ["Bleu", "#2e7cf6"], ["Vert", "#1db954"],
    ["Violet", "#9b5cff"], ["Orange", "#ff7a1a"], ["Rose", "#ff3d8b"]
  ];
  var DENSITIES = [["compact", "Petites"], ["normal", "Normales"], ["large", "Grandes"]];

  function applyAccent(c) { document.documentElement.style.setProperty("--nf-red", c); }
  function applyDensity(d) {
    if (d === "normal") document.documentElement.removeAttribute("data-nf-density");
    else document.documentElement.setAttribute("data-nf-density", d);
  }
  J.appearance = {
    accents: ACCENTS,
    densities: DENSITIES,
    accent: function () { return J.flag("nf_accent", "#e50914"); },
    density: function () { return J.flag("nf_density", "normal"); },
    setAccent: function (c) { J.setFlag("nf_accent", c); applyAccent(c); },
    setDensity: function (d) { J.setFlag("nf_density", d); applyDensity(d); }
  };
  applyAccent(J.appearance.accent());
  applyDensity(J.appearance.density());

  /* ============================================================
     RACCOURCIS + BARRE QUI S'OPACIFIE
     ============================================================ */
  J.settings.shortcut({ key: "/", label: "Rechercher", order: 10, run: function (e) { e.preventDefault(); location.hash = "#/search"; } });
  J.settings.shortcut({ key: "H", label: "Accueil", order: 30, run: function () { location.hash = "#/home"; } });
  J.settings.shortcut({ key: "?", label: "Réglages Jellyflix", order: 90, run: function () { J.settings.open(); } });

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (/^#\/video/.test(location.hash)) return;
    var k = String(e.key || "").toLowerCase();
    J.settings.list().shortcuts.forEach(function (s) {
      if (s.run && String(s.key).toLowerCase() === k) s.run(e);
    });
  });

  window.addEventListener("scroll", function (e) {
    var y = (e.target && e.target.scrollTop) || window.scrollY || document.documentElement.scrollTop || 0;
    document.body.classList.toggle("nf-scrolled", y > 40);
  }, true);

  /* ---------- Une seule barre de défilement ----------
     Une surcouche fixe qui couvre l'écran et défile elle-même (accueil Jellyflix en mode Modern,
     fiche en fenêtre, planning…) : sans ça, la page du dessous garde sa propre barre et on en voit
     deux côte à côte. Pareil pour une surcouche opaque posée tout en haut (studio, intro).
     Les surcouches sont repérées d'après leur style, quel que soit le module ; le fond fixe de
     Jellyfin (.backgroundContainer) ne compte pas : il ne défile pas et reste dessous. */
  function overlayOpen() {
    var w = window.innerWidth, h = window.innerHeight, kids = document.body.children;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.tagName === "TEMPLATE") continue;
      var cs = getComputedStyle(el);
      if (cs.position !== "fixed" || cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;
      if (cs.pointerEvents === "none") continue;   // calque transparent aux clics (ex. calque du lecteur) : ne bloque rien
      if (!/(auto|scroll)/.test(cs.overflowY) && !(parseInt(cs.zIndex, 10) >= 900)) continue;
      var r = el.getBoundingClientRect();
      if (r.width >= w * 0.9 && r.height >= h * 0.9) return true;
    }
    return false;
  }

  /* ---------- Boucle principale ---------- */
  var pending = false;
  function tick() {
    pending = false;
    document.body.classList.toggle("nf-video", /^#\/video/.test(location.hash));
    var lock = overlayOpen(), html = document.documentElement;
    if (html.classList.contains("nf-lock") !== lock) html.classList.toggle("nf-lock", lock);
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(tick);
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", function () {
    document.body.classList.remove("nf-scrolled");
    setTimeout(schedule, 300);
  });
  window.addEventListener("resize", schedule);
  setInterval(schedule, 700);   // surcouches ouvertes / fermées par une simple classe
  setTimeout(tick, 1000);
})();
