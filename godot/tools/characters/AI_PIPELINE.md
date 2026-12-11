# Acteurs IA — pipeline concept → 3D → rig Banana Land

Sept personnages de Yaoundé générés par IA puis corrigés et riggés dans Blender, sur le **même squelette UE
(Quaternius) et les mêmes 8 animations UAL1** que les anciens chibis : `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`,
`Driving_Loop`, `Sitting_Idle_Loop`, `Idle_Talking_Loop`, `Dance_Loop`, `Hit_Chest`. Le code du jeu (pose assise,
IK des bras du pilote, semelles `Shoe_l`/`Shoe_r`) marche sans changement.

Depuis le 2026-12-10 (soir), les sept personnages suivent **la planche DA `docs/da/02_personnages.jpg`**
(décision dans `docs/DECISIONS.md`). Le benskineur est **réservé au pilote** ; clients, passagers et piétons
tirent dans les six autres (`CharacterModels.Townsfolk`). Les modèles Grab3D (`man_tshirt`, `woman_business`)
sont supprimés du projet.

| Indice | Fichier (`assets/models/characters/ai/`) | Personnage (planche, de gauche à droite) | Gabarit squelette | Hauteur |
|---|---|---|---|---|
| 1 | `benskineur.glb` | **pilote** : casquette bleue à l'envers, gilet fluo, maillot rouge-vert à étoile, short cargo noir, claquettes | `banana/m1.glb` | 1,65 m |
| 2 | `bayam_sellam.glb` | kaba wax multicolore, foulard, créoles, **bassine d'oranges sur la tête** | `banana/f1.glb` | 1,95 m bassine comprise (corps ≈ 1,62 m) |
| 0 | `etudiante.glb` | tresses en chignon, débardeur crème, jean, baskets roses, sac à dos marron | `banana/f1.glb` | 1,62 m |
| 3 | `fonctionnaire.glb` | saharienne beige, barbe courte, montre, chaussures marron | `banana/m1.glb` | 1,65 m |
| 4 | `mama_bebe.glb` | pagne vert/jaune, **bébé porté devant** dans l'écharpe, tongs | `banana/f1.glb` | 1,62 m |
| 5 | `jeune_lions.glb` | maillot vert col jaune, short rouge, chaussettes jaunes, crampons — **sans écusson ni logo** | `banana/m1.glb` | 1,65 m |
| 6 | `vieux_papa.glb` | boubou bleu nuit brodé, chéchia rayée, barbe blanche | `banana/m1.glb` | 1,65 m |

**Props retirés des concepts** (à ajouter plus tard comme objets séparés, attachés à `hand_r`/`hand_l`) :
cartable du fonctionnaire, téléphone rose de l'étudiante, ballon du jeune Lions, canne du vieux papa.
Restent dans le mesh : casquette, bassine, foulard, sac à dos, bébé, chéchia.

## Étapes

1. **Concepts** (`concepts/`) : `ref/ref_*.png` = recadrage de chaque personnage de la planche DA, donné en
   image de référence ; `c*_*.png` vue de face en pose A (bras à ~30°, mains vides, fond blanc), `b*_*.png`
   vue de dos générée avec la face en référence. Générés avec l'outil d'image de Hark et vérifiés un par un
   contre la planche (fonctionnaire à trois bras et mama en planche multivue : régénérés une fois).
   `rgba_*` = détourage `rembg` (u2net). Le numéro du fichier (c1…c7) suit l'ordre de la planche, pas l'indice du jeu.
2. **Image → 3D** :
   - `ai_generate.py` : Spaces Hugging Face via `gradio_client` (TRELLIS `trellis-community/TRELLIS`,
     `tencent/Hunyuan3D-2`, `tencent/Hunyuan3D-2.1`, `stabilityai/stable-fast-3d`), 2 essais max par Space.
     Le 2026-12-10, toutes refusaient l'appel (quota ZeroGPU anonyme à 0 ; SF3D en erreur ; `microsoft/TRELLIS`
     et `JeffreyXiang/TRELLIS` en CONFIG_ERROR). Avec un jeton HF sur un poste normal :
     `HF_TOKEN_DIRECT=hf_xxx python3 ai_generate.py rgba_c1_benskineur.png c1.glb --spaces trellis`.
   - **Utilisé** : `ai_local_triposr.py` = **TripoSR en local sur CPU** (aucun GPU ni quota, ~1,5–3,5 min par perso
     sur 2 cœurs arm64). Dépendances : `torch` CPU, `omegaconf einops scikit-image trimesh`, `transformers==4.44.2`
     + `huggingface-hub<1` (dans un dossier séparé `PYTHONPATH`), clone `github.com/VAST-AI-Research/TripoSR`.
     `torchmcubes` est remplacé par `skimage.measure.marching_cubes`.
     ```sh
     PYTHONPATH=TripoSR:tsrlib python3 ai_local_triposr.py concepts/rgba_c1_benskineur.png /tmp/tsr_c1.glb
     ```
     Le 2026-12-10 (soir) : les 7 meshes sortent du premier coup, 60–115 s chacun, 39 000–58 000 faces brutes.
3. **Correction + rig** : `ai_pipeline.py` (Blender 4.3 headless) avec un JSON par perso dans `ai/` :
   ```sh
   blender -b --python ai_pipeline.py -- ai/benskineur.json
   ```
   - nettoyage (doublons, îlots < 2 %, trous ≤ 24 côtés, normales), orientation (`up`), échelle = taille du
     gabarit (≈ 1,62–1,65 m, comme les chibis actuels : la selle, les repose-pieds et l'IK sont calés dessus) ;
   - décimation à **10 000 triangles** ; dépliage UV ; cuisson d'une **texture 1024²** :
     projection orthographique de la vue de face (normales vers l'avant) et de la vue de dos (vers l'arrière),
     couleurs du bord de silhouette dilatées sur les flancs ; couleurs TripoSR en dernier recours ;
   - **rig** : épaules et hanches du squelette orientées comme le mesh (pose A mesurée sur le mesh),
     poids automatiques (chaleur des os) calculés sur une copie dont la pose A devient le repos, tête rigide
     au-dessus du cou, 4 influences ; puis **skinning inverse** exact (inverse de la matrice mélangée par sommet)
     pour ramener le mesh dans la pose T de repos du squelette d'origine. Noms d'os inchangés.
   - options JSON ajoutées le 2026-12-10 : `eye_frac` (hauteur des yeux en fraction de la silhouette) limite le
     repli « couleurs TripoSR » des flancs de tête à la bande du visage — cheveux, casquette, foulard, bassine et
     chéchia prennent la couleur projetée au lieu d'un blanc délavé ; `head_side_skin` remplace ce repli par la
     teinte de peau du concept ; `height` force la hauteur totale (bayam-sellam : 1,95 m avec la bassine).
   - correctif : l'image du concept dilatée est **empaquetée** (`pack()`) avant la cuisson ; sans ça Cycles relisait
     le PNG d'origine et les flancs sortaient gris-blanc (6,4 % → 1,7 % de gris délavés dans la texture du pilote).
   - séparation `Shoe_l` / `Shoe_r` (faces pondérées sur `foot_*`/`ball_*`) pour `HumanoidRig.GroundShoes`.
4. **Contrôle** : `ai_preview.py` (Cycles CPU) rend une planche des GLB ; puis captures Godot (README du projet).

## Licences

| Élément | Licence | Remarques |
|---|---|---|
| TripoSR (code + poids `stabilityai/TripoSR`) | MIT | utilisé ; sorties libres |
| DINO ViT-B/16 (encodeur de TripoSR) | Apache-2.0 | |
| rembg / u2net | MIT / Apache-2.0 | détourage |
| TRELLIS (`microsoft/TRELLIS-image-large`) | MIT | prévu, non joignable sans quota |
| TripoSG (`VAST-AI/TripoSG`) | MIT | idem |
| Hunyuan3D-2 / 2.1 | Tencent Hunyuan Community License | non utilisé. Restrictions de la licence : territoire hors UE, Royaume-Uni et Corée du Sud ; licence commerciale à demander au-delà de 1 M d'utilisateurs actifs mensuels ; interdiction d'utiliser les sorties pour améliorer un autre modèle |
| Stable Fast 3D | Stability AI Community License | non utilisé ; gratuit sous 1 M $ de revenus annuels |
| Squelette + animations Quaternius (UBC, UAL1) | CC0 | via les gabarits `banana/m1.glb`, `banana/f1.glb` |
| Concepts | générés pour ce projet avec l'outil d'image de Hark | à garder comme références internes |
