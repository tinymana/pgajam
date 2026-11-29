# Create-a-Golfer, Rep and Drops — design proposal

Status: steps 1 to 4 of the build order are in the game in a first version (rigged body, locker room, generated items, rep and the weekly seeded shop, all saved on the device). In detail, steps 1 and 2: the rigged body with a posed swing, and a locker room with painted garments, bought with rep and saved on the device (see D-22). The rest is proposal. The creative director's brief: personalising your golfer with rep earned
from winning is the heart of the game; there should be so many clothes, accessories and clubs that it
never gets boring; new items should arrive on a schedule ("Drop Sundays"), generated procedurally like
the courses.

## 1. The constraint that decides everything

Neither golfer we have today can be dressed.

- The **sprite golfer** is one finished drawing per frame. A different shirt means redrawing all 19 frames.
- The **3D golfer** is four separate statues with the clothes baked into the surface, not one body that moves.

To have thousands of combinations, the golfer has to be assembled at run time from parts.

## 2. Recommendation: one rigged body, dressed in parts, drawn through the pixel pipeline

- One neutral **rigged base body** per build (2–3 builds), with a skeleton and a swing animation.
- **Slots**: hat, hair, face, glasses, top, bottom, shoes, glove, club set, ball, ball trail, celebration, portrait frame.
- Each item is either a **mesh** swapped onto the skeleton (hats, clubs) or a **texture** painted onto the body (tops, bottoms).
- The game already renders at about 240 lines with hard pixels, so a 3D golfer drawn through it reads as a sprite. G in the demo shows the current statues through that pipeline.

The alternative, layered sprites, needs every item drawn for every frame. It caps the catalogue at whatever can be drawn by hand.

## 3. Procedural items

An item is a **recipe**, the same idea as a course seed: `{slot, base, pattern, palette, trim, rarity, seed}`.

| Part of the recipe | What varies | Rough count |
|---|---|---|
| Base shape | A hand-made library per slot (polo, vest, bucket hat, visor, blade putter…) | 6–12 per slot |
| Pattern | Generated: stripes, argyle, zigzag, checks, palms, flames, camo, colour-block | 12 families, endless parameters |
| Palette | Curated colour sets, some tied to biomes and seasons | 40+ |
| Trim and finish | Piping, logos from a generated crest set, chrome or gold or matte clubs | 10+ |
| Effects (high rarity) | Animated patterns, glowing trim, custom ball trails | 8+ |

That is millions of distinct items from perhaps 80 hand-made base shapes. Rarity limits which pattern
families, finishes and effects a recipe may use, so rare items look rare.

Items are cosmetic only. Clubs change looks, never distance or accuracy, in keeping with the master
prompt's rule against hidden outcome changes.

## 4. Drop Sundays

- Each week's shop is generated from the **week number as a seed**, so every player sees the same drop.
- A drop is about 12 items across slots with a fixed rarity mix and one themed headline set.
- Old drops rotate out and can return. Recipes are tiny, so a player's wardrobe is a short list of seeds.

## 5. Rep

- Earned from wins and finishes, with bonuses for streaks, On Fire holes, eagles and beating a rival.
- Spent in the weekly shop. Rarer items cost more.
- Rep and wardrobes must live on a server once they matter between players; in the browser alone they can be edited. This depends on accounts and server-side shot verification (roadmap M5).

## 6. Build order

1. Base body and skeleton in the game, with the swing as real animation.
2. Slot system and wardrobe screen with a hand-made starter set.
3. Pattern and palette generator for tops, bottoms and hats; recipes saved locally.
4. Rep earned in solo play, weekly seeded shop, local wardrobe.
5. Server-side rep and wardrobes with accounts.

## 7. What is needed from the studio

- **One rigged base body** (GLB with a skeleton, neutral pose, plain skin-tight base layer), ideally with a swing animation clip. This is the blocker.
- **Base shapes** per slot as separate meshes fitted to that body, starting with 3–4 hats, 2 tops, 2 bottoms, 1 club set.
- Decisions: how many body builds; whether faces are picked from portraits like the current sheet or assembled; rep prices and earn rates.
