"""Measures a golfer's head and feet from the mesh at rest, for fitting hats and shoes to any body.

Writes fit.json beside the body: for the head (everything weighted mostly to the head joints) and
each foot (the foot and toe joints), the box it fills at rest, in metres.

Usage: python3 tools/measure_fit.py <golfer folder> [body.bin skeleton.json out.json]
"""
import json, struct, sys
import numpy as np

root = sys.argv[1].rstrip("/") + "/" if len(sys.argv) > 1 else ""
bin_path = sys.argv[2] if len(sys.argv) > 2 else root + "body.bin"
skel_path = sys.argv[3] if len(sys.argv) > 3 else root + "skeleton.json"
out_path = sys.argv[4] if len(sys.argv) > 4 else root + "fit.json"
raw = open(bin_path, "rb").read()
vc, ic = struct.unpack_from("<II", raw, 0)
o = 8
pos = np.frombuffer(raw, "<i2", vc * 3, o).reshape(vc, 3) / 10000.0; o += vc * 6 + vc * 4
joints = np.frombuffer(raw, "u1", vc * 4, o).reshape(vc, 4); o += vc * 4
weights = np.frombuffer(raw, "u1", vc * 4, o).reshape(vc, 4)
names = [j["name"] for j in json.load(open(skel_path))["joints"]]
dominant = joints[np.arange(vc), weights.argmax(1)]

def box(parts):
    sel = np.isin(dominant, [names.index(p) for p in parts])
    p = pos[sel]
    # Ignore stray far-off vertices: 1st to 99th percentile.
    lo, hi = np.percentile(p, 1, axis=0), np.percentile(p, 99, axis=0)
    return {"min": [round(float(v), 4) for v in lo], "max": [round(float(v), 4) for v in hi]}

fit = {"head": box(["Head", "head_end", "headfront"]), "footL": box(["LeftFoot", "LeftToeBase"]), "footR": box(["RightFoot", "RightToeBase"])}
json.dump(fit, open(out_path, "w"))
print(out_path, json.dumps(fit))
