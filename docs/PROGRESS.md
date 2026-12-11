# Journal de progression

## 2026-12-10

- **Les 7 personnages refaits d'après la planche DA `docs/da/02_personnages.jpg`** et fusionnés dans main (branche `ai-characters` mergée ; conflit de `PROGRESS.md` seul, aucun conflit de code avec Boarding/ClientNpc/CityBuilder). Nouveaux concepts face + dos en pose A générés avec la planche en référence (recadrages dans `tools/characters/concepts/ref/`), puis rembg → TripoSR CPU → `ai_pipeline.py`. 10 000 triangles chacun, texture 1024², 1,62–1,65 m (bayam-sellam 1,95 m bassine comprise).
  - Le pilote est toujours le **benskineur** ; clients, passagers et piétons tirent dans les six autres (`CharacterModels.Townsfolk`, `CityBuilder.NextCharacterIndex`, groupes de trottoir). Les modèles Grab3D `man_tshirt`/`woman_business` (~167 000 sommets) sont supprimés du dépôt, de `CREDITS.md` et de `fetch_assets.sh`.
  - Cuisson corrigée : concept dilaté empaqueté avant la cuisson (fini les flancs gris-blanc), dessus de tête projeté (casquette bleue, foulard, chéchia, chignon) au lieu du blanc TripoSR.
  - Props retirés des concepts, à ajouter en objets séparés : cartable (fonctionnaire), téléphone (étudiante), ballon (jeune Lions), canne (vieux papa). Pas de logo, d'écusson ni de numéro sur le maillot.
  - Vérifié : `dotnet build` OK, `--autotest` OK (`[world] assis=True passager=True`, dérive moto 0,04 m à la montée, 0,03 m à la descente), captures 18b–22 (`docs/captures/persos/`), planche comparative `docs/captures/persos/persos_vs_planche.jpg`.
  - Reste : géométrie TripoSR molle (mains en moufles, visages moins nets que la planche, nez/oreilles peu marqués), proportions moins « grosse tête » que la planche, motifs wax flous sur les flancs, bébé de la mama peu lisible de profil, bassine de la bayam-sellam passagère à surveiller sous la caméra de jeu (haute, hors collision).
- **Carte réelle de Mvog-Mbi (OSM + relief Copernicus)**. La ville quadrillée est remplacée par le vrai quartier : 1,2 × 1,2 km centré sur 3,8508 N 11,5212 E (entre le marché et le carrefour Mvog-Mbi, coordonnées vérifiées via Nominatim).
  - Outil `godot/tools/map/build_map.py` (bbox en paramètre, cache local) : OSM via Overpass (trois serveurs essayés, tous en panne ce jour) puis API OSM 0.6 en secours ; relief Copernicus DEM GLO-30 (bucket AWS public) nettoyé des bâtiments (ouverture morphologique) et lissé, grille de 2 m ; routes drapées sur une version lissée du relief.
  - Données : 292 tronçons de route (21,6 km, graphe routable), 12 km de trottoirs (axes principaux goudronnés seulement), 2 235 bâtiments (hauteur 1-3 niveaux estimée, toits tôle ou dalle), 63 POI nommés, 2 024 arbres OSM. Dénivelé 48,6 m, pente max sur route 19,7 % (Rue 4.142, en latérite).
  - Godot : relief en tronçons de 60 m à 3 niveaux de détail + `HeightMapShape3D` ; routes goudron / latérite / béton avec carrefours ; vrais nids-de-poule (trous dans la collision), dos-d'âne inclinés selon la pente, clous ; bâtiments extrudés et fusionnés par zone de 150 m (murs crépis peints avec fenêtres à nacos, portes métalliques, éclaboussures de latérite ; toits en tôle rouillée ou peinte, dalles béton) ; lieux du jeu recalés sur les vrais POI (Marché, Station Total, Garage « 3S », Église, Gare routière Central Voyage, Pharmacie des Capucines, Collège Madeleine, Polyclinique Mbarga, Carrefour) ; enseignes aux vrais noms des POI.
  - Taxis IA sur le vrai graphe (voie de droite, sens uniques, tangage en pente). GPS : itinéraire A* sur le graphe réel (minicarte, grande carte, flèche 3D, distance par la route). Minicarte et grande carte dessinées depuis les routes et bâtiments OSM, relief ombré, noms de lieux et de rues. Attribution OSM / Copernicus sur l'écran titre, la grande carte et la minicarte, et dans `godot/assets/CREDITS.md`.
  - Physique en pente : la moto roule en roue libre dans les côtes (l'immobilisation automatique ne s'applique plus qu'en dessous de 6 %) et le frein tient à l'arrêt en pente. Banc d'essai : test de côte ajouté.
  - Résultats `--autotest` : voir le README (montée 18,8 % avec passager à 20 km/h, descente roue libre 0 → 14 km/h en 4 s, maintien au frein).
  - Budget de rendu mesuré (vue de jeu, ombres comprises) : ~92 000 triangles pour la carte ; le total (~250 000-290 000) est dominé par la moto, le pilote, le passager et les piétons (~170 000). À traiter côté personnages (LOD).
- **Finitions des vêtements** (`godot/tools/characters/chibify.py`) : ourlets nets (bords lissés le long de la boucle, petits triangles isolés supprimés, épaisseur rentrée vers le corps), bas du t-shirt remonté au-dessus de l'entrejambe, semelles plates avec une découpe franche semelle/dessus, épaules adoucies. Les cinq GLB sont régénérés. Le « ! » des clients est monté à 2,05 m. APK debug réexporté (`godot/build/BananaLand.apk`, 119 Mo). Reste visible : un petit trou de manche à l'épaule quand le bras est levé (pilote au guidon) ; APK pas encore testé sur téléphone.
- **Personnages Blender intégrés (Godot 4.3 .NET)**. Les cinq modèles chibi CC0 habillent le pilote, les passagers, les clients et les piétons. Le tirage des modèles en ville est reproductible et le client retrouve la même tenue une fois à bord. Deux groupes animent les trottoirs du marché et de la station. Les semelles suivent le sol, les mains du pilote suivent le braquage et ses pieds restent calés sur les repose-pieds. Les captures de contrôle incluent les vues de la moto et des gros plans des piétons et d’un client.
- **Banana Land (Godot)** : les piétons, clients, passagers et le pilote adoptent des proportions chibi, avec des formes arrondies, des carnations brunes variées, des coiffures et des tenues inspirées des rues de Yaoundé. Les modèles sont générés en C# à partir de graines reproductibles. Le client garde son apparence en montant sur la moto, et les poses assises s’ajustent aux poignées et aux repose-pieds.

## 2026-12-09
- Trois concepts proposés ; Moto Yaoundé retenu.
- **Prototype v0** (2D, runner à 2 voies) : changement de voie au swipe, se faufiler sous les camions 16 roues, clients, jauge de confort, 4 talismans en boutique. Retour de Steve : il faut un vrai jeu 3D en monde ouvert.
- **Prototype v1 (3D, Mvog-Mbi)** lancé : conduite manuelle, joystick + gaz/frein/klaxon, minimap et carte, clients et marchandage, réactions en bulles, pannes, chaîne de 8 objectifs.
- Dépôt GitHub créé comme mémoire du projet.
- Code du prototype 3D ajouté dans `prototypes/web-3d`.
- **Prototype v2 (3D)** après retour de Steve (« les personnes sont des carrés, pas de carte pour s'orienter ») : personnages humanoïdes animés (jambes/bras qui marchent, visages, pagnes, foulards), clients qui font signe de la main, passager et chauffeur assis ; flèche GPS 3D + cible et distance à l'écran ; minimap ronde qui tourne avec la moto + itinéraire tracé (aussi sur la grande carte) ; façades avec fenêtres et portes, enseignes de boutiques (Call-box, Orange Money, Pharmacie…) ; caméra recalée et départ sans collision.
- **Prototype v3** après retour de Steve (« la conduite doit être plus réaliste, la moto passe dans les voitures ») : physique de moto (accélération qui plafonne à ~58 km/h, frein ~0,75 g, frein moteur, rayon de braquage qui s'élargit avec la vitesse, inclinaison dans les virages, direction progressive, léger glissement), roue avant qui braque et roues qui tournent ; collisions solides avec les taxis (boîte orientée, la moto est repoussée) et les piétons ; chute avec la moto couchée 2 s après un choc > ~16 km/h ; son moteur qui suit le régime, klaxon et bruit d'accident ; nouveau modèle de moto (fourche, guidon, phare, pot, selle) et pilote casqué.
- **Prototype v3.1** (retour Steve : « toujours des carrés, difficile à jouer, crevaisons tout le temps sans rien voir ») : personnages en formes arrondies (capsules, yeux, nez, foulards) ; plus de crevaison aléatoire : clous visibles sur la route (60 % de crevaison) et nids-de-poule (abîment la moto, gênent le passager) ; joystick avec zone morte et courbe progressive, braquage plus généreux à basse vitesse. Limite assumée : formes générées en code ; vrais modèles 3D prévus avec Godot.

## 2026-12-09 — Projet Godot 4 (C#) : base « Moto Yaoundé »
- Nouveau dossier `godot/` (Godot 4.3 .NET, rendu mobile, cible Android arm64) : `project.godot`, `MotoYaounde.csproj/.sln`, scènes `Main.tscn` et `Moto.tscn`, scripts C# par domaine (Core, Vehicle, Characters, World, UI, Audio), préréglage d'export Android, README en français.
- **Moto** : RigidBody3D avec suspension custom par roue (profil de pneu à 9 rayons, ressort + amortisseur, butée), propulsion arrière, freins avant/arrière séparés (plongée de fourche), rayon de braquage qui s'élargit avec la vitesse, inclinaison visuelle en virage, chocs (trottoir, dos-d'âne, nid-de-poule) avec son, secousse caméra, perte de vitesse et risque de chute au-delà de 22 km/h.
- **Passager riggé** assis derrière le pilote : buste, tête et bassin sur ressorts pilotés par l'accélération de la selle ; réactions (« Doucement ! », « Mon dos ! », freinage, virages, vitesse) ; la jauge de confort baisse le prix payé (60 % à 100 % + pourboire).
- **Ville test Mvog-Mbi** générée en C# : chaussées, trottoirs surélevés de 15 cm avec bordures, dos-d'âne de 12 cm, nids-de-poule de 10 cm (vrais trous), planches à clous, bâtiments avec collisions et enseignes, lieux du prototype, piétons animés et taxis jaunes physiques qui roulent à droite et insultent.
- Logique du prototype web portée : clients et marchandage, essence, garage, crevaisons, 8 objectifs, journée 6h-20h, minicarte tournante + grande carte, flèche GPS, joystick + GAZ/FREIN/AR/KLAXON, clavier.
- **Assets CC0** (licences vérifiées, `godot/assets/CREDITS.md`) : personnages riggés et moto Grab3D, voitures, bâtiments, parasols et sons Kenney ; script `godot/tools/fetch_assets.sh`.
- **Validé** : compilation `dotnet build` et `godot --headless --build-solutions` sans erreur ni avertissement, import des assets, démarrage de la scène, banc d'essai `--autotest` (repos stable, 0→43 km/h en 4 s, freinage ≈ 0,78 g, trottoir 20 km/h = −6 km/h et « Ma colonne ! », chute à 32-45 km/h, dos-d'âne 40 km/h = « Mon dos ! »). **Non validé** : rendu visuel (pas d'écran), export APK et test sur téléphone.

## 2026-12-10 (soir) — Effets et langage des PNJ
- `World/Atmosphere.cs` : cycle jour/nuit (ciel, soleil/lune, brouillard), 140 lampadaires (MultiMesh + 6 vraies lumières recyclées), 338 boutiques éclairées dont ~22 % avec groupe électrogène.
- Coupures de courant la nuit (25–60 s, toutes les 70–160 s) : lampadaires et boutiques s'éteignent, les groupes restent allumés en vacillant, bruit de groupe électrogène ; piétons et passager réagissent.
- Pluie aléatoire : gouttes, ciel gris, son ; la route se mouille et l'adhérence baisse (−42 % sur latérite, −20 % sur goudron).
- `Vehicle/MotoFx.cs` : phare la nuit/pluie/coupure, feu arrière (stop au freinage), poussière de latérite sur route sèche, fumée d'échappement.
- `Core/Lines.cs` : toutes les répliques des PNJ en argot camfranglais + pidgin (interface en français).
- Message de chute « bordure » corrigé (choc générique) ; réplique du benskineur après un choc corrigée.
- Captures : docs/captures/effets (11 nuit, 12 coupure, 13 pluie, 14 poussière, 15 quartier de nuit, 16 quartier en coupure).

### Passe 2 (22h) — corrections
- Lampadaires sur **toutes** les rues goudronnées (181, contre 140) ; les pistes en latérite restent sans éclairage, comme en vrai.
- Halo orangé au sol sous chaque lampadaire (disque additif en MultiMesh, 1 draw call) ; 8 vraies lumières recyclées (portée 18 m).
- Coupure plus lisible : deux clignotements puis le noir, lumière ambiante −55 %, la lueur orangée de la ville disparaît du brouillard ; retour progressif du courant (~1 s).
- Fenêtres de boutiques plus grandes et plus contrastées (presque éteintes en coupure, sauf groupes électrogènes qui vacillent).
- Poussière et fumée : bouffées rondes floues avec rotation aléatoire (fini les carrés).
- Bug corrigé : l'ambiance ne se mettait pas à jour pendant la pause (le ciel restait sur l'heure précédente) ; `Atmosphere` tourne maintenant en `ProcessMode.Always`, ses minuteries s'arrêtent en pause.
- `FogScale` : brouillard réduit pour les vues aériennes (et la grande carte plus tard).
- Limites : de près dans la rue du marché, l'écart nuit/coupure reste modéré (peu de lampadaires dans le champ) ; non testé sur téléphone ; coût GPU des 8 lumières à mesurer sur Android.

## 2026-12-10 (22:20 EST) — Objets, disposition, topographie, densité, montée/descente
- `Characters/Boarding.cs` : le client marche jusqu'au flanc gauche de la moto, enjambe la selle (arc + pivot), s'assoit ; la suspension arrière s'enfonce. Descente à l'arrêt : il enjambe vers la gauche, pose le pied, paie (bulle sortie du piéton) puis repart à pied. Freins tenus et commandes bloquées pendant l'animation (`InputState.HoldBrake`).
- `World/CityDressing.cs` : densité (+900 maisons en parpaings/tôle comblant les terrains vides, orientées vers la rue, 2 niveaux plus fréquents près du marché) ; murets de soutènement en moellons sur les pistes à fort dévers (~1 km) ; objets placés sur bas-côtés et trottoirs, jamais sur la chaussée ni sur les places de clients : ~610 étals (marché + abords, densité décroissante), 44 call-box, 27 vendeurs de zoua-zoua, 24 braiseurs (fumée), 15 tas d'ordures, 21 pousse-pousse, 25 benskins garés (file au carrefour), panneaux peints, poteaux ENEO + câbles. MultiMesh par type et par case de 80 m, collisions.
- Piétons : 24 (60 % à moins de 150 m du marché).
- Tirage aléatoire séparé : les dangers (nids-de-poule, dos-d'âne) restent aux mêmes places.
- Captures : `docs/captures/monde/` (mode `-- --screenshots --world`).
- Limites : animation de montée procédurale (pas de clip d'enjambée) ; triangles générés en hausse (≈1,28 M au total, à mesurer en vue de jeu) ; peu d'objets visibles sur la capture du carrefour ; l'heure forcée de la capture n'est pas appliquée (6 h au lieu de 16 h 48).

## 2026-12-10 22:50 — Interactions passager corrigées
- Bug : la moto avançait pendant la montée (frein tenu à l'arrêt = marche arrière ; la fermeture du dialogue remettait `Locked` à faux). Nouveau `InputState.Parked` : moto tenue immobile, même en pente (dérive mesurée 0,04 m montée, 0,03 m descente, contre 4,12 m avant).
- Montée : le client contourne par l'arrière, se tourne dans le sens de la moto, pose la main sur la selle, lève la jambe (IK) et s'assoit.
- Descente côté bord de route (`CurbSide`), main sur la selle, jambe qui repasse ; paiement depuis le piéton.
- Client à bout : demande à descendre et attend l'arrêt (plus de saut d'une moto qui roule). Arrivée validée seulement à l'arrêt, avec « C'est ici, arrête-toi ! » à 12 m.
- Chute avec passager : il tombe, se relève et part sans payer.
- Captures `--world` au ralenti (x0,08) pour voir l'enjambée en rendu logiciel.
- Reste : jambe qui part trop en arrière à la descente, enjambée peu visible côté caméra à la montée ; un vrai clip reste meilleur.
- 23:02 : défaut de descente corrigé : c'était la jambe côté trottoir qui se levait (vers l'arrière). Désormais le pied côté trottoir reste au sol et la jambe côté moto repasse au-dessus de la selle (`SwingSide = -side`).
