# Comprehensive Multi-Profile Audit, Correction & 100X Optimization Report — `pig-highway`

**Date:** 2026-12-29  
**Commit Audited:** `213e737` (`main`, post-Witness VFX pass)  
**Reviewer:** Gemini Neon Multi-Profile Reviewer wearing all 6 Paseo engineering & QA profiles simultaneously (`e2e-human` · `wheel-hygiene-audit` · `sec-boundary-audit` · `it-handover-audit` · `storefront-pr-audit` · `mobile-refine`)  
**Scope:** Strictly read-only audit against live `vite preview` (`127.0.0.1:4891`, `dist/`), source code (`src/`, `index.html`, `scripts/`, `public/`), ALL-CAPS docs, *The Witness* ground-truth frames (`docs/refs/the-witness/witness-vfx-01..06.jpg`), `wrongwaychicken.ohscene.com` teardown (`../_system/refs/wrongwaychicken/`), and `BrainRush` hub parity. Zero game source files modified.

---

## 1. Executive Verdict & 6-Element Scorecard

### Overall Verdict: **NO-SHIP ON `COMIC` & MOBILE LANDSCAPE — CONDITIONAL SHIP-READY SOON FOR `REAL` DESKTOP**

`pig-highway` has made a genuine leap from v1's sphere-snowman prototype: real sculpted CC0 GLB vehicles + 31-bone animated pig, Poly Haven PBR asphalt with GLSL3 `textureLod()` 6-tap planar reflections + dry tire wakes, continuous free-roam weight-drift physics, a fixed seamless intro camera blend, and **0 console errors / 0 page errors / 0 failed HTTP requests** across all 37 loaded resources.

However, wearing all 6 profiles with zero sycophancy exposes **6 P0 blockers** and **13 P1 defects**:
- **`REAL` mode (`7.4 / 10`)** is visually credible in `twilight`/`fog`, but falls noticeably short of `wrongwaychicken.ohscene.com` on wet-road kinetics (zero oncoming vehicle tire-spray mist, static 1px gray scratch rainlines, flat near-black mountain cutouts with **nighttime town lights glowing in broad sunny noon**), suffers a **`677 ms` main-thread freeze** on the first traffic wave spawn, and lacks `blur` key-reset, `touchcancel` cleanup, and inter-wave anti-wall guarantees.
- **`COMIC` mode (`5.8 / 10`)** is **visually broken on both Desktop and Mobile** when compared honestly against `docs/refs/the-witness/witness-vfx-01..06.jpg`:
  1. On **all mobile/touch devices (`quality.tier === 'medium'`)**, `ImpactShiftShader` is **completely dead** (`composer === null` because `enableBloom: false`) — 83% of viral mobile traffic gets **zero** 2D pink impact frames, zero Misregister, and zero film grain (`19-comic-mobile390-impact.png`).
  2. On Desktop, `jaggedSlash()` still renders a **massive 10-petal white daisy flower** across 80% of the screen, while the luminance bins turn dark twilight sky/asphalt into **muddy dark plum + slime green** instead of `witness-vfx-05`'s blinding hot-magenta field (`comic-desktop-05-witness-impact.png`).
  3. **Black-ringed white/pink ping-pong circles** (`createComicDotTexture`) pour out of the pig's rear (`comic-desktop-03-sunny-58kg-bursts.png`, `comic-mobile-02-gameplay.png`).
  4. Non-manifold GLB outline welding creates **jagged black spiderweb cracks** across vehicle hoods/windshields (`comic-desktop-02-storm-140kg.png`).
  5. Game Over fires `CRASH` `#impact-stamp` on the exact frame `#gameover` opens, leaving giant letters and the white daisy flower frozen half-occluded behind the Game Over card (`comic-desktop-04-gameover.png`, `20-comic-mobile390-gameover.png`).
- **Mobile Landscape (`844×390`)** has a hard **P0 layout failure**: Game Over `.sign-sheet` (`414 px` tall) clips vertically off-screen AND `#corner-controls` (`z-index: 40`) sits directly on top of the `TITLE` button (`21-mobile-landscape-gameover.png`), while `.art-btn` shrinks to `40×40 px` (`< 48 px` touch floor).

### Honest 6-Element Scorecard (Target `>= 9.0`, `P0 = 0`)

| # | Dimension | `REAL` Mode | `COMIC` Mode | Delta / Brutal Evidence |
|---:|---|---:|---:|---|
| 1 | **First-Frame Hook** | **7.8 / 10** | **6.4 / 10** | `REAL` twilight wet road + `HIGHWAY PIG` gantry + `OINK 140` pickup read fast on desktop (`real-desktop-01-title.png`), but the pig is mostly hidden behind wooden slats on mobile (`real-mobile-01-title.png`) and mountains are flat black cardboard. `COMIC` title turns the truck/pig teal (`comic-desktop-01-title.png`) under Mario-style puffy round clouds. |
| 2 | **180° Truck-Drop Intro Choreography** | **8.1 / 10** | **6.6 / 10** | Smooth `introCamStartPos` lerp (`src/main.ts:869`) fixed v1's 7.1 m jump-cut (`02-real-desktop-intro.png`). Still hitched by `677 ms` first-wave GLB/outline build when `seedRevealTraffic()` fires (`src/main.ts:365`), and `COMIC` splash pops ping-pong circles. |
| 3 | **Exponential Weight Physics (`140→52 kg`)** | **8.0 / 10** | **7.8 / 10** | Pure `src/sim/weightEngine.ts` continuous drift (`lateralAccel: 16.5→46.0`, `lateralGrip: 2.4→8.8`), 3 jump tiers (`cones`/`barrier`/`sedan`), and semi wheel-vs-tunnel zones work cleanly. Hurt by no jump input buffer/coyote time, `blur` stuck-key bug, `touchend`-only jump flick lag, and inter-wave speed-overtake wall risk. |
| 4 | **Visual Craft & Weather Authenticity** | **7.3 / 10** | **4.6 / 10** | `REAL`: strong PBR wet road + fog (`06-real-desktop-fog.png`), weak flat-black mountains, glowing daytime town lights in `sunny` (`05-real-desktop-sunny-slide.png`), 1px scratch rain, zero vehicle tire mist. `COMIC`: dead mobile impact shader, daisy-flower flash, plum+slime-green impact palette, ping-pong balls, black hood z-fighting cracks, 3 copy-paste yellow Z-bolts. |
| 5 | **HUD, Pause & Mobile Ergonomics** | **6.6 / 10** | **5.4 / 10** | Mobile Portrait `390×844` Active Run is genuinely clean (`93%+` unobstructed, `>= 48 px` targets on Title). Broken by: **P0** `844×390` landscape overlap/clipping (`21-mobile-landscape-gameover.png`), duplicate `#corner-controls` + stale `#callout` visible behind Pause (`16-mobile390-pause.png`, `22-mobile375-pause.png`), `#impact-stamp` behind Game Over, and missing `touchcancel`. |
| 6 | **Viral Clip-ability & Storefront** | **7.1 / 10** | **5.1 / 10** | Zero-error load, `180 KB` OG, `27.7 KB` WebP card, 1-tap X share intent. Hurt by: `og.png` 8-bit sky banding + faceless rear pig + zero COMIC tease despite `REAL ⇄ COMIC` copy; `BrainRush` hash drift on `/play/pig-highway/og.png`; 86-char `cardLine`; no client-side shareable PNG card; `COMIC` 4-layer text spam over the semi (`comic-mobile-02-gameplay.png`). |
| — | **Weighted Overall** | **7.48 / 10** | **5.98 / 10** | **P0: 6 · P1: 13 · P2: 9** — Fix all 6 P0s before shipping or promoting `COMIC` mode. |

---

## 2. 纠偏 (Corrections — What Is Still Broken, Fake, or Half-Baked)

### 2.1 Ruthless Visual Ground-Truth Diff

#### A. `REAL` Mode vs `wrongwaychicken.ohscene.com` (`../_system/refs/wrongwaychicken/`)
| Optical / Feel Layer | `wrongwaychicken.ohscene.com` (Live Teardown) | `pig-highway` `REAL` Mode (Current `213e737`) | Gap Diagnosis |
|---|---|---|---|
| **Vehicle Tire Spray & Hydro-Mist** | `src/gfx/spray.js` (`makeSpray`, 1,500 instanced mist quads + 2,860 flung axle droplets illuminated by oncoming headlight cones `beamAt()`). | **ZERO vehicle spray.** Oncoming semis and sedans glide silently across mirror puddles with only a flat road-shader dry wake (`road.ts:323`). | Biggest realism gap: wet highway vehicles look dry and pasted-on without axle mist wakes. |
| **Rain & Atmospheric Depth** | Soft refracted lens droplets (`eye-water.js`) + fog-blended highway embankments/industrial props. | Uniform 1px gray `LineSegments` (`particles.ts:154-169`) looking like static film scratches + **razor-sharp pitch-black flat mountain cutouts** (`roadside.ts:294-320`) + **nighttime town light boxes still glowing in blazing `sunny` noon** (`roadside.ts:323-333`, see `05-real-desktop-sunny-slide.png`). | Immediately breaks photoreal suspension of disbelief in `sunny` and `twilight`. |
| **Pig Framing & Visibility** | 1P beak/feathers + clear horizon silhouette. | On Title (`real-mobile-01-title.png`), the pig is buried behind 3 solid wooden slats (`y = 1.24, 1.58, 1.92`). In `sunny` 58 kg slide (`05-real-desktop-sunny-slide.png`), the pig stretches into a pale pink cropped sausage with legs off-screen. | First-frame comedic gag ("140 kg chubby pig peeking out") is invisible on phones. |
| **Frame Pacing & Resilience** | Pre-compiled shaders (`r.compile`), 90-frame DRS pixel budget (`1.7M` / `800K`), `webglcontextlost` recovery, `blur` clears held keys (`main.js:11`). | **`677 ms` first-spawn freeze** when `acquireObstacle()` runs `getSmoothOutlineGeometry()` mid-game; zero DRS; zero `webglcontextlost`; **`blur` leaves `keysHeld` stuck `true`**. | Real players feel a nasty hitch on Wave 1 and can get stuck steering into the guardrail after alt-tab. |

#### B. `COMIC` Mode vs Actual *The Witness* Frames (`docs/refs/the-witness/witness-vfx-01..06.jpg`)
| Reference Ground Truth (`witness-vfx-01..06.jpg`) | Current `pig-highway` `COMIC` Mode (`213e737`) | Why It Reads as Fake / Half-Baked |
|---|---|---|
| **`witness-vfx-05` (2D Pink Flash):** Entire background flips to **blinding stippled hot-magenta (`#f51e8a`)** with dark crimson/emerald **character silhouettes ONLY** + one tight, asymmetrical 4-spike white diagonal tear behind distressed coral `BANG`. | `comic-desktop-05-witness-impact.png` turns 80% of the screen into **dark muddy plum + slime green** with a **giant symmetrical 10-petal white daisy flower** spanning the top 75% of the frame; on mobile (`19-comic-mobile390-impact.png`) **the shader doesn't run at all**! | `impactPass.ts:103-111` buckets `lum < 0.12` (sky) to `deepPlum` and `0.12..0.24` (wet road) to `acidGreen`, inverting *The Witness*'s bright-pink-field / dark-silhouette contrast. `jaggedSlash()` (`impactPass.ts:39-51`) uses `fract(ang * 1.59155)` which draws a 10-petal radial daisy. |
| **`witness-vfx-01..03` (World-Space 3D×2D VFX):** Gritty atmospheric 3D scene + thin emerald/black tangled vector scribble lines + sparse bokeh neon triangles + realistic 3D dust/smoke + single raw `BOOM`/`CRASH` at impact point. | `comic-desktop-03-sunny-58kg-bursts.png` & `comic-mobile-02-gameplay.png` spawn **thick black-outlined pink/white ping-pong balls** (`createComicDotTexture` in `particles.ts:55-69`) and stack **4 overlapping text layers** (`UNDER IT +10 -4.6KG` + `-4.6 KG` + `CRASH` + `SKRRR`) obliterating the semi's `↓ SLIDE ↓` cue. | Outlined circles read as soap bubbles / comic farts behind the pig, and stacking DOM callout + 3 simultaneous world sprites destroys gameplay readability. |
| **`witness-vfx-04` & `06` (Painterly 3D Surfaces + Sharp Flat Cuts):** Atmospheric Hong Kong twilight/rain mood, painterly gouache brushwork, clean silhouettes with zero mesh artifacts. | `comic-desktop-01-title.png` & `comic-desktop-02-storm-140kg.png` show **Super Mario rounded bubble clouds**, **3 identical copy-pasted yellow clipart Z-bolts**, a **cyan-washed pickup bed**, and **black spiderweb z-fighting cracks across car hoods/windshields**. | `getSmoothOutlineGeometry` (`toonShader.ts:392-431`) welds vertices across non-manifold thin GLB car hood/glass edges so the inverted BackSide hull penetrates through front faces. |

---

### 2.2 P0 Blockers (Must Fix Before Shipping)

1. **`P0-1` Mobile COMIC Mode Completely Drops `ImpactShiftShader` (Zero 2D Pink Flash / Misregister / Film Grain on Phones)**
   - **Location:** `src/main.ts:190-204`, `src/world/quality.ts:47`
   - **Evidence:** On mobile/touch (`390×844`, `quality.tier === 'medium'`), `quality.enableBloom` is `false`. Because `EffectComposer` and `ImpactShiftShader` are ONLY instantiated inside `if (quality.enableBloom)`, **`impactPass` stays `null` on every phone** (`19-comic-mobile390-impact.png` shows raw 3D twilight with naked dark-green DOM `BOOM` text and zero pink 2D flash).
   - **Concrete Fix:** Decouple `ImpactShiftShader` from `UnrealBloomPass`. Either (a) always attach a lightweight 1-pass `EffectComposer` (`RenderPass` + `ImpactShiftShader` + `OutputPass`, skipping `UnrealBloomPass` when `!quality.enableBloom`) when `activeStyle === 'comic'` (bypassing `composer` entirely in calm `REAL` mode on mobile for zero fill-rate cost), OR (b) drive a lightweight full-screen CSS `mix-blend-mode` + SVG grain/slash fallback ONLY on `tier === 'low'`.

2. **`P0-2` Desktop COMIC 2D Impact Flash Renders a Giant 10-Petal White Daisy + Inverted Plum/Slime-Green Palette**
   - **Location:** `src/world/impactPass.ts:39-51, 97-118`
   - **Evidence:** `comic-desktop-05-witness-impact.png` shows a symmetrical 10-petal white flower covering the upper viewport and dark plum sky + slime-green asphalt instead of `witness-vfx-05-bang-2d-pink-flash.jpg`'s blinding stippled hot-magenta field with dark graphic silhouettes.
   - **Concrete Fix:**
     - Invert the luminance mapping for *The Witness* graphic flash: map mid/sky/road background (`0.08..0.72` or depth/edge-free flats) to **vibrant grainy hot-magenta (`vec3(0.96, 0.16, 0.58)`)**, map high-gradient silhouette edges (`edge > 0.035`) and very dark/foreground silhouettes (`lum < 0.09`) to **crimson / deep plum / acid-green**, and reserve pure white strictly for bright speculars + a **compact asymmetric 4-spike diagonal shard** (width `~0.38`, height `~0.16`, zero `fract(ang * 1.59155)` daisy petals).
     - Match `#impact-stamp` (`index.html:479-504`) to `witness-vfx-05`'s distressed coral-orange/stark-white stencil (`#ff7369` or `#fffef8` over dark plum stroke) instead of muddy dark green `#16301f`.

3. **`P0-3` `#impact-stamp` ("CRASH") & Impact Flash Freeze Half-Occluded Behind Game Over Modal**
   - **Location:** `src/main.ts:449-459`, `src/main.ts:483-496`
   - **Evidence:** `onCrash` calls `triggerImpact(1.0, 0.16, 'CRASH')` and **immediately on the same frame** calls `updateGameOverUI()`, which opens `#gameover` (`z-index: 30`) directly over `#impact-stamp` (`z-index: 22`) and the active 2D impact pass. Visible in both `comic-desktop-04-gameover.png` and `20-comic-mobile390-gameover.png`.
   - **Concrete Fix:** Delay `gameoverEl.classList.add('visible')` by **`220 ms`** (or clear `triggerImpact(0)` + `impactStampEl.classList.remove('show')` the instant the Game Over sheet appears, and inside `stageGameOver()`). Let the player see the clean 160 ms full-screen `CRASH` impact frame *first*, then snap cleanly to the Game Over highway sign card with zero lingering stamp behind it.

4. **`P0-4` Mobile Landscape (`844×390`) Game Over Sheet Clips Off-Screen & `#corner-controls` Buries `TITLE` Button + `< 48 px` Targets**
   - **Location:** `index.html:356-399`, `index.html:402-468`
   - **Evidence:** Measured live on `844×390` (`task-190` + `21-mobile-landscape-gameover.png`):
     - `.sign-sheet` height = **`414 px > 390 px`** (`sheetFits: false`), clipping both top and bottom borders off-screen.
     - `#corner-controls` (`z-index: 40`) overlaps `#btn-go-title` by **`40×20 px`** (`btn-art-real`), **`40×20 px`** (`btn-art-comic`), and **`53×24 px`** (`btn-weather`), making `TITLE` unclickable.
     - `btn-art-real` & `btn-art-comic` shrink to **`40×40 px`** (`< 48 px` coarse-pointer floor) because `@media (max-width: 779px)` misses `844 px` landscape width.
   - **Concrete Fix:** Add `@media (max-height: 500px)` compact landscape layout: render `.sign-sheet` as a horizontal 2-column compact card (`max-height: calc(100dvh - 20px)`, tighter padding `12px 16px`, 4-column stat strip, `width: min(92vw, 620px)`), hide `#corner-controls` whenever `body.state-gameover` or `body.state-paused` is active on short viewports (`max-height: 520px`) or move toggles inline, and add `(max-height: 500px) and (hover: none)` to the `48×48 px` `.art-btn` rule.

5. **`P0-5` `677 ms` Mid-Gameplay Main-Thread Freeze on First Traffic Wave Spawn + Black Spiderweb Hood Outlines on GLB Vehicles**
   - **Location:** `src/world/traffic.ts:569`, `src/world/toonShader.ts:392-431`, `src/world/style.ts:171-220`
   - **Evidence:** Measured `FIRST_SPAWN_HITCH_MS: 677` ms (`task-190`) when Wave 1 spawns `semi`, `sedan`, `van`, `barrier` because `buildObstacleFresh()` synchronously runs `clone(true)` + `getSmoothOutlineGeometry()` (two `O(V)` string-keyed `Map<string,...>` passes over ~30,000+ triangles) + shader compilation mid-run! Simultaneously, `getSmoothOutlineGeometry()` welds thin non-manifold GLB windshield/hood seams so the BackSide hull pokes through front faces (`comic-desktop-02-storm-140kg.png`, `comic-desktop-03-sunny-58kg-bursts.png`).
   - **Concrete Fix:**
     1. **Pre-warm** 1–2 pooled instances per `ObstacleKind` (`sedan`, `van`, `semi`, `barrier`, `cones`) inside `boot()` (with `renderer.compile(scene, camera)`), eliminating runtime Wave-1 stalls completely.
     2. In `registerStyleSubtree()` (`src/world/style.ts:206`), **skip BackSide hull outlines on `glass`, `mirror`, `grille`, `lamp`, and `interior` sub-meshes** (outline only closed chassis/body/wheel volumes, or apply a slight `polygonOffset` / `depthBias` on `OUTLINE_VERT` `gl_Position.z += 0.0008 * gl_Position.w`) and replace string-keyed `Map` keys with quantized numeric keys (`Math.imul` / `BigInt` or typed spatial hash).

6. **`P0-6` Duplicate `572 KB` `basis_transcoder` Shipped in `dist/` + BrainRush `/play/pig-highway/og.png` Hash Drift**
   - **Location:** `src/assets/loaders.ts:53`, `public/basis/`, `BrainRush/public/play/pig-highway/og.png`
   - **Evidence:**
     - Three.js `0.185.1` `KTX2Loader` automatically bundles `dist/assets/basis_transcoder-o4Hde_L7.js` (`57 KB`) + `dist/assets/basis_transcoder-VXdx5NbI.wasm` (`515 KB`) via `import.meta.url`. Because `loaders.ts:53` calls `.setTranscoderPath('./basis/')`, the browser fetches `/basis/basis_transcoder.*` (which lacks `Cache-Control: immutable` in `public/_headers`), leaving **`572 KB` of unreferenced duplicate assets** in `dist/assets/`.
     - `BrainRush/public/play/pig-highway/og.png` (`sha256: 833b5058...`, `171.4 KB`) is **out of sync** with `pig-highway/public/og.png` & `BrainRush/public/og/pig-highway.png` (`sha256: c5f2c734...`, `180.4 KB`), while `pig-highway/index.html:18` points `og:image` to `https://brainrush.run/pig-highway/og.png` (which `BrainRush/worker/index.ts:569` resolves to `/play/pig-highway/og.png`).
   - **Concrete Fix:** Remove `.setTranscoderPath('./basis/')` from `src/assets/loaders.ts:53` and delete `public/basis/` (`-572 KB` off `dist/` + automatic `/assets/*` immutable caching). Sync `BrainRush/public/play/pig-highway/og.png` (and align `og:image` URL across `pig-highway/index.html` and `BrainRush/src/hub/game-facts.ts` to one canonical URL `https://brainrush.run/og/pig-highway.png`).

---

### 2.3 P1 High-Impact Defects

1. **`P1-1` Black-Ringed Ping-Pong Balls Pouring From Pig in `COMIC` Mode (`src/world/particles.ts:55-69, 250-254`)**
   - **Evidence:** `createComicDotTexture()` draws a crisp dark-outlined circle (`ctx.strokeStyle = '#161026'; ctx.lineWidth = 6`), turning sweat/dust/splash particles into goofy floating soap bubbles (`comic-desktop-03-sunny-58kg-bursts.png`, `comic-mobile-02-gameplay.png`, `19-comic-mobile390-impact.png`).
   - **Fix:** Replace `createComicDotTexture()` with a gritty **dry-brush angular ink splatter / jagged shard alpha mask** (zero circles, zero thick black rings) matching `witness-vfx-02/03`, and reduce `burstMat.size` from `0.24` to `0.15`.

2. **`P1-2` Duplicate Controls & Stale Callouts Visible Behind Pause Modal (`index.html:366-399`, `src/main.ts:525-532, 910-913`)**
   - **Evidence:** `comic-desktop-00-pause.png`, `16-mobile390-pause.png`, and `22-mobile375-pause.png` show `#corner-controls` (`[Art] WX CAM SFX`) duplicated at the bottom of the screen while the exact same 4 controls are open inside `#pause-overlay`, plus `#hud` and `#callout` (`UNDER IT +10 -4.6KG`) remain visible behind the dimmed overlay. Violates `IA.md §2.2`.
   - **Fix:** Add `body.state-paused #corner-controls, body.state-paused #hud, body.state-paused #callout { display: none !important; }` in `index.html`, and hide `#callout` when entering `paused`.

3. **`P1-3` `COMIC` Mode Sky Clipart (Mario Bubble Clouds + 3 Identical Yellow Z-Bolts) & 4-Layer Text Spam (`src/world/sky.ts:244-260, 396-416`, `src/main.ts:414-441, 1118-1127`)**
   - **Evidence:** `comic-desktop-01-title.png` shows puffy cartoon clouds; `comic-desktop-02-storm-140kg.png` shows 3 identical yellow Z-bolts frozen side by side; `comic-desktop-03-sunny-58kg-bursts.png` & `comic-mobile-02-gameplay.png` stack 4 overlapping text callouts directly over the oncoming semi (`↓ SLIDE ↓` obscured).
   - **Fix:** Replace `graphicCloudBand` + puffy icosahedron blobs with **angular painterly gouache cloud streaks** (horizontal sheared stepped slabs with dry-brush edges); randomize **1** thin white/cyan jagged lightning fork per flash instead of 3 simultaneous yellow Z-bolts; in `COMIC` mode, suppress the DOM `#callout` when a world-space `ComicFx` burst fires (and cap active `ComicFx` pops to `1` per event, placed strictly to the left/right shoulder of the pig, never blocking center-lane traffic!).

4. **`P1-4` Daytime Glowing Nighttime Town Lights + Flat Black Mountain Cutouts + 1px Scratch Rain in `REAL` Mode (`src/world/roadside.ts:294-334`, `src/world/particles.ts:154-169, 378-396`)**
   - **Evidence:** `05-real-desktop-sunny-slide.png` shows pitch-black `#0e1318` cardboard mountain silhouettes with bright glowing yellow/white square town lights in broad daylight! `real-desktop-01-title.png` & `public/og.png` show harsh uniform 1px gray vertical scratches for rain. Also `particles.update()` still updates all 1,100 rain vertices on CPU and uploads `needsUpdate = true` even when `precipMode === 'dust'` (`rainLines.visible = false`).
   - **Fix:** Toggle `townLightsGroup.visible = preset.id !== 'sunny'`, tint `REAL` near/far hill materials per weather (olive/slate-blue hazy hills in `sunny`, fog-matched grey in `fog`), early-return the rain vertex loop when `!this.rainLines.visible`, and taper rain streak alpha/length by distance (`ShaderMaterial` instanced rain streaks or per-vertex alpha fade so rain catches headlights instead of drawing flat 1px gray lines).

5. **`P1-5` `window` `blur` Stuck-Key Bug & Missing `touchcancel` Reset (`src/main.ts:588-685`)**
   - **Evidence:** Holding `KeyD` and triggering `window` `blur` (alt-tab / OS notification) never clears `keysHeld.left`/`keysHeld.right` or `slideHeld` — the pig keeps drifting permanently into the guardrail! Similarly, `touchstart`/`touchmove`/`touchend` has no `touchcancel` listener, so an iOS swipe-down notification leaves `touchActive = true` and `touchSliding = true`.
   - **Fix:** Add `window.addEventListener('blur', ...)` clearing `keysHeld`, `game.setSteerInput(0)`, `game.setSlideHeld(false)`, and `touchActive = false`; add `window.addEventListener('touchcancel', ...)` mirroring `touchend` cleanup.

6. **`P1-6` Touch Jump Latency (`touchend`-Only Flick), No Jump Input Buffer, & Desktop Keyboard Copy on Mobile (`src/main.ts:116-125, 650-684`, `src/game.ts:241-248`)**
   - **Evidence:** Flick-up jump only triggers inside `touchend` (`dy < -28 && dtMs < 360`), adding 100–180 ms perceived lag vs `wrongwaychicken`'s immediate `pointermove` upward-flick trigger. Pressing Jump `60 ms` before landing is dropped (`if (this.isAirborne) return;`). And `real-mobile-01-title.png` (`390×844`) shows `HOLD A/D STEER · SPACE/↑ HOP · S SLIDE` on initial load whenever `matchMedia('(pointer: coarse)')` is false before first touch.
   - **Fix:** Fire upward-flick jump immediately inside `touchmove` (`dy < -28 && !touchJumped`), add a `110 ms` `jumpBufferTimer` in `PigGameState`, and initialize `syncInputHints(isCoarseDefault || window.innerWidth < 780)`.

7. **`P1-7` Inter-Wave Traffic Speed-Overtake Wall Risk (`src/game.ts:472-523`)**
   - **Evidence:** `spawnWave()` spawns up to 3 lanes at `z = -118`, where `sedan` (`ownSpeed: 18–23.2 m/s`) overtakes a prior wave's `semi` (`13.5–15.9 m/s`) or `van` (`15.5–18.8 m/s`) by ~8 m/s — allowing consecutive waves (`spawnTimer ≈ 0.9–1.4 s`) to align across all 4 lanes near `z = 0`.
   - **Fix:** Track per-lane predicted `z = 0` arrival windows (`eta = Math.abs(z) / (currentSpeed + ownSpeed)`) inside `PigGameState` and reject/offset any spawn that would leave `< 1` open or slideable/jumpable lane within `±0.55 s` ETA.

8. **`P1-8` Unconditional Production `window.__PIG_DEBUG__` Global + Missing CSP in `public/_headers` (`src/main.ts:1073-1146`, `public/_headers`)**
   - **Evidence:** Production `dist/assets/index-CZfzJp39.js` exposes `window.__PIG_DEBUG__` globally, allowing trivial console forgery of `localStorage` best records via `__PIG_DEBUG__.stageGameOver(999999, 52, 9999)`. `public/_headers` lacks `Content-Security-Policy` and `Permissions-Policy`.
   - **Fix:** Guard `window.__PIG_DEBUG__` behind `if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug'))` (and update `scripts/capture.mjs` to navigate to `${URL}?debug=1`). Add strict `Content-Security-Policy` (allowing `'self'`, `blob:` workers for KTX2, `data:` textures) and `Permissions-Policy` to `public/_headers`.

9. **`P1-9` False `"Zero-Asset"` Claims Across Docs & JSON-LD (`KERNEL.md`, `ONTOLOGY.md`, `IA.md`, `README.md`, `index.html:34`)**
   - **Evidence:** Live network capture (`task-190`) transfers **`3,687 KB` (`3.60 MB`)** across 37 files (`public/` = `4.4 MB`, `dist/` = `5.9 MB`), including 7 CC0 `.glb` models, 6 Poly Haven `.webp` PBR maps, a `1.3 MB` `.hdr`, and BasisU WASM. Yet `index.html:34` JSON-LD and all 4 root docs still advertise `"Zero-asset 3D WebGL2..."` / `"零外部资产"`. Also `ONTOLOGY.md`'s physics table still documents v1's discrete-lane `stiffness`/`damping` instead of V3 continuous `lateralAccel`/`lateralGrip`.
   - **Fix:** Update JSON-LD, `KERNEL.md`, `ONTOLOGY.md`, `IA.md`, and `README.md` to honestly state `"Lightweight CC0 GLB + Poly Haven PBR + procedural WebAudio (~2.4 MB after HDRI/Basis cleanup), zero backend, instant browser play"`, and sync `ONTOLOGY.md`'s physics table to `lateralAccel`/`lateralGrip`/`lateralMaxSpeed`.

10. **`P1-10` Oversized `1.3 MB` HDRI (`897 KB` Wire Transfer) for a Tiny Reflection Cubemap (`public/assets/hdri/evening_road_01_puresky_1k.hdr`)**
    - **Evidence:** `evening_road_01_puresky_1k.hdr` alone accounts for **`896.6 KB` (24.3% of total transfer)** purely to generate a blurred `PMREM` environment map (`src/world/sky.ts:57-59`), and switching to `sunny` triggers a synchronous `pmrem.fromScene()` GPU stall (`sky.ts:482`).
    - **Fix:** Downsample the HDRI offline to `512×256` (or `256×128`) HalfFloat `.hdr` (`~160–240 KB`, saving `~650–730 KB` wire transfer with visually identical blurred IBL!) and cache/pre-bake `sunny` IBL or reuse the procedural dome at `128px`.

11. **`P1-11` BrainRush Storefront Parity Gaps (`BrainRush/src/hub/game-facts.ts`, `game-content.ts`, `dist/pig-highway/index.html`)**
    - **Evidence:**
      - `cardLine` is **86 chars** (`"Fall off the truck at 140 kg. Run against oncoming traffic to slim down and speed up."`) vs studio `35–50 char` spec (`profile-storefront-pr-audit.md`).
      - `BrainRush/dist/pig-highway/index.html` only declares `favicon.svg` (missing `favicon-32.png` and `apple-touch-icon.png` unlike sibling `lunar-logic`), lacks `og:image:alt`, has `theme-color: #0d1320` vs `#0b1018` in `pig-highway/index.html`, and `sitemap.xml` `lastmod` is stale (`2026-12-20`).
      - `BrainRush/src/hub/game-content.ts` omits `REAL ⇄ COMIC` (`T` key) and still says `"Steer between highway lanes"`.
    - **Fix:** Trim `cardLine` to `<= 48 chars` (e.g., `"Fall off at 140 kg. Run to shed weight & fly."` — 45 chars), copy `favicon-32.png` + `apple-touch-icon.png` into `BrainRush/public/pig-highway/`, add them to `game-facts.ts`, align `themeColor` (`#0b1018`), update `game-content.ts` for `REAL ⇄ COMIC` + continuous free-roam, and rebuild BrainRush hub + `verify:seo`.

12. **`P1-12` `public/og.png` Banding, Faceless Rear Pig & Missing `COMIC` Tease (`scripts/capture.mjs:256-273`, `public/og.png`)**
    - **Evidence:** `magick -colors 192 png8:public/og.png` (`180.4 KB`) introduces visible posterization banding in dark sky clouds and black hills; the pig is seen strictly rear-on (zero face/expression at 320 px X/Discord thumbnail size); and the tagline `REAL ⇄ COMIC · FALL OFF THE TRUCK & RUN` shows zero visual hint of `COMIC` mode.
    - **Fix:** Stage OG with either a dramatic diagonal 60/40 `REAL | COMIC` split-screen preview (instant visual proof of the dual-style flex!) or a 3/4 front-angle shot showing the peeking pig's face + oncoming semi, and compress via `pngquant --quality=75-92` (Floyd-Steinberg dithering avoids harsh bands while staying `< 240 KB`).

13. **`P1-13` Missing Automated CI Gates & Zero State-Machine Unit Tests (`package.json`, `scripts/capture.mjs`, `src/game.ts`)**
    - **Evidence:** `npm test` only runs 6 pure math tests in `src/sim/weightEngine.test.ts`; `src/game.ts` has **0 unit tests** (directly couples `localStorage` and `Math.random()`); `scripts/capture.mjs` logs `mobileTitleCheckReal` / `consoleErrors` but **never fails with non-zero exit code** on overlaps, `< 48 px` targets, or `consoleErrors > 0`!
    - **Fix:** Inject optional `storage` + seeded RNG into `PigGameState` and add `src/game.test.ts` (intro phase transitions, pause/resume, semi wheel-vs-tunnel collision, jump tiers, anti-wall ETA invariant); make `scripts/capture.mjs` exit `1` on any `consoleErrors > 0`, `pageErrors > 0`, `failedRequests > 0`, `overlaps > 0`, `sheetFits === false`, or `< 48 px` touch button; add a fast `npm run verify:gates` script (sim purity, zero `docs/refs` leak, asset byte budgets, `og.png <= 300 KB`, `card <= 50 KB`).

---

## 3. 延展 (100X Extensions — Highest-Leverage Gameplay & Viral Multipliers)

Zero backend, zero bundle bloat (`< 15 KB` total code), maximum retention, skill ceiling, and X/TikTok/Xiaohongshu virality:

### Extension 1: **1-Tap Canvas "Highway Sign Receipt" Snapshot Card (`SHARE CARD` PNG + X Intent)** — *10X Viral Conversion*
- **Why it 10Xs distribution:** `Baper Rasta` proved **91,134 organic shares at $0 ad spend** come from a bespoke comedic end-card people screenshot and post. Right now `SHARE ON X` only posts plain text (`src/main.ts:562`).
- **How to build cleanly (0 KB assets, ~90 lines Canvas2D):**
  - Capture the live WebGL frame **1 frame before crash freeze** (or freeze-frame the mid-air tumble / red-headband 58 kg slide!) into an offscreen `1080×1350` (4:5 X/Xiaohongshu) or `1200×630` canvas.
  - Stamp the green interstate highway sign footer (`HIGHWAY PIG · 140 KG → 58 KG (-82 KG) · 846 M · ELECTRIC STORM · COMIC MODE`) + `"brainrush.run/pig-highway"` watermark.
  - Use `navigator.share({ files: [pngFile], text, url })` on mobile (instant native WeChat / Xiaohongshu / TikTok / X share sheet!) with automatic PNG download + X intent fallback on desktop.

### Extension 2: **Risk-Reward "Grease-Burn Combo Chain" + Headlight-Lit Tire Mist (`×2 → ×5` Weight-Burn Multiplier + WWC-Grade Road Spray)** — *10X Skill Ceiling & Clip Spectacle*
- **Why it 10Xs retention & replayability:** Right now, once a skilled player hits `52 kg` (`~850 m`), weight stops changing and runs flatten into pure survival.
- **How to build cleanly (~60 lines in `src/sim/` + `src/world/particles.ts`):**
  - Chaining close calls (`CLOSE`, `UNDER IT`, `OVER IT`) within `3.5 s` builds a `×2 → ×5` **Cardio Streak** (bare gold badge under `CLOSE`, matching WWC's `#chain` aesthetic):
    - Multiplies `closeCount` points AND unlocks **"AFTERBURNER PIG" (`< 52 kg` Turbo Overdrive)** where hooves throw wet rainbow/gold sparks (in `REAL`) or neon magenta/cyan *Witness* triangle trails (in `COMIC`), pushing top speed + FOV + score multiplier for leaderboard-worthy viral clips!
  - Pair this with a **1-draw-call `InstancedMesh` vehicle tire-mist wake** (borrowing WWC's `spray.js` core idea in ~70 lines, 120 instanced soft mist quads behind the 4 nearest oncoming vehicles) so threading a semi at `×4` chain feels viscerally wet, loud, and cinematic.

### Extension 3: **0.05× Slow-Mo 1-Time Mechanic Micro-Teach + Tactile Haptics & `1P Snout` Near-Miss Flinch** — *10X First-Run Mobile Conversion*
- **Why it 10Xs Day-1 retention on mobile (83% of traffic):** Most first-time mobile players crash into their very first high-chassis `semi` because they don't realize you can belly-slide *under* the `↓ SLIDE ↓` bumper (`IA.md §2.2` `#micro-teach` is still unimplemented!).
- **How to build cleanly (~45 lines in `src/game.ts` + `src/main.ts`):**
  - Borrow `wrongwaychicken/src/touch.js`'s genius **once-ever `0.05×` slow-motion prompt**: on the player's very first oncoming `semi` (`< 0.65 s` away) if not yet sliding, slow `effDt` to `0.08×`, flash bare road-sign cue `HOLD ↓ · SLIDE UNDER` (`SWIPE ↓ HOLD` on touch), snap instantly back to `1.0×` the exact millisecond they slide, and persist `pig_taught_slide=1` in `try/catch localStorage` so it never interrupts Run 2+.
  - Add subtle `navigator.vibrate([12])` micro-haptics on mobile jump / close-call / latch clang / crash + subtle 1P nostril flinch on `CLOSE` call.

---

## 4. 优化 (6-Profile Optimization Checklist)

### 4.1 `wheel-hygiene-audit` (<= 5 Surgical Cuts)

| # | Target (`file:line`) | Bloat / Leak / Reinvention | Surgical Cut | Measurable Savings |
|---:|---|---|---|---|
| 1 | `src/assets/loaders.ts:53` + `public/basis/` | Manual `public/basis/` copy duplicates Three.js `0.185.1` auto-emitted `dist/assets/basis_transcoder-*.{js,wasm}` AND bypasses `/assets/*` immutable caching. | Delete `public/basis/` and remove `.setTranscoderPath('./basis/')`. | **`-572 KB`** off `dist/` & `public/` + immutable cache hit. |
| 2 | `src/view/textures.ts:269-391`, `src/world/sky.ts:492-494`, `src/game.ts:163-166, 250-254` | 3 dead procedural Canvas textures (`createConcreteTexture`, `createPigSkinTexture`, `createAsphaltDetailTexture`) left over from pre-GLB v1 + 3 unused methods (`setStyle`, `setPaused`, `triggerSlide`). | Delete all 6 dead symbols (~135 lines). | Cleaner bundle, zero misleading dead code. |
| 3 | `src/world/toonShader.ts:392-431` + `src/world/traffic.ts:569` | Mid-gameplay `677 ms` main-thread stall welding 30k+ vertex strings on Wave 1 + z-fighting hood cracks from outlining thin glass/grille panels. | Pre-warm 1 pool instance per `ObstacleKind` in `boot()`, skip outlines on `glass`/`lamp`/`grille` sub-meshes, and replace string-keyed `Map` with numeric spatial hash. | **`-677 ms`** Wave-1 hitch eliminated + crisp COMIC vehicles. |
| 4 | `public/assets/hdri/evening_road_01_puresky_1k.hdr` + `src/world/particles.ts:378-396` + `src/world/sky.ts:482` | `1.3 MB` (`897 KB` wire) HDRI solely for blurred IBL; `particles.update()` still mutates & uploads 1,100 rain drops every frame in `sunny` when `rainLines.visible === false`; sync `pmrem.fromScene()` GPU stall on first `sunny`. | Downsample HDRI to `512×256` (`~200 KB`), guard rain CPU loop with `if (this.rainLines.visible)`, and use lightweight `128px` pre-warmed `sunny` env. | **`~-700 KB`** wire transfer + zero sunny CPU rain waste. |
| 5 | `src/main.ts:703-721` + `src/world/quality.ts` | Ad-hoc resize & launch-only quality tier with no `webglcontextlost` recovery and no DRS pixel cap. | Wire studio `_system/viewport-kit/adaptiveViewport.ts`, add `webglcontextlost` recovery banner/reload, and add 90-frame DRS pixel budget (`1.7M` desktop / `800K` mobile). | Steady 60 fps on high-DPR phones, zero black-screen WebGL loss. |

### 4.2 `sec-boundary-audit` Checklist
- [x] **XSS / DOM Injection:** PASS — Zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or `new Function` in `src/` and `index.html`. `window.open` uses `noopener,noreferrer` + `encodeURIComponent` (`src/main.ts:564`).
- [x] **Blocked `localStorage` Safety:** PASS — All 4 `localStorage` accesses (`src/game.ts:61,78`, `src/world/style.ts:30,39`) wrapped in `try/catch` with safe defaults.
- [x] **Third-Party CC0 Provenance & `docs/refs/` Isolation:** PASS — All 7 GLBs, 6 PBR maps, 1 HDRI, and BasisU transcoder accurately attributed in `THIRD_PARTY_NOTICES.md` (CC0 1.0 / MIT-Apache); `find public dist -iname "*witness*"` returns 0 leaked files.
- [ ] **`P1` Gate `window.__PIG_DEBUG__`:** Guard behind `import.meta.env.DEV || new URLSearchParams(location.search).has('debug')` (`src/main.ts:1073`) so production users cannot trivially forge persisted scores.
- [ ] **`P1` Harden `public/_headers`:** Add `Content-Security-Policy` (`default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'none'`) and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.

### 4.3 `it-handover-audit` Checklist
- [ ] **Split `src/main.ts` (`1,153` lines):** Extract `src/ui/hud.ts` (DOM wiring + pause/gameover/share) and `src/input/controls.ts` (keyboard + touch + blur/touchcancel) before `main.ts` breaches the studio `1,500`-line gate (`WHEELS-AND-GATES.md`).
- [ ] **Make `src/game.ts` Headless-Testable:** Inject optional `{ storage?, rng? }` into `PigGameState` constructor and add `src/game.test.ts` covering state transitions, pause, collision zones, weight milestones, and ETA anti-wall fairness.
- [ ] **Fail-Closed Automated Gates:** Make `scripts/capture.mjs` exit non-zero on `consoleErrors > 0`, `pageErrors > 0`, `failedRequests > 0`, `overlaps.length > 0`, `sheetFits === false`, or `< 48 px` touch buttons; add `scripts/verify-gates.mjs` (`sim/` purity, zero `docs/refs` leak, no duplicate `basis_transcoder`, `og.png <= 300 KB`, `card <= 50 KB`, `<= 1,500` lines/file).
- [ ] **Fix Stale Docs:** Update `KERNEL.md`, `ONTOLOGY.md`, `IA.md`, and `README.md` to remove outdated `"zero external assets"` / v1 discrete-lane `stiffness` table claims.

### 4.4 `storefront-pr-audit` Checklist
- [ ] **Sync BrainRush OG Hash Drift (`P0`):** Replace stale `BrainRush/public/play/pig-highway/og.png` (`833b5058...`) and unify canonical `og:image` across `pig-highway/index.html` and `BrainRush/src/hub/game-facts.ts`.
- [ ] **Fix BrainRush Hub Metadata (`P1`):** Copy `favicon-32.png` + `apple-touch-icon.png` into `BrainRush/public/pig-highway/`, add both to `game-facts.ts`, trim `cardLine` from 86 chars to `<= 48 chars`, align `themeColor` (`#0b1018`), add `og:image:alt` on hub page, update `sitemap.xml` `lastmod`, and add `REAL ⇄ COMIC` (`T`) + continuous free-roam to `game-content.ts`.
- [ ] **Upgrade `index.html` Head + `og.png` Craft (`P1`):** Add `og:site_name`, `og:locale`, `og:image:type="image/png"`, `<noscript>` fallback, remove `"Zero-asset"` lie from JSON-LD, re-encode `apple-touch-icon.png` as 8-bit PNG (`73.6 KB → ~10 KB`), add `prefers-color-scheme: dark` block to `favicon.svg`, and re-shoot `public/og.png` with `pngquant` dithering + visible pig face / `REAL | COMIC` visual hook.

### 4.5 `mobile-refine` Checklist
- [ ] **`P0` Fix Mobile Landscape (`844×390`) Game Over Sheet & Overlap:** Compact landscape `.sign-sheet` (`max-height: calc(100dvh - 16px)`), hide `#corner-controls` during `state-paused` and `state-gameover` on compact heights, and enforce `48×48 px` `.art-btn` on `(pointer: coarse)` AND `(max-height: 500px)`.
- [ ] **`P0` Enable COMIC 2D Impact Shader on Mobile:** Decouple `ImpactShiftShader` from `UnrealBloomPass` so mobile `COMIC` mode renders the true hot-pink 2D impact flash & Misregister.
- [ ] **`P1` Hide Duplicate `#corner-controls` & Stale `#callout` During Pause:** Apply `body.state-paused` CSS hide rules across all viewports.
- [ ] **`P1` Instant Mobile Flick-Up Jump + `touchcancel` + Thumb-Zone Retry:** Trigger jump on `touchmove` upward flick, add `touchcancel` handler, default narrow viewports (`< 780 px`) to touch hint copy, and push mobile portrait `DROP AGAIN` cleanly into the lower thumb zone.
- [ ] **`P2` Title Truck Pig Visibility on Portrait:** Raise `pigY` slightly (`+0.18 m`) or lower the top wooden tailgate slat by `0.16 m` so the 140 kg pink pig's snout & ears clearly peek over the rear tailgate even on `390×844` portrait!

---

## 5. Next Smallest Verifiable Cut (Exact Ordered Execution Plan)

Execute these 5 tight, verifiable commits in strict order—re-running `npm run typecheck && npm test && npm run build && timeout 90 node scripts/capture.mjs` after each milestone:

1. **Cut A — P0 Mobile & Modal Layout Fixes (`index.html`, `src/main.ts`)**:
   - Hide `#corner-controls`, `#hud`, `#callout` on `body.state-paused`; fix `844×390` landscape `.sign-sheet` + `48 px` `.art-btn`; delay Game Over reveal `220 ms` (or clear `#impact-stamp` on Game Over); add `blur` key-reset, `touchcancel`, `touchmove` instant flick-up jump, and `110 ms` jump buffer.
2. **Cut B — P0 *The Witness* COMIC VFX Repair (`src/world/impactPass.ts`, `src/world/particles.ts`, `src/world/toonShader.ts`, `src/world/style.ts`, `src/world/sky.ts`, `src/main.ts`)**:
   - Decouple `ImpactShiftShader` from `enableBloom` so mobile gets the 2D pink flash; fix `impactPass.ts` luminance inversion (hot-magenta background field + tight 4-spike asymmetric shard, kill 10-petal daisy); kill ping-pong circles in `createComicDotTexture`; skip BackSide outlines on `glass`/`grille`/`lamp` sub-meshes; replace Mario bubble clouds & 3 duplicate yellow Z-bolts; cap `COMIC` text to 1 non-blocking burst.
3. **Cut C — P0 Performance, Wheel Hygiene & `REAL` Optical Fixes (`src/assets/loaders.ts`, `public/basis/`, `src/world/traffic.ts`, `src/world/roadside.ts`, `src/view/textures.ts`, `public/assets/hdri/`)**:
   - Delete `public/basis/` + `.setTranscoderPath` (`-572 KB`); pre-warm obstacle pool in `boot()` (kill `677 ms` Wave-1 hitch); downsample HDRI (`-700 KB`); hide town lights in `sunny` & tint mountains per weather; skip `rainPos` CPU loop when hidden; delete dead `textures.ts` / `sky.ts` / `game.ts` code; add ETA anti-wall check in `src/game.ts`.
4. **Cut D — Security, Automated Gates & Unit Tests (`src/main.ts`, `public/_headers`, `src/game.ts`, `src/game.test.ts`, `scripts/capture.mjs`, `scripts/verify-gates.mjs`)**:
   - Gate `window.__PIG_DEBUG__` behind `DEV || ?debug=1`; add CSP & `Permissions-Policy` to `public/_headers`; add `src/game.test.ts`; make `capture.mjs` fail closed on overlaps/errors/landscape clipping.
5. **Cut E — Storefront, Docs Truth & 100X Viral Share Card (`index.html`, `KERNEL/ONTOLOGY/IA/README.md`, `public/og.png`, `BrainRush` hub sync)**:
   - Update all docs + JSON-LD to drop `"zero-asset"` claim; re-shoot `og.png` (`pngquant` + `REAL | COMIC` hook); add 1-tap Canvas Share Card PNG (`navigator.share`); sync `BrainRush` (`og.png`, `favicon-32.png`, `apple-touch-icon.png`, 45-char `cardLine`, `game-content.ts`) and run `BrainRush` `npm run build && npm run verify:seo`.

---

## 6. Evidence Appendix

### Commands Run & Observed Outcomes
| Command | Result | Key Metrics |
|---|---|---|
| `npm run typecheck` | **PASS** | `tsc --noEmit` — 0 errors |
| `npm test` | **PASS** | `node --experimental-strip-types --test src/sim/weightEngine.test.ts` — 6/6 pass (`380.7 ms`) |
| Live Chromium CDP (`vite preview --port 4891 --bypass-lock`, `neon-probe2.mjs`) | **PASS** | `consoleErrors=0`, `pageErrors=0`, `failedRequests=0`, `uniqueReqCount=37`, `totalTransferKB=3687 KB`, `bootMs=6684–8193 ms` (SwiftShader), **`FIRST_SPAWN_HITCH_MS=677 ms`** |
| Multi-viewport layout probe (`390×844`, `375×667`, `844×390`, `768×560`) | **1 P0 FAIL** | `390×844` Title & `375×667` Title: `overlaps=[]`, `small48=[]`; `768×560` GO: `sheetFits=true`; **`844×390` Landscape GO: `sheetFits=false (414px > 390px)`, `small48=["btn-art-real:40x40","btn-art-comic:40x40"]`, `overlaps=[["btn-go-title","btn-art-real",40,20],["btn-go-title","btn-art-comic",40,20],["btn-go-title","btn-weather",53,24]]`** |
| `magick identify` & `du -sh` & `sha256sum` | **VERIFIED** | `dist/` = `5.9 MB`, `public/` = `4.4 MB`; `public/og.png` = `1200×630` `180.4 KB` (`c5f2c734...`); `BrainRush/public/play/pig-highway/og.png` = `171.4 KB` (**hash drift** `833b5058...`); `public/card-pig-highway.webp` = `800×420` `27.7 KB`; `apple-touch-icon.png` = `180×180` 16-bit `73.6 KB`; `favicon-32.png` = `32×32` `4.9 KB`; `favicon.ico` = `32+16` `5.4 KB`; `favicon.svg` = `708 B`. |
| Security & Leak Scan (`rg` + `find`) | **VERIFIED** | `innerHTML/eval/new Function` = `0`; `docs/refs` files in `public/` or `dist/` = `0`; all 4 `localStorage` sites wrapped in `try/catch`; `window.__PIG_DEBUG__` unconditionally exposed in `dist/assets/index-CZfzJp39.js`; `dist/assets/basis_transcoder-*.{js,wasm}` (`572 KB`) unreferenced duplicate of `dist/basis/basis_transcoder.*` (`572 KB`). |

### Top Wire-Transferred Assets (Measured via CDP `Network.loadingFinished`)
1. `/assets/hdri/evening_road_01_puresky_1k.hdr` — **`896.6 KB`** (`1.3 MB` on disk — primary cut target)
2. `/assets/models/pig.glb` — `594.0 KB`
3. `/assets/models/pickup.glb` — `327.7 KB`
4. `/assets/models/semi.glb` — `262.3 KB`
5. `/basis/basis_transcoder.wasm` — `242.3 KB` (`515 KB` uncompressed, duplicated in `dist/assets/`)
6. `/assets/models/suv.glb` — `218.1 KB`
7. `/assets/three-CHCETQiL.js` — `197.1 KB` (`742 KB` uncompressed)
8. `/assets/models/van.glb` — `191.7 KB`
9. `/assets/models/cone.glb` — `158.8 KB`
10. `/assets/pbr/asphalt_diff.webp` (`144.6 KB`), `asphalt_nor.webp` (`124.5 KB`), `sedan.glb` (`120.1 KB`), `asphalt_rough.webp` (`111 KB`), `index-CZfzJp39.js` (`~40 KB` gzip / `141 KB` raw)

### Visually Inspected Ground-Truth & Live Screenshot Paths
- **Ground-Truth *The Witness* Reference Frames:**
  - `/home/liz/dev/game/pig-highway/docs/refs/the-witness/witness-vfx-01-boom-crash-3d.jpg`
  - `/home/liz/dev/game/pig-highway/docs/refs/the-witness/witness-vfx-02-boom-crash-lines.jpg`
  - `/home/liz/dev/game/pig-highway/docs/refs/the-witness/witness-vfx-03-crash-shards-smoke.jpg`
  - `/home/liz/dev/game/pig-highway/docs/refs/the-witness/witness-vfx-04-white-shard-flash.jpg`
  - `/home/liz/dev/game/pig-highway/docs/refs/the-witness/witness-vfx-05-bang-2d-pink-flash.jpg`
  - `/home/liz/dev/game/pig-highway/docs/refs/the-witness/witness-vfx-06-2d-flat-cut.jpg`
- **Storefront Assets Inspected:**
  - `/home/liz/dev/game/pig-highway/public/og.png`
  - `/home/liz/dev/game/pig-highway/public/card-pig-highway.webp`
  - `/home/liz/dev/game/pig-highway/public/favicon-32.png`
  - `/home/liz/dev/game/pig-highway/public/apple-touch-icon.png`
- **Live Port `4891` Fresh Audit Captures Inspected:**
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/02-real-desktop-intro.png`
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/05-real-desktop-sunny-slide.png`
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/06-real-desktop-fog.png`
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/16-mobile390-pause.png`
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/19-comic-mobile390-impact.png`
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/20-comic-mobile390-gameover.png`
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/21-mobile-landscape-gameover.png`
  - `/home/liz/.gemini/antigravity-cli/brain/f9105139-70a7-440e-9f3f-c50bd3a57c68/scratch/shots/22-mobile375-pause.png`
- **Build `213e737` Repo Captures Inspected:**
  - `/home/liz/dev/game/pig-highway/artifacts/real-desktop-01-title.png`
  - `/home/liz/dev/game/pig-highway/artifacts/real-desktop-02-storm-140kg.png`
  - `/home/liz/dev/game/pig-highway/artifacts/real-mobile-01-title.png`
  - `/home/liz/dev/game/pig-highway/artifacts/real-mobile-02-gameplay.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-desktop-00-pause.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-desktop-01-title.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-desktop-02-storm-140kg.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-desktop-03-sunny-58kg-bursts.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-desktop-04-gameover.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-desktop-05-witness-impact.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-mobile-01-title.png`
  - `/home/liz/dev/game/pig-highway/artifacts/comic-mobile-02-gameplay.png`
