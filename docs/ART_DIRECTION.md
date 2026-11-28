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

The golfer is the creative director's 3D character, supplied as four separately posed models: address, backswing, impact and celebration. Each arrived as an FBX of about 1.3 million triangles with a 4096-pixel texture; none of that is stored in the repository.

Pipeline:

1. `tools/convert_golfer.mjs` reads an FBX, welds duplicate vertices and simplifies it to 8,000 triangles.
2. `tools/normalise_golfer.py` makes the four poses consistent. They arrive each scaled to fill the same box, so the pose with the club overhead is a smaller man. The script rescales by leg length (the trousers are found by colour), puts the feet on the origin, records where the club head rests at address so the ball can be placed under it, and writes compact meshes and 512-pixel textures to `apps/web/src/assets/golfer3d/`.

In the game one pose is shown at a time: address, backswing once the swing is loaded, impact through the strike, and celebration after a birdie or better. This settles D-17 and the head-size question: normal proportions.

An earlier sprite version of the same character (`art/source/golfer-sheet.jpg`, `tools/slice_golfer.py`) is kept for reference but is no longer used. The sheet's "PGA JAM" title art is not used in the game; the title remains open under D-15.

## Open direction

The creative director has since said the look is still too cartoony and wants it closer to a classic arcade golf cabinet: photo-sourced textures, photographic trees and a realistically proportioned, filmed golfer. That pass has not been started. It needs a decision on head size and, for the full effect, supplied footage and photographs. Until then the rules above describe what is built, not the final target.

## Not yet done

- The golfer has four static poses and snaps between them. There is no follow-through or finish, no putting stance, no walk and no dejected reaction; the on-fire state is a colour tint. A single rigged, animated model would replace all of this.
- Water is a flat colour; no animated shimmer.
- No cabinet-style attract sequence beyond the course fly-over and best-rounds board.
- Sky is a plain banded gradient with no clouds.
