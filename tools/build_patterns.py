"""Builds the game's pattern atlas from the studio's pattern packs.

Usage: python3 tools/build_patterns.py <pack folder> [<pack folder> ...]
Each pack folder has a manifest.json (a list of {id, rarity, texture, name?}) and the textures it names.
Patterns with the same name are taken once, from the first pack that has them.

Writes apps/web/src/assets/patterns/atlas.jpg (a grid of 128 px tiles, COLUMNS across) and
patterns.json, a list of {name, rarity, color} in atlas order (left to right, top to bottom).
`color` is the pattern's average colour, used for trim and swatches.

ORDER MATTERS: a pattern's place in the list is its id in players' saved lockers. New patterns
must be added to the end; never reorder or remove.
"""
import json, os, re, sys
from PIL import Image

TILE = 128
COLUMNS = 12
OUT = "apps/web/src/assets/patterns/"
RARITIES = ["common", "uncommon", "rare", "epic", "legendary"]

seen, patterns = set(), []
for pack in sys.argv[1:]:
    for entry in json.load(open(os.path.join(pack, "manifest.json"))):
        name = entry.get("name") or re.sub(r"^\d+_", "", entry["id"]).replace("_", " ").title()
        key = re.sub(r"[^a-z]", "", name.lower())
        if key in seen or entry["rarity"] not in RARITIES:
            continue
        seen.add(key)
        patterns.append((name, entry["rarity"], os.path.join(pack, entry["texture"])))

rows = (len(patterns) + COLUMNS - 1) // COLUMNS
atlas = Image.new("RGB", (COLUMNS * TILE, rows * TILE))
listing = []
for i, (name, rarity, path) in enumerate(patterns):
    tile = Image.open(path).convert("RGB")
    side = min(tile.size)
    tile = tile.crop(((tile.width - side) // 2, (tile.height - side) // 2, (tile.width + side) // 2, (tile.height + side) // 2)).resize((TILE, TILE), Image.LANCZOS)
    atlas.paste(tile, ((i % COLUMNS) * TILE, (i // COLUMNS) * TILE))
    r, g, b = tile.resize((1, 1), Image.BOX).getpixel((0, 0))
    listing.append({"name": name, "rarity": rarity, "color": "#%02x%02x%02x" % (r, g, b)})
atlas.save(OUT + "atlas.jpg", quality=86, optimize=True)
json.dump(listing, open(OUT + "patterns.json", "w"), indent=0)
print(len(listing), "patterns,", atlas.size, os.path.getsize(OUT + "atlas.jpg"), "bytes")
