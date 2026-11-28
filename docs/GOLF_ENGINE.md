# Golf Engine

Living reference for `packages/engine`. Design intent is in `PHASE_1_ARCHITECTURE.md`; this file records what is actually built and how it measures up.

**Current state:** Phase 1, M2 — complete shots: impact, flight, bounces, roll, hazards and putting on real terrain.

## What exists

| Module | Purpose |
|---|---|
| `dmath` | Trig, exp, log and pow that are bit-identical on every JavaScript engine. |
| `rng` | Seeded random numbers with independent named streams. |
| `units` | SI internally; golf units only at the edges. |
| `clubs` | Twelve clubs, driver to pitching wedge, with real-world launch data. |
| `tuning` | Every physical constant and coefficient, as data. |
| `impact` | Swing (`ShotInput`) → launch conditions. |
| `flight` | Launch conditions → full trajectory until the ball meets the ground. |
| `course` | Course data format and terrain sampling (bicubic heights, surface map). |
| `courseBuilder` | Builds course data from a compact hole description. The procedural generator will feed it. |
| `courses/demo` | Mana Springs, the hand-authored three-hole loop. |
| `shot` | A complete shot from swing to rest, in one call. |
| `round` | Stroke-play rules for a hole. |
| `momentum` | Heating Up / On Fire / Ice Cold bookkeeping and the explicit carry bonus. |
| `bot` | Scripted golfer: club suggestion, automated play, future course validation. |
| `selftest` | Determinism corpora whose hashes must match on every platform. |
| `version` | Engine version including a hash of all tuning and club data. |

World frame: x = east, y = up, z = south, matching Three.js. Bearings are compass bearings, 0 = north, clockwise.

## Flight model

The ball is a point mass acted on by gravity, drag and spin-generated lift.

- **Drag coefficient** rises with spin ratio and rises further at low speed.
- **Lift coefficient** climbs steeply at low spin ratio and then flattens, with a cap.
- **Spin** decays exponentially. The spin axis stays fixed in space, so sidespin is not a separate quantity: a tilted axis *is* a curving shot.
- **Wind** is specified at 10 m and scales with the fourth root of height above ground, capped at 1.35×, so high shots are affected more than low ones.
- **Air density** is an input, ready for mountain and coastal biomes to differ.
- **Integration** is fixed-step RK4 at 250 Hz. A whole shot resolves in well under a millisecond on a development machine; the budget is 10 ms.

## Impact model

- Power scales ball speed and spin together.
- Strike quality costs ball speed (up to 18% on the worst contact). *Placeholder curve — to be tuned by feel in M6.*
- The ball starts 85% toward where the face points and 15% toward the swing path.
- Face open to the path tilts the spin axis and bends the ball right; closed bends it left. The amount depends on the club's spin loft, so long clubs curve more than short ones for the same error.

## Calibration

Launch conditions for each club are TrackMan's published PGA Tour averages (2019 dataset). The eight aerodynamic coefficients were then fitted by `tools/calibrate.ts` so that the simulated carry, peak height and landing angle match the same dataset, with coefficients held inside physically sensible ranges.

Stock shot, sea level, no wind, flat ground:

| Club | Carry (yd) | Real (yd) | Error | Peak height sim / real (m) | Landing angle sim / real | Hang time |
|---|---:|---:|---:|---:|---:|---:|
| Driver | 257 | 274 | −6.5% | 29 / 29 | 41° / 38° | 6.6 s |
| 3 Wood | 244 | 243 | +0.4% | 27 / 27 | 43° / 43° | 6.7 s |
| 5 Wood | 233 | 230 | +1.6% | 28 / 28 | 46° / 47° | 6.7 s |
| Hybrid | 223 | 225 | −0.9% | 28 / 27 | 46° / 47° | 6.6 s |
| 3 Iron | 216 | 212 | +1.9% | 27 / 25 | 46° / 46° | 6.4 s |
| 4 Iron | 207 | 203 | +1.9% | 26 / 26 | 46° / 48° | 6.3 s |
| 5 Iron | 197 | 194 | +1.9% | 27 / 28 | 47° / 49° | 6.2 s |
| 6 Iron | 186 | 183 | +1.8% | 28 / 27 | 50° / 50° | 6.2 s |
| 7 Iron | 171 | 172 | −0.3% | 27 / 29 | 50° / 50° | 6.0 s |
| 8 Iron | 160 | 160 | +0.2% | 27 / 28 | 51° / 50° | 5.8 s |
| 9 Iron | 147 | 148 | −0.3% | 26 / 27 | 52° / 51° | 5.6 s |
| Pitching Wedge | 132 | 136 | −2.9% | 27 / 27 | 55° / 52° | 5.5 s |

These are enforced as tests: carry within 3% (driver 7%), peak height within 3 m, landing angle within 3°.

### Known gap: the driver

The driver carries about 17 yards short of the real figure. Every other club is within 3%. A single smooth drag law cannot match both the driver (very fast, low spin) and the rest of the bag at once; alternative fits that fixed the driver pushed the fairway woods 4–5% long and needed a drag coefficient lower than a real ball has. I chose the fit that is physically plausible and accurate for eleven clubs.

Options, none taken yet:

1. Leave it. Decision D-13 (arcade distance multiplier) may make the question moot.
2. Add a high-speed drag-reduction term to the model. More faithful to how dimpled balls behave; one more coefficient.
3. Raise the driver's ball speed slightly in the club table. Simple, but stops being "tour average launch data".

### Behaviour checks (also tests)

| Scenario | Result |
|---|---|
| Driver, face 2° / 4° / 6° open to path | 23 / 44 / 61 yd right |
| 7 iron, face 2° / 4° / 6° open to path | 10 / 20 / 29 yd right |
| Driver, 10 mph headwind / tailwind | 236 / 272 yd (calm 257) |
| 7 iron, 10 mph headwind / tailwind | 155 / 179 yd (calm 171) |
| 10 mph crosswind, driver / 7 iron | 18 / 14 yd downwind |
| Driver in thin air (density 1.0) | 277 yd |

Headwind costs more than tailwind gives, as in real golf.

## Ground model

- **Lie.** Rough and sand cost ball speed and spin and make mishits worse. Rough's speed loss varies shot to shot within a fixed range, drawn from a per-shot seed, so client and server get the same result.
- **Bounce.** The ball rebounds off the terrain's true slope. The steeper it lands, the more forward speed the turf takes; backspin checks it further, most strongly on greens. Hard, fast impacts rebound proportionally less.
- **Roll.** Slope accelerates the ball as it would a rolling sphere; each surface resists with its own rolling friction, plus extra resistance at speed so a skidding ball slows quickly. Putting break is not a separate system: it is this roll on the green's contours.
- **Cup.** The ball drops if it passes close enough, slowly enough; the further off-centre, the slower it must be. A ball can also land in the cup on the fly.
- **Spin bias.** An optional input for where the ball is struck: low for more backspin, a higher flight and less run; high for the opposite. Draw and fade come from the face angle, as before.
- **In-air spin.** A second optional input, set by taps while the ball is flying. It has no effect on the flight and acts once, at the first landing: roll multiplies the forward speed kept; spin-back reduces it in proportion to the backspin the ball still carries, and past a point reverses it. Measured on a green: a pitching wedge with full spin-back finishes behind its landing spot; a driver on fairway does not come back.
- **Hazards.** Landing in or rolling into water or out of bounds ends the shot there.

Measured behaviour (all enforced by tests):

| Scenario | Result |
|---|---|
| Driver run-out on flat fairway | 18 yd |
| 7 iron run-out, fairway / green | 6 yd / 9 yd (greens are fast) |
| Lob wedge run-out on green | 2 yd |
| 7 iron on a green, full bite / neutral / full run | 4 / 9 / 27 yd of run-out |
| Ball rolled at Stimpmeter speed on a flat green | 9.1 ft |
| On Fire bonus, driver / 7 iron / wedge | +3.5 to +6.5 yd carry, direction unchanged |
| Scripted golfer on Mana Springs, calm and windy | Every hole in par + 1 or better |

### Known limitations

- Trees are scenery; the ball passes through them.
- The ball does not collide with the flagstick.
- Gap, sand and lob wedge launch data are estimates (flagged in the club table), since the published dataset stops at the pitching wedge.
- Surface values were set to produce realistic run-out, not measured from turf.
- There are no partial-shot types (punch, flop, chip): shorter shots are full-swing mechanics at lower power.

## Determinism

Three corpora: `m0` (math and RNG), `m1` (360 flights across the twelve measured clubs with varied swing, wind, air density and sloping ground) and `m2` (the demo course's terrain itself, bot rounds in three winds, and 160 random shots through bounce, roll, hazards and putting). Their hashes are committed in `packages/engine/golden/hashes.json` and checked under Node and in Chromium, Firefox and WebKit on every push.

If a change alters any simulation output the golden test fails. Regenerate deliberately with `pnpm golden:update`, and record why in the changelog.

## Deviations from the Phase 1 design document

- `ShotInput.clubId` is a string id (`"1w"`, `"7i"`) rather than a number, for readable stored data.
- `ShotType` has two values, `"full"` and `"putt"`. Punch, chip and flop are not built.
- Greens do not yet have their own high-resolution height patch; the whole course uses a 2 m grid with bicubic interpolation.
- The engine, course format, input and render code live in two packages (`packages/engine`, `apps/web`) rather than the five sketched; they will be split when a second consumer needs them.
- The server re-simulation function (M5) is not built yet.

## Sources

- TrackMan PGA Tour averages (metric): https://support.trackmangolf.com/hc/en-us/article_attachments/7349802113051
