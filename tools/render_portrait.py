"""Renders a golfer's Pro Shop tile: head and shoulders, from the front, at rest, on the shop's navy.

Usage: python3 tools/render_portrait.py apps/web/src/assets/golfer/m2 apps/web/src/assets/gear/thumb/body-him-2.jpg
"""
import json
import struct
import sys

import numpy as np
from PIL import Image

ROOT, OUT = sys.argv[1].rstrip("/") + "/", sys.argv[2]
SIZE = 512  # drawn at twice the tile size, then halved, for smooth edges
BG = np.array([27, 24, 69], np.float32)

raw = open(ROOT + "body.bin", "rb").read()
vc, ic = struct.unpack_from("<II", raw, 0)
o = 8
pos = np.frombuffer(raw, "<i2", vc * 3, o).reshape(vc, 3) / 10000.0; o += vc * 6
uv = np.frombuffer(raw, "<u2", vc * 2, o).reshape(vc, 2) / 65535.0; o += vc * 4 + vc * 8
idx = np.frombuffer(raw, "<u2", ic, o).reshape(-1, 3).astype(np.int64)
J = {j["name"]: np.array(j["world"][12:15]) for j in json.load(open(ROOT + "skeleton.json"))["joints"]}
tex = np.asarray(Image.open(ROOT + "body.jpg").convert("RGB")).astype(np.float32)
th, tw = tex.shape[:2]

# Frame: from a little above the top of the head down to the middle of the chest, square.
top = J["head_end"][1] + 0.04
bottom = J["Spine01"][1] - 0.02
span = top - bottom
cx = J["Head"][0]
scale = SIZE / span
sx = (pos[:, 0] - cx) * scale + SIZE / 2
sy = (top - pos[:, 1]) * scale
sz = pos[:, 2]

# Face normals for a soft front light.
a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
n = np.cross(b - a, c - a)
n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
light = np.array([0.25, 0.45, 1.0]); light /= np.linalg.norm(light)
lit = 0.62 + 0.38 * np.clip(np.abs(n @ light), 0, 1)

img = np.tile(BG, (SIZE, SIZE, 1))
zbuf = np.full((SIZE, SIZE), -np.inf)
for t, (i0, i1, i2) in enumerate(idx):
    xs, ys = sx[[i0, i1, i2]], sy[[i0, i1, i2]]
    x0, x1 = int(max(0, np.floor(xs.min()))), int(min(SIZE - 1, np.ceil(xs.max())))
    y0, y1 = int(max(0, np.floor(ys.min()))), int(min(SIZE - 1, np.ceil(ys.max())))
    if x0 > x1 or y0 > y1:
        continue
    den = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
    if abs(den) < 1e-9:
        continue
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    w0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / den
    w1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / den
    w2 = 1 - w0 - w1
    inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
    if not inside.any():
        continue
    z = w0 * sz[i0] + w1 * sz[i1] + w2 * sz[i2]
    zb = zbuf[y0:y1 + 1, x0:x1 + 1]
    win = inside & (z > zb)
    if not win.any():
        continue
    u = w0 * uv[i0, 0] + w1 * uv[i1, 0] + w2 * uv[i2, 0]
    v = w0 * uv[i0, 1] + w1 * uv[i1, 1] + w2 * uv[i2, 1]
    colour = tex[np.clip((v * th).astype(int), 0, th - 1), np.clip((u * tw).astype(int), 0, tw - 1)] * lit[t]
    zb[win] = z[win]
    img[y0:y1 + 1, x0:x1 + 1][win] = colour[win]

Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((SIZE // 2, SIZE // 2), Image.LANCZOS).save(OUT, quality=88)
print("wrote", OUT)
