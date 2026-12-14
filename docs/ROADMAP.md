# Feuille de route

_Mise à jour : 2026-12-14. Conception détaillée : [Un Mvog-Mbi vivant](superpowers/specs/2026-12-14-mvog-mbi-vivant-design.md)._

**Légende :** `[x]` fait et vérifié · `[~]` en cours · `[ ]` à faire

| Étape | État | Ce que le joueur gagne |
|---|---|---|
| 0. Sécuriser la base | En cours | Rien de visible, mais le travail est protégé |
| 1. La carrière | Codée, à essayer par Steve | Un but, des grades, des risques qu'on voit venir |
| 2. La rue vivante | À faire | Belles voitures, vendeurs, circulation crédible, sons |
| 3. Les comptes | À faire | Continuer sur un autre appareil |
| 4. Mokolo | À faire | Un second quartier qui se joue autrement |

## 0. Sécuriser la base
- [x] Mettre `web/` dans git, branche `mvog-mbi-vivant` sur GitHub
- [x] Relancer tous les tests existants : 12 sur 15 au départ, tous verts après l'étape 1
- [ ] Mesurer la fluidité sur un vrai Android d'entrée de gamme
- [ ] Déploiement de test sur Vercel

## 1. La carrière
- [x] Sauvegarde version 2, conversion des parties existantes
- [x] Objectifs et cinq grades
- [x] Scène de promotion et gilets
- [x] Barrages de police visibles ; fin des agressions au hasard
- [x] Mama Rose, première habituée
- [ ] **Validation :** Steve joue du grade 1 au grade 2

## 2. La rue vivante
- [ ] Taxi jaune arrondi (modèle de référence, à valider par Steve)
- [ ] Berline, minibus, 4x4, pick-up arrondis
- [ ] Vendeuse de plantain braisé et prunes
- [ ] Vendeur de fried rice
- [ ] Circulation : distances, priorités, taxis qui chargent, motos qui se faufilent
- [ ] Piétons avec une destination, groupes autour des étals
- [ ] Sons de rue
- [ ] Carrefour du marché complet, puis extension au quartier
- [ ] **Validation :** 30 images par seconde sur l'Android de test

## 3. Les comptes
- [ ] Connexion par e-mail et code, pseudo
- [ ] Rattachement de la partie locale, synchronisation, mode hors ligne
- [ ] Choix entre deux parties différentes
- [ ] Suppression du compte
- [ ] **Validation :** même partie reprise sur deux appareils

## 4. Mokolo
- [ ] Outil de création de quartier depuis OpenStreetMap et SRTM
- [ ] Mokolo, 1,2 x 1,2 km autour du marché
- [ ] Foule, pousse-pousse, livraisons
- [ ] Mission de Mama Rose pour le débloquer
- [ ] **Validation :** la mission et une journée de travail à Mokolo

## Plus tard, si les joueurs reviennent
Météo, autres habitués, troisième quartier, talismans, camions 16 roues, version Godot et Android.

## Déjà fait
- [x] Choix du concept
- [x] Prototype v0 (2D)
- [x] Prototype v1 3D Mvog-Mbi
- [x] Base Godot 4 (C#) : conduite, caméra, quartier (en pause)
- [x] Personnages 3D faits avec Blender
- [x] Version web sur les vraies rues de Mvog-Mbi (OpenStreetMap, relief SRTM)
