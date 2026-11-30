"""Bakes the body's region map: for every texel of the golfer's skin texture, which part of the
body it is on and where. The game paints clothes with it (apps/web/src/game/locker.ts).

Output: apps/web/src/assets/golfer/body_regions.png, two squares side by side.
  Left  (RGB) = rest position: x in [-0.6, 0.6], y in [0, 1.85], z in [-0.3, 0.3] metres.
  Right (RGB) = R: part id * 20 (0 = no body here), G: how far along the limb or up the torso
                (0-255), B: baked shading of the original texture relative to its patch (128 = average).

Usage: python3 tools/bake_body_regions.py [golfer folder, default apps/web/src/assets/golfer]
"""
import json, struct
import numpy as np
from PIL import Image

SIZE = 512
import sys
# The golfer to bake (tools/build_body.py writes others beside the first).
ROOT = (sys.argv[1].rstrip("/") + "/") if len(sys.argv) > 1 else "apps/web/src/assets/golfer/"
PARTS = {"head": 1, "torso": 2, "armL": 3, "armR": 4, "handL": 5, "handR": 6, "legL": 7, "legR": 8, "footL": 9, "footR": 10}

raw = open(ROOT + "body.bin", "rb").read()
vc, ic = struct.unpack_from("<II", raw, 0)
o = 8
pos = np.frombuffer(raw, "<i2", vc * 3, o).reshape(vc, 3) / 10000.0; o += vc * 6
uv = np.frombuffer(raw, "<u2", vc * 2, o).reshape(vc, 2) / 65535.0; o += vc * 4
joints = np.frombuffer(raw, "u1", vc * 4, o).reshape(vc, 4); o += vc * 4
weights = np.frombuffer(raw, "u1", vc * 4, o).reshape(vc, 4); o += vc * 4
idx = np.frombuffer(raw, "<u2", ic, o).reshape(-1, 3)
skel = json.load(open(ROOT + "skeleton.json"))["joints"]
J = {j["name"]: np.array(j["world"][12:15]) for j in skel}
names = [j["name"] for j in skel]

def part_of(name):
    side = "L" if name.startswith("Left") else "R"
    if name in ("Head", "head_end", "headfront", "neck"): return "head"
    if "Hand" in name: return "hand" + side
    if "Arm" in name: return "arm" + side
    if "Foot" in name or "Toe" in name: return "foot" + side
    if "Leg" in name: return "leg" + side
    return "torso"

def along_chain(p, pts):
    """How far along the polyline `pts` the point p lies, 0..1."""
    lens = [np.linalg.norm(pts[i + 1] - pts[i]) for i in range(len(pts) - 1)]
    total = sum(lens); best = (1e9, 0.0); run = 0.0
    for i, L in enumerate(lens):
        d = pts[i + 1] - pts[i]
        t = float(np.clip(np.dot(p - pts[i], d) / (L * L), 0, 1))
        dist = np.linalg.norm(p - (pts[i] + d * t))
        if dist < best[0]: best = (dist, (run + t * L) / total)
        run += L
    return best[1]

dominant = joints[np.arange(vc), weights.argmax(1)]
vpart = np.array([PARTS[part_of(names[j])] for j in dominant])
valong = np.zeros(vc)
for i in range(vc):
    p = pos[i]; part = vpart[i]
    if part in (3, 5): valong[i] = along_chain(p, [J["LeftArm"], J["LeftForeArm"], J["LeftHand"]])
    elif part in (4, 6): valong[i] = along_chain(p, [J["RightArm"], J["RightForeArm"], J["RightHand"]])
    elif part in (7, 9): valong[i] = along_chain(p, [J["LeftUpLeg"], J["LeftLeg"], J["LeftFoot"]])
    elif part in (8, 10): valong[i] = along_chain(p, [J["RightUpLeg"], J["RightLeg"], J["RightFoot"]])
    else: valong[i] = np.clip((p[1] - 0.8) / (1.85 - 0.8), 0, 1)

posmap = np.zeros((SIZE, SIZE, 3), np.float32)
partmap = np.zeros((SIZE, SIZE), np.uint8)
alongmap = np.zeros((SIZE, SIZE), np.float32)
for tri in idx:
    a, b, c = uv[tri] * SIZE
    x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])) - 1)), int(min(SIZE - 1, np.ceil(max(a[0], b[0], c[0])) + 1))
    y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])) - 1)), int(min(SIZE - 1, np.ceil(max(a[1], b[1], c[1])) + 1))
    den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(den) < 1e-9: continue
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
    w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
    w2 = 1 - w0 - w1
    m = (w0 >= -0.6) & (w1 >= -0.6) & (w2 >= -0.6)  # a little bleed past the edges, to cover seams
    inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
    sub = partmap[y0:y1 + 1, x0:x1 + 1]
    m = m & (inside | (sub == 0))
    if not m.any(): continue
    w = np.stack([w0, w1, w2], -1).clip(0, 1); w /= w.sum(-1, keepdims=True)
    parts = np.bincount(vpart[tri]).argmax()
    posmap[y0:y1 + 1, x0:x1 + 1][m] = (w @ pos[tri])[m]
    alongmap[y0:y1 + 1, x0:x1 + 1][m] = (w @ valong[tri])[m]
    sub[m] = parts

# Spread every value a few texels past the edge of its patch, so no seam shows unpainted.
for _ in range(5):
    empty = partmap == 0
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        src_part = np.roll(partmap, (dy, dx), (0, 1)); take = empty & (src_part > 0) & (partmap == 0)
        partmap[take] = src_part[take]; posmap[take] = np.roll(posmap, (dy, dx), (0, 1))[take]; alongmap[take] = np.roll(alongmap, (dy, dx), (0, 1))[take]

# Shading: the original texture's brightness against the average of its own patch colour.
tex = np.asarray(Image.open(ROOT + "body.jpg").convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)).astype(np.float32) / 255
lum = tex @ np.array([0.299, 0.587, 0.114])
sat = tex.max(-1) - tex.min(-1)
skin = sat > 0.18
shade = np.ones_like(lum)
classes = [skin, ~skin & (lum > 0.55), ~skin & (lum <= 0.55) & (lum > 0.08)]
for cls in classes:
    cls = cls & (partmap > 0)
    if cls.any(): shade[cls] = lum[cls] / np.median(lum[cls])
shade = np.clip(shade, 0.5, 1.5)

left = np.stack([(posmap[..., 0] + 0.6) / 1.2, posmap[..., 1] / 1.85, (posmap[..., 2] + 0.3) / 0.6], -1).clip(0, 1)
left[partmap == 0] = 0
right = np.stack([partmap * 20 / 255.0, alongmap.clip(0, 1), (shade * 128 / 255).clip(0, 1)], -1)
right[partmap == 0] = 0
out = (np.concatenate([left, right], 1) * 255 + 0.5).astype(np.uint8)
Image.fromarray(out).save(ROOT + "body_regions.png", optimize=True)
print("verts", vc, "tris", len(idx), "covered", float((partmap > 0).mean()), {k: int((partmap == v).sum()) for k, v in PARTS.items()})
print("skin median colour", np.median(tex[skin & (partmap > 0)], 0))
