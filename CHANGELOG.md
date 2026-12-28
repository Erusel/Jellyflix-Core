# Changelog

## [1.0.0] - 2026-12-28

- Première version en vrai plugin Jellyfin : remplace l'ancien bundle collé dans JS Injector.
- Injection automatique des scripts Jellyflix dans le client web, sans JS Injector ni File Transformation.
- Bundle unique `/Jellyflix/client.js` : modules détectés automatiquement, chargés dans l'ordre, chacun isolé par un `try / catch`.
- Panneau ⚙, toast, raccourcis et barre au scroll repris de `jellyflix-plus.js` ; les modules y ajoutent leurs options via `Jellyflix.settings`.
- `jellyflix-compat.js` et `jellyflix-manage.js` repris sans changement.
- Moteur commun pour les bandes-annonces YouTube (il était recopié dans trois scripts).
- Page *Paramètres* du plugin : liste des modules détectés.
