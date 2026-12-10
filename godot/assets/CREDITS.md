# Crédits des assets — Banana Land

Tous les assets ci-dessous sont sous licence **CC0 1.0 (domaine public)** : usage personnel et commercial libre, attribution non obligatoire (on crédite quand même). Licences vérifiées sur les pages sources le 2026-12-09. Script de re-téléchargement : `../tools/fetch_assets.sh`.

| Fichier(s) | Contenu | Auteur / source | Licence |
|---|---|---|---|
| `models/characters/man_tshirt.glb` | Homme en t-shirt, riggé (squelette humanoïde 24 os), animations `walk`, `run` | Grab3D — https://grab3d.com/models/characters/man-in-t-shirt/ (fichier « rigged ») | CC0 1.0 (« CC0: no login, no attribution ») |
| `models/characters/woman_business.glb` | Femme en tenue de ville, riggée, animations `walk`, `run` | Grab3D — https://grab3d.com/models/characters/business-woman/ (fichier « rigged ») | CC0 1.0 |
| `models/vehicles/motorcycle.glb` | Moto café racer (version légère), pièces séparées : cadre, direction, roue avant, roue arrière | Grab3D — https://grab3d.com/models/vehicles/motorcycle/ | CC0 1.0 |
| `models/vehicles/{taxi,sedan,van,truck,suv,hatchback-sports}.glb` + `Textures/colormap.png` | Voitures (dont le taxi jaune) | Kenney — Car Kit 3.1 — https://kenney.nl/assets/car-kit | CC0 1.0 |
| `models/buildings/building-a…n.glb` + `Textures/colormap.png` | Bâtiments commerciaux | Kenney — City Kit Commercial 2.1 — https://kenney.nl/assets/city-kit-commercial | CC0 1.0 |
| `models/props/detail-parasol-*.glb`, `detail-awning.glb` | Parasols du marché, auvent | Kenney — City Kit Commercial 2.1 | CC0 1.0 |
| `audio/curb_hit*.ogg`, `bump_light.ogg`, `crash.ogg` | Chocs (bordure, bosse, chute) | Kenney — Impact Sounds — https://kenney.nl/assets/impact-sounds | CC0 1.0 |

Le son du moteur et le klaxon sont synthétisés en code (`scripts/Audio/EngineSound.cs`), aucun fichier tiers.

Les fichiers `*_basecolor.jpg`, `*_normal.jpg`, `*_roughness.jpg` à côté des `.glb` sont extraits automatiquement par l'import Godot depuis les `.glb` ci-dessus (même licence).

## Personnages Banana Land (godot/assets/models/characters/banana/)
- Corps, visages, cheveux : **Universal Base Characters** par Quaternius — CC0 1.0 (https://quaternius.com/packs/universalbasecharacters.html).
- Animations : **Universal Animation Library** par Quaternius — CC0 1.0 (https://quaternius.itch.io/universal-animation-library).
- Proportions chibi, vêtements streetwear (t-shirts tie-dye, pantalons larges, baskets), chaînes : générés par `godot/tools/characters/chibify.py` (Blender 5.3, headless).
