# Banana Land — projet Godot 4 (C# / .NET)

Base jouable du jeu : un benskin à Mvog-Mbi, avec une vraie physique de moto (suspension par roue, trottoirs, dos-d'âne, nids-de-poule, chutes), un vrai passager riggé assis derrière le pilote qui encaisse les secousses, et la logique du prototype web (clients, marchandage, essence, garage, crevaisons, objectifs, insultes, minicarte, flèche GPS).

## Prérequis

| Outil | Version | Lien |
|---|---|---|
| Godot **.NET** (pas la version standard) | 4.3 stable ou plus récent (testé : 4.3) | https://godotengine.org/download |
| .NET SDK | 8.0 | https://dotnet.microsoft.com/download/dotnet/8.0 |
| Pour Android : JDK | 17 | https://adoptium.net |
| Pour Android : Android SDK (cmdline-tools, platform-tools, build-tools 34, platform 34) | — | via Android Studio ou `sdkmanager` |
| Pour Android : modèles d'export Godot .NET | même version que l'éditeur | Godot → Éditeur → Gérer les modèles d'export |

## Ouvrir et lancer

1. Ouvrir Godot .NET → **Importer** → choisir `godot/project.godot`.
2. Au premier lancement, Godot importe les modèles (`.glb`) : compter 1 à 2 minutes.
3. Compiler le C# : bouton **Build** (marteau, en haut à droite) ou en ligne de commande :
   ```bash
   cd godot
   dotnet build BananaLand.csproj
   # ou, avec Godot :
   godot --headless --build-solutions --quit
   ```
4. **F5** pour jouer (scène principale : `scenes/Main.tscn`).

Visual Studio / Rider / VS Code : ouvrir `BananaLand.sln`. Dans Godot, Éditeur → Paramètres → Dotnet → Éditeur externe pour lier ton IDE.

## Personnages et captures

Les cinq modèles chibi CC0 sont dans `assets/models/characters/banana/`. Le générateur Blender dans `tools/characters/` limite les textures embarquées à 1024 px. À l’import, Godot les compresse en Basis Universal et `banana_import.gd` restaure le suffixe `_Loop` des clips détectés comme boucles. Après avoir régénéré les modèles, réimporter le projet et relancer la compilation.

Depuis la racine du dépôt, avec l’exécutable Godot 4.3 .NET et un affichage disponible pour le rendu PNG :

```sh
godot --headless --path godot --import
dotnet build godot/BananaLand.csproj
godot --path godot -- --screenshots --shots-dir=<dossier-absolu>
```

Le mode capture couvre les poses assises sous trois angles, des manœuvres, la carte et des gros plans d’un groupe du marché, d’un piéton en marche et d’un client. Par défaut, les PNG sont écrits dans `user://screenshots`.

## Commandes

| Action | Mobile | Clavier |
|---|---|---|
| Direction | joystick à gauche | A / D ou ← / → |
| Gaz | GAZ (maintenir) | W ou ↑ |
| Frein avant + arrière | FREIN | S ou ↓ (avant seul) |
| Frein arrière seul | AR | Espace |
| Reculer | FREIN maintenu à l'arrêt | S maintenu à l'arrêt |
| Klaxon | KLAXON | H |
| Grande carte | toucher la minicarte | M |
| Relever la moto | bouton « Relever » | R |

## Carte réelle de Mvog-Mbi

La ville est le vrai quartier de Mvog-Mbi (Yaoundé) : 1,2 km × 1,2 km centrés entre le marché et le carrefour (3,8508 N 11,5212 E). Données dans `assets/map/mvog_mbi/` :

| Fichier | Contenu |
|---|---|
| `heightmap.png` | relief 16 bits, grille de 2 m (601 × 601), importé en mode « keep » (lu brut par `MapData`) |
| `groundcover.png` | végétation / eau pour le shader du sol |
| `map.json` | graphe routier (nœuds, tronçons avec polyligne, type, largeur, revêtement goudron / latérite / béton, nom, sens unique), trottoirs, POI, lieux du jeu, arbres, zones |
| `buildings.json` | empreintes des bâtiments (décimètres), niveaux, toit, couleur |

Régénérer (autre zone, autre taille) :

```bash
pip install numpy scipy shapely pillow tifffile imagecodecs
python3 tools/map/build_map.py                                  # Mvog-Mbi, 1 200 m
python3 tools/map/build_map.py --center 3.8508 11.5212 --size 900   # plus petit (mobile)
python3 tools/map/build_map.py --bbox 3.845 11.515 3.856 11.527     # sud ouest nord est
```

Sources : OpenStreetMap (Overpass API, puis l'API OSM 0.6 si Overpass est indisponible) et Copernicus DEM GLO-30 (bucket public AWS). Licence ODbL : l'attribution « © contributeurs OpenStreetMap » est affichée sur l'écran titre, la grande carte et la minicarte (voir `assets/CREDITS.md`).

## Banc d'essai physique (sans écran)

```bash
cd godot
godot --headless --path . -- --autotest
```
Sur la vraie carte : vérifie la collision du relief, puis lance la moto avec passager contre une vraie bordure de trottoir à 10, 20, 32 et 45 km/h, sur un dos-d'âne à 15 et 40 km/h, puis dans la côte la plus raide du quartier (montée plein gaz, descente roue libre, freinage, maintien au frein). Résultats aussi dans `user://autotest.txt`.

Mesures obtenues le 2026-12-10 (Godot 4.3, Linux arm64, carte réelle) :

| Cas | Choc max (m/s de compression) | Vitesse | Passager | Chute |
|---|---|---|---|---|
| Collision du relief | écart 0,0 cm entre `HeightMapShape3D` et `MapData.Height` (39 rayons) | — | — | — |
| À l'arrêt (tronçon plat) | — | stable (0,03 m/s, roulis 0,1°) | — | — |
| Plein gaz 4 s | — | 0 → 42,6 km/h | — | — |
| Freinage combiné depuis 43 km/h | — | arrêt en 1,5 s | — | — |
| Trottoir 10 km/h | 6,6 | 10 → 6 km/h | « Tu veux me casser ? » (−6) | non |
| Trottoir 20 km/h | 8,3 | 20 → 15,5 km/h | « Tu me tues là ! » (−15) | non |
| Trottoir 32 km/h | 6,5 | — | — | oui (aléatoire) |
| Trottoir 45 km/h | 7,5 | — | — | oui |
| Dos-d'âne 15 km/h | 2,1 | 14 → 13 km/h | rien | non |
| Dos-d'âne 40 km/h (rue en pente) | 5,3 | 36 → 15 km/h | « Tu me tues là ! » (−15) | oui (aléatoire) |
| Côte 18,8 % (Rue 4.142, latérite), montée plein gaz avec passager | — | 38 m en 9,1 s, 20,6 km/h en haut | — | non |
| Même côte, descente roue libre 4 s | — | 0 → 13,9 km/h | — | — |
| Freinage en descente / maintien au frein 2 s | — | arrêt en 0,8 s / glisse de 14 cm | — | — |

## Exporter un APK Android

1. Installer JDK 17 + Android SDK, puis dans Godot : **Éditeur → Paramètres de l'éditeur → Export → Android** : renseigner `Java SDK Path` et `Android SDK Path`. Godot crée lui-même une clé de debug.
2. **Éditeur → Gérer les modèles d'export → Télécharger** (version .NET, même numéro que l'éditeur).
3. **Projet → Exporter…** : le préréglage **Android** est déjà fourni (`export_presets.cfg`, arm64-v8a, paquet `cm.bananaland.game`, plein écran). Cliquer **Exporter le projet** → `build/BananaLand.apk`.
4. En ligne de commande :
   ```bash
   godot --headless --path . --export-debug "Android" build/BananaLand.apk
   adb install -r build/BananaLand.apk
   ```
5. Pour le Play Store : créer une clé de release (`keytool -genkey -v -keystore moto.keystore -alias moto -keyalg RSA -validity 10000`), la renseigner dans le préréglage (Keystore → Release) et exporter en **AAB** (`gradle_build/use_gradle_build=true`, format AAB).

Rappel : en Godot 4.3, l'export Android d'un projet C# est encore marqué « expérimental » par Godot et nécessite .NET 8 (c'est la cible du `.csproj`).

## Structure

```
godot/
├── project.godot            # rendu "mobile", 120 Hz physique, actions clavier, paysage
├── BananaLand.csproj/.sln  # Godot.NET.Sdk 4.3, net8.0
├── export_presets.cfg       # préréglage Android
├── scenes/
│   ├── Main.tscn            # ville + moto + caméra + HUD + son + GameManager
│   └── Moto.tscn            # RigidBody3D + modèle moto + pilote + passager riggés
├── scripts/
│   ├── Core/        GameManager (logique du prototype), InputState (tactile+clavier), CityLayout, AutoTest
│   ├── Vehicle/     MotoController (physique), CameraRig (suivi + secousses)
│   ├── Characters/  HumanoidRig (pose d'os), SeatedCharacter (pilote), Passenger (ressorts + réactions + confort),
│   │                Pedestrian, ClientNpc, SpeechBubble
│   ├── World/       MapData (carte OSM + relief, A*), CityBuilder (construction), MapMeshes (maillages + shaders),
│   │                TaxiAI (graphe routier), TestSpots, NailHazard, GpsArrow
│   ├── UI/          Hud, VirtualJoystick, TouchButton, Minimap, MapTexture (fond de carte dessiné une fois)
│   └── Audio/       EngineSound (moteur + klaxon synthétisés)
├── assets/          modèles CC0 + sons CC0, voir assets/CREDITS.md
├── assets/map/mvog_mbi/     # carte réelle (relief, routes, bâtiments, POI)
└── tools/fetch_assets.sh    # re-télécharge les assets depuis leurs sources
    tools/map/build_map.py   # reconstruit la carte depuis OSM + Copernicus DEM
```

## Comment ça marche (points clés)

- **Suspension** (`MotoController`) : pour chaque roue, 9 rayons verticaux échantillonnent le sol sous le pneu ; le centre de roue suit un arc de cercle de rayon 0,32 m. Ressort 11 000 N/m + amortisseur 1 300 N·s/m par roue, butée en fin de course. La force est appliquée selon la normale de contact : sur une arête de trottoir elle pousse vers l'arrière (perte de vitesse naturelle). Une vitesse de compression > 1,2 m/s déclenche un « choc » : son, secousse caméra, impulsion de perte de vitesse, usure de la moto, et au-delà de 22 km/h risque de chute.
- **Conduite** : propulsion roue arrière, freins avant/arrière limités par la charge de chaque roue (la fourche plonge au freinage), adhérence latérale par pneu, angle de braquage max 0,6 rad à l'arrêt qui diminue avec la vitesse (rayon ≈ 2 m à l'arrêt, ≈ 12 m à 60 km/h). Le corps physique reste droit ; l'inclinaison en virage est appliquée au visuel (`LeanPivot`), ce qui évite les chutes absurdes à basse vitesse.
- **Personnages assis** (`SeatedCharacter`, `Passenger`). Le pilote joue `Driving_Loop` et garde les mains sur les poignées quand la fourche braque. Le passager joue `Sitting_Idle_Loop` avec le modèle du client monté à bord. Les deux clips sont adaptés à la selle et aux repose-pieds. Les ressorts du buste, de la tête et du bassin réagissent à l’accélération mesurée à la selle. Le passager réagit aux chocs, aux freinages, aux virages serrés et aux excès de vitesse. Son confort influe sur le prix payé et le pourboire.
- **Ville** (`MapData` + `CityBuilder`) : vraie carte de Mvog-Mbi. Relief en tronçons de 60 m à 3 niveaux de détail (2, 6 et 20 m) + `HeightMapShape3D`. Routes drapées sur le relief (goudron, latérite rouge, béton) avec carrefours, trottoirs de 15 cm et bordures seulement sur les axes principaux goudronnés, 34 nids-de-poule (trous dans la collision et cuvette visible), 12 dos-d'âne inclinés selon la pente, planches à clous. 2 235 bâtiments extrudés depuis OSM et fusionnés par zone de 150 m (murs crépis peints, fenêtres à nacos, toits en tôle ou dalles), arbres OSM en MultiMesh. Lieux du jeu sur les vrais POI, enseignes aux vrais noms. Piétons au bord des rues, taxis IA qui suivent le graphe routier (voie de droite, sens uniques, tangage en pente). GPS par A* sur le graphe réel.
- **Rendu des personnages**. Chaque scène importée est chargée une fois et partagée entre ses instances. En rue, les clips avancent à moins de 35 m de la caméra et les maillages sont masqués au-delà d’environ 55 m.

## Limites connues / à faire

- **Carte** : hauteurs et toits des bâtiments estimés (OSM n'a pas les niveaux) ; le DEM de 30 m est un modèle de surface lissé, les petites ruelles et les marches ne sont pas dans OSM ; certaines zones du nord-ouest ont des bâtiments mais pas de rues cartographiées. Deux réseaux routiers non reliés dans la zone (le GPS trace une ligne droite entre eux).
- **Budget de rendu** : la carte coûte ~92 000 triangles dans la vue de jeu (ombres comprises) ; le total mesuré est de 250 000-290 000 à cause de la moto, du pilote, du passager et des piétons (~170 000). Prévoir des LOD pour les personnages.
- Pas de foule dense, de pluie ni de police pour l'instant.
- Non testé sur un vrai téléphone : l'export APK n'a pas été lancé (pas de SDK Android ni de modèles d'export dans l'environnement de build).
