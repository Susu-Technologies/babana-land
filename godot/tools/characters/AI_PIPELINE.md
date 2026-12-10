# Acteurs IA — pipeline concept → 3D → rig Banana Land

Sept personnages de Yaoundé générés par IA puis corrigés et riggés dans Blender, sur le **même squelette UE
(Quaternius) et les mêmes 8 animations UAL1** que les anciens chibis : `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`,
`Driving_Loop`, `Sitting_Idle_Loop`, `Idle_Talking_Loop`, `Dance_Loop`, `Hit_Chest`. Le code du jeu (pose assise,
IK des bras du pilote, semelles `Shoe_l`/`Shoe_r`) marche sans changement.

| Indice | Fichier (`assets/models/characters/ai/`) | Personnage | Gabarit squelette |
|---|---|---|---|
| 0 | `etudiante.glb` | étudiante (chemisier, jupe, sac à dos) | `banana/f1.glb` |
| 1 | `benskineur.glb` | **pilote** : casquette, gilet fluo | `banana/m1.glb` |
| 2 | `bayam_sellam.glb` | vendeuse du marché, kaba wax, foulard | `banana/f1.glb` |
| 3 | `fonctionnaire.glb` | chemise bleu ciel, lunettes | `banana/m1.glb` |
| 4 | `mama_bebe.glb` | mama, pagne, bébé au dos | `banana/f1.glb` |
| 5 | `jeune_lions.glb` | jeune en maillot vert-rouge-jaune (sans logo) | `banana/m1.glb` |
| 6 | `vieux_papa.glb` | vieux papa en boubou et chéchia | `banana/m1.glb` |

## Étapes

1. **Concepts** (`concepts/`) : `c*_*.png` vue de face en pose A, `b*_*.png` vue de dos générée avec la face
   en référence (même tenue). Générés avec l'outil d'image de Hark. `sq_*` = recadrage carré,
   `rgba_*` = détourage `rembg` (u2net).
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
