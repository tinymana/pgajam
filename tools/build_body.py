"""
Turns a second rigged golfer into game files beside the first, on the same skeleton.

Usage:  node tools/extract_skin.mjs her.glb /tmp/her/body      (writes body.bin, body.json, body.png)
        python3 tools/build_body.py /tmp/her/body apps/web/src/assets/golfer/her [--keep-size]
        python3 tools/bake_body_regions.py apps/web/src/assets/golfer/her

The studio's models share one 24-joint skeleton, joint for joint and in the same order, but name
the joints differently (a Mixamo rig prefixes them "mixamorig:"). The game knows the joints by
the first golfer's names, so they are renamed by position in the list.

The golfer is scaled so her hips stand as high as his. The swing poses put the hips and hands
at set heights, so a golfer with shorter legs would otherwise have to stretch to reach them.
Her own build is kept: only her overall size changes.
"""
import json
import struct
import sys

import numpy as np
from PIL import Image

SOURCE, OUT = sys.argv[1:3]
# --keep-size: leave the golfer at its own height (for golfers posed by the motion-captured swings,
# which fit any leg length; see D-56).
KEEP_SIZE = "--keep-size" in sys.argv[3:]
Image.MAX_IMAGE_PIXELS = None
REFERENCE = json.load(open("apps/web/src/assets/golfer/skeleton.json"))["joints"]

joints = json.load(open(SOURCE + ".json"))["joints"]
assert len(joints) == len(REFERENCE), "the skeletons differ"
for mine, theirs in zip(joints, REFERENCE):
    assert mine["parent"] == theirs["parent"], f"{mine['name']} hangs off a different joint from {theirs['name']}"

hips = 1.0 if KEEP_SIZE else REFERENCE[0]["world"][13] / joints[0]["world"][13]
print(f"scale {hips:.4f}")

for mine, theirs in zip(joints, REFERENCE):
    mine["name"] = theirs["name"]
    for k in (12, 13, 14):
        mine["world"][k] = round(mine["world"][k] * hips, 6)
json.dump({"joints": joints}, open(f"{OUT}/skeleton.json", "w"), separators=(",", ":"))

raw = bytearray(open(SOURCE + ".bin", "rb").read())
vc, ic = struct.unpack_from("<II", raw, 0)
pos = np.frombuffer(bytes(raw), "<i2", vc * 3, 8).astype(np.float64)
scaled = np.clip(np.round(pos * hips), -32768, 32767).astype("<i2")
raw[8 : 8 + vc * 6] = scaled.tobytes()
open(f"{OUT}/body.bin", "wb").write(raw)
print(f"{vc} vertices, {ic // 3} triangles, height {scaled.reshape(-1, 3)[:, 1].max() / 10000:.3f} m")

Image.open(SOURCE + ".png").convert("RGB").resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/body.jpg", quality=90)
