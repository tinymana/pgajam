# Procedural Course Generation

Reference for `packages/engine/src/generator.ts`. Phase 2 of the roadmap.

## What it does

`generateCourse(seed, biome?)` returns a complete nine-hole course: three loops of three holes (a par 3, a par 4 and a par 5 in some order, so every loop is par 12 and every course par 36). The same seed, biome and generator version always produce the same course on any machine; this is checked across Node, Chromium, Firefox and WebKit by the `m3` determinism corpus.

Each loop is its own 720 m square of land, built and loaded on demand. A nine-hole round moves from one loop to the next.

## Pipeline, per loop

1. **Route.** Start near an edge and lay three holes in a rough triangle so the loop comes back toward where it began. Par 3s are straight, par 4s bend once, par 5s bend twice. A candidate is rejected if any hole leaves the property or comes within 64 m of another, except where a tee sits beside the previous green.
2. **Design each hole.** A green with tilt, sometimes a tier, and a pin. Greenside bunkers go to the sides and back, leaving the front open. Fairway bunkers pinch the landing zones where a drive (and on par 5s a second shot) actually comes down.
3. **Ponds.** On par 3s, a forced carry between tee and green. On longer holes, lateral water beside a landing zone. Never across a fairway.
4. **Shape.** The course builder turns the description into terrain and a surface map.
5. **Repair.** A pin that landed on a slope is moved to the flattest spot comfortably inside its green.
6. **Validate.** Geometric checks (tee on a tee box, pin on the green, no green too steep to hold a ball, the route beyond the fairway start is dry and mostly short grass), then two scripted golfers play every hole in still air: a scratch player must finish within one over par, a short hitter within three over.
7. **Accept or redraw.** A loop that fails anything is thrown away and drawn again from the next sub-seed, up to 40 times.

Typical generation takes under two seconds for the whole course. Most rejected drafts fail at routing, which is cheap.

## Biomes

| | Parkland | Links | Desert |
|---|---|---|---|
| Trees | Dense | None | Cacti and scrub |
| Water | 1–3 ponds a loop | None | 0–1 |
| Bunkers | A few, large | Many small pot bunkers | A few, large |
| Off the fairway | Rough | Fescue rough | A band of rough, then sand waste |
| Wind | 0–12 mph | 10–24 mph | 0–10 mph |
| Air | Sea level | Slightly dense | Thin: the ball flies further |
| Ground | Rolling | Rumpled | Big elevation changes |

These are gameplay differences as well as visual ones: wind, air density, hazards and what a missed fairway costs all change.

## Round formats

- Quick Play: any one loop (3 holes).
- Club Challenge: front and middle loops (6 holes).
- Championship: all three (9 holes).

Best scores are kept separately for each length.

## Course Vault

Every generated course is saved to the vault automatically and can be replayed.

**Limitation.** The vault stores the recipe (seed, biome, generator version), not the terrain. That rebuilds the identical course only while the generator version matches. The master prompt requires courses to survive generator updates, which means storing the full generated layout; that needs the server-side storage planned for the career and multiplayer phases, and is not built. Until then, changing the generator must bump `GENERATOR_VERSION`, and older vault entries will regenerate differently.

Other things not yet built: the vault lives in one browser only; there is no course naming by tournament winners, course records beyond the player's own best, or tournament history.

## Known weaknesses

- The scripted golfers are far more accurate than a person, so they prove a hole is finishable but say little about how hard it is. Difficulty (1–5) is therefore estimated from hazards, length and wind, not from their scores.
- Holes are routed independently of the terrain's shape, so there are no holes that follow a ridge or play into a natural bowl.
- Loops do not physically connect to one another or to a clubhouse.
- Only three of the seven proposed biomes exist.
