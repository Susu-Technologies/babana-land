# Banana Land : un Mvog-Mbi vivant, une carrière, un compte

_Conception, 2026-12-14. Statut : approche 1 choisie par Steve. Document à valider avant le code._

## Pourquoi

Le jeu web répète une seule boucle : prendre un client, négocier, déposer. Rien ne mène plus loin, et la ville ne se souvient pas du joueur. Objectif : donner envie de revenir, faire croire à la rue, et permettre de continuer sur un autre appareil.

**Réussite :** un nouveau joueur comprend son objectif dès la première minute, enchaîne trois courses, et retrouve sa partie sur un autre téléphone. Le jeu tient 30 images par seconde sur un Android d'entrée de gamme.

## Périmètre

**Inclus :** version web (`web/`), grades, risques lisibles, circulation, piétons, vendeurs de rue, voitures redessinées, sons, comptes, Mokolo.

**Exclu :** version Godot, multijoueur, classement entre joueurs, paiement, troisième quartier, talismans, camions 16 roues, météo.

**À éviter absolument :** une grande ville vide, une pénalité que le joueur n'a pas pu voir venir, une partie écrasée en silence, un compte obligatoire pour jouer.

## Approches étudiées

1. **Le jeu d'abord (choisie par Steve) :** grades, carrefour vivant, comptes, Mokolo. Chaque étape est jouable et on ne synchronise qu'une sauvegarde stabilisée. Le changement d'appareil arrive en troisième.
2. **Les comptes d'abord :** reprise rapide sur un autre appareil, mais format de sauvegarde à refaire et jeu pas plus prenant.
3. **Mokolo d'abord :** nouveauté visible, mais deux quartiers peu vivants.

Codex et un second agent, consultés séparément, recommandent tous deux l'ordre de l'approche 1.

Les chiffres marqués _(réglage)_ sont des valeurs de départ à ajuster en jouant.

## Étape 1 : la carrière

### Grades

Un seul objectif principal est affiché à la fois. Une promotion déclenche une courte scène, un nouveau gilet et une nouveauté de jeu. Le grade survit à la fin de partie ; l'argent, la journée et la moto repartent à zéro.

| Grade | Objectifs pour atteindre le suivant _(réglage)_ | Ce que le grade apporte |
|---|---|---|
| 1. Débutant | Faire le plein, réussir une première course, gagner 1 000 FCFA | Courses courtes, aide affichée |
| 2. Benskineur | Déposer un client au marché, négocier mieux que la première offre, 3 courses sans plainte | Vendeurs de rue, petits colis |
| 3. Habitué du carrefour | 15 courses, passer un contrôle en règle, 3 courses avec la même habituée | Clients réguliers, dont Mama Rose |
| 4. Chef de secteur | Réputation de 4 étoiles, verser 3 jours de suite au propriétaire, réussir la livraison de Mama Rose vers Mokolo | Courses longues et pressées, accès à Mokolo |
| 5. Légende de Mvog-Mbi | Grade final | Gilet unique, salutations dans la rue |

Les objectifs de réparation de l'ancien parcours ne sont pas repris : le jeu actuel n'a pas de garage.

### Risques lisibles

- Les contrôles ont lieu à des barrages visibles, près des vrais postes de police ou à des points annoncés. On peut ralentir, faire descendre le troisième passager, prendre un autre chemin, négocier ou payer.
- Refuser de payer coûte du temps et de la réputation, mais ne termine plus la partie.
- L'agression tirée au hasard pendant la conduite est supprimée.
- La partie se termine toujours en cas de panne sèche sans argent ou de versements impayés. Le joueur est prévenu avant.

### Habitués

Mama Rose est une habituée avec un nom, un visage et une mémoire : dernier prix, confort de la dernière course, nombre de courses. Ses répliques changent en conséquence.

## Étape 2 : la rue vivante

On commence par un seul carrefour, celui du marché Mvog-Mbi. Il est étendu au quartier seulement quand il est crédible et fluide.

### Voitures redessinées

Retour de Steve : les voitures sont trop carrées. Les modèles actuels viennent d'un pack low-poly Kenney.

- Nouvelles carrosseries arrondies, faites avec Blender comme les personnages : capot et toit bombés, ailes marquées, pare-brise incliné, arêtes adoucies, vraies roues avec jantes, phares et pare-chocs.
- Dans l'ordre : **taxi jaune** (berline usée, galerie ou autocollants), berline, minibus, 4x4, pick-up.
- Silhouettes crédibles à Yaoundé, sans logo ni marque réelle.
- Budget par voiture _(réglage)_ : 5 000 triangles au plus de près, une version allégée de loin, une seule texture partagée.
- Contrôle : captures avant et après, de près et dans la rue, validées par Steve.

### Vendeurs

| Vendeur | Vend | Effet en jeu _(réglage)_ |
|---|---|---|
| Braiseuse au bord de la route | **Plantain braisé et prunes** (safou), 300 FCFA | Confort des passagers à bord +15 |
| Vendeur de **fried rice**, marmite et glacière | Assiette de riz sauté, 500 FCFA | Les clients négocient un tour de plus pendant 3 heures de jeu |

- Chacun a son étal reconnaissable : gril et fumée, bassine de prunes, marmite, parasol, tabouret.
- On s'arrête à côté pour acheter. Le vendeur appelle, sert, plaisante, et râle si on bloque son étal ou si on le frôle.
- Deux ou trois piétons se regroupent autour des étals, ce qui rétrécit la chaussée.
- Un vendeur ambulant s'approche seulement des véhicules arrêtés et recule quand ils repartent.
- Les heures comptent : plus de plantain en fin de journée, plus de fried rice à midi et le soir.

### Circulation et piétons

- **Voitures :** gardent une distance selon la vitesse, cèdent au carrefour selon l'importance de la rue, ne s'engagent pas si la sortie est bouchée. Après 3 s bloquées, elles avancent doucement ; après 8 s, l'une cède. Aucun blocage définitif.
- **Taxis :** s'arrêtent près des gens qui attendent, chargent 4 à 10 s, repartent en klaxonnant.
- **Benskins :** remontent lentement les files si l'espace suffit, et se disputent les clients avec le joueur.
- **Piétons :** vont d'un lieu à un autre (étal, arrêt, entrée), traversent quand l'écart est suffisant, parfois en groupe, hésitent ou courent au klaxon.
- **Scène de référence :** un taxi s'arrête, la file se forme, les motos se faufilent, les piétons traversent.

| Distance (téléphone) _(réglage)_ | Présents | Calcul |
|---|---|---|
| Moins de 45 m | 8 véhicules, 8 personnes | Règles complètes |
| 45 à 120 m | 10 véhicules, 12 personnes | 5 à 10 fois par seconde, mouvement lissé |
| Plus de 120 m | Densité par rue | Aucun personnage |

Si l'image ralentit, le jeu réduit d'abord les personnages éloignés. Ne sont pas simulés : trajets dans toute la ville, accidents entre véhicules, intérieurs, emplois du temps complets.

### Sons

Ambiance de marché, klaxons, appels de taxis et de vendeurs, moteurs proches et lointains. Sons libres de droits ou enregistrés avec l'accord des personnes. Les voix camerounaises sont à enregistrer par Steve ou ses proches ; en attendant, les bulles restent.

## Étape 3 : les comptes

- On joue sans compte. La connexion est proposée après la première promotion, dans la pause et à l'accueil.
- Connexion par e-mail et code à 6 chiffres, plus un pseudo. Aucun mot de passe, nom réel, téléphone ou position GPS.
- La partie locale est rattachée au compte à la première connexion.
- Sauvegarde locale en continu ; envoi après une course, à la pause et au retour du réseau.
- Si deux parties diffèrent, le jeu montre les deux (grade, quartier, argent, jour, courses, date) et laisse choisir. La partie écartée est gardée 30 jours.
- Suppression du compte et des sauvegardes depuis le jeu, avec confirmation.
- La triche dans une partie solo est acceptée ; le serveur vérifie seulement la forme et les bornes des données.

## Étape 4 : Mokolo

- Environ 1,2 x 1,2 km autour du marché Mokolo, téléchargé seulement une fois débloqué.
- Différence de jeu : foule dense, pousse-pousse lents, livraisons de marchandises.
- Accès par la mission de Mama Rose.

## Données de carte

- **OpenStreetMap :** rues, bâtiments, lieux et limites. **SRTM :** relief.
- **Mapbox n'est pas une source des quartiers.** Ses conditions d'octobre 2026 interdisent l'extraction (1.6), l'export et le stockage (1.9), et limitent le cache à 30 jours sur l'appareil (2.8.1). Usage possible plus tard : carte en ligne de choix du quartier.
- Les données dérivées d'OpenStreetMap sont proposées sous licence ODbL, avec crédit visible. Missions, vendeurs et corrections sont dans des fichiers séparés. Le partage des corrections de rues reste à confirmer juridiquement.
- Chaîne de production : extrait daté, découpe, conversion en mètres, graphe des rues, corrections manuelles, contrôles, fichier de quartier versionné. L'outil qui a produit `mvog-data.js` n'a pas été retrouvé : il faut le refaire.
- Contrôles : rues reliées, lieux accessibles, points de départ valides, taille du fichier.

## Organisation du code

Three.js est conservé, sans nouveau framework. Quatre modules sortent peu à peu de `web/town.js` :

| Module | Rôle |
|---|---|
| `district.js` | Charger un quartier, recherches dans l'espace, itinéraires |
| `traffic.js` | Faire avancer véhicules et piétons, sans affichage, avec hasard reproductible |
| `progress.js` | Recevoir les événements du jeu, rendre objectifs et grades |
| `save.js` | Format, migration, comparaison de deux parties |

`town.js` garde l'affichage, les commandes et l'assemblage.

**Sauvegarde version 2 :** `{schema, saveId, revision, baseRevision, updatedAt, career:{grade, objectives, districts, stats, regulars}, run:{district, mapVersion, player, trips}}`. `career` survit à la fin de partie, `run` non. Les destinations utilisent un identifiant stable : aujourd'hui elles sont enregistrées par position dans une liste, donc changer la carte changerait les destinations. Les parties existantes sont converties sans perte.

**Services :** site sur Vercel, connexion et base de données chez Supabase, accès limité à ses propres données. Le serveur refuse une sauvegarde qui ne part pas de la dernière version connue. Les e-mails demandent un nom de domaine et un service d'envoi.

**Codex** code des parties bien délimitées (`traffic.js` en premier). Claude relit, teste et intègre.

## Vérifications

- Tests sans affichage : progression, migration, conflits, 10 minutes de circulation sans blocage ni chevauchement.
- Les tests navigateur existants restent verts à chaque étape.
- Mesure d'images par seconde sur un vrai Android d'entrée de gamme avant et après l'étape 2.
- Comptes : deux appareils, coupure réseau, conflit, suppression.

## Ce que Steve doit fournir

| Quoi | Pour |
|---|---|
| Un Android d'entrée de gamme pour les essais | Étape 2 |
| Photos de taxis, d'étals et du carrefour ; voix si possible | Étape 2 |
| Compte Supabase, nom de domaine | Étape 3 |

## Laissé au constructeur

Valeurs de réglage, textes secondaires, détails d'interface dans le style « cartes crème » actuel, choix du service d'e-mail.
