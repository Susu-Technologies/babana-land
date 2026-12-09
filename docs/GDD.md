# Moto Yaoundé — Game Design Document

_Version 1 — 2026-12-09_

## Pitch
Tu es un benskin à Yaoundé. Tu circules dans ton quartier pour trouver des clients, tu négocies le prix, tu les déposes sans les effrayer, tu gères pannes, essence et insultes, et tu enchaînes les objectifs pour faire grandir ton business.

## Piliers
1. **Monde 3D réel et vivant** — quartiers reconnaissables (premier : Mvog-Mbi), trafic, piétons, marchés.
2. **Conduite libre** — la moto n'avance pas toute seule : gaz, frein, direction (joystick + boutons).
3. **Interactions humaines visibles** — marchandage, réactions des passagers et passants en bulles.
4. **Progression par objectifs** — d'objectif en objectif.
5. **Ancrage culturel** — langage, lieux, humour camerounais.

## Monde
- Quartier de départ : **Mvog-Mbi** (marché, carrefour, gare routière, église, station-service, garage).
- Carte : minimap + carte plein écran avec clients, objectif et lieux.
- Quartiers suivants envisagés : Mokolo, Centre-ville / Poste centrale, Bastos, Mvan / aéroport.
- Cycle jour (6h → 20h).

## Contrôles (mobile)
- Joystick virtuel gauche : direction.
- Boutons droite : GAZ (maintenir), FREIN, KLAXON.

## Clients et marchandage
- Clients au bord de la route (main levée), visibles sur la carte.
- S'arrêter à côté ouvre le dialogue : destination + offre du client.
- Choix : Accepter / Demander plus / Refuser. Patience cachée : le client peut accepter, contre-proposer ou partir fâché.
- Paiement à l'arrivée + pourboire selon confort et rapidité.

## Réactions des personnages
- Passager : « Doucement chauffeur ! », « Ralentis un peu ! » quand on roule trop vite ou freine brutalement ; confort à zéro = il descend sans payer.
- Passants / conducteurs : insultes quand on roule mal (« Ndem ! », « Regarde devant toi ! »), klaxons.

## Pannes et entretien
- Crevaison, panne d'essence, moteur fatigué.
- Station-service (essence), Garage (réparations), coûts en FCFA.

## Objectifs (chaîne de départ)
1. Faire le plein. 2. Premier client. 3. Gagner 1 000 FCFA. 4. Livrer au Marché Mvog-Mbi. 5. Négocier plus que la première offre. 6. 3 courses sans plainte. 7. Réparer au Garage. 8. Gagner 5 000 FCFA dans la journée.

## Idées à intégrer
- **Talismans** achetables (bonus : bouclier contre un accident, chance aux pourboires, etc.).
- **Passer sous les camions 16 roues** (geste à risque, gros bonus).
- Contrôles de police, pluie, embouteillages.
- Clients spéciaux (mama du marché, étudiant pressé, colis fragile).

## Monétisation (piste)
Pubs récompensées, skins de motos et casques.

## Technique
- Prototype : navigateur, Three.js (low-poly), jouable sur téléphone.
- Cible : Godot 4 (C#), Android puis iOS.
