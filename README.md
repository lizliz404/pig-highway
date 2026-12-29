# HIGHWAY PIG（掉猪高速路）

A zero-asset, pure-code 3D wet-asphalt survival runner built with **Vite + TypeScript + Three.js + WebGL2**.

Fall off the back of a roaring slatted livestock truck at **140 kg**, whip **180°** straight into oncoming highway traffic, and **burn weight every meter** to morph from a drifting chubby boar into a razor-sharp **52 kg** sprinter across **4 randomized weather presets**.

## Features
- **Zero-cut 180° Orbit Truck-Drop Intro**: Start behind the livestock truck's rear bumper → pothole bump → metallic tailgate snap with sparks → slow-mo tumble → splash/skid → **180° orbit whip** directly behind the pig facing straight into oncoming cars & semi-trailers.
- **Non-Linear Exponential Weight Physics (`src/sim/weightEngine.ts`)**: Pure DOM-free power-law engine governing steering inertia/roll, **3 jump clearance tiers** (`140 kg` cones → `< 105 kg` low barriers → `< 75 kg` athletic vault), shrinking hitbox envelope, belly-slide clearance, speed ramp, and trot cadence.
- **4 Randomized Highway Weather Presets (`src/world/weather.ts`)**:
  - `storm` — torrential wind-slanted rain, deep mirror puddles, lightning flashes
  - `twilight` — overcast amber sunset glow, wet reflective asphalt, sodium streetlights
  - `sunny` — blazing blue sky, cumulus clouds, dry shimmering tarmac & dust motes
  - `fog` — dense dawn mist where oncoming headlights loom out of the haze
- **Procedural Wet-Asphalt Planar Reflections & WebAudio SFX**: Half-res `WebGLRenderTarget` mirror reflections, fBM puddles, anisotropic headlight streaks, selective bloom, and 100% synthesized pig oinks, squeals, latch clangs, splashes & air-horn Doppler whooshes.

## Controls
| Action | Keyboard | Touch / Mouse |
| --- | --- | --- |
| Start / Drop Again | `Space` / `Enter` | Click / Tap button or canvas |
| Steer Lanes | `A` / `D` or `←` / `→` | Swipe Left / Right |
| Hop (3 weight tiers) | `Space` / `W` / `↑` | Swipe Up / Tap |
| Belly-Slide (under semis) | `S` / `↓` | Swipe Down |
| Cycle Weather Preset | `W` (Title/GameOver) or `WX` button | Tap `WX` corner button |
| Toggle 3P / 1P Snout Cam | `V` | Tap `CAM` corner button |
| Toggle SFX Mute | `M` | Tap `SFX` corner button |

## Development & Verification
```bash
npm install
npm run dev          # Local dev server (127.0.0.1:5173)
npm run typecheck    # Strict TypeScript check
npm test             # Pure physics engine unit tests (node --test)
npm run build        # Static production bundle in dist/
npm run preview      # Preview server on 127.0.0.1:4188
node scripts/capture.mjs  # Headless Chromium WebGL2 capture + public/og.png
```

Docs: [KERNEL.md](./KERNEL.md) · [DESIGN.md](./DESIGN.md) · [ONTOLOGY.md](./ONTOLOGY.md) · [AGENTS.md](./AGENTS.md)
