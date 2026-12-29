# Jellyflix Core

Base des plugins **Jellyflix** pour Jellyfin : l'interface façon Netflix, en vrais plugins à installer depuis le catalogue, sans JS Injector.

Jellyflix Core :

- injecte les scripts de tous les modules Jellyflix installés dans le client web (une seule balise `<script>`, ajoutée à `index.html` par le serveur) ;
- refait la page **Réglages** de Jellyfin (menu du compte → Réglages) : le profil en tête, puis les réglages Jellyflix (couleur d'accent, taille des affiches, options de chaque module installé, rangées par thème) ;
- donne à toutes les pages de réglages (Profil, Affichage, Lecture, Sous-titres…) un menu latéral, un titre et une barre « Sauvegarder » qui reste à l'écran ;
- ajoute une section **Jellyflix** dans le menu du tableau de bord (Réglages Jellyflix, Studio, Planning…) et lui donne les couleurs du thème ;
- gère les raccourcis clavier (`/` rechercher, `H` accueil, `?` réglages, plus ceux des modules), la barre qui devient opaque au scroll, et bloque le défilement de la page derrière une fenêtre plein écran (plus de double barre de défilement) ;
- détecte le mode d'affichage de Jellyfin 12 (`html.nf-modern` / `html.nf-legacy`) ;
- ouvre le menu de gestion natif de Jellyfin au clic droit (ou appui long) sur les cartes, l'aperçu et la fiche Jellyflix ;
- fournit aux modules un moteur commun pour les bandes-annonces YouTube sans interface ;
- remplace le **lecteur vidéo** par une interface façon Netflix (détails plus bas) ;
- ajoute la **cloche des notifications** : films et épisodes ajoutés récemment, alerte quand un média arrive, notification du navigateur en option.

## Les modules

| Plugin | Contenu |
|---|---|
| [Jellyflix Core](https://github.com/Erusel/Jellyflix-Core) | indispensable : chargement des modules, page Réglages, raccourcis, clic droit, lecteur vidéo, notifications |
| [Jellyflix Interface](https://github.com/Erusel/Jellyflix-Interface) | barre de navigation, « Surprends-moi », bandeau d'accueil, Top 10, pages Films / Séries, fiche en fenêtre, aperçu au survol, pastilles qualité, intro, animations |
| [Jellyflix Studio](https://github.com/Erusel/Jellyflix-Studio) | gestionnaire de métadonnées (administrateurs) |
| [Jellyflix Planning](https://github.com/Erusel/Jellyflix-Planning) | planning des séances entre amis |

Chaque module est indépendant : installez seulement ceux que vous voulez. Les liens entre modules (lien « Planning » de la barre, crayon « Studio » de la fiche…) n'apparaissent que si le module concerné est installé.

Le style vient du [thème CSS Jellyflix](https://github.com/Erusel/Jellyflix), qui reste nécessaire.

## Installation

1. *Tableau de bord → Extensions → Dépôts* : ajouter le dépôt Jellyflix

   ```
   https://raw.githubusercontent.com/Erusel/Jellyflix-Repository/main/manifest.json
   ```

2. *Catalogue* : installer **Jellyflix Core**, puis les modules voulus (en général **Jellyflix Interface** au minimum).
3. Redémarrer Jellyfin, puis recharger la page du navigateur (Ctrl + F5).
4. Le thème : *Tableau de bord → Général → CSS personnalisé*

   ```css
   @import url("https://cdn.jsdelivr.net/gh/Erusel/Jellyflix@main/dist/jellyflix.min.css");
   ```

> **Vous utilisiez l'ancien bundle collé dans JS Injector ?** Supprimez-le de JS Injector, sinon tout tourne deux fois. Les réglages de chacun (couleur, options…) sont gardés : ils sont dans le navigateur.
>
> **Vous aviez des modules Jellyflix séparés ?** Intro, Navigation, Accueil, Fiches et Animations sont réunis dans **Jellyflix Interface** ; Lecteur et Notifications sont maintenant dans **Jellyflix Core** (1.2.0). Installez Interface, mettez Core à jour, puis désinstallez les anciens. En attendant, Jellyflix Core ignore leurs scripts et les signale dans sa page *Paramètres*.

Compatibilité : Jellyfin **10.11** (zip `.11`) et **12.x** (zip `.12`). Jellyfin choisit tout seul la bonne variante dans le catalogue.

## Fonctionnement

```
navigateur ──GET /web/──▶ Jellyflix Core ajoute <script src="../Jellyflix/client.js?v=…"> avant </body>
navigateur ──GET /Jellyflix/client.js──▶ scripts de tous les modules, assemblés dans l'ordre
```

- **Injection** : un middleware ASP.NET placé en tête du pipeline modifie uniquement `index.html` du client web. Il fonctionne avec ou sans File Transformation / JS Injector.
- **Détection des modules** : un plugin Jellyflix est un plugin actif dont la DLL contient des ressources `Jellyflix.web.*.js`.
- **Ordre** : les fichiers de tous les modules sont triés ensemble par le numéro qui commence leur nom. La numérotation reprend l'ordre de l'ancien bundle :

  | Numéros | Module | Fichiers |
  |---|---|---|
  | 010 – 060 | Core | outils, compat, commun, clic droit, page Réglages, tableau de bord |
  | 100 – 320 | Interface | réglages, intro, navigation, accueil |
  | 350 | Core | lecteur |
  | 400 – 420 | Interface | fiche, aperçu, pastilles |
  | 600 / 700 | Studio / Planning | |
  | 800 – 810 | Core | notifications |
  | 900 | Interface | animations (en dernier, pour s'appliquer à tout) |

- **Remplacement** : un plugin peut lister dans sa propriété `JellyflixReplaces` les anciens modules qu'il remplace ; s'ils sont encore installés, leurs scripts ne sont pas chargés.
- **Isolation** : chaque fichier est entouré d'un `try / catch` ; une erreur dans un module est affichée dans la console (`[Jellyflix] module/fichier`) sans bloquer les autres.
- **Cache** : le bundle est calculé une fois au démarrage ; son empreinte (`?v=`) change dès qu'un module change, ce qui force le navigateur à le recharger.

Requêtes :

| Requête | Accès | Rôle |
|---|---|---|
| `GET /Jellyflix/client.js` | tout le monde (aussi la page de connexion) | le bundle de scripts |
| `GET /Jellyflix/Modules` | administrateurs | modules détectés, y compris ceux qui sont remplacés (aussi visibles dans *Extensions → Jellyflix Core → Paramètres*) |

## Le lecteur

L'interface du lecteur est celle de Jellyflix, mais c'est le moteur de lecture de Jellyfin qui fait tout le travail (lecture directe ou transcodage, changement de piste, reprise, suivi de lecture). Si ce moteur n'est pas trouvé, ou si l'option *Lecteur Jellyflix* est coupée dans les réglages, le lecteur natif de Jellyfin reste en place.

- barre de progression avec chapitres, mémoire tampon et aperçu de l'image au survol. L'aperçu vient des miniatures « trickplay » de Jellyfin, sinon des images des chapitres. Les miniatures sont désactivées par défaut dans Jellyfin : le panneau **Miniatures du lecteur** (tableau de bord, section Jellyflix) les active et lance leur génération ;
- **Audio et sous-titres** dans un même panneau : langue, codec, canaux, sous-titres forcés ou externes ; taille et décalage des sous-titres ;
- **Épisodes** : toutes les saisons de la série, progression de chaque épisode ;
- vitesse de lecture, et réglages : qualité (débit), format de l'image, luminosité / contraste / saturation, minuteur de sommeil ;
- **Passer l'intro / le résumé / le générique** (segments de Jellyfin, ou chapitres nommés), automatiquement si vous le voulez ;
- **Épisode suivant** : carte au début du générique, lancement automatique après 12 s ; après 3 épisodes sans rien toucher, « Vous regardez toujours ? » ;
- écran « Vous regardez » après 5 s de pause, statistiques de lecture (touche **I**), capture d'écran, Picture-in-Picture ;
- les sous-titres remontent au-dessus des commandes quand elles sont affichées ;
- souris : clic = lecture / pause, double-clic sur un côté = ±10 s, au centre = plein écran ;
- tactile : un tap montre les commandes, deux taps sur un côté = ±10 s (on peut enchaîner), panneaux en bas de l'écran ;
- clavier : Espace / K, ← → / J L, ↑ ↓, M, F, S (passer), N (suivant), C (sous-titres), [ ] \ (vitesse), Z (format), 0 à 9, I, P, Maj + S, G (réglages), ? (tous les raccourcis).

Les options du lecteur (lecteur Jellyflix, passer l'intro automatiquement, enchaîner les épisodes, « Vous regardez toujours ? », écran de pause) sont dans la carte **Lecteur** de la page Réglages.

## Écrire un module

1. Un plugin Jellyfin classique, qui hérite de `BasePlugin<PluginConfiguration>` (la version sans configuration ne s'initialise pas dans Jellyfin).
2. Les scripts dans `src/Web/`, nommés avec leur place dans le bundle (`550-mon-module.js`), intégrés à la DLL :

   ```xml
   <EmbeddedResource Include="Web\*.js" LogicalName="Jellyflix.web.%(Filename)%(Extension)" />
   ```

3. Dans les scripts, `window.Jellyflix` est disponible :

| API | Rôle |
|---|---|
| `Jellyflix.modules` | modules installés : `[{ key, name, version, order, files }]` |
| `Jellyflix.has("planning")` | un module est-il installé ? |
| `Jellyflix.flag(clé, défaut)` / `Jellyflix.setFlag(clé, valeur)` | réglage du navigateur (localStorage) |
| `Jellyflix.api()` / `Jellyflix.esc(texte)` | client Jellyfin (`window.ApiClient`), échappement HTML |
| `Jellyflix.toast("…")` | petit message en bas de l'écran |
| `Jellyflix.yt.id / frame / cmd / size` | bandes-annonces YouTube sans interface |
| `Jellyflix.settings.toggle({ key, label, desc, group, order, reload, def })` | interrupteur de la page Réglages, rangé dans la carte `group` (`reload: false` = s'applique sans recharger la page, `def: false` = coupé par défaut) |
| `Jellyflix.settings.button({ id, label, order, onClick })` | bouton de la carte « Raccourcis » de la page Réglages |
| `Jellyflix.settings.shortcut({ key, label, order, run })` | raccourci clavier (listé dans la page Réglages) |
| `Jellyflix.settings.open()` | ouvre la page Réglages |
| `Jellyflix.appearance` | couleur d'accent et taille des affiches : `accent()`, `setAccent(c)`, `density()`, `setDensity(d)` |
| `Jellyflix.dashboard.link({ id, label, icon, order, run })` | entrée de la section « Jellyflix » du menu du tableau de bord (`icon` : nom Material Icons) |

Les modules communiquent aussi par des fonctions globales, toujours vérifiées avant usage : `nfLayout`, `nfPlayIntro`, `nfStopIntro`, `nfRandom`, `nfHero`, `nfOpenModal`, `nfCloseModal`, `nfPlay`, `nfClosePop`, `nfItemMenu`, `nfStudio`, `nfPlanning`, `nfNotifRefresh`, `nfPlayer`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/Injection/` | middleware qui ajoute la balise `<script>` à `index.html` |
| `src/Bundle/ScriptBundle.cs` | détection des modules, ordre des fichiers, modules remplacés, assemblage du bundle |
| `src/Api/JellyflixController.cs` | `/Jellyflix/client.js` et `/Jellyflix/Modules` |
| `src/Pages/config.html` | page *Paramètres* du plugin (liste des modules) |
| `src/Web/010-base.js` | `window.Jellyflix` : réglages, moteur YouTube, registre des réglages |
| `src/Web/020-compat.js` | détection du mode Legacy / Modern (`window.nfLayout`) |
| `src/Web/030-commun.js` | toast, couleur d'accent et taille des affiches (`Jellyflix.appearance`), raccourcis, barre au scroll, blocage du défilement derrière les fenêtres plein écran |
| `src/Web/040-manage.js` | clic droit = menu de gestion natif (`window.nfItemMenu`) |
| `src/Web/050-reglages.js` | page Réglages, menu latéral des pages de réglages, barre « Sauvegarder » |
| `src/Web/060-tableau.js` | section « Jellyflix » du tableau de bord (`Jellyflix.dashboard`), couleurs du thème sur l'administration |
| `src/Web/350-player.js` | le lecteur vidéo : interface Jellyflix sur le moteur de lecture de Jellyfin |
| `src/Web/800-notif-reglages.js` | option « Cloche des nouveautés » de la page Réglages |
| `src/Web/810-notify.js` | la cloche des notifications (`window.nfNotifRefresh`) |

## Compiler

```sh
dotnet build src/Jellyflix.Core.csproj -p:JellyfinVersion=12.0.0    # Jellyfin 12.x  (net10.0)
dotnet build src/Jellyflix.Core.csproj -p:JellyfinVersion=10.11.0   # Jellyfin 10.11 (net9.0)
./scripts/package.sh 1.0.0                                          # les deux zips dans dist/
```

Publier une version : compléter `CHANGELOG.md`, puis `git tag v1.0.1 && git push --tags`. GitHub Actions compile les deux variantes et crée la release ; le catalogue [Jellyflix-Repository](https://github.com/Erusel/Jellyflix-Repository) la reprend automatiquement.

## Licence

MIT
