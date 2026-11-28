"""
Cuts the golfer sprite sheet into frames and packs them into one atlas.

Usage:  python3 tools/slice_golfer.py <sheet.jpg> <out_dir>

The sheet is rows of poses on a flat grey background, with text labels
between rows. This script:
  1. keys out the background (flood fill from the border, so greys inside
     the figure survive),
  2. finds each pose automatically (row bands, then gaps between figures),
  3. finds where the golfer's feet are in each pose, so every frame can be
     pinned to the same spot on the ground,
  4. scales every frame by the same factor and writes golfer.png plus
     golfer.json (frame order, cell size, anchor, metres per pixel).
"""
import json
import sys

import numpy as np
from PIL import Image, ImageEnhance
from scipy import ndimage

SHEET, OUT = sys.argv[1], sys.argv[2]
CELL_W, CELL_H = 176, 144      # atlas cell, pixels
ANCHOR_X = 64                  # where the feet sit inside a cell
BODY_PX = 104                  # standing golfer's height inside a cell
BODY_M = 1.85                  # ...which represents this many metres

rgb = np.asarray(Image.open(SHEET).convert("RGB")).astype(np.int32)
H, W, _ = rgb.shape
bg = np.median(rgb[:40, :40].reshape(-1, 3), axis=0)
dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))

# Background = pixels close to the grey AND connected to the image border.
near = dist < 34
labels, _ = ndimage.label(near)
border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
background = np.isin(labels, border[border > 0])
solid = ~background
solid = ndimage.binary_opening(solid, iterations=1)  # drop JPEG speckle

# Remove the text labels: small, letter-sized blobs that are bright and colourless
# (white lettering). Orange sparks are the same size but saturated, so they survive.
parts, _ = ndimage.label(solid)
for index, sl in enumerate(ndimage.find_objects(parts), start=1):
    h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
    if not (14 <= h <= 70):  # letters, or whole words joined by their outlines
        continue
    piece = parts[sl] == index
    colour = rgb[sl][piece]
    saturation = (colour.max(axis=1) - colour.min(axis=1)).mean()
    if saturation < 28 and (colour.max(axis=1) > 200).mean() > 0.25:
        solid[sl][piece] = False

# Find each figure as a connected blob. A little dilation joins the club to the hands;
# text labels and stray sparks are small blobs and are dropped by the size test.
joined = ndimage.binary_dilation(solid, iterations=5)
blobs, count = ndimage.label(joined)
found = []
for index, sl in enumerate(ndimage.find_objects(blobs), start=1):
    height = sl[0].stop - sl[0].start
    mask = (blobs[sl] == index) & solid[sl]
    if height < 150 or mask.sum() < 6000:
        continue
    ys, xs = np.where(mask)
    found.append({
        "box": [int(sl[1].start + xs.min()), int(sl[0].start + ys.min()), int(sl[1].start + xs.max() + 1), int(sl[0].start + ys.max() + 1)],
        "blob": index,
    })

# Group into rows by vertical position, then order left to right.
found.sort(key=lambda f: (f["box"][1] + f["box"][3]) / 2)
bands, frames = [], []
for f in found:
    centre = (f["box"][1] + f["box"][3]) / 2
    if not bands or centre - bands[-1]["centre"] > 150:
        bands.append({"centre": centre, "items": []})
    bands[-1]["items"].append(f)
for r, band in enumerate(bands):
    for c, f in enumerate(sorted(band["items"], key=lambda f: f["box"][0])):
        frames.append({"row": r, "col": c, "box": f["box"], "blob": f["blob"]})

print(f"{len(bands)} sprite rows, {len(frames)} frames")

def feet_x(mask):
    """Horizontal position of the feet: the thick columns (legs) in the lowest part, ignoring the thin club."""
    h = mask.shape[0]
    low = mask[int(h * 0.72):]
    weight = low.sum(axis=0).astype(float) ** 3
    return float((weight * np.arange(low.shape[1])).sum() / max(weight.sum(), 1))

# Scale: the standing figure in row 0 defines body height.
ref = [f for f in frames if f["row"] == 0][0]
scale = BODY_PX / (ref["box"][3] - ref["box"][1])

atlas = Image.new("RGBA", (CELL_W * len(frames), CELL_H), (0, 0, 0, 0))
meta = []
src = Image.open(SHEET).convert("RGB")
for i, f in enumerate(frames):
    x0, y0, x1, y1 = f["box"]
    mask = solid[y0:y1, x0:x1] & (blobs[y0:y1, x0:x1] == f["blob"])
    cut = src.crop((x0, y0, x1, y1))
    # Lift the colours to match the brighter second version of the sheet, whose
    # labels overlap the figures and so cannot be cut cleanly itself.
    cut = ImageEnhance.Color(cut).enhance(1.4)
    cut = ImageEnhance.Brightness(cut).enhance(1.14)
    cut = ImageEnhance.Contrast(cut).enhance(1.06)
    cut = cut.convert("RGBA")
    cut.putalpha(Image.fromarray((mask * 255).astype(np.uint8)))
    w, h = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
    small = cut.resize((w, h), Image.BOX)
    px = np.asarray(small).copy()
    px[..., 3] = np.where(px[..., 3] > 140, 255, 0)  # hard edge: no soft halo
    small = Image.fromarray(px)
    fx = feet_x(mask) * scale
    ox = round(i * CELL_W + ANCHOR_X - fx)
    oy = CELL_H - h
    atlas.alpha_composite(small, (max(i * CELL_W, ox), max(0, oy)))
    meta.append({"index": i, "row": f["row"], "col": f["col"], "width": w, "height": h, "feetX": round(fx, 1)})

atlas.save(f"{OUT}/golfer.png", optimize=True)
json.dump(
    {
        "cellWidth": CELL_W,
        "cellHeight": CELL_H,
        "anchorX": ANCHOR_X,
        "metresPerPixel": BODY_M / BODY_PX,
        # In the address pose the club head sits at the sprite's right edge: that is where the ball must be.
        "ballOffsetMetres": (meta[0]["width"] - 4 - meta[0]["feetX"]) * BODY_M / BODY_PX,
        "frames": meta,
    },
    open(f"{OUT}/golfer.json", "w"),
    indent=2,
)
print("atlas", atlas.size)
