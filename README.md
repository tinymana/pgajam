# Arcade Golf

Browser-based 3D arcade golf from Tiny Mana Studios. Real golf underneath, outrageous arcade entertainment on top.

- Product vision: [`MASTER_PROMPT.md`](MASTER_PROMPT.md)
- Technical assessment: [`docs/TECHNICAL_ASSESSMENT.md`](docs/TECHNICAL_ASSESSMENT.md)
- Phase 1 design: [`docs/PHASE_1_ARCHITECTURE.md`](docs/PHASE_1_ARCHITECTURE.md)
- Decisions log: [`DECISIONS.md`](DECISIONS.md) · Changes: [`CHANGELOG.md`](CHANGELOG.md)

## Status

Phase 1, milestone M1 (ball flight). The engine can take a swing and compute the ball's full flight to the point it meets the ground, calibrated against real club data. Bounce, roll and putting are next (M2); nothing is playable yet.

Engine reference and calibration results: [`docs/GOLF_ENGINE.md`](docs/GOLF_ENGINE.md).

## Layout

| Path | What it is |
|---|---|
| `packages/engine` | The golf engine. Pure TypeScript, zero dependencies, no DOM. |
| `apps/web` | Vite + React workbench that hosts the engine and the renderer. |
| `tools` | Development tools (calibration). |

## Running it

Requires Node 22+ and pnpm.

```sh
pnpm install
pnpm dev              # workbench at http://localhost:5173
pnpm check            # lint + typecheck + engine tests
pnpm test:browsers    # determinism + renderer checks in Chromium, Firefox, WebKit
pnpm calibrate        # refit aerodynamic coefficients against real club data
```

The workbench shows the engine's determinism hash for the current browser and which graphics backend is active. Append `?forceWebGL=1` to the URL to exercise the WebGL 2 fallback.

## Engine rules

Code under `packages/engine/src` must be bit-for-bit reproducible on every browser and on the server. ESLint enforces:

- no `Math.sin`, `cos`, `pow`, `exp` and similar, and no `**` — use `dmath`
- no `Math.random` — use the seeded `Rng`
- no clock, DOM, timers, storage or network
- no imports from outside the package

If a change alters any simulation output, the golden hash test fails. Regenerate it deliberately with `pnpm golden:update` and say why in the changelog.
