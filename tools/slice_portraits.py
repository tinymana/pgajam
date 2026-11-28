"""Cuts the twelve golfer portraits out of art/source/portraits-sheet.png into one 4x3 atlas.

The white behind each head is removed (flood-filled from the frame edges, so eyes and teeth stay)
so the game can put its own backdrop behind the face.
Usage: python3 tools/slice_portraits.py
"""
from collections import deque
from PIL import Image

SRC = "art/source/portraits-sheet.png"
OUT = "apps/web/src/assets/portraits.png"
COLS = [(76, 332), (423, 677), (770, 1030), (1118, 1379)]
ROWS = [(124, 367), (436, 673), (750, 991)]
CELL = 128
INSET = 5

sheet = Image.open(SRC).convert("RGBA")
atlas = Image.new("RGBA", (CELL * 4, CELL * 3), (0, 0, 0, 0))
for r, (y0, y1) in enumerate(ROWS):
    for c, (x0, x1) in enumerate(COLS):
        cell = sheet.crop((x0 + INSET, y0 + INSET, x1 - INSET, y1 - INSET)).resize((CELL, CELL), Image.LANCZOS)
        px = cell.load()
        white = lambda p: p[0] > 228 and p[1] > 228 and p[2] > 222
        queue = deque()
        for i in range(CELL):
            queue.extend([(i, 0), (0, i), (CELL - 1, i)])  # not the bottom edge: shoulders sit there
        seen = set()
        while queue:
            x, y = queue.popleft()
            if (x, y) in seen or not (0 <= x < CELL and 0 <= y < CELL) or not white(px[x, y]):
                continue
            seen.add((x, y))
            px[x, y] = (0, 0, 0, 0)
            queue.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
        atlas.paste(cell, (c * CELL, r * CELL))
atlas = atlas.quantize(colors=200, method=Image.Quantize.FASTOCTREE)
atlas.save(OUT, optimize=True)
print(OUT, atlas.size)
