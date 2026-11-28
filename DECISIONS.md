# Decisions

Decisions requiring creative director approval. Nothing here is settled until marked **Approved**.
Background for each item is in `docs/TECHNICAL_ASSESSMENT.md` (TA) or `docs/PHASE_1_ARCHITECTURE.md` (P1).

## Pending

| ID | Decision | Recommendation | Needed by | Ref |
|---|---|---|---|---|
| D-01 | On Fire needs three straight birdies, but Quick Play is three holes. How does momentum work in short rounds? | Carry momentum across consecutive rounds in one session; reset on leaving the clubhouse. | Phase 3 | TA §6.1 |
| D-02 | Is the On Fire carry bonus automatic or optional? Is it active in tournaments? | Optional, shown on the HUD, player toggles per shot. Active everywhere so rules are uniform. | Phase 3 | TA §6.2 |
| D-03 | Which loops make up a three- or six-hole round on a nine-hole course? | Player chooses in casual play; tournaments specify. Records kept per loop combination. | Phase 2 | TA §6.3 |
| D-04 | Are player names globally unique? PIN length? | Unique names; 4-digit PIN to keep the arcade feel, backed by lockouts. | Phase 4 | TA §3.2, §6.4 |
| D-05 | Account recovery method. | Optional recovery email, plus commissioner reset inside private leagues. | Phase 4 | TA §3.2 |
| D-06 | Should full power be easy to reach (skill is in path and timing) or hard (hand speed matters)? | Decide by playing both in the Phase 1 prototype. | Phase 1, M6 | TA §3.3 |
| D-07 | Server-held wind-gust seed for official tournament rounds, to prevent pre-computed shots. | Adopt for tournaments only; casual and practice play stay fully offline-capable. | Phase 5 | TA §3.4 |
| D-08 | Do course records reset when physics is significantly retuned? | Keep old records, labelled by era; start a new record book per major engine version. | Phase 4 | TA §3.5 |
| D-09 | Number of biomes at Phase 2. | Two contrasting biomes (suggest links and desert); the remaining five in Phase 6. | Phase 2 | TA §5.2 |
| D-10 | How announcer lines are produced: voice actor, in-house recording, or synthesized voice. | No recommendation — cost and creative call. Needed before commentary system design. | Phase 3 | TA §3.8 |
| D-13 | Arcade exaggeration: should drives fly real-world distances or further? | Start at real distances, add a named multiplier during feel-tuning. | Phase 1, M6 | P1 §4.4 |
| D-14 | Which aim aids (aim line, carry arc, slope grid) are shown in competitive modes. | Defer until the prototype is playable. | Phase 3 | P1 §7 |
| D-15 | Shipped game title and public naming, independent of the working names used internally. | Needs an original title and a proper legal check before anything is public. | Before any public release | TA §3.9 |

## Approved

| ID | Decision | Approved | Notes |
|---|---|---|---|
| D-11 | Renderer: Three.js `WebGPURenderer` with WebGL 2 fallback, confirmed by a spike; classic `WebGLRenderer` if the spike fails. | 2026-11-27 | Spike code is in `apps/web/src/spike`. Automated start-up checks run in CI; **visual sign-off on real hardware in Chrome, Firefox and Safari is still outstanding** before this is final. |
| D-12 | Monorepo layout and tooling: pnpm workspaces, Vite, Vitest, Playwright. | 2026-11-27 | TypeScript is pinned to 6.x because the linter does not yet support 7. |
| — | Technical assessment and Phase 1 architecture (scope per `docs/TECHNICAL_ASSESSMENT.md` §8). | 2026-11-27 | |
