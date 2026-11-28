"""Reduces a very large textured model (millions of triangles) to game weight by merging nearby points.

Usage: python3 tools/reduce_model.py in.glb out-base cells [texture-size] [unit]
  cells         how many cells the model's longest side is divided into; points sharing a cell merge
  texture-size  side of the texture written, default 512
  unit          "height" (default): one unit tall; "width": one unit across its longest horizontal side
Writes out-base.bin (the game's mesh format: uint32 vertex count, uint32 index count, int16 positions
in 1/10000 units, uint16 texture coordinates, uint16 indices) and out-base.jpg. The base sits on y = 0.
"""
import io, json, struct, sys
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None


def load(path):
    f = open(path, "rb")
    f.read(12)
    length, _ = struct.unpack("<I4s", f.read(8))
    doc = json.loads(f.read(length))
    f.read(8)
    start = f.tell()

    def accessor(i):
        a = doc["accessors"][i]
        view = doc["bufferViews"][a["bufferView"]]
        n = {"VEC3": 3, "VEC2": 2, "SCALAR": 1}[a["type"]]
        dtype = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[a["componentType"]]
        f.seek(start + view.get("byteOffset", 0) + a.get("byteOffset", 0))
        return np.frombuffer(f.read(a["count"] * n * np.dtype(dtype).itemsize), dtype).reshape(a["count"], n)

    prim = doc["meshes"][0]["primitives"][0]
    pos, uv, idx = accessor(prim["attributes"]["POSITION"]), accessor(prim["attributes"]["TEXCOORD_0"]), accessor(prim["indices"]).reshape(-1, 3)
    texture = doc["materials"][prim["material"]]["pbrMetallicRoughness"]["baseColorTexture"]["index"]
    view = doc["bufferViews"][doc["images"][doc["textures"][texture]["source"]]["bufferView"]]
    f.seek(start + view.get("byteOffset", 0))
    return pos, uv, idx, Image.open(io.BytesIO(f.read(view["byteLength"]))).convert("RGB")


def reduce(src, out, cells, texture_size=512, unit="height"):
    pos, uv, idx, tex = load(src)
    lo, ext = pos.min(0), np.ptp(pos, 0)
    cell = ext.max() / cells
    key = np.floor((pos - lo) / cell).astype(np.int64)
    key = key[:, 0] * 1000003 + key[:, 1] * 1009 + key[:, 2]
    _, first, inverse = np.unique(key, return_index=True, return_inverse=True)
    n = len(first)
    merged = np.zeros((n, 3))
    np.add.at(merged, inverse, pos)
    merged /= np.bincount(inverse, minlength=n)[:, None]
    tris = inverse[idx]
    tris = tris[(tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])]
    order = np.sort(tris, 1)
    _, keep = np.unique(order[:, 0] * n * n + order[:, 1] * n + order[:, 2], return_index=True)
    tris = tris[keep]
    assert n < 65535, n
    size = ext[1] if unit == "height" else max(ext[0], ext[2])
    low = merged[merged[:, 1] < lo[1] + 0.04 * ext[1]]
    cx, cz = (low[:, 0].mean(), low[:, 2].mean()) if unit == "height" else (lo[0] + ext[0] / 2, lo[2] + ext[2] / 2)
    q = np.stack([(merged[:, 0] - cx) / size, (merged[:, 1] - lo[1]) / size, (merged[:, 2] - cz) / size], 1)
    data = struct.pack("<II", n, len(tris) * 3) + np.round(q * 10000).astype("<i2").tobytes() + np.round(np.clip(uv[first], 0, 1) * 65535).astype("<u2").tobytes() + tris.astype("<u2").tobytes()
    open(out + ".bin", "wb").write(data)
    tex.resize((texture_size, texture_size), Image.LANCZOS).save(out + ".jpg", quality=85)
    print(out, "from", len(pos), "points to", n, "points,", len(tris), "triangles; extent", (ext / size).round(2))


if __name__ == "__main__":
    reduce(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]) if len(sys.argv) > 4 else 512, sys.argv[5] if len(sys.argv) > 5 else "height")
