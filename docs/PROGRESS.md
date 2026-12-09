# Journal de progression

## 2026-12-09
- Trois concepts proposés ; Moto Yaoundé retenu.
- **Prototype v0** (2D, runner à 2 voies) : changement de voie au swipe, se faufiler sous les camions 16 roues, clients, jauge de confort, 4 talismans en boutique. Retour de Steve : il faut un vrai jeu 3D en monde ouvert.
- **Prototype v1 (3D, Mvog-Mbi)** lancé : conduite manuelle, joystick + gaz/frein/klaxon, minimap et carte, clients et marchandage, réactions en bulles, pannes, chaîne de 8 objectifs.
- Dépôt GitHub créé comme mémoire du projet.
- Code du prototype 3D ajouté dans `prototypes/web-3d`.
- **Prototype v2 (3D)** après retour de Steve (« les personnes sont des carrés, pas de carte pour s'orienter ») : personnages humanoïdes animés (jambes/bras qui marchent, visages, pagnes, foulards), clients qui font signe de la main, passager et chauffeur assis ; flèche GPS 3D + cible et distance à l'écran ; minimap ronde qui tourne avec la moto + itinéraire tracé (aussi sur la grande carte) ; façades avec fenêtres et portes, enseignes de boutiques (Call-box, Orange Money, Pharmacie…) ; caméra recalée et départ sans collision.
- **Prototype v3** après retour de Steve (« la conduite doit être plus réaliste, la moto passe dans les voitures ») : physique de moto (accélération qui plafonne à ~58 km/h, frein ~0,75 g, frein moteur, rayon de braquage qui s'élargit avec la vitesse, inclinaison dans les virages, direction progressive, léger glissement), roue avant qui braque et roues qui tournent ; collisions solides avec les taxis (boîte orientée, la moto est repoussée) et les piétons ; chute avec la moto couchée 2 s après un choc > ~16 km/h ; son moteur qui suit le régime, klaxon et bruit d'accident ; nouveau modèle de moto (fourche, guidon, phare, pot, selle) et pilote casqué.
