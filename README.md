# Auralis — Ta musique, réinventée

Lecteur de musique local, original et hors-ligne (PWA). Application web autonome,
sans dépendance ni compte : vos fichiers audio restent sur votre appareil (IndexedDB).

En ligne : https://dilantv.github.io/auralis/

## Lancer

```bash
cd ~/auralis
python3 -m http.server 8080
```

Puis ouvrez `http://localhost:8080` dans le navigateur (Chrome Android :
menu ⋮ → « Ajouter à l'écran d'accueil » pour l'installer comme application).

## Fonctionnalités

- Import de fichiers audio locaux (sélecteur ou glisser-déposer), stockés dans IndexedDB.
- **Scan automatique** : bouton « Scanner ma musique / un dossier » pour analyser un dossier
  (dossier Musique du téléphone) et importer tous les fichiers audio trouvés, sans doublons.
  Utilise le sélecteur de dossier quand le navigateur le permet, sinon le choix de dossier.
- Lecture : play/pause, précédent/suivant, aléatoire, répétition (hors / file / titre),
  avance de 5 s aux flèches, vitesse 0,75× à 2×, minuteur de sommeil (15/30/60 min).
- Égaliseur 10 bandes (–12 à +12 dB) avec 7 presets : Plat, Bass, Vocal, Rock, Pop, Électro, Jazz.
- **Amélioration auto du son** (activée par défaut, basculable dans Égaliseur ou Outils) :
  filtre passe-haut 40 Hz, coupe de boue à 250 Hz, présence à 2,5 kHz, dureté réduite
  vers 7 kHz, air à 11 kHz, avec préampli adaptatif et limiteur. S'applique aux titres
  locaux et aux flux YouTube continus.
- Visualiseur temps réel (Web Audio API) et pochettes génératives uniques par titre.
- Bibliothèque : tri, filtres Tous / Favoris / Récents, recherche globale (titres, artistes, playlists).
- Playlists : création, renommage, suppression, lecture et lecture aléatoire.
- File d'attente : lire ensuite, ajouter à la file, retirer, vider.
- Favoris, « Reprendre l'écoute », titres les plus écoutés, statistiques.
- 6 ambiances de couleur, contrôles écran verrouillé (Media Session), raccourcis clavier.
- PWA installable et disponible hors-ligne (service worker) : bouton « Installer » dans la barre
  supérieure, ou menu du navigateur → « Ajouter à l'écran d'accueil ».
- Audio optimisé : préampli adaptatif et limiteur transparent (pas de saturation quand
  l'égaliseur est poussé), graphe Web Audio en mode playback, pochette suivante préchargée,
  visualiseur lancé uniquement quand le panneau de lecture est ouvert (plus léger).
- **En ligne** : collez un lien YouTube ou Spotify (détection automatique, bouton Coller),
  lecture audio seule via le lecteur officiel YouTube (sans afficher la vidéo). La lecture
  en ligne utilise le lecteur principal d'Auralis (poche, titre, lecture/pause, précédent/
  suivant, progression, file, volume, minuteur, écran verrouillé) : aucun panneau flottant
  ne bloque l'application. Spotify affiche son lecteur officiel dans l'écran « En lecture ».
  Recherche YouTube avec résultats à choisir via une clé API Data v3 (stockée sur l'appareil),
  sinon la recherche lance directement les résultats en audio. Chaque résultat peut être
  enregistré (ou « Tout enregistrer ») dans « Ma sélection en ligne » : les titres sont alors
  importés comme liens jouables via le lecteur officiel, sans téléchargement.
- **Téléchargement YouTube hors-ligne** : bouton « Télécharger » (ou icône ↓ sur chaque
  résultat et chaque lien YouTube enregistré) → l'audio MP3 est extrait par yt-dlp, enregistré
  dans **Download/Auralis** sur le téléphone et ajouté à la bibliothèque Auralis (IndexedDB)
  pour l'écoute hors-ligne avec égaliseur et file d'attente.
- **Recherche et suggestions automatiques** : avec le pont local, l'onglet En ligne charge
  automatiquement des résultats YouTube (dernière recherche, sinon « musique populaire »)
  sans clé API, et la barre de recherche interroge YouTube via yt-dlp.
- **Lecture YouTube en arrière-plan** : avec le pont local, les vidéos YouTube sont lues
  via un flux audio proxifié (`/stream`, compatible Range) dans l'élément audio natif :
  la musique continue écran verrouillé / application en arrière-plan, avec égaliseur,
  file d'attente, Media Session et commandes de notification. Sans pont, repli sur
  l'iframe YouTube officielle.
- **Téléchargements en lot** : boutons « Tout télécharger » sur les résultats YouTube,
  la recherche globale et la sélection en ligne ; le pont local met les tâches en file
  (2 workers yt-dlp/ffmpeg en parallèle, file jusqu'à 30) et l'app suit chaque progression.
- **Recherche globale + YouTube** : la barre de recherche en haut cherche dans la
  bibliothèque locale et interroge aussi YouTube (pont local, sinon clé API) pour afficher
  les mêmes cartes jouables/téléchargeables. La lecture et le téléchargement YouTube
  utilisent le runtime JavaScript `node` + le solveur EJS de yt-dlp pour éviter les
  erreurs 403 de YouTube.
- **Android Auto** : Auralis est une PWA ; Android Auto n'accepte que des applications
  natives (MediaBrowserService). La Media Session (titre, artiste, lecture/pause, suivant,
  précédent, ±10 s) est exposée pour les écrans verrouillés, notifications et autoradios
  Bluetooth. La vidéo n'est pas autorisée sur Android Auto pour les applications tierces.
- Raccourcis : Espace lecture, ←/→ ±5 s, M muet, S aléatoire, F favori, Échap fermer.

## Télécharger depuis YouTube (pont local Termux)

Le site étant hébergé en statique (GitHub Pages), le téléchargement passe par un petit
serveur local sur le téléphone, `yt-bridge/server.py` (Python standard + `yt-dlp` + `ffmpeg`),
écoute sur `http://127.0.0.1:8790` et n'accepte que l'origine de l'application.

```bash
pkg install python yt-dlp ffmpeg   # une seule fois
termux-setup-storage               # une seule fois (accès à Musique/)
sh ~/auralis/yt-bridge/start.sh
```

Laissez Termux ouvert (le pont prend un wake-lock), ouvrez Auralis → **En ligne** →
« Vérifier » : le point passe au vert. Collez un lien YouTube puis **Télécharger**.
Le MP3 est enregistré dans `~/storage/downloads/Auralis` (soit `Download/Auralis`) et importé
dans la bibliothèque pour l'écoute hors-ligne. Téléchargez uniquement des contenus que
vous êtes en droit de conserver (propres, domaine public, licence libre) et respectez les
CGU de YouTube et le droit d'auteur applicable.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure (sidebar, vues, lecteur, panneau « En lecture ») |
| `styles.css` | Design system sombre OLED, responsive mobile/desktop |
| `app.js` | État, IndexedDB, moteur audio + égaliseur, rendu, événements |
| `icon.svg` / `logo.svg` | Logo original (A + ondes sonores, dégradé violet → cyan) |
| `manifest.webmanifest` / `sw.js` | Installation PWA et cache hors-ligne |
| `yt-bridge/server.py` | Pont local Termux (yt-dlp) : YouTube → MP3 → Download/Auralis + app |
| `yt-bridge/start.sh` | Lancement du pont avec wake-lock Termux |

## Limites

- Formats dépendant du navigateur (mp3, m4a, wav, ogg/opus, flac selon support).
- Les musiques locales restent sur l'appareil ; la rubrique En ligne nécessite une connexion.
- En ligne : YouTube est lu en audio seul via l'iframe officielle (la vidéo reste masquée) ;
  Spotify affiche son lecteur officiel (extraits de 30 s sans compte connecté). Le
  téléchargement YouTube (MP3) nécessite le pont local Termux ci-dessus, actif sur le même
  téléphone ; le navigateur seul ne peut pas extraire les flux YouTube (CORS + signatures).
- Icônes de pochettes extraites non prises en charge (pochettes génératives à la place).
