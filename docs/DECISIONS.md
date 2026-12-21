# Journal des décisions

## 2026-12-20 • Nom du jeu

- Demande de Steve : « change banana land en babana land ». Le nom affiché et le fichier autonome deviennent « Babana Land » / `Babana-Land.html`. Les clés de sauvegarde (`banana-town-1`, `banana-mvog-v1`), le cache hors ligne, les identifiants techniques Godot et Android et l’adresse du site ne changent pas, pour garder les parties existantes.

## 2026-12-19 • Dépose, moto et coût des ordures

- Le lieu conserve ses coordonnées pour son enseigne et `destId`. Son `stop` porte la position de dépose et le cap de la rue en radians. L’ancienne zone de desserte sert à déterminer si le réseau rejoint le lieu. La dépose demande moins de 7 m jusqu’à l’arrêt et une vitesse inférieure à 1,6 m/s. Le passager descend du côté du lieu, quel que soit le sens de la moto.
- Le joueur a remplacé la demande MotoGP par une 125 classique de Yaoundé. La géométrie est locale et sans marque. Les appuis des bras et des jambes suivent le guidon et les repose-pieds. Le buste, la conduite, l’inclinaison et les limites de vitesse sont conservés.
- Retour de Steve : « je n'arrive plus à faire marche arrière ». À l'arrêt, un appui sur ↓, S, FREIN ou le joystick vers le bas fait reculer tout de suite, à 8 km/h. En roulant, la même commande freine, puis recule après 0,45 s à l'arrêt si elle reste appuyée. Moteur allumé, la moto arrêtée tient seule en pente ; cela remplace le frein à garder serré en côte.
- Les sacs et cartons en travers de la rue sont franchissables. Avec le moteur, une entrée coûte quatre points de réservoir. Le jeu mémorise le barrage traversé jusqu’à la sortie, y compris lors d’une sauvegarde. Le devis additionne cette perte à la consommation kilométrique. Seuls les kilomètres bénéficient de la marge de 3 %. À pied et en roue libre, la traversée est gratuite.
- Un générateur indépendant place les barrages et leurs objets. Le calcul d’itinéraire ne retient un détour que s’il réduit à la fois le nombre de traversées et la consommation estimée, charge et montées comprises.

## 2026-12-19 • Banana Land dans le navigateur

- Le joueur décide de monter à sec à partir de 3 % de descente. La touche B et le bouton tactile ont la même fonction. Le retour automatique à pied dépend de la vitesse et d’un seuil de pente plus faible. Une bosse franchie sur l’élan ne déclenche aucune négociation.
- La conduite avance par pas de 1/120 s. La gravité dépend de la pente signée, la charge agit sur l’accélération et le freinage. Le frein immobilise la moto dans les deux sens. Le recul volontaire est une manœuvre distincte. La vitesse est limitée à 22 m/s en descente.
- Le même calcul `burn` sert au devis et au débit sur les mètres réellement parcourus. Un écart de 3 % de réservoir (environ 290 m) est offert ; au-delà, le détour se paie. Sans cette limite, garder un client à bord rendait l’essence gratuite.
- Les portraits, les modèles GLB et les animations existants sont conservés. Le visage et le cou partagent le même éclairage. Les contours de coiffure et de barbe suivent la surface de la tête.
- Demande de Steve : la version web reçoit de nouveau des fonctions (budget d'essence, odeurs, poubelles, zones à risque, physique). Cela remplace, pour ces demandes, la règle du 16 décembre « plus de nouvelles fonctions en Three.js ».
- Zones à risque : toujours aux mêmes endroits, annoncées avant d'y entrer, sans nommer de lieu réel comme dangereux. Un vol au plus par nuit, 30 % de l'argent et 2 000 FCFA au maximum. Aucun coin sombre à moins de 90 m d'une station.

## Historique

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
| 2026-12-11 | L'initiation se joue dans la rue. Aïcha attend près du départ et demande une course courte jusqu'au Carrefour. Le joueur peut passer les indications à tout moment. | Codex |
| 2026-12-11 | À distance, les piétons gardent le volume et les motifs de leur coiffure. Les petits accessoires et les ombres disparaissent progressivement par seuil de distance, puis l'animation et l'affichage s'arrêtent. | Codex |
| 2026-12-14 | Cinq grades et des quartiers à débloquer ; le grade survit à la fin de partie | Steve |
| 2026-12-14 | Comptes pour continuer sur un autre appareil : jeu possible sans compte, e-mail et code à 6 chiffres | Steve, sur proposition de Claude |
| 2026-12-14 | Ordre : carrière, rue vivante, comptes, Mokolo (« le jeu d'abord »). Avis convergents de Codex et d'un second agent | Steve, sur proposition de Claude |
| 2026-12-14 | Voitures à redessiner, elles sont trop carrées. Vendeurs de plantain braisé et prunes, et de fried rice | Steve |
| 2026-12-14 | Quartiers construits avec OpenStreetMap et SRTM. Mapbox écarté comme source : ses conditions interdisent l'extraction et le stockage. Souhait initial de Steve : OpenStreetMap et Mapbox | Claude |
| 2026-12-14 | Cette feuille de route porte sur la version web ; la version Godot est en pause | Steve, sur proposition de Claude |
| 2026-12-14 | Claude pilote la réalisation ; Codex peut coder des parties délimitées, relues avant intégration | Steve |
| 2026-12-16 | Style personnages : proportions chibi inspirées du style de Ndokoti Run, sans reprise d'assets (aucun personnage, nom, logo, texture ni modèle repris ; personnages, visages et motifs wax / ndop dessinés par nous). Gabarit appliqué au chargement en Three.js sur les rigs et animations existants | Steve, réalisation Hark |

## 2026-12-10 : direction artistique « famille Ndokoti Run / Mboa »
Steve juge le design pas au niveau des jeux camerounais récents (Ndokoti Run, Le Responsable Mboa, 419 Rush). Décision : même famille de style (low-poly chaud, UI crème à gros contours et ombre décalée, avatars dessinés, argot), avec palette et assets propres. Les vraies rues restent, rendues en diorama stylé. Détails : docs/da/README.md.

## 2026-12-10 — Langage des PNJ
Steve : « Pidgin ou argot ». Les PNJ parlent un mélange d'argot de Yaoundé (camfranglais) et de pidgin ; l'interface reste en français. Pas de sélecteur de langue pour l'instant.
