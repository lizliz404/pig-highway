# Multi-Hat Deep Audit — `pig-highway` (`2026-12-29`)

**Auditor Hats:** `e2e-human` · `wheel-hygiene-audit` · `storefront-pr-audit` · `mobile-refine`  
**Scope:** Read-only code & live WebGL2 audit against `/home/liz/dev/game/pig-highway` (zero edits to game source files).  
**Verification Run:**
- `npx tsc --noEmit` → **PASS** (0 errors)
- `npm test` (`src/sim/weightEngine.test.ts`) → **PASS** (5/5 tests, 305 ms)
- `npx vite build --outDir <scratch>/dry-dist` → **PASS** (370 ms, single chunk `646.00 kB` / `164.94 kB` gzip — triggers Vite `>500 kB` warning)
- Live headless Chromium CDP (`vite preview` on `127.0.0.1:4889`, Desktop `1366×820` + Mobile Portrait `390×844` `dpr=2` touch): **`consoleErrors=0`**, **`pageErrors=0`**, **`failedRequests=1` (`404 /favicon.ico`)**

---

## 1. 6-Element Scorecard (Target: `>= 9.0`, `P0 = 0`)

| # | Dimension | Score | Verdict | Key Evidence |
|---:|---|---:|---|---|
| 1 | **First-Frame Hook** | **7.6 / 10** | Strong on Desktop, broken on Mobile | Desktop `1366×820` diegetic green `HIGHWAY PIG` gantry + peeking pig + wet reflections pop immediately (`desktop-01-title-1366x820.png`). Mobile `390×844` slices off the pig, truck (`OIN`), and yellow sign (`FOR PIGS`), overlaps `.key-hint` with `WX: TWILIGHT` (`mobile-01-title-390x844.png`), and 404s `/favicon.ico`. |
| 2 | **180° Truck-Drop Intro Comedy & Choreography** | **6.4 / 10** | Funny pose, broken camera continuity | Clicking `DROP & RUN` causes an **instant 7.1 m camera teleport jump-cut** (`src/main.ts:563`), breaking the "zero cut" promise (`desktop-01` → `desktop-02`). `pigZ` also snaps `6.55 → 5.6` at `INTRO_BUMP_TIME` (`src/game.ts:294`), and the pig rockets `3.03 m` high clipping through the truck roof (`desktop-03`). |
| 3 | **Exponential Weight-Physics Feel (`140 kg → 52 kg`)** | **6.8 / 10** | Great steering/morph, broken jump tiers | Pure `src/sim/weightEngine.ts` power-law steering (`62 → 230`), speed ramp, and 3D morph + red headband feel genuinely distinct. **HOWEVER, the 3-tier jump promise (`HURDLE` at 105 kg / `VAULT` at 75 kg) is completely dead:** `cones` (`0.72 m`) is the *only* `jumpable: true` obstacle in `src/world/traffic.ts`, and `turnInLagSec`/`leanMaxRad`/`trotCadence` are unused by `src/view/pig.ts`. |
| 4 | **Wet-Asphalt & 4-Weather Realism** | **7.9 / 10** | Best-in-class zero-asset craft, minor leaks | Planar reflections, fBM puddles, linear-space `THREE.Color` discipline, and 4 genuinely distinct weather moods (`storm`, `twilight`, `sunny`, `fog`) punch far above weight. Held back by blank untextured green gantry panels dead-center in every frame, daytime headlight cones in `sunny` (`04-gameplay-sunny-slim.png`), dark cone gap artifacts in 1P cam (`desktop-05`), muddy purple pig lighting in `storm`, and a **P0/P1 GPU geometry+material leak** per spawned vehicle. |
| 5 | **HUD & Mobile Ergonomics** | **4.8 / 10** | **FAIL on Mobile Portrait** | On `390×844`: `#tier-badge` collides 166 px directly behind `.hud-strip` (`mobile-02`), `.key-hint` collides with `#corner-controls` (`mobile-01`), outer lanes & pig flank clip off-screen, all 3 corner buttons are `30 px` tall (`< 48 px` floor), tapping corner buttons triggers `game.jump()`, swipes lag until `touchend`, desktop keyboard text shows on phones, and `#corner-controls` is locked behind `#gameover` blur. |
| 6 | **Viral Clip-ability** | **7.4 / 10** | High premise, rough edges | `140 KG → 58 KG`, `PORK CHOPS NEXT EXIT →`, belly-slide under semis, and the green highway-sign Game Over modal are inherently clippable. Hurt by the intro jump-cut at `t = 0.1s`, broken 1P snout cam (`desktop-05` hides nostrils when sliding), stale callout stuck behind Game Over blur (`06-gameover.png`), and a `675 KB` `og.png` with relative `./og.png` metadata that fails social crawlers. |
| — | **Overall Score** | **6.82 / 10** | **NO-SHIP (7 P0 blockers)** | Do not ship until all P0 mobile collisions, intro camera cut, dead jump tiers, GPU leak, and storefront P0s are fixed. |

---

## 2. Prioritized Issue List (`P0` / `P1` / `P2`)

### P0 — Ship Blockers (Must Fix Before Launch)

1. **`P0` Mobile Portrait HUD Collision (`#tier-badge` crushed under `.hud-strip`) & Title Overlap (`.key-hint` vs `#corner-controls`)**
   - **Locations:** `index.html:120-128`, `index.html:202-239`, `index.html:54-64`, `index.html:103-111`
   - **Measured Evidence (`390×844`):**
     - `mobile-02-gameplay-390x844.png`: `#tier-badge` (`x: 18..213, y: 18..42`) sits directly behind `.hud-strip` (`x: 47..343, y: 16..76`) — **166 px horizontal overlap**, leaving `"138 "` poking out the left side.
     - `mobile-01-title-390x844.png`: `.key-hint` (`x: 0..390, y: 776..806`) overlaps `#corner-controls` (`x: 90..374, y: 798..828`) by **8 px**, colliding `"V CAM"` into `WX: TWILIGHT`.
   - **Concrete Fix:** Move `#tier-badge` into a centered secondary pill directly *below* `.hud-strip` (`top: calc(max(16px, env(safe-area-inset-top)) + 68px); left: 50%; transform: translateX(-50%)`) on viewports `< 780px` (or fold tier text into the HUD footer row). Raise `#title-overlay` `padding-bottom` to `max(84px, calc(env(safe-area-inset-bottom) + 74px))` so `.key-hint` clears `#corner-controls` by `>= 16 px`, and center/wrap `.key-hint` with `padding: 0 16px; text-align: center;`.

2. **`P0` Mobile Portrait Camera Frustum Slices Off Hero Truck, Pig & Outer Highway Lanes**
   - **Locations:** `src/main.ts:88`, `src/main.ts:535-597`, `src/main.ts:429-437`
   - **Evidence:** Fixed vertical FOV (`56°` title / `60°` gameplay) yields only **`28.2°–30.6°` horizontal FOV** at `390×844` (`aspect = 0.462`). In `mobile-01-title-390x844.png`, `"WATCH FOR PIGS"` clips to `"FOR PIGS"` and the truck/pig/plate clips to `"OIN"`. In `mobile-02-gameplay-390x844.png`, lanes 0 & 3 are outside the viewport and the 140 kg pig's left flank clips off the left edge while its bottom touches `WX: TWILIGHT`.
   - **Concrete Fix:** Compute aspect-aware vertical FOV from a guaranteed minimum horizontal FOV floor (`const minHFov = 66 * Math.PI / 180; const vFovFromH = 2 * Math.atan(Math.tan(minHFov / 2) / Math.max(0.42, aspect)); targetFov = Math.min(86, Math.max(baseFov, vFovFromH * 180 / Math.PI));`) and pull `camPosTarget.z` back `+1.4 m` (gameplay) / `-2.2 m` (title) when `aspect < 0.85`. Wire `ResizeObserver` on `#app` + `visualViewport` per `_system/ADAPTIVE-VIEWPORT-STANDARD.md §2`.

3. **`P0` 7.1 m Instant Camera Teleport Cut on Intro Start + `pigZ` Snap**
   - **Locations:** `src/main.ts:535-566`, `src/game.ts:152-167`, `src/game.ts:288-297`
   - **Evidence:** `title` camera is at `(1.05, 2.75, -4.6)`; frame 1 of `intro_drop` hard-copies `camera.position.copy(camPosTarget)` (`src/main.ts:563`) to `(-2.25, 2.13, 1.65)` — a **7.1 m instant jump-cut** (`desktop-01-title-1366x820.png` → `desktop-02-live-intro-drop.png`). Then at `t = INTRO_BUMP_TIME (0.34 s)`, `this.pigZ` snaps from `truckZ - 1.85 = 6.55` to `5.6` (`src/game.ts:294`), causing a second camera pop. At mid-arc, `pigY` reaches `3.03 m`, clipping above the slatted trailer roof (`desktop-03-live-intro-orbit.png`).
   - **Concrete Fix:** Capture `introCamStartPos` / `introCamStartLook` when `startIntroDrop()` triggers, and smoothly blend from `introCamStartPos` into the orbit rig over `0 → INTRO_DROP_END` (e.g., `smoothstep` blend factor `b = clamp(introTime / 0.55, 0, 1)`). Start the tumble arc from the exact deck exit `pigZ = 6.55` (no snap to `5.6`), and cap tumble apex at `pigY = 1.24 + Math.sin(p * Math.PI) * 0.95` (clearing the lowered tailgate cleanly without piercing the roof ribs).

4. **`P0` 3-Tier Jump Clearance Mechanic (`HURDLE` / `VAULT`) Is Non-Functional Dead Promise**
   - **Locations:** `src/sim/weightEngine.ts:14-15, 65-70`, `src/world/traffic.ts:346, 391, 495, 526`, `src/main.ts:471-488`, `src/game.ts:238-246`
   - **Evidence:** `KERNEL.md`, `ONTOLOGY.md`, `README.md`, and in-game milestone callouts announce `"105 KG · HURDLE UNLOCKED!"` and `"75 KG · VAULT UNLOCKED!"`. Yet in `src/world/traffic.ts`, **`cones` (`topY: 0.72 m`) is the ONLY obstacle with `jumpable: true`** — which Tier 1 (`140 kg`, `estimatedPeakY = 1.38 m`) already clears! Both `sedan` (`topY: 1.5 m`) and `van` (`topY: 2.5 m`) hardcode `jumpable: false`, so even a 52 kg Turbo Hog (`peakY = 2.79 m`) dies instantly if it attempts to vault a sedan.
   - **Concrete Fix:** Add a Tier-2 hurdle obstacle (`jersey_barrier` / `roadblock` with `topY: 1.35 m`, `jumpable: true` — impossible at 140 kg `1.38 m` apex with pig foot clearance, clean at `<= 105 kg` `1.82 m` apex) AND make `sedan` (`topY: 1.50 m`) `jumpable: true` (requiring Tier-3 `<= 75 kg` `2.40 m` athletic vault to clear safely over the cabin roof, awarding a `VAULT OVER +10` close-call!).

5. **`P0` Unbounded GPU Geometry & Material Memory Leak on Every Vehicle Spawn**
   - **Locations:** `src/world/traffic.ts:294-529`, `src/main.ts:187-190, 455-459`
   - **Evidence:** Every `createObstacle()` call allocates 10–55 fresh `BoxGeometry` / `CylinderGeometry` / `ConeGeometry` / `PlaneGeometry` objects plus a new `MeshPhysicalMaterial` (`paint` / `bodyMat`). Despawning only calls `scene.remove(o.mesh)` (`src/main.ts:456`) with **zero `.dispose()` and zero object pooling**. A single 3-minute run leaks ~3,000–5,000 WebGL buffers and ~200 materials until mobile browsers drop the WebGL context.
   - **Concrete Fix:** Hoist all shared vehicle `BufferGeometry` instances and finite paint `MeshPhysicalMaterial` arrays to module-level constants (next to `SHARED_MATERIALS`) and add a small per-kind obstacle pool (`acquireObstacle` / `releaseObstacle`) in `src/world/traffic.ts` so runtime gameplay does **zero** GPU buffer allocations and **zero** `.dispose()` stalls.

6. **`P0` Storefront Metadata Broken for Social Crawlers + Missing Favicon (`404 /favicon.ico`)**
   - **Locations:** `index.html:1-16`, `public/`
   - **Evidence:**
     - Live CDP logged **`HTTP_ERR: 404 http://127.0.0.1:4889/favicon.ico`** (`public/` has only `og.png`). Zero `<link rel="icon">`, zero `favicon.svg`, zero `apple-touch-icon.png`, zero `<meta name="theme-color">`.
     - `index.html:11,15`: `og:image` and `twitter:image` use relative path **`./og.png`** (P0 hard gate violation per `_system/storefront-kit/profile-storefront-pr-audit.md` — X, Discord, Telegram, and LinkedIn crawlers reject or fail to resolve relative OG image URLs).
     - Zero `<link rel="canonical">`, zero `og:url`, zero `og:image:width`/`height`/`alt`, zero `["VideoGame","WebApplication"]` JSON-LD with `offers.price: 0`.
   - **Concrete Fix:** Add `public/favicon.svg` (clean simplified pink snout / interstate badge mark with `prefers-color-scheme` support, legible at 16px), `public/favicon.ico`, `public/favicon-32.png`, `public/apple-touch-icon.png` (180×180 opaque). Switch `og:image`/`twitter:image`/`og:url`/`canonical` to absolute `https://brainrush.run/pig-highway/...` URLs (or final canonical domain), add `og:image:width="1200"`, `og:image:height="630"`, `og:image:alt`, `theme-color="#0b1018"`, and valid `["VideoGame","WebApplication"]` JSON-LD.

7. **`P0` Corner Button Touch Targets (`30 px < 48 px`) + Tapping Corner Buttons Triggers Accidental Jump**
   - **Locations:** `index.html:202-224`, `src/main.ts:404-427`
   - **Evidence:** Measured bounding boxes on Mobile `390×844`: `#btn-weather` (`114×30`), `#btn-cam` (`77×30`), `#btn-mute` (`77×30`) — all **18 px below** the `>= 48 CSS px` touch target floor (`ADAPTIVE-VIEWPORT-STANDARD.md §4.4`). Furthermore, `window.addEventListener('touchstart'/'touchend')` at `src/main.ts:408-427` does **not** ignore touches starting on `<button>` elements (`e.target.closest('button')`), so every tap on `WX`/`CAM`/`SFX` during play triggers `game.jump()` (`max(absX, absY) < 28`).
   - **Concrete Fix:** Add `min-height: 44px` on desktop (`>= 36px` floor) and `@media (pointer: coarse) { .icon-btn { min-height: 48px; min-width: 48px; padding: 12px 14px; } }`, and guard `touchstart` with `if ((e.target as HTMLElement | null)?.closest('button, #gameover, #title-overlay')) return;`.

---

### P1 — High-Impact Quality, UX, Performance & Visual Issues

1. **`P1` `public/og.png` Over Byte Budget (`675 KB > 300 KB`) & Blank Green Gantry Focal Artifact**
   - **Locations:** `public/og.png`, `scripts/capture.mjs:193-220`, `src/world/roadside.ts:119-123`
   - **Evidence:** `public/og.png` is `1200×630` PNG at **`690,655 bytes` (`674.5 KB`)** — **2.25× over** the `storefront-kit` `<= 300 KB` PNG cap. Visually, dead-center above the semi is a completely blank solid-green highway gantry panel (missing text), a fuzzy white sweat particle sits on the pig's butt like a smudge, and the rear-only pig silhouette hides the pig's funny face at 320 px feed-thumbnail width.
   - **Concrete Fix:** Texture the overhead gantry panels in `src/world/roadside.ts:119` (e.g. `I-95 NORTH · EXIT 52 KG` / `ALL LANES ONCOMING`), stage OG from a dramatic 3/4 angle showing the pig's face + oncoming semi (or title truck peeking pig + oncoming highway), and compress `public/og.png` with `pngquant`/Oxipng (`<= 280 KB`) + generate an `800×420` WebP hub card thumbnail.

2. **`P1` Touch Swipe Lag (`touchend`-Only), No Hold-to-Slide on Touch, & Desktop-Only Copy on Mobile**
   - **Locations:** `src/main.ts:404-427`, `index.html:369-374, 396`
   - **Evidence:** Swipes wait until `touchend` to fire (`src/main.ts:413`), adding 80–150 ms dead latency vs `INPUT-AND-UX-STANDARD.md §5` (`<= 1 frame` target). Touch has no hold-down slide, and `.key-hint` / `.go-sub` display `A/D LANES · SPACE/↑ HOP` and `SPACE / ENTER TO RESTART` on phones (`mobile-01`, `mobile-03`).
   - **Concrete Fix:** Trigger swipe immediately inside `touchmove` once `Math.hypot(dx, dy) >= 22` (marking `touchConsumed = true` so `touchend` doesn't double-fire as tap-jump). Detect `(pointer: coarse)` / last input device (`INPUT-AND-UX-STANDARD.md §3`) to swap hint strings to `SWIPE ←/→ LANES · ↑/TAP HOP · ↓ SLIDE` and `TAP DROP AGAIN · CAM FOR SNOUT VIEW`.

3. **`P1` Mobile GPU / FPS Traps (`preserveDrawingBuffer: true`, Dual-Pass Reflections + Bloom on `medium` Tier, Wasted Pass in `sunny`)**
   - **Locations:** `src/main.ts:72`, `src/world/quality.ts:41-52`, `src/world/road.ts:355-404`
   - **Evidence:**
     - `preserveDrawingBuffer: true` (`src/main.ts:72`) forces an extra full-screen framebuffer copy every frame on tiled mobile GPUs (Apple/Adreno/Mali) and is unnecessary for Chromium CDP screenshots.
     - `detectQualityProfile()` puts all phones (`390×844` confirmed `quality: "medium"`) into `enablePlanarReflection: true` + `enableBloom: true` + `1024×1024` shadow map — rendering the entire 3D scene twice + bloom every frame on mobile.
     - In `sunny` weather (`wetness: 0.05`), `road.renderReflection()` still executes the full second render pass every frame despite near-zero reflection visibility.
   - **Concrete Fix:** Remove `preserveDrawingBuffer: true`. In `road.renderReflection()`, early-out (`uHasReflection = 0.0; return;`) whenever `uWetness < 0.12`. On `medium` touch devices, disable `enableBloom` (or disable planar reflection if a 60-frame EMA FPS watchdog dips below 45 FPS) and cap `shadowMapSize` to `512`.

4. **`P1` 1P Snout Cam Polygon Beam Artifact & Hidden Nostrils + Daytime Headlight Cones in `sunny`**
   - **Locations:** `src/world/traffic.ts:106-111, 336, 469`, `src/view/pig.ts:273-282, 444-447`
   - **Evidence:** In `desktop-05-1p-snout-slide.png`, the semi's `ConeGeometry` headlight beams (`radius = 1.65`, `length = 8.8`) brighten left/right edges while leaving a sharp dark polygon triangle gap right over the semi windshield, AND when sliding (`slideBlend = 1`), `fpvRig.position.y -= 0.14` pushes the two nostrils off the bottom edge so only a smooth pink dome shows. In `04-gameplay-sunny-slim.png`, harsh triangular headlight cones render across bright noon dry tarmac.
   - **Concrete Fix:** Scale `SHARED_MATERIALS.beamMat.opacity` by weather (`0.0` in `sunny`, `0.045` in `twilight`, `0.07` in `storm`/`fog`) and fade or hide `beamMat` when `firstPerson` is active (or replace hard `ConeGeometry` with a Fresnel-faded soft shader cone). Keep `fpvNL`/`fpvNR` raised `y = -0.29` on the front plane of `fpvSnout` and clamp slide drop to `-0.06` so nostrils stay unmistakably comical in 1P slide!

5. **`P1` `#corner-controls` Trapped Behind `#gameover` Modal + Stale Callout Behind Blur + Ghost `#btn-start`**
   - **Locations:** `index.html:60-71, 202-209, 241-251`, `src/main.ts:242-254, 610-613`
   - **Evidence:**
     - `#corner-controls` has `z-index: 20` while `#gameover` has `z-index: 30`, making `WX`/`CAM`/`SFX` unclickable on Game Over (contradicting `DESIGN.md §2`).
     - In `06-gameover.png`, `"UNDER-SLIDE +10 -4.6KG"` remains frozen behind the Game Over modal because `calloutEl.classList.remove('show')` is not called on crash.
     - Measured in `DESKTOP_LIVE_PLAY` & `MOBILE_PLAY`: `#btn-start` keeps `pointer-events: auto` even when `#title-overlay.hidden` is applied (`index.html:60` vs `67`), intercepting clicks in the bottom-center during play.
   - **Concrete Fix:** Set `#corner-controls { z-index: 40; }`, add `#title-overlay.hidden .start-btn { pointer-events: none; }`, and reset `calloutTimer = 0; calloutEl.classList.remove('show');` inside `onCrash`.

6. **`P1` Missing Pause (`Esc` / `P`), Missing `visibilitychange` Auto-Pause, and Inter-Wave Wall Risk**
   - **Locations:** `src/main.ts:348-396`, `src/game.ts:446-492`
   - **Evidence:** No `Escape`/`KeyP` pause key (`INPUT-AND-UX-STANDARD.md §2.1`), and tab-switching / mobile app-switching leaves `simTime` / audio unpaused. In `spawnWave()`, `sedan` (`ownSpeed: 18–23.6 m/s`) travels ~8 m/s faster than `semi` (`13.5–15.9 m/s`), so consecutive waves (`spawnTimer ≈ 0.90 s`) can overtake and align across all 4 lanes near `z = 0`.
   - **Concrete Fix:** Add a lightweight `paused` state toggled by `Escape`/`KeyP` and `document.addEventListener('visibilitychange', ...)` (also suspending `AudioContext`). In `spawnWave()`, track predicted `z = 0` arrival timestamps per lane (`eta = Math.abs(z) / (currentSpeed + ownSpeed)`) and guarantee at least 1 lane has an open or slideable/jumpable ETA window (`>= 0.55 s`).

---

### P2 — Polish & Craft Upgrades

1. **`P2` Blank Highway Gantries & Flat Outer Embankment Void on Title Screen**
   - **Locations:** `src/world/roadside.ts:119-123`, `src/world/roadside.ts:56-59`
   - **Evidence:** Every highway gantry (`03-gameplay-storm-fat.png`, `04-gameplay-sunny-slim.png`, `public/og.png`) displays a blank green rectangle. On `desktop-01-title-1366x820.png`, the left and right outer horizons beyond the guardrail are empty flat dark planes with only one lone pine tree on the right.
   - **Fix:** Apply a cached `createHighwaySignTexture('I-95 NORTH', 'WATCH FOR LIVESTOCK ↑')` to gantry panels and populate 2–3 layered silhouette hills + pine clusters ahead along `+Z` (currently hills start at `z = -18` going `-Z`, leaving `+Z` title view barren!).

2. **`P2` Storm Pig Silhouette Readability (`03-gameplay-storm-fat.png`)**
   - **Locations:** `src/view/pig.ts:58-67`, `src/world/weather.ts:100-137`
   - **Evidence:** Cold blue `storm` lighting shifts the pig's pink skin into a dark muddy purple that loses figure-ground pop against wet grey asphalt.
   - **Fix:** Add subtle warm pink `emissive: 0x3a1220, emissiveIntensity: 0.22` (or warm rim boost on `HeroPig`) so the pink pig stays the unmistakable hero focal point in `storm` and `fog`.

3. **`P2` Every Oncoming Sedan Shares the Hero Truck's `"OINK 140"` Plate + Pure-Sim Leakage in `src/game.ts`**
   - **Locations:** `src/world/traffic.ts:330`, `src/game.ts:59-83, 276, 441`
   - **Evidence:** Every sedan uses `SHARED_MATERIALS.plateMat` (`OINK 140`), and `src/game.ts` directly calls `localStorage` and `Math.random()`, preventing pure Node state-machine tests.
   - **Fix:** Create 2–3 generic plate textures (`HWY 95`, `FAST 88`) for NPC sedans; inject optional `storage` + seeded RNG into `PigGameState` so `game.ts` becomes headless-testable alongside `weightEngine.ts`.

4. **`P2` Single 646 kB JS Chunk & Missing `public/_headers` + BrainRush Registration**
   - **Locations:** `vite.config.ts`, `wrangler.jsonc`, `/home/liz/dev/game/BrainRush/`
   - **Evidence:** Dry build emits `index-*.js` at `646.00 kB` (Vite `>500 kB` warning). `public/_headers` (CSP + immutable asset caching) is missing, and `pig-highway` has zero entries in `BrainRush`.
   - **Fix:** Split `three` into a dedicated `three` vendor chunk in `vite.config.ts`, add `public/_headers`, and prepare the BrainRush catalog entry (`cardLine`, 3–5 keywords, canonical `/pig-highway/`, `1200×630` + `800×420` WebP card).

---

## 3. Wheel Hygiene & Dead-Code Cuts (Max 5 Surgical Cuts)

| # | Cut Target (`file:line`) | Issue | Surgical Cut / Replacement |
|---:|---|---|---|
| 1 | `src/world/traffic.ts:294-529` & `src/main.ts:187, 456` | Per-spawn allocation of 10–55 `BufferGeometry` + `MeshPhysicalMaterial` instances with zero `.dispose()` / pooling (**GPU leak**). | Hoist vehicle geometries & paint materials to module scope and pool obstacles per `ObstacleKind` (0 runtime allocations). |
| 2 | `src/world/traffic.ts:89-90` | `createSlideBannerTexture()` called **twice** (`map` + `emissiveMap`), creating duplicate 512×96 GPU textures. | Cache `const slideTex = createSlideBannerTexture()` once and share across both slots. |
| 3 | `src/sim/weightEngine.ts:95, 96, 117` vs `src/view/pig.ts:331, 411` | `turnInLagSec`, `leanMaxRad`, and `trotCadence` are computed in `weightEngine` and tested, then **completely ignored** (`pig.ts` recomputes its own hardcoded cadence & bank-roll constants!). | Pass `profile.trotCadence` and `profile.leanMaxRad` into `pig.update()`, and delete unused `turnInLagSec` (or use it) + delete dead `road.getScrollDist()` (`src/world/road.ts:406`) and `audio.isMuted()` (`src/audio/sfx.ts:51`). |
| 4 | `src/main.ts:72, 499`, `src/world/roadside.ts:253`, `src/world/road.ts:355`, `src/world/sky.ts:27, 162` | `preserveDrawingBuffer: true` mobile GPU stall; per-frame `[...obstacles].filter().sort()` & `[...lampGroups].sort()` garbage; wasted planar reflection render in `sunny`; unused `pmrem.compileEquirectangularShader()` + synchronous `pmrem.fromScene()` stall on every `W` press. | Drop `preserveDrawingBuffer`, reuse preallocated light-sort scratch arrays, skip `renderReflection()` when `uWetness < 0.12`, remove `compileEquirectangularShader()`, and cache the 4 weather `PMREM` env textures once on first use. |
| 5 | `src/main.ts:429-437` + `src/world/quality.ts` | Ad-hoc `window.resize` + launch-only width check reinvents viewport handling and breaks mobile portrait framing/targets. | Adopt studio wheel `/home/liz/dev/game/_system/viewport-kit/adaptiveViewport.ts` (`ADAPTIVE-VIEWPORT-STANDARD.md §8`) + `ResizeObserver` on `#app`. |

---

## 4. Storefront, Intro & Mobile Ergonomics Gap Matrix

| Surface | Current State | Studio Standard / Target | Gap Severity |
|---|---|---|---|
| **Favicon & App Icons** | Missing (`404 /favicon.ico`) | `favicon.svg` (dark-aware) + `favicon.ico` + `32×32` PNG + `180×180` `apple-touch-icon.png` + `theme-color` | **P0** |
| **OG / Twitter Meta** | Relative `./og.png`, missing `canonical`, `og:url`, `og:image:width/height/alt` | Absolute HTTPS URLs, `1200×630`, alt text, `summary_large_image` | **P0** |
| **JSON-LD Schema** | None | `["VideoGame","WebApplication"]` with `offers.price: 0`, `genre`, `playMode`, `inLanguage` | **P0** |
| **`public/og.png`** | `1200×630`, **`674.5 KB`**, blank green gantry sign, rear-only pig | `<= 300 KB` PNG (+ `800×420` WebP), textured sign, clear pig face + oncoming traffic hook | **P1** |
| **BrainRush Hub Wiring** | Not registered (`NOT_REGISTERED_IN_BRAINRUSH`), no `public/_headers` | Catalog entry with `cardLine` (35–50 chars), 3–5 keywords, canonical `/pig-highway/`, CSP `_headers` | **P1** |
| **Intro 0–3 s Continuity** | 7.1 m hard camera cut on click + `pigZ` snap | Seamless lerp from title chase rig → drop → 180° orbit, 0 cuts | **P0** |
| **Mobile Touch Floor** | `WX/CAM/SFX` = `30 px` height; taps trigger `game.jump()` | `>= 48 CSS px` touch targets, `closest('button')` touch guard, `touchmove` instant swipe | **P0** |
| **Mobile Layering & FOV** | `#tier-badge` overlaps `.hud-strip` (166 px); `.key-hint` overlaps `WX` (8 px); `28°` hFOV clips truck & lanes | Zero overlap across `375×667`, `390×844`, `768×560`, `1440×900`; min `66°` hFOV floor | **P0** |

---

## 5. Captured & Inspected Screenshots (Full Evidence Paths)

### Fresh Audit Captures (Live `vite preview` on `:4889`, Desktop `1366×820` + Mobile Portrait `390×844`)
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/desktop-01-title-1366x820.png` — Desktop title frame (strong diegetic sign + wet reflections, sparse horizon flanks)
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/desktop-02-live-intro-drop.png` — **Proof of P0 7.1 m hard camera jump-cut** immediately after clicking `DROP & RUN`
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/desktop-03-live-intro-orbit.png` — Live tumble mid-air (funny pose + sparks, pig apex clipping high above trailer roof)
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/desktop-04-live-playing.png` — Live intro drop progression under SwiftShader
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/desktop-05-1p-snout-slide.png` — **Proof of P1 1P Snout Cam artifacts** (dark polygon headlight-cone gap across semi + nostrils dropped below viewport)
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/desktop-06-3p-slide-twilight.png` — 3P belly-slide at 58 kg in wet twilight (red headband + sleek morph look great)
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/mobile-01-title-390x844.png` — **Proof of P0 Mobile Title failures** (truck/pig/sign clipped + `.key-hint` overlapping `WX: TWILIGHT` + desktop-only text)
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/mobile-02-gameplay-390x844.png` — **Proof of P0 Mobile Gameplay failures** (`#tier-badge` crushed behind `.hud-strip` + outer lanes & pig clipped + `30 px` buttons)
- `/home/liz/.gemini/antigravity-cli/brain/cd93013b-6256-4550-aba9-9c4f10a5aeed/scratch/audit-shots/mobile-03-gameover-390x844.png` — Mobile Game Over (clean card, but keyboard-only footer copy + corner buttons trapped behind blur)

### Existing Repo Captures & Storefront Card Inspected
- `/home/liz/dev/game/pig-highway/public/og.png` — `1200×630`, `674.5 KB`, blank green gantry panel + sweat smudge + rear-only pig
- `/home/liz/dev/game/pig-highway/artifacts/01-title-truck.png`
- `/home/liz/dev/game/pig-highway/artifacts/02-intro-orbit-90.png`
- `/home/liz/dev/game/pig-highway/artifacts/03-gameplay-storm-fat.png`
- `/home/liz/dev/game/pig-highway/artifacts/04-gameplay-sunny-slim.png`
- `/home/liz/dev/game/pig-highway/artifacts/05-gameplay-fog-mid.png`
- `/home/liz/dev/game/pig-highway/artifacts/06-gameover.png`
