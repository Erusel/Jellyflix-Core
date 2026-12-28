/* ============================================================
   JELLYFLIX CORE - panneau de réglages ⚙ et comportements communs
   - panneau ⚙ : couleur d'accent, taille des affiches, puis les options
     ajoutées par chaque module installé (Jellyflix.settings)
   - petit message en bas de l'écran : Jellyflix.toast("…")
   - raccourcis clavier : / (rechercher), H (accueil), ? (panneau) + ceux des modules
   - barre du haut qui devient opaque au scroll (body.nf-scrolled)
   - body.nf-video pendant la lecture d'une vidéo
   (repris de l'ancien jellyflix-plus.js)
   ============================================================ */
(function () {
  "use strict";

  var J = window.Jellyflix;
  var LS = { get: J.flag, set: J.setFlag };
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

  #nf-fab { position: fixed; right: 18px; bottom: 18px; z-index: 9998; width: 46px; height: 46px; border-radius: 50%;
    border: 0; background: var(--nf-red, #e50914); color: #fff; font-size: 1.35rem; cursor: pointer;
    box-shadow: 0 6px 20px rgba(0,0,0,.6); opacity: .8; transition: transform .25s, opacity .2s; }
  #nf-fab:hover { opacity: 1; transform: rotate(60deg); }
  #nf-panel { position: fixed; right: 18px; bottom: 74px; z-index: 9998; width: 310px; max-height: 80vh; overflow-y: auto;
    background: #181818; border: 1px solid #333; border-radius: 12px; padding: 1rem 1.2rem; color: #fff;
    box-shadow: 0 20px 60px rgba(0,0,0,.85); font-size: .9rem; display: none; }
  #nf-panel.open { display: block; }
  #nf-panel h3 { margin: 0 0 .8rem; font-family: "Bebas Neue", Impact, sans-serif; font-size: 1.6rem;
    letter-spacing: 2px; color: var(--nf-red, #e50914); }
  #nf-panel h4 { margin: 1rem 0 .4rem; font-size: .75rem; text-transform: uppercase; letter-spacing: 1px; color: #999; }
  .nf-swatches, .nf-seg { display: flex; gap: .5rem; flex-wrap: wrap; }
  .nf-sw { width: 28px; height: 28px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; }
  .nf-sw.on { border-color: #fff; }
  .nf-segbtn { flex: 1; padding: .45rem .3rem; border-radius: 6px; border: 1px solid #444; background: #222; color: #ccc;
    cursor: pointer; font-size: .85rem; }
  .nf-segbtn.on { background: var(--nf-red, #e50914); border-color: var(--nf-red, #e50914); color: #fff; }
  .nf-row { display: flex; align-items: center; justify-content: space-between; padding: .35rem 0; cursor: pointer; }
  .nf-row input { accent-color: var(--nf-red, #e50914); width: 18px; height: 18px; }
  .nf-keys { color: #bbb; line-height: 1.9; }
  .nf-keys kbd { background: #2a2a2a; border: 1px solid #444; border-radius: 4px; padding: .05rem .45rem; margin-right: .4rem;
    font-family: inherit; color: #fff; }
  body.nf-video #nf-fab, body.nf-video #nf-panel { display: none !important; }
  #nf-panel { width: min(310px, calc(100vw - 36px)); }
  @media (hover: none) and (pointer: coarse) { .nf-keys, .nf-keys-h { display: none; } }
  `;
  var st = document.createElement("style");
  st.id = "nf-plus-style";
  st.textContent = css;
  document.head.appendChild(st);

  /* ============================================================
     RÉGLAGES : accent + densité
     ============================================================ */
  var ACCENTS = [
    ["Rouge", "#e50914"], ["Bleu", "#2e7cf6"], ["Vert", "#1db954"],
    ["Violet", "#9b5cff"], ["Orange", "#ff7a1a"], ["Rose", "#ff3d8b"]
  ];

  function applyAccent(c) {
    document.documentElement.style.setProperty("--nf-red", c);
  }
  function applyDensity(d) {
    if (d === "normal") document.documentElement.removeAttribute("data-nf-density");
    else document.documentElement.setAttribute("data-nf-density", d);
  }
  applyAccent(LS.get("nf_accent", "#e50914"));
  applyDensity(LS.get("nf_density", "normal"));

  var panel, fab;

  function buildPanel() {
    if (document.getElementById("nf-fab")) return;

    fab = document.createElement("button");
    fab.id = "nf-fab";
    fab.title = "Réglages Jellyflix";
    fab.innerHTML = "&#9881;";
    fab.addEventListener("click", function () { panel.classList.toggle("open"); });

    panel = document.createElement("div");
    panel.id = "nf-panel";

    var html = "<h3>JELLYFLIX</h3><h4>Couleur d'accent</h4><div class='nf-swatches'>";
    var cur = LS.get("nf_accent", "#e50914");
    ACCENTS.forEach(function (a) {
      html += "<button class='nf-sw" + (a[1] === cur ? " on" : "") + "' data-c='" + a[1] +
        "' title='" + a[0] + "' style='background:" + a[1] + "'></button>";
    });
    html += "</div><h4>Taille des affiches (listes)</h4><div class='nf-seg'>";
    var curD = LS.get("nf_density", "normal");
    [["compact", "Petites"], ["normal", "Normales"], ["large", "Grandes"]].forEach(function (d) {
      html += "<button class='nf-segbtn" + (d[0] === curD ? " on" : "") + "' data-d='" + d[0] + "'>" + d[1] + "</button>";
    });
    html += "</div><div class='nf-ext'></div>";
    panel.innerHTML = html;

    panel.querySelectorAll(".nf-sw").forEach(function (b) {
      b.addEventListener("click", function () {
        var c = b.getAttribute("data-c");
        LS.set("nf_accent", c); applyAccent(c);
        panel.querySelectorAll(".nf-sw").forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });
    panel.querySelectorAll(".nf-segbtn[data-d]").forEach(function (b) {
      b.addEventListener("click", function () {
        var d = b.getAttribute("data-d");
        LS.set("nf_density", d); applyDensity(d);
        panel.querySelectorAll(".nf-segbtn[data-d]").forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });
    renderExt();

    document.body.appendChild(panel);
    document.body.appendChild(fab);
  }

  // Options ajoutées par les modules (Jellyflix.settings) : redessinées dès qu'un module en ajoute une
  function renderExt() {
    var box = panel && panel.querySelector(".nf-ext");
    if (!box) return;
    var L = J.settings.list(), html = "";
    if (L.toggles.length) html += "<h4>Fonctions</h4>" + L.toggles.map(function (t) { return toggleRow(t.key, t.label); }).join("");
    L.buttons.forEach(function (b) {
      html += "<button class='nf-segbtn' id='" + b.id + "' style='width:100%;margin-top:.6rem'>" + b.label + "</button>";
    });
    if (L.shortcuts.length) {
      html += "<h4 class='nf-keys-h'>Raccourcis clavier</h4><div class='nf-keys'>" + L.shortcuts.map(function (s) {
        return "<div><kbd>" + J.esc(s.key) + "</kbd>" + s.label + "</div>";
      }).join("") + "</div>";
    }
    box.innerHTML = html;

    box.querySelectorAll(".nf-row input").forEach(function (inp) {
      inp.addEventListener("change", function () {
        var k = inp.getAttribute("data-k");
        LS.set(k, inp.checked ? "1" : "0");
        var t = L.toggles.filter(function (x) { return x.key === k; })[0];
        if (!t || t.reload !== false) {
          toast("Rechargement…");
          setTimeout(function () { location.reload(); }, 600);
        }
      });
    });
    L.buttons.forEach(function (b) {
      var el = box.querySelector("[id='" + b.id + "']");
      if (el) el.addEventListener("click", function () { panel.classList.remove("open"); b.onClick(); });
    });
  }
  J.settings.onChange(renderExt);

  function toggleRow(key, label) {
    return "<label class='nf-row'><span>" + label + "</span><input type='checkbox' data-k='" + key + "'" +
      (LS.get(key, "1") !== "0" ? " checked" : "") + "></label>";
  }

  /* ============================================================
     RACCOURCIS + BARRE QUI S'OPACIFIE
     ============================================================ */
  J.settings.shortcut({ key: "/", label: "Rechercher", order: 10, run: function (e) { e.preventDefault(); location.hash = "#/search"; } });
  J.settings.shortcut({ key: "H", label: "Accueil", order: 30, run: function () { location.hash = "#/home"; } });

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (/^#\/video/.test(location.hash)) return;
    if (e.key === "?") { buildPanel(); panel.classList.toggle("open"); return; }
    var k = String(e.key || "").toLowerCase();
    J.settings.list().shortcuts.forEach(function (s) {
      if (s.run && String(s.key).toLowerCase() === k) s.run(e);
    });
  });

  window.addEventListener("scroll", function (e) {
    var y = (e.target && e.target.scrollTop) || window.scrollY || document.documentElement.scrollTop || 0;
    document.body.classList.toggle("nf-scrolled", y > 40);
  }, true);

  /* ---------- Boucle principale ---------- */
  var pending = false;
  function tick() {
    pending = false;
    document.body.classList.toggle("nf-video", /^#\/video/.test(location.hash));
    buildPanel();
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
  setTimeout(tick, 1000);
})();
