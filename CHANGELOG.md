# Changelog

## [1.2.0] - 2026-12-28

- Le lecteur vidéo (`350-player.js`) et la cloche des notifications (`800-notif-reglages.js`, `810-notify.js`) font maintenant partie du Core : les plugins Jellyflix Lecteur et Jellyflix Notifications ne sont plus publiés.
- S'ils sont encore installés, leurs scripts sont ignorés (`JellyflixReplaces`) : désinstallez-les.
- Code repris sans changement, à la même place dans le bundle.

## [1.1.0] - 2026-12-28

- Les scripts de tous les modules sont assemblés ensemble, dans l'ordre du numéro qui commence leur nom (`010-base.js`, `350-player.js`, `900-motion.js`…) : c'est l'ordre exact de l'ancien bundle, et les animations passent bien en dernier.
- Nouveau plugin **Jellyflix Interface**, qui réunit Intro, Navigation, Accueil, Fiches et Animations. Si les anciens sont encore installés, leurs scripts sont ignorés (propriété `JellyflixReplaces`), avec un avertissement dans le journal et dans la page *Paramètres*.
- La propriété `JellyflixOrder` des plugins n'est plus utilisée.

## [1.0.0] - 2026-12-28

- Première version en vrai plugin Jellyfin : remplace l'ancien bundle collé dans JS Injector.
- Injection automatique des scripts Jellyflix dans le client web, sans JS Injector ni File Transformation.
- Bundle unique `/Jellyflix/client.js` : modules détectés automatiquement, chargés dans l'ordre, chacun isolé par un `try / catch`.
- Panneau ⚙, toast, raccourcis et barre au scroll repris de `jellyflix-plus.js` ; les modules y ajoutent leurs options via `Jellyflix.settings`.
- `jellyflix-compat.js` et `jellyflix-manage.js` repris sans changement.
- Moteur commun pour les bandes-annonces YouTube (il était recopié dans trois scripts).
- Page *Paramètres* du plugin : liste des modules détectés.
