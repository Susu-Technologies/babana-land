# Journal des décisions

| Date | Décision | Par |
|---|---|---|
| 2026-12-09 | Concept retenu : Moto Yaoundé (parmi Songo Rogue, Moto Yaoundé, Tontine Tycoon) | Steve |
| 2026-12-09 | Route à 2 voies, talismans achetables, passage sous les camions 16 roues | Steve |
| 2026-12-09 | Pivot : jeu **3D**, carte visible, conduite libre (la moto n'avance pas seule), recherche de clients, objectifs enchaînés, pannes, marchandage interactif, réactions des PNJ | Steve |
| 2026-12-09 | Premier quartier modélisé : Mvog-Mbi ; joysticks autorisés « mais soyons réels » | Steve |
| 2026-12-09 | Démarche : prototype 3D navigateur (Three.js) pour valider, puis Godot 4 | Steve + Hark |
| 2026-12-09 | Ce dépôt GitHub sert de mémoire du projet (specs + progression) | Steve |
| 2026-12-09 | Conduite réaliste (physique moto, inclinaison) et collisions solides avec véhicules et piétons | Steve |
| 2026-12-09 | Passage à Godot 4 C# avec modèles 3D CC0, suspension réelle (trottoirs, dos-d'âne), passager réel | Steve |
| 2026-12-10 | Projet renommé « Banana Land » (namespace C# `BananaLand`, `BananaLand.csproj/.sln`, paquet Android `cm.bananaland.game`). Dossier et dépôt GitHub inchangés. | Steve |
| 2026-12-10 | La ville générée (quadrillage 5 × 5) est remplacée par la **vraie topographie de Mvog-Mbi** : routes, bâtiments, POI d'OpenStreetMap (ODbL, attribution à l'écran) et relief Copernicus DEM GLO-30, zone 1,2 × 1,2 km centrée entre le marché et le carrefour. Données produites par un script Python reproductible (`godot/tools/map/build_map.py`), fichiers compacts versionnés dans `godot/assets/map/mvog_mbi/`. Les rues sans revêtement indiqué sont en latérite, trottoirs seulement sur les axes principaux goudronnés. | Steve + Hark |
| 2026-12-10 | Les **7 personnages 3D suivent la planche `docs/da/02_personnages.jpg`** (benskineur pilote, bayam-sellam, étudiante, fonctionnaire, mama au bébé, jeune Lions, vieux papa) : pipeline IA concept → TripoSR → Blender rig UE/UAL1, 10 000 triangles. Le benskineur est réservé au pilote, les 6 autres pour clients et piétons. Modèles Grab3D et chibis retirés du jeu. Cartable, téléphone, ballon et canne seront des props séparés. Jamais de logo ni de nom de marque, de fédération ou d'autre jeu. | Steve + Hark |

## 2026-12-10 : direction artistique « famille Ndokoti Run / Mboa »
Steve juge le design pas au niveau des jeux camerounais récents (Ndokoti Run, Le Responsable Mboa, 419 Rush). Décision : même famille de style (low-poly chaud, UI crème à gros contours et ombre décalée, avatars dessinés, argot), avec palette et assets propres. Les vraies rues restent, rendues en diorama stylé. Détails : docs/da/README.md.

## 2026-12-10 — Langage des PNJ
Steve : « Pidgin ou argot ». Les PNJ parlent un mélange d'argot de Yaoundé (camfranglais) et de pidgin ; l'interface reste en français. Pas de sélecteur de langue pour l'instant.
