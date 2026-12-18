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
- Raccourcis : Espace lecture, ←/→ ±5 s, M muet, S aléatoire, F favori, Échap fermer.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure (sidebar, vues, lecteur, panneau « En lecture ») |
| `styles.css` | Design system sombre OLED, responsive mobile/desktop |
| `app.js` | État, IndexedDB, moteur audio + égaliseur, rendu, événements |
| `icon.svg` / `logo.svg` | Logo original (A + ondes sonores, dégradé violet → cyan) |
| `manifest.webmanifest` / `sw.js` | Installation PWA et cache hors-ligne |

## Limites

- Formats dépendant du navigateur (mp3, m4a, wav, ogg/opus, flac selon support).
- Les musiques locales restent sur l'appareil ; la rubrique En ligne nécessite une connexion.
- En ligne : YouTube est lu en audio seul via l'iframe officielle (la vidéo reste masquée) ;
  Spotify affiche son lecteur officiel (extraits de 30 s sans compte connecté). Pas de
  téléchargement ni de conversion MP3.
- Icônes de pochettes extraites non prises en charge (pochettes génératives à la place).
