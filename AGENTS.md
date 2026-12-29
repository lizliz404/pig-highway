# Highway Pig — Agent Guide

Before editing `pig-highway`, read these local docs and shared studio standards:

## Local Repo Docs
- `KERNEL.md` — Game kernel, why it wins, explicit non-goals, and pure-code vs skin decoupling contract.
- `DESIGN.md` — Invariant craft grammar, 4 swappable weather packs, 180° orbit camera grammar, and linear-space shader rules.
- `ONTOLOGY.md` — Pure `weightEngine` physics table, state machine boundaries, Mermaid architecture diagram, and honest current-vs-target contract.
- `README.md` — Quick start, controls, and verification commands.

## Studio Shared Standards (`../_system/`)
- `../_system/KERNEL-MD-GUIDE.md` — Kernel thinking & plain-language discipline.
- `../_system/WHEELS-AND-GATES.md` — Pure simulation boundary, zero-bloat static hosting, and verification gates.
- `../_system/INPUT-AND-UX-STANDARD.md` — Responsive `KeyboardEvent.code` controls, touch fallbacks, immediate tactile feedback.
- `../_system/ADAPTIVE-VIEWPORT-STANDARD.md` — Full-bleed viewport, safe-area HUD, accessible touch targets.

## Required Verification Before Shipping
```bash
npm run typecheck
npm test
npm run build
timeout 90 node scripts/capture.mjs
```
Never treat `tsc` / `vite build` alone as visual verification. Always inspect the captured WebGL2 screenshots in `artifacts/` and `public/og.png` and verify `consoleErrors=0` and `pageErrors=0`.

## Guardrails
- Keep `src/sim/` 100% pure TypeScript (zero DOM, zero Three.js, zero `localStorage`).
- Always convert hex colors via `THREE.Color` before passing them to custom linear-space GLSL shaders (`road.ts`, `sky.ts`).
- Do not commit temporary `artifacts/` captures.
- Never hardcode busy port `4173`; preview uses port `4188` and CDP capture uses port `9238`.
