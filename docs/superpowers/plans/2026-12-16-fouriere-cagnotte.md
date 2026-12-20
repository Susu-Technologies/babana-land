# Fourrière et cagnotte : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** enlever la moto arrêtée en zone interdite et laisser le quartier aider à payer.
**Architecture:** règles pures dans `web/mairie.js`, données de carte agrandies par `web/tools/`, affichage et assemblage dans `web/town.js`.
**Tech Stack:** Three.js 0.149, node:test, Playwright (Edge).
**Spec:** `docs/superpowers/specs/2026-12-16-fouriere-cagnotte-design.md`

## Global Constraints
- Amende 25 000 FCFA ; 10 s ; agents de 7 h à 18 h ; 20 % par étoile ; 1 440 min au plus ; 1 000 FCFA gardés.
- Textes en français ; jamais « GoFundMe ».

## Review Focus
- Recharger la page à la fourrière : l'écran et les dons reviennent.
- Essence et argent à zéro à la fourrière : pas de fin de partie.
- Avancer par à-coups dans la zone : le compteur ne repart pas à 10.
- Minuit passé à la fourrière : aucun versement réclamé au retour.
- Ancienne partie sans les nouveaux champs : se charge normalement.

### Task 1 : carte agrandie
**Files:** Create `web/tools/prep.py`, `web/tools/elev.py`, `web/tools/README.md` ; Modify `web/mvog-data.js`, `web/town.js` (lieux, fond 2D).
**Produces:** lieux de type `post_office`, `government`, `townhall` dans `MVOG.pois`.
- [ ] Générer, comparer les rues et bâtiments de l'ancienne emprise
- [ ] Poste Centrale, ministères et Voirie Municipale joignables par la route

### Task 2 : règles pures
**Files:** Create `web/mairie.js`, `web/tests/mairie.test.mjs` ; Modify `web/boot.js`.
**Produces:** `FINE`, `GRACE`, `onDuty(minutes)`, `watchStop(left,{inside,stopped},dt)`, `fund(rep,rose,random) → [{at,name,text,amount}]`, `raised(gifts,elapsed)`, `bill(raised,money) → {own,debt}`, `split(due,debt,ownerDebt) → {net,debt,ownerDebt,repaid}`.
- [ ] Tests, échec, code, succès

### Task 3 : zones, agents, fourrière
**Files:** Modify `web/town.js`, `web/town.css`, `web/package.json` ; Create `web/mairie.cjs`.
- [ ] Zones, bordures, panneaux, agents, carte, compteur
- [ ] Écran de fourrière, cagnotte, reprise, dette
- [ ] Test navigateur couvrant le parcours et les cas de Review Focus

### Task 4 : vérification et docs
- [ ] Tous les tests ; captures regardées ; ROADMAP, DECISIONS, PROGRESS, README
