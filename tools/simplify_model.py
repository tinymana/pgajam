"""Reduces a very large textured model to game weight by collapsing edges (meshoptimizer), keeping
its shape and its texture far better than tools/reduce_model.py's merging by grid cell.

Usage: python3 tools/simplify_model.py in.glb out-base triangles[,triangles...] [texture-size] [unit]
  triangles     target triangle counts. The first writes out-base.bin; each further one writes
                out-base.<n>.bin (n = 1, 2, ...), a lighter copy of the same model for use far away.
  texture-size  side of the texture written, default 1024
  unit          "height" (default): one unit tall; "width": one unit across its longest horizontal side
All copies share one texture and one placement, so they can be swapped for one another in the game.
Needs Node; meshoptimizer comes with the repository's own packages (pnpm install).
"""
import os, struct, subprocess, sys, tempfile
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from reduce_model import load  # noqa: E402


def simplify(src, out, targets, texture_size=1024, unit="height"):
    pos, uv, idx, tex = load(src)
    lo, ext = pos.min(0), np.ptp(pos, 0)
    size = ext[1] if unit == "height" else max(ext[0], ext[2])
    low = pos[pos[:, 1] < lo[1] + 0.04 * ext[1]]
    cx, cz = (low[:, 0].mean(), low[:, 2].mean()) if unit == "height" else (lo[0] + ext[0] / 2, lo[2] + ext[2] / 2)
    here = os.path.dirname(os.path.abspath(__file__))
    with tempfile.TemporaryDirectory() as tmp:
        np.ascontiguousarray(pos, "<f4").tofile(tmp + "/pos.f32")
        np.ascontiguousarray(uv, "<f4").tofile(tmp + "/uv.f32")
        np.ascontiguousarray(idx, "<u4").tofile(tmp + "/idx.u32")
        for n, target in enumerate(targets):
            subprocess.run(["node", here + "/simplify_helper.mjs", tmp, str(target)], check=True)
            p = np.fromfile(tmp + "/out_pos.f32", "<f4").reshape(-1, 3)
            t = np.fromfile(tmp + "/out_uv.f32", "<f4").reshape(-1, 2)
            i = np.fromfile(tmp + "/out_idx.u32", "<u4")
            assert len(p) < 65535, len(p)
            q = np.stack([(p[:, 0] - cx) / size, (p[:, 1] - lo[1]) / size, (p[:, 2] - cz) / size], 1)
            data = struct.pack("<II", len(p), len(i)) + np.round(q * 10000).astype("<i2").tobytes() + np.round(np.clip(t, 0, 1) * 65535).astype("<u2").tobytes() + i.astype("<u2").tobytes()
            name = out + (".bin" if n == 0 else ".%d.bin" % n)
            open(name, "wb").write(data)
            print(name, "from", len(idx), "to", len(i) // 3, "triangles,", len(p), "points")
    tex.resize((texture_size, texture_size), Image.LANCZOS).save(out + ".jpg", quality=86)


if __name__ == "__main__":
    simplify(sys.argv[1], sys.argv[2], [int(v) for v in sys.argv[3].split(",")], int(sys.argv[4]) if len(sys.argv) > 4 else 1024, sys.argv[5] if len(sys.argv) > 5 else "height")
