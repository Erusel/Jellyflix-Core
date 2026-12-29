# Changelog

## [1.5.1] - 2026-12-29

- **Section Jellyflix du tableau de bord absente en fenêtre étroite et sur mobile.** Quand le menu du tableau de bord se replie derrière le bouton ☰, Jellyfin range ses listes dans une boîte intermédiaire ; la section (Réglages Jellyflix, Miniatures du lecteur, Planning, Studio) n'y était pas ajoutée. Elle apparaît maintenant dans les deux menus, et le menu replié se referme quand on choisit une entrée.

## [1.5.0] - 2026-12-29

- **Aperçu au survol de la barre de temps** plus grand, comme sur Netflix ou YouTube : sa taille suit celle de l'écran (jusqu'à 320 px de large), un fond s'affiche pendant le chargement de l'image, et les planches de miniatures voisines sont chargées d'avance.
- Nouveau panneau **Miniatures du lecteur** (administrateurs) pour fabriquer ces aperçus. Jellyfin les tire de ses images « trickplay », désactivées par défaut dans chaque bibliothèque. Le panneau les active bibliothèque par bibliothèque, lance ou arrête leur génération et en suit l'avancement. On l'ouvre depuis le menu du tableau de bord (section Jellyflix), ou depuis les réglages du lecteur quand la vidéo n'a pas encore de miniatures.
- Statistiques du lecteur (touche **I**) : ligne « Miniatures », qui indique d'où vient l'aperçu (trickplay, images des chapitres, ou aucun).

## [1.4.0] - 2026-12-29

- **Nouveau lecteur.** L'interface Jellyflix remplace entièrement les commandes de Jellyfin, au lieu de retoucher la barre native, et pilote directement le moteur de lecture de Jellyfin. Fini les contrôles qui disparaissent, les boutons en double, la barre qui ne suit plus après la 2e vidéo. Si le moteur n'est pas trouvé, ou si l'option *Lecteur Jellyflix* est coupée, le lecteur natif reste en place.
- Barre de progression : chapitres, mémoire tampon, miniatures au survol (trickplay, ou images des chapitres), temps restant ou durée totale au clic.
- Panneau **Audio et sous-titres** : toutes les pistes avec langue, codec et canaux ; sous-titres forcés, externes, malentendants ; taille et décalage des sous-titres.
- Panneau **Épisodes** : saisons de la série, progression de chaque épisode, épisode en cours.
- Panneau **Vitesse**, et **Réglages** : qualité (débit maximal, ou Auto), format de l'image, luminosité / contraste / saturation, minuteur de sommeil (durée, ou fin de l'épisode), options, capture, Picture-in-Picture, raccourcis.
- **Épisode suivant** : carte au début du générique (segment ou chapitre « Générique »), lancement après 12 s ; bouton dans la barre avec aperçu au survol. Après 3 épisodes enchaînés sans rien toucher, « Vous regardez toujours ? » avant le suivant.
- **Passer l'intro / le résumé / le générique** : segments de Jellyfin, sinon chapitres nommés.
- Les sous-titres remontent au-dessus des commandes quand elles sont affichées ; plus petits sur téléphone en portrait.
- Tactile : commandes au centre, deux taps sur un côté = ±10 s (on peut enchaîner), panneaux en bas de l'écran.
- Nouveaux raccourcis : **C** (sous-titres), **Z** (format), **N** (suivant), **G** (réglages), **?** (aide), Début / Fin.
- Nouvelles options dans la carte **Lecteur** de la page Réglages : *Lecteur Jellyflix*, *« Vous regardez toujours ? »*, *Écran de pause*.
- API : `Jellyflix.settings.toggle` accepte `def: false` (interrupteur coupé par défaut) ; `window.nfPlayer`.

## [1.3.2] - 2026-12-29

- **Cadre gris autour des vignettes** : la page Réglages (1.3.0) utilisait les classes `.nf-card` et `.nf-btn`, déjà prises par les cartes des rangées et les boutons du bandeau. Les vignettes paysage avaient donc une marge et un fond gris, et les boutons Lecture / Plus d'infos du bandeau recevaient aussi des règles de la page Réglages. Les classes de la page Réglages sont renommées (`.nf-scard`, `.nf-sbtn`).

## [1.3.1] - 2026-12-29

- **Lecteur : contrôles qui manquaient.** Jellyfin 12 garde plusieurs pages lecteur en mémoire (une seule affichée). Dès la 2e vidéo sans recharger la page, la barre de progression et les boutons Jellyflix restaient accrochés à l'ancienne page, cachée. Le lecteur vise maintenant toujours la page affichée.
- La barre de progression de Jellyfin n'est masquée que si celle de Jellyflix est bien à côté : il reste toujours une barre.
- Double-clic sur les côtés, double tape et touches **J** / **L** (±10 s) : ils ne faisaient rien (erreur « seek is not a function », une variable portait le même nom que la fonction).
- Le calque du lecteur, transparent aux clics, ne bloque plus le défilement de la page.

## [1.3.0] - 2026-12-28

- **Page Réglages refaite** : le bouton ⚙ en bas à droite disparaît. Les réglages Jellyflix sont maintenant dans la page Réglages de Jellyfin (menu du compte → Réglages, ou touche **?**) : profil en tête (photo, « Modifier le profil », « Se déconnecter »), couleur d'accent, taille des affiches, puis les options des modules en cartes (Accueil, Fiches, Navigation, Intro, Notifications…), avec une description pour chacune.
- Les options qui demandent un rechargement portent la mention « au rechargement » et s'appliquent en quittant les réglages (ou tout de suite avec « Appliquer maintenant »).
- Toutes les pages de réglages (Profil, Affichage, Accueil, Lecture, Sous-titres, Contrôles, Connexion rapide) ont un menu latéral commun et un titre ; sur téléphone, le menu devient la liste de la page Réglages, avec un lien retour sur chaque page.
- Barre « Sauvegarder » : dès qu'un champ change, elle reste en bas de l'écran tant que le bouton de Jellyfin n'est pas visible.
- Profil : la photo est cliquable et « Changer la photo » est toujours proposé.
- **Plus de double barre de défilement** : quand une fenêtre plein écran est ouverte (accueil Jellyflix, fiche, planning, studio…), la page derrière ne défile plus.
- Le mode d'affichage Modern est détecté sur toutes les pages de l'utilisateur (réglages, profil…), plus seulement sur les pages de navigation : la barre Jellyflix y est donc aussi.
- Tableau de bord : section **Jellyflix** dans le menu de gauche (Réglages Jellyflix, et les outils des modules : Studio, Planning) à la place des boutons flottants, et couleurs du thème (le bleu devient rouge ou blanc). Jellyfin n'applique pas le CSS personnalisé à l'administration, d'où ces retouches dans le Core.
- API : `Jellyflix.settings.toggle` accepte `desc` et `group` ; nouveaux `Jellyflix.settings.open()`, `Jellyflix.appearance` et `Jellyflix.dashboard.link()`.
- `030-panel.js` devient `030-commun.js` ; nouveaux `050-reglages.js` et `060-tableau.js`.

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
