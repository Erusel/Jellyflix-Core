/* ============================================================
   JELLYFLIX CORE - section « Jellyflix » du tableau de bord
   Ajoute, dans le menu de gauche du tableau de bord, une section avec les outils
   des modules (Réglages Jellyflix, Studio métadonnées, Planning…).
   API : Jellyflix.dashboard.link({ id, label, icon, order, run })
     icon : nom d'une icône Material Icons ; run : fonction appelée au clic.
   Les entrées copient le style d'un lien natif du menu, pour s'y fondre.
   Donne aussi au tableau de bord les couleurs du thème (rouge et blanc au lieu du bleu).
   ============================================================ */
(function () {
  "use strict";

  var J = window.Jellyflix;
  var links = [];

  /* ---------- Couleurs du thème sur le tableau de bord ----------
     Jellyfin n'applique pas le CSS personnalisé (le thème) aux pages d'administration :
     ces retouches légères sont donc ici. Le bleu devient rouge (accent) ou blanc (action principale). */
  var st = document.createElement("style");
  st.id = "nf-dash-style";
  st.textContent = `
  /* --- Menu de gauche --- */
  body.dashboardDocument .MuiDrawer-paper {
    border-right: 1px solid #222;
    background: #0c0c0c;
  }
  body.dashboardDocument .MuiDrawer-paper .MuiListSubheader-root {
    background: #0c0c0c;
    color: var(--nf-text-muted, #808080);
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  body.dashboardDocument .MuiDrawer-paper .MuiListItemButton-root {
    position: relative;
    margin: 0 0.5rem;
    border-radius: 6px;
  }
  body.dashboardDocument .MuiDrawer-paper .MuiListItemButton-root:hover {
    background: rgba(255, 255, 255, 0.07);
  }
  body.dashboardDocument .MuiDrawer-paper .MuiListItemButton-root.Mui-selected,
  body.dashboardDocument .MuiDrawer-paper .MuiListItemButton-root.Mui-selected:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  body.dashboardDocument .MuiDrawer-paper .MuiListItemButton-root.Mui-selected::before {
    content: "";
    position: absolute;
    top: 22%;
    bottom: 22%;
    left: 0;
    width: 3px;
    border-radius: 3px;
    background: var(--nf-red, #e50914);
  }
  body.dashboardDocument .MuiDrawer-paper .Mui-selected .MuiListItemText-primary {
    font-weight: 700;
  }
  body.dashboardDocument .MuiDrawer-paper .Mui-selected .MuiListItemIcon-root {
    color: #fff;
  }
  /* --- Boutons --- */
  body.dashboardDocument .MuiButton-containedPrimary {
    background: #fff;
    color: #000;
    box-shadow: none;
  }
  body.dashboardDocument .MuiButton-containedPrimary:hover {
    background: rgba(255, 255, 255, 0.78);
    box-shadow: none;
  }
  body.dashboardDocument .MuiButton-outlinedPrimary {
    border-color: rgba(255, 255, 255, 0.35);
    color: #fff;
  }
  body.dashboardDocument .MuiButton-outlinedPrimary:hover {
    border-color: #fff;
    background: rgba(255, 255, 255, 0.08);
  }
  body.dashboardDocument .MuiButton-textPrimary {
    color: #fff;
  }
  /* --- Liens, interrupteurs, cases, onglets, champs --- */
  body.dashboardDocument .MuiLink-root {
    color: #fff;
    text-decoration-color: currentColor;
  }
  body.dashboardDocument .MuiSwitch-switchBase.Mui-checked {
    color: #fff;
  }
  body.dashboardDocument .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track {
    background: var(--nf-red, #e50914);
    opacity: 1;
  }
  body.dashboardDocument .MuiCheckbox-root.Mui-checked,
  body.dashboardDocument .MuiCheckbox-indeterminate,
  body.dashboardDocument .MuiRadio-root.Mui-checked {
    color: var(--nf-red, #e50914);
  }
  body.dashboardDocument .MuiTabs-indicator {
    background: var(--nf-red, #e50914);
  }
  body.dashboardDocument .MuiTab-root.Mui-selected {
    color: #fff;
  }
  body.dashboardDocument .MuiFormLabel-root.Mui-focused {
    color: #fff;
  }
  body.dashboardDocument .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline {
    border-color: var(--nf-red, #e50914);
  }
  body.dashboardDocument .MuiFilledInput-root::after,
  body.dashboardDocument .MuiInput-root::after {
    border-bottom-color: var(--nf-red, #e50914);
  }
  body.dashboardDocument .MuiChip-colorPrimary,
  body.dashboardDocument .MuiChip-filled.MuiChip-colorPrimary {
    background: var(--nf-red, #e50914);
    color: #fff;
  }
  body.dashboardDocument .MuiLinearProgress-bar {
    background: var(--nf-red, #e50914);
  }
  body.dashboardDocument .MuiCircularProgress-root {
    color: var(--nf-red, #e50914);
  }
  /* --- Cartes sans image (appareils, extensions) : gris neutre au lieu du bleu --- */
  body.dashboardDocument .defaultCardBackground {
    background-color: #2a2a2a;
  }
  /* Icônes du journal d'activité : neutres */
  body.dashboardDocument .MuiAvatar-colorDefault {
    background: #2a2a2a;
    color: #fff;
  }
    `;
  document.head.appendChild(st);

  J.dashboard = {
    link: function (o) {
      if (!o || !o.id || typeof o.run !== "function") return;
      links = links.filter(function (x) { return x.id !== o.id; });
      links.push(o);
      links.sort(function (a, b) { return (a.order || 500) - (b.order || 500); });
      schedule();
    },
    list: function () { return links.slice(); }
  };

  J.dashboard.link({ id: "nf-dash-settings", label: "Réglages Jellyflix", icon: "tune", order: 10, run: function () { J.settings.open(); } });

  function inDashboard() {
    return document.body.classList.contains("dashboardDocument") || /^#!?\/(dashboard|metadata|configurationpage)/.test(location.hash);
  }

  // Le menu affiché : celui qui est visible s'il y en a plusieurs (fixe et escamotable).
  function drawer() {
    var all = document.querySelectorAll(".MuiDrawer-paper");
    for (var i = 0; i < all.length; i++) if (all[i].getClientRects().length) return all[i];
    return all[0] || null;
  }

  function build(paper) {
    // Modèles : une liste native avec sous-titre, et un de ses liens
    var tplList = paper.querySelector("ul.MuiList-subheader:not(#nf-dash)");
    var tplHead = tplList && tplList.querySelector(".MuiListSubheader-root");
    var tplItem = tplList && tplList.querySelector("li.MuiListItem-root");
    if (!tplList || !tplHead || !tplItem || !tplItem.querySelector("a")) return null;

    var box = tplList.cloneNode(false);
    box.id = "nf-dash";
    box.removeAttribute("aria-labelledby");
    var head = tplHead.cloneNode(false);
    head.id = "nf-dash-subheader";
    head.textContent = "Jellyflix";
    box.appendChild(head);
    box.setAttribute("aria-labelledby", head.id);

    links.forEach(function (l) {
      var li = tplItem.cloneNode(true);
      var a = li.querySelector("a");
      a.classList.remove("Mui-selected", "Mui-focusVisible");
      a.removeAttribute("aria-current");
      a.setAttribute("href", "#");
      a.setAttribute("data-nf-dash", l.id);
      var ico = a.querySelector(".MuiListItemIcon-root");
      if (ico) ico.innerHTML = '<span class="material-icons" aria-hidden="true" style="font-size:24px">' + J.esc(l.icon || "extension") + "</span>";
      var txt = a.querySelector(".MuiListItemText-primary") || a.querySelector(".MuiListItemText-root");
      if (txt) txt.textContent = l.label;
      var rip = a.querySelector(".MuiTouchRipple-root");
      if (rip) rip.innerHTML = "";
      // Le clic remonte jusqu'au menu : en fenêtre étroite, Jellyfin le referme lui-même.
      a.addEventListener("click", function (e) { e.preventDefault(); l.run(); });
      box.appendChild(li);
    });
    return box;
  }

  function render() {
    pending = false;
    var box = document.getElementById("nf-dash");
    var paper = inDashboard() && drawer();
    if (!paper || !links.length) { if (box) box.remove(); return; }
    var key = links.map(function (l) { return l.id + ":" + l.label; }).join("|");
    // Les listes sont posées directement dans le menu (grand écran) ou dans une
    // boîte intermédiaire (menu escamotable des fenêtres étroites) : on suit la première.
    var first = paper.querySelector("ul.MuiList-root:not(#nf-dash)");
    var host = first && first.parentNode;
    if (!host) return;
    if (box && box.parentNode === host && box.previousElementSibling === first && box.getAttribute("data-k") === key) return;
    if (box) box.remove();
    box = build(paper);
    if (!box) return;
    box.setAttribute("data-k", key);
    host.insertBefore(box, first.nextSibling);   // juste sous le nom du serveur
  }

  var pending = false;
  function schedule() { if (!pending) { pending = true; requestAnimationFrame(render); } }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", function () { setTimeout(schedule, 60); });
})();
