"""
Second step of the golfer pipeline, after tools/convert_golfer.mjs.

Usage:  python3 tools/normalise_golfer.py <raw-dir> <texture-dir-root> <out-dir>

The four pose models arrive each scaled to fill the same bounding box, so a
pose with the club above the head is a smaller man than one without. This
script puts them on a common footing:

  * scale   - by leg length (ground to the top of the trousers), so the
              golfer is the same size in every pose;
  * origin  - the middle of the feet, on the ground;
  * ball    - where the club head rests in the address pose, relative to the feet.

It writes one compact mesh per pose (int16 positions in millimetres, uint16
texture coordinates, uint16 indices), a 512px texture per pose, and
golfer3d.json describing them.
"""
import glob
import json
import struct
import sys

import numpy as np
from PIL import Image

RAW, TEXTURES, OUT = sys.argv[1:4]
POSES = {"idle": "Idle_Setup", "backswing": "Backswing", "impact": "Impact", "celebration": "Celebration"}
WAIST_HEIGHT_M = 1.06  # ground to the top of the trousers
Image.MAX_IMAGE_PIXELS = None


def load(name):
    b = open(f"{RAW}/{name}.raw.bin", "rb").read()
    vc, ic = struct.unpack("<II", b[:8])
    o = 8
    pos = np.frombuffer(b, np.float32, vc * 3, o).reshape(-1, 3).copy()
    o += vc * 12
    uv = np.frombuffer(b, np.float32, vc * 2, o).reshape(-1, 2).copy()
    o += vc * 8
    idx = np.frombuffer(b, np.uint16 if vc <= 65535 else np.uint32, ic, o).astype(np.uint32)
    return pos, uv, idx


def waist_height(pos, uv, texture):
    """
    Height of the top of the trousers. Leg length barely changes between poses,
    unlike overall height (a golfer bent over the ball is shorter than one
    standing, and a raised club is taller than either), so it is the measure
    used to make the golfer the same size in every pose. The trousers are found
    by their khaki colour in the texture.
    """
    y = pos[:, 1]
    lo, span = y.min(), y.max() - y.min()
    px = texture[np.clip(((1 - uv[:, 1]) * 511).astype(int), 0, 511), np.clip((uv[:, 0] * 511).astype(int), 0, 511)].astype(int)
    r, g, b_ = px[:, 0], px[:, 1], px[:, 2]
    khaki = (r > 140) & (g > 110) & (b_ < 150) & (r > g) & (g > b_) & (r - b_ > 35) & (r - b_ < 120)
    legs = khaki & (y < lo + 0.68 * span)
    return np.percentile(y[legs], 93) - lo


def feet_centre(pos):
    y = pos[:, 1]
    low = pos[y < y.min() + 0.07 * (y.max() - y.min())]
    med = np.median(low[:, [0, 2]], axis=0)
    near = low[np.linalg.norm(low[:, [0, 2]] - med, axis=1) < 0.2 * (y.max() - y.min())]
    return near[:, [0, 2]].mean(axis=0)


meta = {"poses": {}}
for name, folder in POSES.items():
    pos, uv, idx = load(name)
    source = [p for p in glob.glob(f"{TEXTURES}/{folder}/*/*.png") if not any(k in p for k in ("_normal", "_roughness", "_metallic"))][0]
    small = Image.open(source).convert("RGB").resize((512, 512), Image.LANCZOS)
    ground = pos[:, 1].min()
    scale = WAIST_HEIGHT_M / waist_height(pos, uv, np.asarray(small))
    fx, fz = feet_centre(pos)
    pos[:, 0] -= fx
    pos[:, 2] -= fz
    pos[:, 1] -= ground
    pos *= scale
    if name == "idle":
        # Club head: the lowest part of the model that is far out in front of the feet (+z).
        low = pos[pos[:, 1] < 0.06]
        head = low[low[:, 2] > 0.75 * low[:, 2].max()]
        meta["ball"] = {"x": round(float(head[:, 0].mean()), 4), "z": round(float(head[:, 2].mean()), 4)}
    mm = np.clip(np.round(pos * 1000), -32767, 32767).astype("<i2")
    tex = np.clip(np.round(uv * 65535), 0, 65535).astype("<u2")
    with open(f"{OUT}/{name}.bin", "wb") as f:
        f.write(struct.pack("<II", len(mm), len(idx)))
        f.write(mm.tobytes())
        f.write(tex.tobytes())
        f.write(idx.astype("<u2").tobytes())
    small.save(f"{OUT}/{name}.jpg", quality=88)
    meta["poses"][name] = {"vertices": int(len(mm)), "triangles": int(len(idx) // 3), "heightMetres": round(float(pos[:, 1].max()), 3)}
    print(name, meta["poses"][name], "scale", round(float(scale), 5))

json.dump(meta, open(f"{OUT}/golfer3d.json", "w"), indent=2)
print("ball offset", meta["ball"])
