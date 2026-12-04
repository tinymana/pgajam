"""Turns the studio's club rack model (golf-club.glb: three clubs standing upside down in a wooden
rack, a putter, an iron and a driver) into the game's four clubs.

Usage: python3 tools/convert_rack_clubs.py golf-club.glb

The game's club format is as tools/convert_clubs.py describes: one unit long along +y, butt at 0
and head at 1, the head square to the shaft (like a capital L) from its hosel on, the share of the
length written to clubs.json. The rack's clubs already hang head up, so each is

  - picked out of the rack by its pieces (the rack and the cups the grips stand in are left out);
  - mirrored front to back, so that held toe away from the golfer its face looks at the target;
  - squared, about where the head meets the shaft, and its head sized (toe to heel) to an arcade
    size, keeping its shape, its top at the club's end, the shaft stretched to meet it and thickened.

The rack has no wedge, so the wedge is the iron with the putter's yellow grip. One skin for all:
the model's own (clubs.jpg).
"""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image

GLB = sys.argv[1]
OUT = "apps/web/src/assets/golfer/"
# Each club's head toe to heel, as a share of the club (the rack's own are about 0.09).
HEAD = {"driver": 0.15, "iron": 0.12, "wedge": 0.13, "putter": 0.13}
# The shaft and grip drawn a little thicker than the model's, so they still read at game distance.
THICK = 1.4

raw = open(GLB, "rb").read()
n = struct.unpack("<I", raw[12:16])[0]
gltf = json.loads(raw[20 : 20 + n])
blob = raw[20 + n + 8 :]


def accessor(i):
    a = gltf["accessors"][i]
    view = gltf["bufferViews"][a["bufferView"]]
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
    kind = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
    at = view.get("byteOffset", 0) + a.get("byteOffset", 0)
    return np.frombuffer(blob, kind, a["count"] * width, at).reshape(a["count"], width).astype(float)


prim = gltf["meshes"][0]["primitives"][0]
P = accessor(prim["attributes"]["POSITION"])
UV = accessor(prim["attributes"]["TEXCOORD_0"])
F = accessor(prim["indices"]).reshape(-1, 3).astype(int)

# The model's pieces: triangles that share a corner (by place) belong together.
_, weld = np.unique(np.round(P, 4), axis=0, return_inverse=True)
weld = weld.reshape(-1)
parent = np.arange(weld.max() + 1)


def find(a):
    while parent[a] != a:
        parent[a] = parent[parent[a]]
        a = parent[a]
    return a


for t in F:
    a, b, c = find(weld[t[0]]), find(weld[t[1]]), find(weld[t[2]])
    parent[b] = a
    parent[find(c)] = a
piece = np.array([find(weld[t[0]]) for t in F])
pieces = {}
for p in np.unique(piece):
    v = P[F[piece == p].reshape(-1)]
    pieces[p] = (v.min(0), v.max(0))

# Each club's pieces: those above the cups the grips stand in (which end at 6.4 cm) and no wider
# than a club head (the rack's base and crossbar are wider), each going to the club whose shaft it
# lies nearest across the rack.
grips = [p for p, (lo, hi) in pieces.items() if hi[1] - lo[1] > 0.2 and hi[0] - lo[0] < 0.03 and lo[1] < 0.05]
grips.sort(key=lambda p: pieces[p][0][0])
assert len(grips) == 3, f"expected three grips, found {len(grips)}"
names = ["putter", "iron", "driver"]
shafts = [(pieces[g][0][0] + pieces[g][1][0]) / 2 for g in grips]
clubs = {name: {"pieces": [], "x": x, "grip": g} for name, x, g in zip(names, shafts, grips)}
for p, (lo, hi) in pieces.items():
    if lo[1] < 0.03 or hi[0] - lo[0] > 0.12:
        continue
    gap = [max(lo[0] - x, x - hi[0], 0) for x in shafts]
    if min(gap) < 0.05:
        clubs[names[int(np.argmin(gap))]]["pieces"].append(p)
clubs["wedge"] = {"pieces": [p for p in clubs["iron"]["pieces"] if p != clubs["iron"]["grip"]], "x": clubs["iron"]["x"], "grip": clubs["putter"]["grip"]}

skin = gltf["images"][gltf["textures"][gltf["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["source"]]
view = gltf["bufferViews"][skin["bufferView"]]
at = view.get("byteOffset", 0)
Image.open(io.BytesIO(blob[at : at + view["byteLength"]])).convert("RGB").resize((1024, 1024), Image.LANCZOS).save(OUT + "clubs.jpg", quality=88)

hosels = {}
for kind, club in clubs.items():
    tris = [F[piece == p] for p in club["pieces"]]
    corners = np.concatenate(tris).reshape(-1)
    pos = P[corners].copy()
    # The wedge borrows the putter's grip, moved across to the iron's shaft.
    if kind == "wedge":
        grip = F[piece == club["grip"]].reshape(-1)
        moved = P[grip].copy()
        moved[:, 0] += club["x"] - clubs["putter"]["x"]
        pos = np.concatenate([pos, moved])
        corners = np.concatenate([corners, grip])
    uv = UV[corners]
    # Weld back into shared corners (same place and same UV).
    key = np.c_[np.round(pos, 5), np.round(uv, 5)]
    uniq, index = np.unique(key, axis=0, return_inverse=True)
    p, uvs = uniq[:, :3].copy(), uniq[:, 3:5].copy()
    faces = index.reshape(-1, 3)
    lo, hi = pieces[club["grip"]]
    sx, sz = club["x"], (lo[2] + hi[2]) / 2
    # Mirrored front to back (and the winding turned, to keep the faces outward): in the rack every
    # face looks along +z with its toe toward -x, and the rig, holding a club toe away from the
    # golfer, needs a toe-at--x head to face -z for its face to look at the target.
    p[:, 2] = 2 * sz - p[:, 2]
    faces = faces[:, [0, 2, 1]]

    y0, y1 = p[:, 1].min(), p[:, 1].max()
    L = y1 - y0
    q = np.c_[(p[:, 0] - sx) / L, (p[:, 1] - y0) / L, (p[:, 2] - sz) / L]
    # The head is every vertex above the ferrule's top (the pieces that are not grip, shaft or ferrule).
    tall = {pp: pieces[pp][1][1] - pieces[pp][0][1] for pp in club["pieces"]}
    heads = [pp for pp in club["pieces"] if pieces[pp][1][0] - pieces[pp][0][0] > 0.028 or tall[pp] < 0.05 and pieces[pp][0][1] > 0.85]
    head_lo = min(pieces[pp][0][1] for pp in heads)
    hosel = (head_lo - y0) / L
    head = q[:, 1] >= hosel - 0.004
    # Squared: the head's long axis (toe to heel) turned to lie across the shaft, along x.
    rel = q[head][:, :2] - [0, hosel]
    w, v = np.linalg.eigh(np.cov(rel.T))
    axis = v[:, np.argmax(w)]
    if axis[0] < 0:
        axis = -axis
    angle = np.arctan2(axis[1], axis[0])
    c, s = np.cos(-angle), np.sin(-angle)
    q[head, 0], q[head, 1] = rel[:, 0] * c - rel[:, 1] * s, hosel + rel[:, 0] * s + rel[:, 1] * c
    # Sized about the hosel, keeping its shape.
    k = HEAD[kind] / (q[head, 0].max() - q[head, 0].min())
    q[head, 0] *= k
    q[head, 2] *= k
    q[head, 1] = hosel + (q[head, 1] - hosel) * k
    # Its lowest point sits on the hosel (the rig turns everything past the hosel), its top is the
    # club's end, and the shaft and grip stretch to meet it.
    low = q[head, 1].min()
    joint = 1 - (q[head, 1].max() - low)
    q[head, 1] += joint - low
    q[~head, 1] *= joint / q[~head, 1].max()
    q[~head, 0] *= THICK
    q[~head, 2] *= THICK
    hosels[kind] = round(float(joint) - 0.002, 4)

    vc, ic = len(q), faces.size
    buf = bytearray(struct.pack("<II", vc, ic))
    buf += np.clip(np.round(q * 10000), -32768, 32767).astype("<i2").tobytes()
    buf += np.round(uvs.clip(0, 1) * 65535).astype("<u2").tobytes()
    buf += faces.astype("<u2").tobytes()
    open(f"{OUT}club_{kind}.bin", "wb").write(buf)
    print(f"{kind}: {len(club['pieces'])} pieces, {vc} vertices, {ic // 3} triangles, head turned {np.degrees(angle):.0f}°, scaled {k:.2f}, hosel {joint:.3f}")

json.dump(hosels, open(OUT + "clubs.json", "w"))
