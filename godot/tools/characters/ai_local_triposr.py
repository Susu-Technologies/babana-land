#!/usr/bin/env python3
"""Repli local (CPU, sans GPU ni quota) : TripoSR (Stability AI + Tripo, licence MIT) image -> mesh à couleurs de sommets.

Usage : PYTHONPATH=<TripoSR>:<libs> python3 ai_local_triposr.py <concept_rgba.png> <sortie.glb> [--res 256]

- Clone https://github.com/VAST-AI-Research/TripoSR ; poids stabilityai/TripoSR (MIT) téléchargés depuis Hugging Face.
- torchmcubes (à compiler) est remplacé par skimage.measure.marching_cubes.
- L'image doit être un PNG RGBA détouré (rembg) ; elle est composée sur gris 50 % comme le fait TripoSR.
"""
import sys, types, time
import numpy as np
import torch

# --- remplace torchmcubes par scikit-image
def _mc(level, iso):
    from skimage.measure import marching_cubes
    v, f, _, _ = marching_cubes(level.numpy(), iso)
    return torch.from_numpy(v.copy()).float(), torch.from_numpy(f.astype(np.int64).copy())
sys.modules["torchmcubes"] = types.SimpleNamespace(marching_cubes=_mc)

from PIL import Image
from tsr.system import TSR

img_path, out = sys.argv[1], sys.argv[2]
res = int(sys.argv[sys.argv.index("--res") + 1]) if "--res" in sys.argv else 256
torch.set_num_threads(max(1, torch.get_num_threads()))
t = time.time()
model = TSR.from_pretrained("stabilityai/TripoSR", config_name="config.yaml", weight_name="model.ckpt")
model.renderer.set_chunk_size(8192)
im = Image.open(img_path).convert("RGBA")
# recadre sur l'objet avec 15 % de marge (comme resize_foreground de TripoSR)
a = np.asarray(im)
ys, xs = np.where(a[..., 3] > 10)
y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
s = int(max(y1 - y0, x1 - x0) / 0.85)
cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
canvas = Image.new("RGBA", (s, s), (0, 0, 0, 0))
canvas.paste(im, (s // 2 - cx, s // 2 - cy))
arr = np.asarray(canvas).astype(np.float32) / 255.0
rgb = arr[..., :3] * arr[..., 3:4] + 0.5 * (1 - arr[..., 3:4])
image = Image.fromarray((rgb * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
with torch.no_grad():
    codes = model([image], device="cpu")
    print("codes", round(time.time() - t), "s", flush=True)
    mesh = model.extract_mesh(codes, True, resolution=res)[0]
mesh.export(out)
print("OK", out, len(mesh.faces), "faces", round(time.time() - t), "s", flush=True)
