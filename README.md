# Tee Jam

Browser-based 3D arcade golf from Tiny Mana Studios. Real golf underneath, outrageous arcade entertainment on top.

- Product vision: [`MASTER_PROMPT.md`](MASTER_PROMPT.md)
- Technical assessment: [`docs/TECHNICAL_ASSESSMENT.md`](docs/TECHNICAL_ASSESSMENT.md)
- Phase 1 design: [`docs/PHASE_1_ARCHITECTURE.md`](docs/PHASE_1_ARCHITECTURE.md)
- Decisions log: [`DECISIONS.md`](DECISIONS.md) · Changes: [`CHANGELOG.md`](CHANGELOG.md)

## Status

Playable in the browser: the built-in three-hole course (Mana Springs), plus **Mystery Course**, which generates a new validated nine-hole course in one of three biomes, and the **Course Vault** to replay them. Rounds are 3, 6 or 9 holes.

Not built yet: server-side shot verification, accounts, multiplayer.

How courses are generated: [`docs/PROCEDURAL_GENERATION.md`](docs/PROCEDURAL_GENERATION.md).

Engine reference and calibration results: [`docs/GOLF_ENGINE.md`](docs/GOLF_ENGINE.md).

## How to play

| Action | Control |
|---|---|
| Swing: mouse | Hold the left mouse button, pull the mouse back, then push it forward through the ball. How far you pull back sets the power. |
| Swing: click meter | Space three times: start, set power, set accuracy. |
| Shape the shot | Once power is set (backswing loaded, or second Space press), **hold arrow keys**: ← draw, → fade, ↑ roll, ↓ spin. Hold longer for more, and combine them (← + ↓ is a drawing shot that bites). |
| Spin in the air | While the ball is flying, **tap ↑** to make it roll out or **tap ↓** to make it spin back. Up to three taps each way; they take effect when the ball lands. |
| Aim | A D, or ← → before you start the swing (hold Shift for fine adjustment). C re-centres. |
| Change club | W S, or ↑ ↓ before you start the swing, or number keys 1–9 |
| Flyover of the hole | F (any key returns) |
| Top view | V |
| On Fire boost on/off | B |
| Fast-forward a shot | Space or click |
| Raw mouse input | R |
| Mute | M |
| G | Switch between the sprite golfer and the 3D model |
| H | Show or hide the controls list |

Two birdies in a row and you are Heating Up; three and you are On Fire, with five extra yards of carry and a flaming ball. Streaks carry over into your next round.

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
