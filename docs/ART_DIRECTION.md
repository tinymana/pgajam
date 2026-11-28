# Art Direction

**Status:** Changed on 2026-11-27 at the creative director's direction, after the first demo's clean low-poly look was rejected as "nothing like" the reference. This supersedes the "Dreamcast-era, modernised" wording in the master prompt (§16) until confirmed either way — see `DECISIONS.md` D-16.

## Target

A mid-90s arcade sports cabinet: loud, chunky, low-resolution, unmistakably pixelated. The world is still fully 3D underneath (the golf needs real terrain), but it is drawn the way that hardware drew things.

## Rules

1. **Low resolution, hard pixels.** The 3D scene renders at about 240 lines and is scaled up by a whole number with no smoothing. No anti-aliasing.
2. **No screen effects.** An earlier pass reduced colours with an ordered dither and overlaid scanlines. The creative director found it read as static, so both were removed, along with the stippled ground textures. Do not reintroduce them.
3. **Sprites over polygons.** Trees and spectators are flat cut-outs with a hard black outline. 3D pieces that remain (golfer, ball) get the same black edge so they read as sprites.
4. **Simple ground textures.** Each surface is shaded smoothly between two tones, with mowing patterns, shown with hard texel edges.
5. **A crowd, always.** Fans ring every green and stand behind every tee. They idle in a two-frame shuffle and jump when something good happens.
6. **One bitmap font.** Press Start 2P (open licence), bundled with the game. No italics, no smooth fonts.
7. **Bevelled panels.** HUD plates are banded blue with a light top-left edge, dark bottom-right edge, black outline and a hard offset shadow. No rounded corners, blur or glow.
8. **Banded display type.** Big callouts are filled with stacked colour bands and a thick black cut-out edge.
9. **Stepped motion.** UI animation moves in a few discrete steps, not smooth tweens.
10. **Everything original.** All sprites are drawn procedurally in `apps/web/src/game/pixelArt.ts`. Nothing is copied from any existing game.

## The golfer

The golfer is a sprite cut from a sheet supplied by the creative director (`art/source/golfer-sheet.jpg`): a realistically proportioned figure in pixel-art style, seen side-on. `tools/slice_golfer.py` removes the background and labels, finds each pose, pins the feet to a common point, lifts the colours and packs nineteen frames into `apps/web/src/assets/golfer.png`. In the game it is a panel that always faces the camera; from behind the ball it reads as a down-the-line view. This settles D-17 and the head-size question: sprites, normal proportions.

A 3D version of the same character was tried, from four posed models the creative director supplied, and then dropped in favour of the sprites. The reduced meshes are kept in `art/golfer3d/` with their tools (`tools/convert_golfer.mjs`, `tools/normalise_golfer.py`) in case that direction is revisited; none of it ships in the game.

The game is named Tee Jam (D-18). The title screen is the studio's art in `art/source/title-screen-teejam.png`; the HUD frames come from the studio's gold UI pack in `art/source/ui-pack`.

## Scenery

Following the "too cartoony" note, the scenery was redrawn toward a more natural look to sit beside the golfer sprite: muted, real-turf palettes; grainy ground textures with soft mowing lines instead of bold checks; trees, cacti, scrub and rocks shaded in four or five tones with dark-green outlines; cumulus clouds; a more detailed crowd. Each biome has its own palette, light, horizon and vegetation. It is all still drawn in code. Photographed or generated art in the golfer's style, cut the same way as the golfer sheet, would be the next step up.

The title screen is the creative director's painted art, which is a different, smoother style from the in-game pixel look.

## Not yet done

- The golfer has one viewing angle and nineteen frames: enough for address, backswing, impact, on-fire, finish, fist pump and walk-off, but with visible jumps between poses. More in-between frames, a putting stroke and a dejected reaction would smooth it out.
- Water is a flat colour; no animated shimmer.
- No cabinet-style attract sequence beyond the course fly-over and best-rounds board.
- Sky is a plain banded gradient with no clouds.

## Direction change, 2026-11-28: modern course, arcade presentation

The creative director moved the course away from the low-resolution pixel look toward a modern arcade golf look (Golden Tee, Shot Online), keeping the NBA Jam feel in the presentation layer: gold HUD, portraits, stamps, announcer, On Fire. Sections above that describe the 240-line pixel rendering, sprite scenery and sprite golfer are superseded.

- The course renders at the screen's resolution with anti-aliasing.
- Turf is a blended surface map with a repeating grain over it; studio ground textures will replace the generated ones.
- Scenery is 3D. The current trees, cacti, bushes and rocks are stand-ins built in code until studio models arrive.
- The 3D golfer is the default; G still shows the sprite.
- Still in the old style and due for replacement: horizon backdrop, clouds, crowd, the HUD's pixel font.
