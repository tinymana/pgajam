# Technical Assessment

**Status:** Proposed — awaiting creative director approval. No production code has been written.
**Date:** 2026-11-27
**Responds to:** `MASTER_PROMPT.md` §20, steps 1–9. The Phase 1 design is in `PHASE_1_ARCHITECTURE.md`; open decisions are collected in `../DECISIONS.md`.

---

## 1. Summary

The vision is buildable in a browser with the proposed stack, with three adjustments and one structural rule that everything else depends on.

**The structural rule:** the golf engine is a pure TypeScript library with no rendering, DOM, clock or network dependencies, and a shot is resolved *in full, instantly* at the moment of the swing. The renderer then plays the finished trajectory back over time. This one decision delivers deterministic simulation, replays, server-side validation, asynchronous tournaments and cinematic cameras from the same mechanism, instead of five separate systems.

**The three adjustments:**

1. **Determinism needs its own math layer.** JavaScript's `+ − × ÷` and `Math.sqrt` are bit-identical across browsers; `Math.sin`, `cos`, `atan2`, `pow`, `exp` and friends are not guaranteed to be. The engine must never call them directly.
2. **Name + PIN cannot be the real credential.** A short PIN is far too weak to be a password on the open internet. It needs a custom server-side flow with lockouts sitting behind the arcade-style screen.
3. **Mouse hardware varies by almost an order of magnitude.** "Mouse speed determines power" needs a normalization design, or a 3200-DPI mouse out-drives a 400-DPI one.

There are also four places where the spec conflicts with itself or leaves a gap that affects architecture (§6). None are blockers; all need a ruling.

---

## 2. Stack evaluation

| Layer | Proposed | Verdict | Notes |
|---|---|---|---|
| 3D rendering | Three.js | **Keep** | Right level of abstraction; mature; no reason to consider Babylon/PlayCanvas for this art style. |
| Graphics API | WebGL 2 | **Adjust** | Use Three's `WebGPURenderer`, which runs WebGPU where available and falls back to WebGL 2. See 2.1. |
| Engine language | TypeScript | **Keep, with constraints** | Deterministic-math rules in §4. Rust→WASM considered and rejected for now (2.2). |
| UI | React | **Keep, scoped** | Menus, clubhouse, career screens, HUD overlay. React never owns per-frame state. See 2.3. |
| Backend | Supabase | **Keep** | Good fit: Postgres for careers/leagues, Realtime for live play, Edge Functions for validation. Auth needs a custom flow (2.4). |
| Hosting | Vercel | **Keep** | The client is a static bundle; any static host works. Nothing ties us to Vercel-specific features. |
| Audio | Web Audio API | **Keep** | Needs a user gesture before first sound, which the "insert coin / press start" screen provides naturally. |
| Build / test | *(unspecified)* | **Add** | Vite, pnpm workspaces, Vitest (engine tests), Playwright (cross-browser determinism runs). |

### 2.1 Renderer: WebGPURenderer with WebGL 2 fallback

Three.js now ships a second renderer, `WebGPURenderer`, that uses WebGPU by default and falls back to a WebGL 2 backend, so one code path serves both. Shaders for it are written in Three's node-based shading language (TSL) rather than raw GLSL.

Why it matters now rather than later: the stylized terrain, attribute-dot UI effects, flaming ball trails and broadcast overlays will all need custom materials. Materials written in GLSL for the classic `WebGLRenderer` would have to be rewritten to move later. Writing them in TSL from day one avoids that.

The caveat: sources disagree on maturity. a reply on the Three.js forum describes the renderer and its WebGL fallback as still experimental, while several 2026 industry write-ups call it production-ready. So the recommendation is conditional — **the first Phase 1 milestone includes a one-day spike** rendering the test terrain on both backends in Chrome, Firefox and Safari. If the fallback path misbehaves, we use the classic `WebGLRenderer` (exactly what the master prompt specified) and accept a possible material port later. The engine is unaffected either way.

The art direction (Dreamcast-era, saturated, non-photoreal) is well within what either renderer does comfortably on integrated graphics.

### 2.2 Why not Rust/WASM for the engine

WASM arithmetic is deterministic by specification, which is attractive. Against that: a second language and toolchain, slower iteration on the thing that most needs fast iteration (feel tuning), and a more awkward boundary with the TypeScript UI. Disciplined TypeScript gets the same guarantee at far lower cost. The engine's public interface is narrow enough (inputs in, trajectory out) that a WASM port stays possible if profiling ever demands it.

### 2.3 React's boundary

React renders menus and the HUD as DOM over the canvas. The 3D scene is plain Three.js, not react-three-fiber: the game loop, cameras and playback should not be subject to React's render scheduling, and keeping the scene imperative makes the engine → renderer boundary sharper. A small store (Zustand) carries low-frequency state — current club, lie, score, wind — from game to UI.

### 2.4 Supabase specifics

- **Validation runtime.** Edge Functions run TypeScript on Deno, so the *same engine package* runs on the server to re-simulate submitted shots. Hosted functions are capped at 2 seconds of CPU time per request and 256 MB of memory. A nine-hole round should re-simulate in a small fraction of that, but it is a budget to measure in Phase 1, not assume. If it is ever exceeded, validation can be split per hole.
- **Writes.** Clients never insert rounds or scores directly. They submit shot inputs to an Edge Function; the function re-simulates, then writes. Row-level security makes competitive tables read-only to clients.
- **Live multiplayer.** Golf is turn-based, so Supabase Realtime (broadcast + presence) is sufficient. No dedicated game server is needed.
- **Course storage.** Terrain goes in Supabase Storage as versioned binary blobs; Postgres holds metadata and hole definitions (§5.3).
- **Auth.** See §3.2.

---

## 3. Technical risks

Ordered by how much damage each does if discovered late.

### 3.1 Cross-browser determinism — *high impact, well understood*

Covered in §4. Mitigation is architectural and must be in place before the first line of physics.

### 3.2 Name + PIN authentication — *high impact*

A 4-digit PIN has 10,000 possibilities. Used directly as a password it falls to a script in minutes, and Supabase's built-in email/password auth is not designed for it.

Proposed design:

- Each browser gets a real Supabase session via anonymous sign-in on first load (invisible to the player).
- "Enter name + PIN" calls an Edge Function that checks the PIN against a slow salted hash, enforces per-name and per-IP attempt limits with escalating lockouts, and on success binds the session to that player profile.
- A device that has logged in before is remembered, so repeat logins on a home machine stay instant.
- Recovery needs *something* beyond the PIN. Options: an optional recovery email added from the career screen, or league-commissioner reset for players in a private league. Both can coexist.

Even with lockouts, a PIN protects a virtual golf career, not anything valuable; that is acceptable only if we never attach real money or sensitive data to accounts.

Open questions for the creative director: PIN length, name uniqueness rules, and recovery method (`DECISIONS.md` D-04, D-05).

### 3.3 Swing input fairness — *high impact on feel and competition*

Three separate problems:

- **Pointer acceleration.** Browsers can now deliver raw, unaccelerated mouse movement in pointer lock (`unadjustedMovement`). Support reached Firefox and Safari only recently, so we request it and fall back gracefully.
- **Hardware variance.** Raw counts still scale with mouse DPI. Power must be derived from something normalized: a per-device calibration swing, with power measured relative to the player's calibrated range.
- **What skill is being measured.** If calibration makes full power easy to reach, the skill moves to path and timing (closer to how the classic trackball games play). If power stays hard to max, raw hand speed matters. This is a feel decision, and the prototype should let us try both (`DECISIONS.md` D-06).

All of this lives in a swing interpreter *outside* the engine. The engine only ever sees a small quantized `ShotInput`, which is also what gets stored and validated. Mouse, trackball, controller and an accessible click-meter are four front-ends to the same struct.

### 3.4 Integrity of asynchronous competition — *medium impact, cannot be fully solved*

Server re-simulation proves a submitted shot is *physically legal*. It cannot prove a human made it. Because the engine is deterministic and runs on the client, a motivated cheater could search for an ideal input offline and submit it.

- For private friend leagues, the realistic answer is auditability: raw swing samples are stored with each shot, and suspicious rounds can be reviewed.
- A stronger option for official tournament rounds: the server holds back a small per-shot wind-gust seed and reveals it only after the input is committed. Outcomes stay fully deterministic and replayable, but cannot be pre-computed. Cost: one server round-trip per shot in competitive modes. This is a design choice, not a hidden manipulation — the gust would be shown to the player as normal wind variance — but it touches the "no manufactured outcomes" principle closely enough to need explicit approval (`DECISIONS.md` D-07).

### 3.5 Engine versioning vs. permanent records — *medium impact, easy now, painful later*

The master prompt requires courses to stay reproducible after the *generator* changes. The same problem exists for the *physics*: once we retune drag or green friction, an old shot input no longer produces the old result. Consequences:

- **Replays** store the resulting trajectory samples alongside the input, so a highlight from season one always plays back exactly, regardless of later tuning. This also satisfies §15's "reproduce the original shot" literally.
- **Tournaments** pin an engine version for their duration, so every participant plays under identical physics.
- **Course records** are tagged with the engine version they were set under. Whether a major physics retune resets records is a product decision (`DECISIONS.md` D-08).
- **Server validation** must be able to load the pinned engine version, so old versions are retained as immutable published builds until no open tournament references them.

### 3.6 Course data size — *medium impact*

A nine-hole course occupies on the order of a square kilometre. Stored naively at fine resolution that is tens of megabytes per course, and the Course Vault keeps every course forever. Plan: a moderate-resolution base heightfield (about 2 m), high-resolution patches only for greens and their surrounds (about 0.25 m), heights quantized to 16 bits, compressed. Target: roughly 1–2 MB per course. Physics samples the same data the renderer draws.

### 3.7 Procedural courses that are actually good — *high schedule risk*

Generating *valid* holes is tractable. Generating holes that feel *designed* is the hardest creative-technical problem in the project and is where Phase 2 is most likely to overrun. Mitigation in §5.

### 3.8 Content volume — *schedule risk, not technical*

Stylized golfers with a deep character creator, expressive animation, seven biomes, and a context-sensitive announcer are an art and audio production effort much larger than the code that drives them. In particular the announcer needs a decision on how lines are produced (voice actor, in-house recording, or synthesized voice), because it changes the commentary system's design (`DECISIONS.md` D-10).

### 3.9 Naming and likeness — *non-technical, flagging once*

The master prompt already rules out reproducing others' assets. Separately: section headings and the repository name borrow real product and league names. Those are fine as internal shorthand, but the shipped title, mode names and marketing copy should be original. I am not a lawyer; this deserves a proper check before anything is public.

---

## 4. Deterministic simulation requirements

These are rules for the engine package, enforced by lint and tests.

1. **Whole-shot resolution.** `simulateShot(state, input)` runs to completion synchronously and returns the full trajectory and final state. No dependency on frame rate, wall-clock time or `requestAnimationFrame`.
2. **Fixed timestep.** Integration uses a constant step and integer step counts. No accumulated variable `dt`.
3. **Restricted math.** Only `+ − × ÷`, `Math.sqrt`, `Math.abs`, `Math.floor/ceil/round/trunc`, `Math.min/max`, `Math.imul`, `Math.fround`. Trigonometry, exponentials and powers come from an in-house `dmath` module built from those primitives. A lint rule bans the rest of `Math` and the `**` operator inside the engine.
4. **Seeded randomness only.** An integer PRNG with explicit state. `Math.random` is banned. Every random draw names its stream (terrain, wind, etc.) so adding a draw in one system cannot shift another.
5. **Quantized inputs.** `ShotInput` fields are integers (e.g. power in thousandths, angles in hundredths of a degree). What the player sees on the HUD, what is simulated, what is stored and what the server validates are the same numbers.
6. **No environment reads.** No `Date`, no locale, no reliance on object key iteration order for anything numeric.
7. **Data, not code, for tuning.** Club tables, surface properties and aerodynamic coefficients are versioned data, hashed into the engine version.
8. **Golden tests.** A fixed corpus of shots with stored trajectory hashes runs in CI on Node, and in Chrome, Firefox and Safari via Playwright — three different JavaScript engines. Any mismatch fails the build. The same corpus runs in a deployed Edge Function before each release.
9. **Version stamp.** Every trajectory, round and record carries `engineVersion` and `courseVersion`.

Presentation is explicitly outside these rules. Cameras, particles, crowd, heartbeat audio and momentum visuals may use any math they like, because nothing they compute flows back into the engine. That boundary is also the structural guarantee behind "these effects must never secretly manipulate the outcome."

The one sanctioned gameplay modifier, the On Fire carry bonus, enters as an explicit field on the shot state that the HUD displays and the server validates like any other.

---

## 5. Architecture proposals

### 5.1 Golf physics (detail in `PHASE_1_ARCHITECTURE.md`)

Custom, purpose-built, no general physics library. A golf ball is one body interacting with one heightfield; a general rigid-body engine adds nondeterminism risk and tuning opacity for nothing.

- **Impact model:** club + swing input → launch speed, launch angle, azimuth, backspin, sidespin. Lie modifies it (rough reduces spin and adds dispersion to *speed*, bunker penalizes fat/thin contact) through visible, documented tables.
- **Flight:** point mass under gravity, aerodynamic drag, spin-induced lift (which is what makes hooks, slices and ballooning shots emerge naturally rather than being scripted), spin decay, and wind with a height profile.
- **Ground:** bounce with surface-dependent restitution and friction where spin matters (backspin checks, topspin releases); then rolling with slope and surface friction; capture rules for the cup; water, out-of-bounds and lost-ball detection from the surface map.
- **Putting:** the same roll model on the high-resolution green patch. Break is not a separate system; it is slope.
- **Calibration:** tuned against published launch-monitor carry and roll figures per club so that "real golf underneath" is checkable, then scaled by an explicit arcade factor if we want drives to go further than reality.

### 5.2 Procedural course generation (Phase 2)

A staged pipeline, each stage deterministic from `(seed, generatorVersion)` and each producing inspectable intermediate data:

1. **Biome parameters** — palette of terrain roughness, hazard types, vegetation density, wind character.
2. **Macro terrain** — large-scale landform from seeded noise.
3. **Routing** — nine hole corridors laid out as three loops that each start and finish near the clubhouse, without crossing.
4. **Hole design** — par chosen first; then tee, landing zones and green placed using the engine's own shot-distance model, with doglegs and risk/reward lines created deliberately. This is the "designed, not randomized" step: hazards are placed *relative to where good and bad shots land*, not scattered.
5. **Terrain shaping** — tees levelled, fairways smoothed, greens contoured, bunkers carved, water levels set.
6. **Surface rasterization** — fairway / rough / sand / green / water / OB map.
7. **Validation** — geometric checks (every item in the master prompt's list) plus **bot play-throughs**: scripted golfers of several skill levels play each hole using the real engine. A hole passes only if the bots can finish it within sane score bounds by a sensible route.
8. **Repair or reject** — targeted fixes (move a pin, soften a slope, shift a bunker) before discarding.
9. **Rating** — course difficulty derived from the reference bot's simulated scoring, per hole and per loop. This gives the handicap system a difficulty number grounded in play rather than in guesswork, and is what blocks easy-course farming.
10. **Serialization** — the full generated result is stored, not just the seed.

The Phase 1 test hole will be hand-authored in exactly the data format this pipeline will emit, so Phase 2 plugs in without touching the engine or renderer.

Schedule mitigation for §3.7: ship Phase 2 with **two** contrasting biomes done well, and treat the other five as Phase 6 content (`DECISIONS.md` D-09).

### 5.3 Persistent data (outline; full schema is a Phase 4 deliverable, course tables in Phase 2)

| Area | Tables | Notes |
|---|---|---|
| Identity | `players`, `player_credentials`, `player_devices`, `login_attempts` | Credentials never readable by clients. |
| Appearance | `golfers` | Cosmetic loadout as versioned JSON. |
| Courses | `courses`, `course_holes`, `course_blobs` | Seed, generator version, name, biome, ratings; terrain in Storage, addressed by content hash. Immutable once published. |
| Play | `rounds`, `round_holes`, `shots` | `shots` holds input, start/end state, engine version, trajectory reference. Written only by the validation function. |
| Stats | `career_stats`, `handicap_history`, `attribute_ratings` | Derived from `shots`; rebuildable from source at any time, so stat definitions can evolve. |
| Records | `course_records`, `player_records` | Tagged with engine version. |
| Dynasty | `leagues`, `league_members`, `seasons`, `tournaments`, `tournament_entries`, `head_to_head`, `trophies`, `hall_of_fame` | Tournament pins course version, engine version, conditions. |

Principle: **shots are the source of truth.** Every career statistic, attribute dot and handicap figure in §8–9 of the master prompt is computable from the shot log, so none of them needs to be right on the first attempt.

### 5.4 Handicap (sketch, Phase 4)

Each official round yields a differential: score versus the simulated rating of the holes actually played, scaled to a nine-hole basis, with shorter rounds weighted down because three holes is a noisy sample. Handicap is the average of the best several of a recent window, with a minimum round count before a player is ranked. The exact window, weights and minimums are tuning values to settle with real data.

---

## 6. Conflicts and gaps in the spec

1. **On Fire can never be used in Quick Play via birdies.** It triggers after three consecutive birdies, and Quick Play is three holes, so the state would arrive as the round ends. Either momentum carries across rounds within a session, thresholds scale with format, or On Fire is effectively a six- and nine-hole feature. (`DECISIONS.md` D-01)
2. **On Fire's carry bonus in asynchronous tournaments.** It is visible and honest, so it does not violate the no-hidden-effects rule. But it compounds a lead, and "five more yards of potential carry" is sometimes a *disadvantage* on approach shots unless the player can decline it. Recommend making it a visible, optional boost. (`DECISIONS.md` D-02)
3. **Which loops make up a shorter round.** A nine-hole course has three loops. Does Quick Play let the player pick a loop, or assign one? Records "per round length" probably need to be per loop combination. (`DECISIONS.md` D-03)
4. **Name uniqueness.** "Enter name and PIN" implies either globally unique names or name+PIN as a joint key. The latter means two players called MIKE with different PINs coexist silently, and a typo creates or fails ambiguously. Recommend unique names. (`DECISIONS.md` D-04)

---

## 7. Roadmap assessment

The six-phase order in the master prompt is right, and "do not proceed until the core golf mechanics feel satisfying" is the correct gate. Three amendments:

- **Pull a thin slice of backend into Phase 1.** Not careers — just a deployed Edge Function that re-simulates a shot and matches the client. This proves the determinism and validation story end to end while it is cheap to fix.
- **Pull minimal identity into Phase 2.** The Course Vault needs somewhere to store courses and someone to own them. A bare anonymous session is enough; the name + PIN experience stays in Phase 4.
- **Split Phase 3.** Announcer, momentum, clutch moments and replays are code-led and can proceed on placeholder art. Golfer models, animation and character customization are art-led and should start in parallel as early as an art direction is approved, because they have the longest lead time.

No dates are attached: the pace depends on team size and how long feel-tuning takes, and Phase 1's exit gate is deliberately subjective.

---

## 8. What approval covers

Approving this assessment means approving:

1. The engine/renderer/UI separation and whole-shot resolution model.
2. The deterministic-math rules in §4.
3. The stack as adjusted in §2, including the renderer spike and its fallback.
4. The Phase 1 scope and milestones in `PHASE_1_ARCHITECTURE.md`.

It does **not** lock any item listed in `DECISIONS.md`; those are called out precisely so they can be decided separately, most of them later.
