# Yaoundé 3D

Essai de conduite autonome dans Godot 4.5.1 avec GDScript et rendu Compatibility. Le jeu de carrière complet est toujours dans ../web. La version C# est dans ../godot.

## Jouer

Utiliser les flèches, ZQSD, WASD ou les commandes tactiles simultanées. Freiner puis maintenir le frein pour reculer. M affiche successivement la vue satellite du secteur, celle de Yaoundé et la conduite. R ramène à la rue 4.007.

Le mouvement utilise un modèle de bicyclette avec inclinaison, rayon de braquage, limite moteur, freinage et pente. Il reprend des paramètres du contrôleur C# et ne simule pas ses suspensions à rayons. La démo comprend des collisions avec les murs et les étals. Des passants animent le marché et deux véhicules stationnent près du départ. Les missions, les dialogues et la circulation dynamique du jeu complet restent dans la version Three.js.

## Emprise et fidélité

La conduite couvre une fenêtre de 1,55 km par 2,19 km de Mvog-Mbi à la Poste centrale. La vue satellite utilise une image de 20,48 km de côté centrée sur 3,8515° N et 11,5205° E. Le nord est en haut. Chaque pixel représente 10 m. Le maillage s'appuie sur les altitudes SRTM du secteur, puis rejoint le modèle de surface GLO-30 sur 240 m en périphérie. Les sommets du maillage, les rubans routiers et les points de contact restent des approximations du relief.

Les empreintes des bâtiments sont celles du fichier OpenStreetMap du projet. Huit empreintes précisent le nombre d’étages, converti à raison de 3,3 m par niveau. Pour 4 196 autres, la hauteur provient de la médiane des pixels exploitables de Google Open Buildings (millésime 2023). Les 758 restantes ont une hauteur par défaut de 3,3 m dans cet essai. Les estimations peuvent fusionner des toitures voisines. Les toitures, façades, fenêtres, commerces, plantations, étals et lignes électriques sont illustratifs. Aucun relevé photographique continu des façades n’est disponible ici. Les enseignes ne constituent pas un annuaire réel.

## Refaire les exports

Depuis godot-web avec Node et Godot 4.5.1 standard et ses modèles d'export installés, lancer les commandes suivantes.

```
node prepare.cjs
godot --headless --import
godot --headless --export-release Web
godot --headless --export-debug Android
python -m http.server 8145 --bind 127.0.0.1 --directory build/web
```

Ouvrir http://127.0.0.1:8145/. Le navigateur nécessite WebGL 2. La version Android est un APK de test signé, arm64 et x86_64, avec un identifiant distinct des autres prototypes. L’export Android nécessite les chemins locaux du SDK Android et du JDK dans l’éditeur Godot.

## Données et crédits

- © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. Voir ../web/tools/README.md et ../web/mvog-data.js pour le réseau, les polygones et le relief SRTM via OpenTopoData.
- Google Research, [Open Buildings 2.5D Temporal Dataset](https://sites.research.google/gr/open-buildings/temporal), 2023, données adaptées sous ODbL. Voir ../web/tools/heights.py et ../web/heights.js.
- Contains modified Copernicus Sentinel data 2024. [Image vraie couleur du 1er décembre 2024](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_32NQK_20241201_0_L2A), mise à disposition par Element 84 sur AWS. Les couleurs correspondent à la prise de vue de cette date.
- Relief périphérique produit à partir de [GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
- [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01), [Red Dirt Mud 01](https://polyhaven.com/a/red_dirt_mud_01) et [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), Poly Haven, CC0. Le ciel est un éclairage artistique.
- Véhicules, moto et personnages CC0 du projet. Voir ../web/credits.txt. Texture de façade générée avec l’outil intégré ImageGen. Voir facades-prompt.txt.
- [Godot Engine](https://godotengine.org/license/), licence MIT.

