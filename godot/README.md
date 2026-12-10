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

## Banc d'essai physique (sans écran)

```bash
cd godot
godot --headless --path . -- --autotest
```
Lance la moto avec passager contre une bordure de trottoir à 10, 20, 32 et 45 km/h puis sur un dos-d'âne à 15 et 40 km/h, et affiche les mesures (force du choc, perte de vitesse, secousse ressentie par le passager, confort, chute). Résultats aussi dans `user://autotest.txt`.

Mesures obtenues le 2026-12-09 (Godot 4.3, Linux arm64) :

| Cas | Choc max (m/s de compression) | Vitesse | Passager | Chute |
|---|---|---|---|---|
| À l'arrêt | — | stable (0,006 m/s, roulis 0°) | — | — |
| Plein gaz 4 s | — | 0 → 43 km/h | — | — |
| Freinage combiné depuis 43 km/h | — | arrêt en 1,6 s (≈ 0,78 g) | — | — |
| Trottoir 10 km/h | 6,4 | 10 → 6 km/h | « Eh ! Regarde la route ! » (−6) | non |
| Trottoir 20 km/h | 8,4 | 20 → 14 km/h | « Ma colonne ! » (−15) | non |
| Trottoir 32 km/h | 6,2 | — | « Tu me tues là ! » (−15) | oui (aléatoire, ≈ 60 %) |
| Trottoir 45 km/h | 12,9 | — | — | oui |
| Dos-d'âne 15 km/h | < 1,6 | inchangée | rien | non |
| Dos-d'âne 40 km/h | 3,6 | −4 km/h | « Eh Jésus ! Mon dos ! » (−15) | non |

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
│   ├── World/       CityBuilder (Mvog-Mbi procédural), TaxiAI, NailHazard, GpsArrow
│   ├── UI/          Hud, VirtualJoystick, TouchButton, Minimap
│   └── Audio/       EngineSound (moteur + klaxon synthétisés)
├── assets/          modèles CC0 + sons CC0, voir assets/CREDITS.md
└── tools/fetch_assets.sh    # re-télécharge les assets depuis leurs sources
```

## Comment ça marche (points clés)

- **Suspension** (`MotoController`) : pour chaque roue, 9 rayons verticaux échantillonnent le sol sous le pneu ; le centre de roue suit un arc de cercle de rayon 0,32 m. Ressort 11 000 N/m + amortisseur 1 300 N·s/m par roue, butée en fin de course. La force est appliquée selon la normale de contact : sur une arête de trottoir elle pousse vers l'arrière (perte de vitesse naturelle). Une vitesse de compression > 1,2 m/s déclenche un « choc » : son, secousse caméra, impulsion de perte de vitesse, usure de la moto, et au-delà de 22 km/h risque de chute.
- **Conduite** : propulsion roue arrière, freins avant/arrière limités par la charge de chaque roue (la fourche plonge au freinage), adhérence latérale par pneu, angle de braquage max 0,6 rad à l'arrêt qui diminue avec la vitesse (rayon ≈ 2 m à l'arrêt, ≈ 12 m à 60 km/h). Le corps physique reste droit ; l'inclinaison en virage est appliquée au visuel (`LeanPivot`), ce qui évite les chutes absurdes à basse vitesse.
- **Personnages assis** (`SeatedCharacter`, `Passenger`). Le pilote joue `Driving_Loop` et garde les mains sur les poignées quand la fourche braque. Le passager joue `Sitting_Idle_Loop` avec le modèle du client monté à bord. Les deux clips sont adaptés à la selle et aux repose-pieds. Les ressorts du buste, de la tête et du bassin réagissent à l’accélération mesurée à la selle. Le passager réagit aux chocs, aux freinages, aux virages serrés et aux excès de vitesse. Son confort influe sur le prix payé et le pourboire.
- **Ville** (`CityBuilder`) : quadrillage 5 × 5 blocs (comme le prototype), chaussée de 9 m, trottoirs surélevés de 15 cm avec bordures, 10 dos-d'âne de 12 cm, 22 nids-de-poule de 10 cm (vrais trous dans la collision), planches à clous, bâtiments Kenney avec collisions et enseignes, lieux (Marché Mvog-Mbi, Station, Garage de Tonton, Gare routière, Église, Carrefour), 10 piétons en marche, deux groupes de trois sur les trottoirs et 9 voitures (dont 6 taxis jaunes) qui roulent à droite et s'arrêtent devant toi.
- **Rendu des personnages**. Chaque scène importée est chargée une fois et partagée entre ses instances. En rue, les clips avancent à moins de 35 m de la caméra et les maillages sont masqués au-delà d’environ 55 m.

## Limites connues / à faire

- **Bâtiments** : style Kenney (stylisé, américain). Pour le réalisme visé, remplacer progressivement par des façades modélisées d'après Mvog-Mbi.
- Pas de foule dense, de pluie ni de police pour l'instant.
- Non testé sur un vrai téléphone : l'export APK n'a pas été lancé (pas de SDK Android ni de modèles d'export dans l'environnement de build).
