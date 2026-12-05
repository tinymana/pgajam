"""Turns the Quaternius tree packs and the shrub and flower pack into the game's scenery models.

Usage: python3 tools/convert_plants.py <textured-trees-dir> <ultimate-nature-dir> <shrubs-json-dir> <out-dir>
  textured-trees-dir   "Textured Stylized Trees - May 2020" (CC0, Quaternius): OBJ/ and Textures/
  ultimate-nature-dir  "Ultimate Nature Pack by Quaternius" (CC0): OBJ/ with flat colours in the .mtl files
  shrubs-json-dir      the shrub and flower pack's FBX files dumped to JSON by tools/fbxdump.mjs,
                       with the pack's texture/Ekfs_bush_map.png beside them (craftpix free licence)
  out-dir              apps/web/src/assets/scenery

Each family of models shares one texture, <family>.webp, and each model is written as
<family>-<n>.bin with lighter copies <family>-<n>.1.bin (half) and .2.bin (for far off), in the same format as tools/simplify_model.py:
one unit tall, standing on its foot at the origin.

Textures that repeat along a model (bark) can't go in an atlas as they are, so each bark triangle
is moved by whole repeats to sit near the origin, and the bark is laid in the atlas as 2 x 2 tiles:
anything within two repeats of the origin then finds the picture it had.
"""
import json, os, struct, subprocess, sys, tempfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SIZE = 1024


def load_obj(path):
    """Corners of every triangle: positions, texture coordinates (OBJ's, bottom-left origin) and material names."""
    v, vt, tris = [], [], []
    mat = None
    for line in open(path):
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            v.append([float(x) for x in p[1:4]])
        elif p[0] == "vt":
            vt.append([float(x) for x in p[1:3]])
        elif p[0] == "usemtl":
            mat = p[1]
        elif p[0] == "f":
            corners = [c.split("/") for c in p[1:]]
            for k in range(1, len(corners) - 1):
                tri = [corners[0], corners[k], corners[k + 1]]
                tris.append(([int(c[0]) - 1 for c in tri], [int(c[1]) - 1 if len(c) > 1 and c[1] else -1 for c in tri], mat))
    v, vt = np.array(v), np.array(vt) if vt else np.zeros((1, 2))
    pos = np.array([[v[i] for i in t[0]] for t in tris])
    uv = np.array([[vt[i] if i >= 0 else [0.5, 0.5] for i in t[1]] for t in tris])
    return pos, uv, [t[2] for t in tris]


def load_mtl(path):
    colours, name = {}, None
    for line in open(path):
        p = line.split()
        if p and p[0] == "newmtl":
            name = p[1]
        elif p and p[0] == "Kd" and name:
            colours[name] = [float(x) for x in p[1:4]]
    return colours


def load_json(path):
    pos, uv = [], []
    for part in json.load(open(path)):
        P = np.array(part["pos"]).reshape(-1, 3)
        T = np.array(part["uv"]).reshape(-1, 2)
        I = np.array(part["idx"]).reshape(-1, 3)
        pos.append(P[I])
        uv.append(T[I])
    pos, uv = np.concatenate(pos), np.concatenate(uv)
    return pos, uv, ["palette"] * len(pos)


def tile_shift(uv):
    """Moves each triangle by whole repeats so its corners sit as near the origin as they can (0 to 2)."""
    return uv - np.floor(uv.min(1, keepdims=True))


def weld(pos, uv):
    """Shared vertices from per-corner triangles."""
    key = np.round(np.concatenate([pos.reshape(-1, 3) * 1e4, uv.reshape(-1, 2) * 1e5], 1)).astype(np.int64)
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return pos.reshape(-1, 3)[first], uv.reshape(-1, 2)[first], inverse.reshape(-1).astype(np.uint32)


def write(out, pos, uv, idx, targets):
    """The game's model format, at full detail and then each lighter target (triangles)."""
    lo, hi = pos.min(0), pos.max(0)
    size = hi[1] - lo[1]
    low = pos[pos[:, 1] < lo[1] + 0.04 * size]
    cx, cz = low[:, 0].mean(), low[:, 2].mean()
    sizes = []
    with tempfile.TemporaryDirectory() as tmp:
        np.ascontiguousarray(pos, "<f4").tofile(tmp + "/pos.f32")
        np.ascontiguousarray(uv, "<f4").tofile(tmp + "/uv.f32")
        np.ascontiguousarray(idx, "<u4").tofile(tmp + "/idx.u32")
        for n, target in enumerate([len(idx) // 3] + targets):
            if n == 0:
                p, t, i = pos, uv, idx
            else:
                subprocess.run(["node", HERE + "/simplify_helper.mjs", tmp, str(target)], check=True, stdout=subprocess.DEVNULL)
                p = np.fromfile(tmp + "/out_pos.f32", "<f4").reshape(-1, 3)
                t = np.fromfile(tmp + "/out_uv.f32", "<f4").reshape(-1, 2)
                i = np.fromfile(tmp + "/out_idx.u32", "<u4")
            assert len(p) < 65535
            q = np.stack([(p[:, 0] - cx) / size, (p[:, 1] - lo[1]) / size, (p[:, 2] - cz) / size], 1)
            data = struct.pack("<II", len(p), len(i)) + np.round(np.clip(q, -3.2, 3.2) * 10000).astype("<i2").tobytes() + np.round(np.clip(t, 0, 1) * 65535).astype("<u2").tobytes() + i.astype("<u2").tobytes()
            open(out + (".bin" if n == 0 else ".%d.bin" % n), "wb").write(data)
            sizes.append(len(i) // 3)
    width = max(hi[0] - lo[0], hi[2] - lo[2]) / size
    return sizes, width


# ---- atlases ---------------------------------------------------------------------------------

def bark_leaves_atlas(bark, leaves):
    """Left half: the bark as 2 x 2 repeats. Right half: the leaves, with their cut-out edges."""
    atlas = Image.new("RGBA", (SIZE, SIZE // 2), (0, 0, 0, 0))
    b = Image.open(bark).convert("RGBA").resize((SIZE // 4, SIZE // 4), Image.LANCZOS)
    for x in range(2):
        for y in range(2):
            atlas.paste(b, (x * SIZE // 4, y * SIZE // 4))
    if leaves:
        leaf = Image.open(leaves).convert("RGBA").resize((SIZE // 2, SIZE // 2), Image.LANCZOS)
        # Bleed the leaves' colour into their cut-out so the soft edges don't go dark when filtered.
        a = np.array(leaf)
        solid = a[..., 3] > 8
        if solid.any():
            mean = a[solid][:, :3].mean(0)
            a[~solid, :3] = mean
        atlas.paste(Image.fromarray(a), (SIZE // 2, 0))
    return atlas


def bark_leaves_uv(uv, mats, bark_names):
    """Atlas coordinates (top-left origin, as the game reads them) for a bark-and-leaves model."""
    out = np.empty_like(uv)
    is_bark = np.array([m in bark_names for m in mats])
    shifted = np.clip(tile_shift(uv[is_bark]), 0, 2)
    out[is_bark, :, 0] = shifted[..., 0] / 2 * 0.5
    out[is_bark, :, 1] = 1 - shifted[..., 1] / 2
    leaf = np.clip(uv[~is_bark], 0, 1)
    out[~is_bark, :, 0] = 0.5 + leaf[..., 0] * 0.5
    out[~is_bark, :, 1] = 1 - leaf[..., 1]
    # Keep clear of the seam between the halves.
    out[..., 0] = np.where(is_bark[:, None], np.clip(out[..., 0], 0.002, 0.498), np.clip(out[..., 0], 0.502, 0.998))
    out[..., 1] = np.clip(out[..., 1], 0.002, 0.998)
    return out


def swatch_atlas(colours):
    """Flat colours as 64-pixel squares (Ultimate Nature Pack: colour per material)."""
    names = sorted(colours)
    atlas = Image.new("RGBA", (512, 512), (0, 0, 0, 255))
    pix = atlas.load()
    for k, name in enumerate(names):
        c = tuple(int(round(min(1, x) ** (1 / 2.2) * 255)) for x in colours[name]) + (255,)
        x0, y0 = (k % 8) * 64, (k // 8) * 64
        for x in range(x0, x0 + 64):
            for y in range(y0, y0 + 64):
                pix[x, y] = c
    where = {name: (((k % 8) * 64 + 32) / 512, ((k // 8) * 64 + 32) / 512) for k, name in enumerate(names)}
    return atlas, where


def main():
    trees, nature, shrubs, out = sys.argv[1:5]
    os.makedirs(out, exist_ok=True)
    report = []

    def emit(family, n, pos, uv, targets):
        sizes, width = write(f"{out}/{family}-{n}", *weld(pos, uv), targets)
        report.append(f"{family}-{n}: {sizes} triangles, {width:.2f} wide per unit tall")

    tex = trees + "/Textures/"
    # Textured trees: bark and leaves in one atlas per family.
    families = [
        ("qtree", "Tree", 10, tex + "Tree_Bark.jpg", tex + "Tree_Leaves.png", {"Bark"}),
        ("qpine", "Pine", 5, tex + "Tree_Bark.jpg", tex + "Pine_Leaves.png", {"Bark"}),
        ("qbirch", "Birch", 10, tex + "Birch_Bark.png", tex + "Birch_Leaves_Green.png", {"Birch_Bark"}),
        ("qgold", "Birch", 10, tex + "Birch_Bark.png", tex + "Birch_Leaves_Yellow.png", {"Birch_Bark"}),
        ("qdead", "DeadTree", 10, tex + "Tree_Bark.jpg", None, {"Bark"}),
    ]
    for family, source, count, bark, leaves, bark_names in families:
        bark_leaves_atlas(bark, leaves).save(f"{out}/{family}.webp", quality=88, method=6)
        for n in range(1, count + 1):
            pos, uv, mats = load_obj(f"{trees}/OBJ/{source}_{n}.obj")
            emit(family, n, pos, bark_leaves_uv(uv, mats, bark_names), [max(60, len(pos) // 2), max(160, len(pos) // 4)])

    # Ultimate Nature Pack: flat colours, one swatch atlas for the palms and cacti together.
    picks = [("qpalm", "PalmTree", 4), ("qcactus", "Cactus", 5)]
    colours = {}
    for _, source, count in picks:
        for n in range(1, count + 1):
            colours.update({f"{source}:{k}": c for k, c in load_mtl(f"{nature}/OBJ/{source}_{n}.mtl").items()})
    atlas, where = swatch_atlas(colours)
    for family, source, count in picks:
        atlas.save(f"{out}/{family}.webp", lossless=True)
        for n in range(1, count + 1):
            pos, _, mats = load_obj(f"{nature}/OBJ/{source}_{n}.obj")
            uv = np.array([[where[f"{source}:{m}"]] * 3 for m in mats])
            emit(family, n, pos, uv, [max(40, len(pos) // 2), max(120, len(pos) // 4)])

    # Shrubs and flowers: the pack's own little palette, enlarged without blurring.
    palette = Image.open(shrubs + "/Ekfs_bush_map.png").convert("RGBA").resize((256, 256), Image.NEAREST)
    # (Flowers 3 and 5 are flat patches, not plants; the rest are numbered on from 1.)
    for family, source, numbers in [("qbush", "_bush", [1, 2, 3, 4, 5]), ("qflower", "_flower", [1, 2, 4, 6])]:
        palette.save(f"{out}/{family}.webp", lossless=True)
        for n, number in enumerate(numbers, 1):
            pos, uv, _ = load_json(f"{shrubs}/{source}_{number}.json")
            # FBX texture coordinates have a bottom-left origin, as OBJ's do.
            uv = np.stack([np.clip(uv[..., 0], 0.002, 0.998), np.clip(1 - uv[..., 1], 0.002, 0.998)], -1)
            emit(family, n, pos, uv, [max(60, len(pos) // 2), max(160, len(pos) // 4)])
    print("\n".join(report))


if __name__ == "__main__":
    main()
