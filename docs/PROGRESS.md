# Journal de progression

## 2026-12-16

- **Benskineur 3D sur l'accueil.** Demande de Steve : « construire le personnage en 3D au lieu de mettre une photo » (jambes et pieds plats sur l'image). L'image `benskin.png` est remplacée par le modèle m1 rendu en direct dans un petit canvas (`web/mascot.js`) : idle, pouce levé posé par les os du bras droit, rotation lente qui suit un peu la souris, ombre douce, contour encre. Il apparaît dès que m1 est chargé (place réservée, la carte ne saute pas) ; sur téléphone il se tient au-dessus de la carte, loin du bouton Jouer. Le clic sur Jouer arrête sa boucle et libère son contexte WebGL.
- **Tenue commune** (`web/outfit.js`) : casquette bleue à l'envers accrochée à l'os de la tête, gilet fluo à bandes grises sur maillot rouge à col et manches verts avec étoile jaune, short sombre à poches, mollets et claquettes noires. Le benskineur en jeu (conduite et poussée) porte la même tenue ; la couleur du gilet suit toujours le grade.
- **Vendeurs du marché en 3D.** Les 30 images plates posées devant les étals sont remplacées par des personnages animés (5 modèles, discussion ou attente, hauts teintés), tournés vers leur étal, sans ombre portée (rond d'ombre seul), masqués au-delà de 60 m (45 m sur téléphone). Les images restent pour la vue sans 3D.
- **Clarté pour un non-joueur (version web).** Retour de Steve : « l’expérience, j’ai du mal à comprendre ». Nouvelle page d’accueil : une phrase, trois étapes illustrées (repérer le « ! », s’arrêter, suivre la flèche), commandes de l’appareil détecté (tactile ou clavier), gros bouton Jouer / Continuer rempli par la barre de chargement. L’ancien encadré de six paragraphes a disparu.
- **Première course guidée.** Sept consignes courtes dans une grosse bulle, chacune validée par l’action (avancer 12 m, tourner, rejoindre le client, s’arrêter, « D’accord », suivre la flèche, s’arrêter à destination), puis le paiement expliqué. Course courte (150 à 400 m), seul le bouton « D’accord » reste dans la négociation, bouton à presser mis en valeur. « Passer le tutoriel » à tout moment ; drapeau career.tutorial sauvegardé, compatible avec les anciennes sauvegardes.
- **Divulgation progressive.** Pendant la première course : pas de police, ni itinéraire violet, ni Parler, Essence, vue aérienne, horloge, grade ou statistiques. Ensuite, une bulle d’une ligne la première fois : essence basse, panne sèche, grande carte, négociation, 2ᵉ passager, passants (career.seen). Le barrage garde sa ligne rouge d’annonce à 90 m dans l’objectif.
- **HUD.** Couleurs de la DA (crème #FFF4DC, vert forêt #14301F, latérite #E2652B, banane #FFC93C). Sur téléphone, argent / son-pause / mini-carte sur une rangée, objectif sur une ligne pleine largeur dessous, flèche orange ronde. GAZ, FREIN et KLAXON agrandis, joystick libellé « TOURNER ».
- **Tests.** Nouveau scénario tuto.cjs (PC, téléphone, sans WebGL) avec captures. Chromium de Playwright possible à la place d’Edge via tests/pw-local.cjs. Reste à faire : essai par Steve sur son téléphone.

## 2026-12-14

- **Cap fixé, aucun code modifié.** Conception « Un Mvog-Mbi vivant » écrite dans `docs/superpowers/specs/`, feuille de route refaite en cinq étapes.
- **Avis croisés.** Codex et un second agent ont lu le code séparément. Constats communs : pas de but à long terme, pénalités tirées au hasard, circulation sans priorité aux carrefours, vendeurs purement décoratifs.
- **Retours de Steve.** Voitures trop carrées ; vendeurs de plantain braisé et prunes et de fried rice à ajouter.
- **`web/` est dans git**, sur la branche `mvog-mbi-vivant`.
- **Étape 1 codée : la carrière.** Cinq grades, un objectif affiché à la fois, scène de promotion, gilet par grade. Le grade survit à la fin de partie. Les anciennes parties sont converties. Mama Rose attend dès le troisième grade et se souvient de la dernière course.
- **Police.** Barrages visibles et annoncés à la place des contrôles et agressions tirés au hasard. Refuser coûte 20 minutes et une demi-étoile, sans terminer la partie.
- **Corrigé.** La gare routière était inaccessible par la route, ce qui aurait bloqué le quatrième grade. Sur téléphone, « Recommencer » ne chevauche plus le klaxon.
- **Tests.** Au départ, 3 scénarios sur 15 échouaient à cause du contrôle aléatoire. Le test de fin de journée a aussi été adapté au bilan du soir. Reste à faire : essai par Steve et mesure sur un vrai téléphone.

## 2026-12-11

- **Première course jouable.** Aïcha fait signe à côté du départ et propose un trajet court jusqu'au Carrefour. L'initiation présente les commandes, le client et l'arrivée au fil des actions. Elle peut être passée à tout moment. Les clients négocient en français camerounais et les passagers réagissent à la prise en charge, aux freinages, chocs, virages, excès de vitesse et à l'arrivée. Les groupes du trottoir alternent discussions, saluts et danse.
- **Personnages et conduite.** Les capsules suivent la corpulence et les bulles suivent la hauteur animée des coiffures. La selle arrière, la position du bassin de m2, la prise du guidon et la caméra ont été recalées. Les créoles rejoignent les lobes, les branches des lunettes suivent l'os de tête et les carnations ont retrouvé des tons bruns chauds au soleil et à l'ombre. Les GLB et le générateur Blender conservent les modèles d'origine.
- **Lecture sur téléphone.** Commandes et textes agrandis, flèche GPS à plat, petite secousse sur les chocs et reçu d'arrivée avec total, prix de la course, pourboire et confort. Le signal de paiement réutilise un son Kenney CC0 déjà présent.
- **Piétons à distance.** Traits fins et ombres supprimés à partir de 16 m, animation à environ 12 Hz jusqu'à 32 m, pose figée jusqu'à 48 m puis modèle masqué. Mesure Godot Mobile en 1280 × 720 avec un personnage seul, en triangles / appels de dessin visibles. Les mesures « avant » conservent le LOD de maillage de l'import Godot avec tous les accessoires affichés.

  | Modèle | À 5 m, détail complet | À 22 m, avant → après | À 52 m, avant → après |
  |---|---:|---:|---:|
  | f1 | 18 938 / 11 | 7 018 / 11 → 6 970 / 8 | 2 854 / 11 → 0 / 0 |
  | m1 | 17 184 / 9 | 5 472 / 9 → 5 408 / 8 | 2 218 / 9 → 0 / 0 |
  | f2 | 17 504 / 15 | 5 452 / 15 → 5 368 / 9 | 1 782 / 15 → 0 / 0 |
  | m2 | 18 150 / 10 | 5 014 / 10 → 4 986 / 9 | 2 370 / 10 → 0 / 0 |
  | f3 | 17 760 / 12 | 4 412 / 12 → 4 336 / 8 | 1 788 / 12 → 0 / 0 |

- **Validation Windows, Godot 4.3 Mono.** Compilation sans erreur ni avertissement. Import, `--autotest` et `--screenshots` sortent avec le code 0. Les 22 captures à 720p incluent l'acceptation tactile simulée et le reçu de la première course. Mesures de référence retrouvées au repos (0,006 m/s), à l'accélération (43,2 km/h après 4 s) et au freinage (1,57 s, ≈ 0,78 g). Bordure à 20 km/h mesurée à 14,2 km/h après le choc. Les réactions du passager et le risque aléatoire de chute sont observés en essai. Le rendu, les performances et le son sur un téléphone restent à vérifier.

## 2026-12-10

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
