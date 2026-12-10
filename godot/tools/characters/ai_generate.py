#!/usr/bin/env python3
"""Étape 2 du pipeline IA : image de concept -> GLB texturé via des Spaces Hugging Face gratuites.

Usage : python3 ai_generate.py <concept.png> <sortie.glb> [--spaces trellis,hunyuan2,hunyuan21,triposg,sf3d]

Essaie les Spaces dans l'ordre, au plus 2 échecs par Space (file d'attente, quota ZeroGPU, erreur).
Un jeton HF (variable HF_TOKEN) augmente le quota GPU gratuit mais n'est pas obligatoire.
"""
import os, sys, shutil, time, traceback
from gradio_client import Client, handle_file

TOKEN = None  # le jeton n'est jamais lu ici : voir space_headers()


def space_headers(space):
    """Jeton court (JWT) de la Space, demandé à huggingface.co avec le jeton HF de l'utilisateur
    (injecté par le proxy du bac à sable, ou HF_TOKEN), transmis à la Space pour le quota ZeroGPU."""
    import requests
    h = {}
    if os.environ.get("HF_TOKEN_DIRECT"):
        h["Authorization"] = "Bearer " + os.environ["HF_TOKEN_DIRECT"]
    r = requests.get(f"https://huggingface.co/api/spaces/{space}/jwt", headers=h, timeout=30)
    if r.status_code != 200:
        return {}
    jwt = r.json()["token"]
    return {"x-hf-authorization": "Bearer " + jwt}


def client(space):
    # Sur un poste local : HF_TOKEN_DIRECT=hf_xxx -> le jeton est passé tel quel (x-hf-authorization), quota ZeroGPU du compte.
    # Dans le bac à sable Hark, le jeton n'est injecté que vers huggingface.co : le JWT de Space ne suffit pas au quota.
    if os.environ.get("HF_TOKEN_DIRECT"):
        return Client(space, verbose=False, token=os.environ["HF_TOKEN_DIRECT"])
    return Client(space, verbose=False, headers=space_headers(space))


def trellis(img, space="trellis-community/TRELLIS"):
    c = client(space)
    try:
        c.predict(api_name="/start_session")
    except Exception:
        pass
    pre = c.predict(image=handle_file(img), api_name="/preprocess_image")
    res = c.predict(image=handle_file(pre), multiimages=[], seed=0,
                    ss_guidance_strength=7.5, ss_sampling_steps=12,
                    slat_guidance_strength=3.0, slat_sampling_steps=12,
                    multiimage_algo="stochastic", mesh_simplify=0.95, texture_size=1024,
                    api_name="/generate_and_extract_glb")
    return res[2] or res[1]


def hunyuan(img, space):
    c = client(space)
    kw = dict(image=handle_file(img), mv_image_front=None, mv_image_back=None, mv_image_left=None,
              mv_image_right=None, steps=30, guidance_scale=5.0, seed=1234, octree_resolution=256,
              check_box_rembg=True, num_chunks=8000, randomize_seed=False, api_name="/generation_all")
    if space == "tencent/Hunyuan3D-2":
        kw["caption"] = None
    res = c.predict(**kw)
    return res[1] or res[0]  # [0] = forme seule, [1] = forme texturée


def sf3d(img):
    c = client("stabilityai/stable-fast-3d")
    res = c.predict(handle_file(img), 0.85, api_name="/run_button")
    return res[-1] if isinstance(res, (list, tuple)) else res


SPACES = {
    "trellis": trellis,
    "hunyuan2": lambda i: hunyuan(i, "tencent/Hunyuan3D-2"),
    "hunyuan21": lambda i: hunyuan(i, "tencent/Hunyuan3D-2.1"),
    "sf3d": sf3d,
}


def main():
    img, out = sys.argv[1], sys.argv[2]
    order = ["trellis", "hunyuan2", "hunyuan21", "sf3d"]
    if "--spaces" in sys.argv:
        order = sys.argv[sys.argv.index("--spaces") + 1].split(",")
    for name in order:
        for attempt in range(2):
            t = time.time()
            try:
                path = SPACES[name](img)
                if isinstance(path, dict):
                    path = path.get("value") or path.get("path")
                shutil.copy(path, out)
                print(f"OK {name} {out} {os.path.getsize(out)} octets {time.time()-t:.0f}s", flush=True)
                with open(out + ".source", "w") as f:
                    f.write(name + "\n")
                return 0
            except Exception as e:
                print(f"ECHEC {name} essai {attempt+1}: {str(e)[:300]}", flush=True)
                time.sleep(5)
    return 1


if __name__ == "__main__":
    sys.exit(main())
