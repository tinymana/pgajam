# Changelog

## Unreleased

### Phase 1 · M0 — Foundation

- Workspace scaffold: pnpm monorepo with `packages/engine` and `apps/web`.
- `dmath`: deterministic sin, cos, tan, asin, acos, atan, atan2, exp, log, pow built only from operations that are bit-identical across JavaScript engines.
- `Rng`: seeded integer generator with independent named streams.
- `BitHasher` and the M0 determinism corpus, with a committed golden hash.
- Lint rules that keep the engine deterministic and dependency-free.
- Renderer spike: stylised heightfield using Three.js `WebGPURenderer` and a TSL material, with a WebGL 2 fallback switch.
- Playwright suite that runs the determinism corpus and a renderer start-up check in Chromium, Firefox and WebKit.
- CI workflow.
- Technical assessment and Phase 1 architecture approved; D-11 and D-12 recorded.
