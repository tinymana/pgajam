# Phase 1 Architecture — Golf Engine and Test Hole

**Status:** Proposed — awaiting creative director approval.
**Goal:** one hand-built hole that is fun to play, on an engine that is provably deterministic and reusable for everything after it.

Type sketches below describe intended interfaces. They are design, not implementation.

---

## 1. Scope

**In:** terrain, ball, clubs, mouse swing plus one accessible alternative, ball flight, bounce and roll, lies, hazards and penalties, putting, shot cameras, stroke scoring for one hole, a debug HUD, determinism test harness, a server-side re-simulation check.

**Out (later phases):** procedural generation, golfer models and animation, announcer, momentum, clutch moments, replays UI, accounts, careers, multiplayer, menus beyond a start button. A capsule stands in for the golfer.

---

## 2. Repository layout

```
pgajam/
  packages/
    engine/          Pure TypeScript. Zero runtime dependencies. No DOM, no Three.js.
    course-format/   Course and hole data types, binary terrain codec, version tags.
    render/          Three.js scene, terrain mesh, ball, cameras, trajectory playback.
    input/           Swing capture and interpretation → ShotInput.
  apps/
    web/             Vite + React shell, HUD, debug panels. Wires the packages together.
    validate-fn/     Supabase Edge Function that re-simulates a shot with packages/engine.
  tools/
    hole-editor/     Minimal script-driven authoring for the test hole.
    golden/          Golden-shot corpus and hash generator.
  docs/
```

Dependency direction is one-way: `engine` and `course-format` depend on nothing; `render` and `input` depend on them; `apps` depend on everything. A lint rule forbids `engine` from importing anything outside itself and `course-format`.

---

## 3. Runtime flow of one shot

```
 mouse / controller / click-meter
            │  raw samples
            ▼
     input: SwingInterpreter ──► ShotInput (small, integer, quantized)
                                     │
            ┌────────────────────────┤
            ▼                        ▼
   engine.simulateShot()      stored / sent to server
   (synchronous, a few ms)
            │
            ▼
      ShotResult { trajectory[], events[], finalState }
            │
            ├──► render: plays trajectory back in real time, cameras cut on events
            ├──► HUD: carry, total, lie, strokes
            └──► rules: penalties, next ball position, hole complete?
```

Because the result exists before playback starts, the camera director knows where the ball will land and can frame it, and later phases can detect "this is going in" to trigger clutch presentation — using knowledge of the outcome, never influence over it.

---

## 4. Engine package

### 4.1 Modules

| Module | Responsibility |
|---|---|
| `dmath` | Deterministic sin, cos, atan2, exp, pow built from basic arithmetic. Vector helpers. |
| `rng` | Seeded integer PRNG with named streams. |
| `units` | SI internally (metres, seconds, radians). Yards, mph and rpm only at the display edge. |
| `terrain` | Height, normal and surface type at any (x, z), from the course-format data. Bicubic on greens, bilinear elsewhere. |
| `clubs` | Club table: loft, speed range, spin characteristics, smash factor. Data, not code. |
| `impact` | ShotInput + club + lie → launch conditions. |
| `flight` | Airborne integration: gravity, drag, lift from spin, spin decay, wind. |
| `ground` | Bounce, roll, stop, cup capture, hazard and boundary detection. |
| `shot` | Orchestrates impact → flight ⇄ ground until at rest. Emits trajectory samples and events. |
| `rules` | Stroke counting, penalties and drops for water / OB, hole completion. Stroke play only in Phase 1, but behind a format interface so match play, skins etc. slot in later. |
| `version` | Engine version string plus a hash of all tuning data. |

### 4.2 Core types

```ts
interface ShotInput {            // everything the server needs to reproduce a shot
  clubId: number;
  aimCdeg: number;               // aim direction, hundredths of a degree
  powerMil: number;              // 0–1000, thousandths of the club's maximum
  pathCdeg: number;              // swing path relative to aim (in-to-out / out-to-in)
  faceCdeg: number;              // face angle relative to path
  strikeMil: number;             // contact quality 0–1000
  shotType: ShotType;            // full, punch, chip, flop, putt
}

interface ShotContext {
  ball: BallState;               // position and lie before the shot
  wind: Wind;                    // direction and speed at reference height
  modifiers: ShotModifiers;      // explicit, HUD-visible effects only (e.g. On Fire carry)
  seed: number;                  // per-shot stream for any stochastic lie effects
}

interface ShotResult {
  trajectory: TrajectorySample[];   // position + spin at fixed intervals, for playback and replay
  events: ShotEvent[];              // launch, apex, firstBounce, enterWater, hitPin, holed, atRest…
  final: BallState;
  stats: { carry: number; total: number; apex: number; hangTime: number };
  engineVersion: string;
}

function simulateShot(course: CourseData, ctx: ShotContext, input: ShotInput): ShotResult;
```

`ShotModifiers` exists in Phase 1 with nothing in it. It is there so that later arcade effects have exactly one sanctioned door into the simulation, and that door is visible and validated.

### 4.3 Physics model

**Launch.** Ball speed from club speed (scaled by `powerMil`) and a smash factor reduced by poor `strikeMil`. Launch angle and backspin from the club's dynamic loft. Sidespin axis tilt from the difference between `faceCdeg` and `pathCdeg`; start direction mostly from the face. This is the standard ball-flight relationship real golfers learn, so hooks, slices, draws and fades come from the same two numbers a player can understand.

**Lie.** Fairway and tee are neutral. Rough lowers spin and trims speed in proportion to grass depth. Sand heavily punishes low `strikeMil`. Any randomness a lie introduces is drawn from the per-shot seeded stream, bounded, documented, and identical for client and server — so "bad lie" is a known risk the player took, not a hidden dice roll after the fact.

**Flight.** Fixed-step integration (4th-order, a few hundred steps per second). Forces: gravity; drag proportional to speed squared; lift perpendicular to velocity and spin axis, with a coefficient that depends on the ratio of spin to speed; exponential spin decay; wind that strengthens with height above ground.

**Bounce.** Velocity split into components normal and tangential to the terrain at the contact point. Normal component scaled by a surface restitution value; tangential component changed by friction and by the ball's spin, which is what produces check, release and the occasional spin-back. Steeper, softer landings lose more energy.

**Roll.** Once bounces fall below a threshold the ball transitions to rolling: deceleration from surface friction, acceleration from slope. Stops when speed drops below a small threshold on a slope shallow enough to hold it; otherwise it keeps trickling, which makes steep green edges behave correctly.

**Cup.** Capture depends on speed and how centrally the ball crosses the hole: a firm putt must be near centre; a dying putt drops from the edge. Lip-outs fall out of the same rule.

**Hazards.** Water and out-of-bounds are detected from the surface map along the path, not just at rest, so a ball that skips through a pond is handled correctly.

**Tuning data.** Surface table (restitution, friction, roll resistance, lie penalties per surface) and aerodynamic coefficients live in one versioned data file. Phase 1's debug HUD exposes them as live sliders; a slider change produces a new engine version hash so tests never silently pass against altered physics.

### 4.4 Calibration targets

Before feel-tuning, the model is checked against reality: each club at a reference swing should reproduce published launch-monitor carry distances, apex heights and descent angles within a few percent, and putts on a flat green should roll distances consistent with a chosen green speed. These become permanent tests. Arcade exaggeration is then applied as explicit, named multipliers on top, so we always know how far from real we have deliberately moved.

---

## 5. Course data format

Defined in Phase 1, authored by hand for one hole, emitted by the generator from Phase 2.

```ts
interface CourseData {
  formatVersion: number;
  courseId: string;
  generator: { seed: string; version: string } | { authored: true };
  bounds: Rect;
  base: HeightGrid;             // ~2 m cells, 16-bit heights
  surface: SurfaceGrid;         // surface type per cell, ~1 m
  holes: HoleDefinition[];
}

interface HoleDefinition {
  index: number;
  par: 3 | 4 | 5;
  tees: Vec3[];
  pins: Vec3[];                 // candidate pin positions
  green: { patch: HeightGrid;   // ~0.25 m cells for accurate break
           outline: Polygon };
  centerline: Vec2[];           // intended route, used by cameras, bots and validation
  hazards: HazardRegion[];
}
```

The renderer builds its mesh from these grids and the engine samples the same grids, so what the player sees is what the ball feels.

**Test hole:** a par 4 of roughly 380 yards with a mild dogleg, one fairway bunker at driver distance, a pond short and to one side of the green, deep rough on the far side, and a two-tier green. That single hole exercises every surface, hazard and shot type in scope.

---

## 6. Input package

```ts
interface SwingSample { dx: number; dy: number; tMs: number }

interface SwingInterpreter {
  interpret(samples: SwingSample[], calibration: DeviceCalibration, club: Club): ShotInput;
}
```

**Mouse swing (primary).** Pointer lock on the canvas, requesting raw unaccelerated movement where the browser supports it. The player pulls back to load the backswing, then pushes forward through the ball.

- **Power** from the forward stroke's peak speed relative to the device calibration, capped by backswing length — a short backswing cannot produce a full shot however fast the flick.
- **Path** from the angle of the forward stroke relative to the backswing line.
- **Face** from the lateral drift between backswing and forward stroke — pulling back left and pushing through right closes or opens the face accordingly.
- **Strike quality** from the smoothness of the forward stroke and the tempo ratio between backswing and downswing.

**Calibration.** A short "take three practice swings" step per device records that mouse's range. Stored locally in Phase 1.

**Accessible alternative.** A three-click meter (start, power, accuracy) producing the same `ShotInput`. Building it in Phase 1 proves the abstraction and gives a fallback for trackpads.

**Deferred.** Controller and physical trackball support are evaluated at the end of Phase 1 once the interpreter interface has settled; both are additional front-ends, not engine work.

The interpreter mappings are the main subject of feel-tuning. They will be exposed as live parameters, and raw samples are logged with every shot so a swing that "felt wrong" can be replayed through revised mappings.

---

## 7. Render package

- **Renderer:** per the Technical Assessment §2.1, starting with a spike on both backends.
- **Terrain:** mesh from the height grids; one stylized material that blends fairway, rough, sand and green from the surface grid with banded, saturated colour rather than photographic texture.
- **Ball playback:** interpolates the precomputed trajectory against a playback clock. The clock can be scaled, which is all slow motion and later replays require.
- **Cameras (Phase 1 set):** behind-golfer address view; ball-follow in flight; landing-zone camera that cuts in before the ball arrives; overhead putting view with a slope grid.
- **Aim aids:** aim line, club carry arc, wind indicator, green slope grid. Whether competitive modes show all of these is a later design call.
- **Debug:** trajectory ribbon, bounce markers, surface-type overlay, and a ghost of the previous shot for A/B comparison while tuning.

---

## 8. Determinism and validation harness

1. **Golden corpus.** Several hundred shots spanning all clubs, lies, slopes and wind, each with a stored hash of its full trajectory.
2. **CI matrix.** The corpus runs under Node and, through Playwright, in Chromium, Firefox and WebKit. All must produce identical hashes.
3. **Server parity.** `apps/validate-fn` exposes one endpoint: given course ID, shot context and `ShotInput`, it returns the trajectory hash. The web app's debug panel has a "verify with server" toggle that checks every shot played. Phase 1 passes only when this agrees on every shot, and when a full nine-hole round's worth of shots re-simulates comfortably inside the Edge Function CPU budget.
4. **Property tests.** Energy never increases on a bounce; a ball always comes to rest; no shot leaves the course bounds without an OB event; identical input always yields identical output across 10,000 random cases.
5. **Performance budget.** A full shot resolves in under 10 ms on a mid-range laptop.

---

## 9. Milestones

| # | Milestone | Demonstrates |
|---|---|---|
| M0 | Scaffold, CI, lint rules, renderer spike, `dmath` + `rng` with cross-browser tests | The determinism foundation and the renderer decision. |
| M1 | Headless flight model calibrated against real-world club data | "Real golf underneath," as numbers, before anything is drawn. |
| M2 | Ground model: bounce, roll, lies, hazards, putting, cup | Complete shot resolution, fully tested, still headless. |
| M3 | Test hole rendered; trajectory playback; cameras | First time it looks like golf. Shots fired from a debug panel. |
| M4 | Mouse swing, calibration, click-meter, club selection, hole scoring, HUD | First time it plays like golf. |
| M5 | Server re-simulation parity; golden corpus frozen | Validation story proven end to end. |
| M6 | Feel-tuning with the creative director | The exit gate. |

M1 and M2 deliberately precede any graphics. Physics that is correct in tests first is far faster to tune than physics debugged by watching a ball.

---

## 10. Exit criteria

Phase 1 is complete when all of these hold:

- A full hole can be played from tee to cup with the mouse swing, with correct strokes and penalties.
- Every club produces believable, distinct ball flights; draws, fades, hooks and slices follow from swing path and face in a way a player can learn.
- Putting break visibly matches the green's slope.
- The golden corpus is bit-identical across Node, Chromium, Firefox and WebKit, and the server agrees with the client on every shot.
- The engine package has no dependency on rendering, DOM or network code.
- **The creative director has played it and says the swing feels good.** This one is not negotiable and not measurable, which is why M6 has no fixed length.

---

## 11. Decisions needed before M0 starts

Only two block the start of work (full list in `../DECISIONS.md`):

- **D-11** — Approve the renderer approach (spike, then choose).
- **D-12** — Approve the monorepo layout and tooling (pnpm, Vite, Vitest, Playwright).

Everything else can be decided while Phase 1 is under way.
