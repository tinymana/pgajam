"""Turns a Meshy club set (one model, every club standing side by side) into the game's four clubs.

Usage: node tools/dump_mesh.mjs set.fbx /tmp/clubs/dump.json      (positions and UVs, unrolled)
       python3 tools/convert_clubs.py /tmp/clubs/dump.json set_texture.png

The game's club format (as the studio's first clubs): one unit long along +y, butt at y = 0 and
the head at the far end, square to the shaft like a capital L, the shaft on the y axis. Where each
head starts (its hosel, as a share of the length) goes in clubs.json. The rig sets each head's lie for the golfer at load (setLie in golferRig.ts). This picks the
set's driver, a middle iron, the widest wedge and the putter, and for each:

  - stands it on that axis, one unit long;
  - squares its head (Meshy models them already angled) about the hosel, where the head starts;
  - sizes the head (toe to heel) to an arcade size, keeping its shape, puts its top at the club's
    end and stretches the shaft to meet it;
  - thins the grip and shaft by half (Meshy's are bat-thick);

then writes club_<kind>.bin (int16 positions in 1/10000, uint16 UVs, uint16 indices), clubs.json
(each head's hosel) and one shared club skin, clubs.jpg.
"""
import json
import struct
import sys

import numpy as np
from PIL import Image

DUMP, TEXTURE = sys.argv[1:3]
OUT = "apps/web/src/assets/golfer/"
# Which club of the set (left to right) becomes which of the game's, and its head's length
# toe to heel as a share of the club (life is about 0.08 for an iron, 0.11 for a driver).
PICK = {"driver": (0, 0.16), "iron": (6, 0.12), "wedge": (11, 0.13), "putter": (13, 0.14)}
THIN = 0.5

d = json.load(open(DUMP))
P = np.array(d["pos"]).reshape(-1, 3)
UV = np.array(d["uv"]).reshape(-1, 2)
tri = np.arange(len(P)).reshape(-1, 3)

# The set is one mesh: its clubs are the pieces that share no vertex.
_, weld = np.unique(np.round(P, 3), axis=0, return_inverse=True)
weld = weld.reshape(-1)
parent = list(range(weld.max() + 1))
def find(a):
    while parent[a] != a:
        parent[a] = parent[parent[a]]
        a = parent[a]
    return a
for t in tri:
    a, b, c = find(weld[t[0]]), find(weld[t[1]]), find(weld[t[2]])
    parent[b] = a
    parent[find(c)] = a
comp = np.array([find(weld[t[0]]) for t in tri])
pieces = sorted(np.unique(comp), key=lambda i: P[tri[comp == i].reshape(-1)][:, 0].mean())
assert len(pieces) >= 14, f"expected a full set, found {len(pieces)} pieces"

hosels = {}
for kind, (n, head_len) in PICK.items():
    t = tri[comp == pieces[n]]
    # Weld the piece's own corners (same place and same UV) back into shared vertices.
    corners = np.c_[np.round(P[t.reshape(-1)], 4), np.round(UV[t.reshape(-1)], 5)]
    uniq, index = np.unique(corners, axis=0, return_inverse=True)
    p = uniq[:, :3].copy()
    uv = uniq[:, 3:5].copy()
    faces = index.reshape(-1, 3)

    y0, y1 = p[:, 1].min(), p[:, 1].max()
    L = y1 - y0
    shaft = p[(p[:, 1] > y0 + 0.5 * L) & (p[:, 1] < y0 + 0.7 * L)]
    sx, sz = shaft[:, 0].mean(), shaft[:, 2].mean()
    q = np.c_[(p[:, 0] - sx) / L, (p[:, 1] - y0) / L, (p[:, 2] - sz) / L]
    # The hosel: going up from the middle of the shaft, where the club first spreads out wider
    # than a grip (to the side or front to back), less a little for the neck.
    rows = np.linspace(0.6, 1, 201)
    wide = [y for y in rows if (np.maximum(np.abs(q[np.abs(q[:, 1] - y) < 0.004][:, 0]), np.abs(q[np.abs(q[:, 1] - y) < 0.004][:, 2])) > 0.06).any()]
    hosel = (wide[0] if wide else 0.85) - 0.01
    head = q[:, 1] >= hosel
    # Square the head: its long axis (toe to heel) turned to lie across the shaft, along x.
    h = q[head][:, :2] - [0, hosel]
    w, v = np.linalg.eigh(np.cov(h.T))
    axis = v[:, np.argmax(w)]
    if axis[0] < 0:
        axis = -axis
    angle = np.arctan2(axis[1], axis[0])
    c, s = np.cos(-angle), np.sin(-angle)
    rel = q[head][:, :2] - [0, hosel]
    q[head, 0], q[head, 1] = rel[:, 0] * c - rel[:, 1] * s, hosel + rel[:, 0] * s + rel[:, 1] * c
    # Shrink it about the hosel to an arcade size, keeping its shape.
    span_x = q[head, 0].max() - q[head, 0].min()
    k = head_len / span_x
    q[head, 0] *= k
    q[head, 2] *= k
    q[head, 1] = hosel + (q[head, 1] - hosel) * k
    # The head's top is the club's end (the rig reaches the end to the ground); the shaft and grip
    # stretch to meet the hosel, and are thinned.
    tall = q[head, 1].max() - hosel
    joint = 1 - tall
    q[head, 1] += joint - hosel
    q[~head, 1] *= joint / hosel
    q[~head, 0] *= THIN
    q[~head, 2] *= THIN
    hosels[kind] = round(float(joint), 3)

    vc, ic = len(q), faces.size
    buf = bytearray(struct.pack("<II", vc, ic))
    buf += np.clip(np.round(q * 10000), -32768, 32767).astype("<i2").tobytes()
    # UVs top-down, as the game reads its skins (flipY off).
    buf += np.round(np.c_[uv[:, 0], 1 - uv[:, 1]].clip(0, 1) * 65535).astype("<u2").tobytes()
    buf += faces.astype("<u2").tobytes()
    open(f"{OUT}club_{kind}.bin", "wb").write(buf)
    print(f"{kind}: club {n}, {vc} vertices, {ic // 3} triangles, hosel at {hosel:.2f} -> {joint:.3f}, head turned {np.degrees(angle):.0f}°, scaled {k:.2f}")

json.dump(hosels, open(OUT + "clubs.json", "w"))
Image.open(TEXTURE).convert("RGB").resize((1024, 1024), Image.LANCZOS).save(OUT + "clubs.jpg", quality=88)
