---
project: pig-highway
title: "HIGHWAY PIG (掉猪高速路) — Information Architecture"
version: 1.0.0
status: active
standards:
  - ../_system/INPUT-AND-UX-STANDARD.md
  - ../_system/ADAPTIVE-VIEWPORT-STANDARD.md
  - ./KERNEL.md
  - ./DESIGN.md
  - ./ONTOLOGY.md
osint_reference: ./docs/osint-dd-2026-12-29.md
active_run_unobstructed_canvas_floor: 0.85
---

# IA.md — HIGHWAY PIG（掉猪高速路）Screen Map, UI Inventory & Interaction Contract

> **Core IA Law**: The 3D highway *is* the interface. Every floating element must earn its pixels; during **Active Run**, **≥ 85% of the viewport canvas must remain completely unobstructed** on both desktop (`1440×900`) and mobile portrait (`390×844`) so every 20-second screen recording looks like a clean viral clip.

---

## 1. Entry Funnel & Screen State Machine

### Zero-Friction Entry Funnel
1. **Frame 1 (`Title · Truck Idle`, < 1 s boot)** — Zero external `.glb`/`.jpg`/`.mp3` assets means **no splash loader and no progress bar**. Frame 1 renders live behind the slatted livestock truck (`OINK 140`) cruising down the highway with the 140 kg pig peeking over the tailgate beneath the diegetic 3D green overhead gantry sign (`HIGHWAY PIG · 140 KG → 52 KG`).
2. **Zero-Cut Action (`180° Drop Intro`, 2.52 s)** — One click, tap, or `Space`/`Enter` triggers pothole jolt (`0.34 s`) → metallic tailgate latch snap + sparks → slow-mo backwards tumble (`1.08 s`) → puddle splash / dust skid (`1.48 s`) → **180° circular camera whip** (`2.48 s`) landing directly behind the pig's tail facing oncoming traffic. Zero black cut, zero loading transition.
3. **Active Run (`Playing`)** — Full player control driven by pure exponential `weightEngine` (`140 kg → 52 kg`). HUD fades in smoothly once the orbit passes `0.78π` (`~140°`).
4. **Pause (`Paused`)** — Freezes simulation, mutes ambient highway rumble, exposes utility toggles (`Resume`, `Restart`, `Weather`, `Camera`, `SFX`, `Language`, `Title`) without losing run progress. Auto-triggers on `document.hidden` / tab blur during Active Run.
5. **Game Over (`Instant Retry`)** — Crash hitstop + sparks/splash + slow camera pull-back; green interstate highway-sign result card reveals `140 KG → XX KG`, distance, weight lost, personal bests, 1-tap `SHARE`, and thumb-reachable `DROP AGAIN` (`Space`/`Enter`/tap replays immediately with randomized weather).

### State Machine

```mermaid
stateDiagram-v2
    [*] --> Title: Frame 1 live WebGL2 (0-asset boot)
    Title --> IntroDrop: DROP & RUN / Space / Enter / canvas tap
    Title --> Title: W or WX (cycle weather) / V (cam) / M (mute) / Lang
    IntroDrop --> ActiveRun: orbitAngle == PI (2.52 s, zero-cut)
    ActiveRun --> Pause: Esc / P / Pause button / tab hidden
    Pause --> ActiveRun: Esc / P / Resume
    Pause --> IntroDrop: Restart
    Pause --> Title: Back to Title
    ActiveRun --> GameOver: vehicle or barrier collision
    GameOver --> IntroDrop: DROP AGAIN / Space / Enter (randomized weather)
    GameOver --> Title: Esc / Title button
    GameOver --> GameOver: W or WX (preview weather) / V (cam) / Share
```

> **Honest Implementation Parity Note (2026-12-29)**: `src/game.ts` currently implements `title | intro_drop | playing | gameover`. Adding `paused` (with `Esc`/`P`, top-right Pause button, and `visibilitychange` auto-pause), `SHARE`, `LANG` (`EN / 中文`), and `≥ 48px` touch hit targets are the exact IA deltas tracked below for the next UI pass.

---

## 2. Complete Floating UI vs Diegetic 3D UI Inventory

### 2.1 Diegetic 3D World UI (Zero DOM Cost, Lives in WebGL2 Scene)

| Element | Location in World | Function |
| --- | --- | --- |
| **Overhead Interstate Title Sign** (`src/world/signs.ts`) | Steel gantry ahead of truck (`z = 18.5`) | Replaces a DOM title logo: displays `HIGHWAY PIG`, `140 KG → 52 KG · DROP & RUN ↑`, `EXIT 140`, plus hanging yellow plaque `WATCH FOR PIGS`. Scrolls smoothly overhead when the drop starts. |
| **Livestock Truck Tailgate & Plate** (`src/world/traffic.ts`) | Rear of hero truck | `OINK 140` license plate + wooden slats + snapping latch with metallic sparks visually communicate starting weight (`140 kg`) and the inciting gag without text. |
| **High-Chassis Semi Clearance Bar** (`src/world/traffic.ts`) | Under-trailer amber hazard strip | High-contrast `↓ SLIDE ↓` / amber reflective clearance band signals belly-slide passability at `≥ 4.5:1` contrast in all 4 weather packs. |
| **Comedic Roadside Billboards** (`src/config.ts`, `src/world/roadside.ts`) | Highway shoulder every `72 m` | Swappable skin copy (`PORK CHOPS NEXT EXIT →`, `CARDIO PLAN: DON'T GET CAUGHT`, `140 KG → 52 KG JUST KEEP RUNNING`) adds humor and shareable screenshot flavor. |
| **Hero Pig Physical Morphing & Red Headband** (`src/view/pig.ts`) | Player avatar | Visibly slims from round chonk (`140 kg`) to lean sprinter (`52 kg`), equips a red sweatband below `75 kg`, kicks up water/dust spray, and bursts pink sweat droplets on weight milestones. |

### 2.2 Complete Floating DOM Inventory & Visibility Matrix

Legend: **`SHOW`** = visible & interactive/active · **`DIM`** = minimal low-opacity corner icon · **`TEMP`** = ephemeral (`0.9–2.6 s` auto-fade) · **`—`** = hidden (`display: none` or `opacity: 0; pointer-events: none`).

| ID / Element | Role & Exact Content | Title (Truck Idle) | 180° Drop Intro | Active Run | Pause | Game Over |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| **`#hud` Top Pill** (`METERS` · `WEIGHT kg` + slim-down bar + delta · `CLOSE +N`) | Core live run telemetry (`tabular-nums`, frosted dark pill). Weight turns mint `#7dffb3` ≤ `85 kg`; micro-bar shrinks from `1.0 → 0.04` with `fatness`; transient `-2.8 kg` / `-4.6 kg` tick flashes on close calls. | — | Fades in at `orbit > 0.78π` | **SHOW** | — (moved into Pause summary) | — (moved into Result Card) |
| **`#tier-badge`** (Top-Left) | Compact weight + jump clearance tier (`140 KG · HEAVY BOAR · HOP` → `HURDLE` → `VAULT`). Hidden on narrow portrait (`< 480px`) if it crowds top pill, or folded as 1 short tag below top pill. | — | Fades in at `orbit > 0.78π` | **SHOW** (desktop) / **Compact** (mobile) | — | — |
| **`#btn-pause`** (Top-Right) | `II` pause trigger (`Esc` / `P`). Always `≥ 48×48px` touch / `≥ 36×36px` mouse hit box. | — | — | **DIM** (`opacity: 0.65`) | — | — |
| **`#callout`** (Upper-Center `22%` Y) | High-energy ephemeral toast (`CLOSE +5 -2.8KG`, `UNDER-SLIDE +10 -4.6KG`, `105 KG · HURDLE UNLOCKED!`, weather name). `pointer-events: none`, auto-fades in `0.92 s`. | **TEMP** (on weather cycle) | — | **TEMP** (`0.92 s`) | — | **TEMP** (on weather cycle) |
| **`#micro-teach`** (Upper-Mid `30%` Y) | One-time non-modal gesture cue on player's very first cone/semi (`↓ SLIDE UNDER` / `下滑铲钻底盘`, keyboard vs touch adaptive). Persisted in `localStorage`; never repeats once executed. | — | — | **TEMP** (1st run only, `≤ 2.4 s`) | — | — |
| **`#title-overlay`** (`DROP & RUN` CTA + 1-line adaptive control hint) | Bottom-anchored interstate-green primary button + device-adaptive 1-line verb legend (keyboard vs touch). | **SHOW** | — | — | — | — |
| **`#art-group`** (Sizzle-style wordless SVG icon toggle: specular sphere / sparkle burst) | Live art-direction toggle (`T` key works on Title, Pause, and Active Run; persisted in `localStorage['pig-highway-style']`; `40×40px` desktop / `48×48px` touch, zero text prefix). **Hidden on mobile Active Run** to keep swipe zone 100% unobstructed. | **SHOW** | — | **DIM** (desktop corner only; tucked in Pause on mobile portrait!) | **SHOW** (in Pause sheet) | **SHOW** |
| **`#btn-weather`** (`WX: TWILIGHT / STORM / SUNNY / FOG`) | Cycles the 4 weather packs (`W` on Title/GameOver). **Hidden during Active Run** to prevent accidental mid-dodge taps and keep canvas clean! | **SHOW** | — | — | **SHOW** (in Pause sheet) | **SHOW** |
| **`#btn-cam`** (`CAM: 3P / 1P`) | Toggles 3rd-person pig view ↔ 1st-person snout cam (`V`). | **SHOW** | — | **DIM** (desktop corner only; tucked in Pause on mobile portrait!) | **SHOW** (in Pause sheet) | **SHOW** |
| **`#btn-mute`** (`SFX: ON / OFF`) | Toggles procedural WebAudio mute (`M`). | **SHOW** | — | **DIM** (desktop corner only; tucked in Pause on mobile portrait!) | **SHOW** (in Pause sheet) | **SHOW** |
| **`#btn-lang`** (`EN / 中文`) | Switches HUD/card/sign-copy language (`EN` ↔ `中文` `掉猪高速路`). Never floats during Active Run. | **SHOW** | — | — | **SHOW** (in Pause sheet) | **SHOW** |
| **`#pause-overlay`** | Frosted centered card: `PAUSED`, live `METERS` & `WEIGHT`, `RESUME` (primary), `RESTART`, inline `WX / CAM / SFX / LANG` toggles, `TITLE`. | — | — | — | **SHOW** | — |
| **`#gameover` Highway Sign Card** | Interstate green bordered sign: comedic tag (`TURBO HOG LEGEND` / `SHREDDED ESCAPE` / `CAUGHT BY TRAFFIC`), headline `140 KG → XX KG`, 2×2 stat grid (`Distance`, `Weight Lost`, `Best Run`, `Lightest Ever`), primary `DROP AGAIN` CTA, secondary `SHARE` button (X intent + optional snapshot download), subtle `TITLE` button. | — | — | — | — | **SHOW** |

### 2.3 Active Run `≥ 85%` Unobstructed Canvas Budget (Mechanical Proof)

Every floating element visible during **Active Run** is bounded by strict pixel caps:

| Viewport | Canvas Area | Active Run Visible Floating Elements | Combined Occluded Area | Unobstructed Canvas % | Gate (`≥ 85%`) |
| --- | --- | --- | --- | --- | :---: |
| **Desktop (`1440×900`)** | `1,296,000 px²` | Top HUD pill (`~360×58 = 20,880`), Top-left tier badge (`~210×28 = 5,880`), Top-right Pause (`40×40 = 1,600`), Bottom-right `CAM` + `SFX` (`172×40 = 6,880`) | `~35,240 px²` (**2.7%**) | **97.3%** (95.4% w/ temporary callout) | **PASS** |
| **Small Window (`768×560`)** | `430,080 px²` | Top HUD pill (`~320×54 = 17,280`), Top-left tier badge (`~170×26 = 4,420`), Top-right Pause (`40×40 = 1,600`), Bottom-right `CAM` + `SFX` (`152×38 = 5,776`) | `~29,076 px²` (**6.8%**) | **93.2%** (90.5% w/ temporary callout) | **PASS** |
| **Mobile Portrait (`390×844`)** | `329,160 px²` | Compact top HUD pill (`~296×54 = 15,984`), Top-right Pause (`48×48 = 2,304`). (`WX`, `CAM`, `SFX`, `LANG` are tucked into Pause; tier badge folds into a slim `140×20 = 2,800` pill below HUD.) | `~21,088 px²` (**6.4%**) | **93.6%** (90.1% w/ temporary callout) | **PASS** |
| **Mobile Landscape (`844×390`)** | `329,160 px²` | Ultra-slim top HUD pill (`~290×44 = 12,760`), Top-right Pause (`48×48 = 2,304`) | `~15,064 px²` (**4.6%**) | **95.4%** (92.8% w/ temporary callout) | **PASS** |

> **Why mobile portrait hides `WX / CAM / SFX` during Active Run**: On `390×844`, the bottom 35% of the screen is the player's **live swipe thumb zone** and shows the pig's morphing body + wet asphalt reflections. Keeping the bottom 100% clear of floating buttons eliminates accidental mute/camera taps during frantic lane swaps AND guarantees clean 9:16 TikTok/Xiaohongshu captures!

---

## 3. Adaptive Viewport, Safe-Area & Device-Mode Layout

### 3.1 Viewport Sensing Contract (`../_system/ADAPTIVE-VIEWPORT-STANDARD.md`)
- Use `ResizeObserver` on `#app` + `window.visualViewport` (`resize`/`scroll`) + hidden CSS probe for `env(safe-area-inset-top/right/bottom/left)` + `window.devicePixelRatio` (clamped by DRS/quality tier).
- Wire studio pure solver `/home/liz/dev/game/_system/viewport-kit/adaptiveViewport.ts` (`classifyViewport`, `hitTargetFloorPx`) so layout margins scale continuously across all 7 canonical classes (`phone-compact`, `phone-tall`, `tablet-portrait`, `small-window`, `laptop`, `desktop-wide`, `mobile-landscape`) with zero single-breakpoint popping.
- **Resize Atomicity**: In the same frame as a resize/orientation event, update renderer backing size, `camera.aspect` + adaptive vertical FOV boost on narrow portrait (`fov = clamp(baseFov, minFov, 2*atan(tan(halfH)/aspect))` so all 4 highway lanes stay readable on `390×844`!), `EffectComposer` / reflection RT size, and HUD safe-area bounds.
- **Safe-Area & WeChat Capsule Clearance**:
  - Top chrome anchors at `max(14px, env(safe-area-inset-top))` (or `capsuleBottom + 8px` when embedded in a WeChat Mini-Game container with measured `wx.getMenuButtonBoundingClientRect()`).
  - Bottom CTAs (`DROP & RUN`, mobile `DROP AGAIN`) anchor at `max(24px, env(safe-area-inset-bottom) + 16px)`.
  - Side controls anchor at `max(12px, env(safe-area-inset-left/right))`.

### 3.2 Desktop (`1440×900`) vs Mobile Portrait (`390×844`) Zone Map

| Screen Zone | Desktop (`1440×900`, Fine Pointer) | Mobile Portrait (`390×844`, Coarse Pointer) |
| --- | --- | --- |
| **Top-Left** | `#tier-badge` (`140 KG · HEAVY BOAR · HOP`) during Active Run. | Empty during Active Run (keeps top bar uncluttered and safe from notch/status bar). |
| **Top-Center** | `#hud` pill (`METERS` · `WEIGHT kg` + slim bar · `CLOSE`) at `top: 16px`. | Compact `#hud` pill (`width ≤ 300px`, shifted left of top-right Pause button so zero overlap at `390px` width) + slim tier sub-pill (`140 KG · HOP`). |
| **Top-Right** | `#btn-pause` (`≥ 36×36px` hit box) during Active Run. | `#btn-pause` (`≥ 48×48px` hit box) at `top: max(12px, safe-top)`, `right: max(12px, safe-right)`. |
| **Center (`22%–32%` Y)** | Ephemeral `#callout` & 1-time `#micro-teach` (`pointer-events: none`). | Same, scaled cleanly via `clamp(18px, 5vw, 28px)` so long text never wraps onto the pig. |
| **Lower-Center (`Bottom`)** | **Title**: `DROP & RUN` + 1-line keyboard legend.<br>**Active Run**: 100% open highway.<br>**Game Over**: Centered Highway Sign Card (`width: min(92vw, 430px)`). | **Title**: `DROP & RUN` (`height ≥ 56px`, `width: min(84vw, 320px)`) + `Swipe ←/→ Lanes · ↑ Hop · ↓ Slide` + compact `WX / CAM / SFX / LANG` pill row directly below (`height ≥ 48px` hit proxies).<br>**Active Run**: **100% unobstructed swipe thumb zone**.<br>**Game Over**: Highway Sign Card pinned cleanly with `DROP AGAIN` (`height ≥ 56px`) positioned in the lower thumb zone (`bottom: safe-bottom + 24px`) and `SHARE` right above it. |
| **Bottom-Right** | **Title / Game Over**: `WX`, `CAM`, `SFX`, `LANG` (`≥ 36px` height).<br>**Active Run**: `CAM`, `SFX` only (`opacity: 0.65`, hover `1.0`). | Empty during Active Run (all secondary toggles live inside Pause and Title/Game Over). |

---

## 4. Input, Controls & Hit-Target Contract (`../_system/INPUT-AND-UX-STANDARD.md`)

### 4.1 Canonical Keyboard Bindings (`KeyboardEvent.code`)

All bindings read **`KeyboardEvent.code`** (layout-independent) and call **`event.preventDefault()`** for Arrow keys and `Space` whenever gameplay or menu focus is active so the page never scrolls. Both WASD and Arrow-key families are first-class simultaneously:

| Semantic Action | WASD Family | Arrow Family | Alternate / Utility | Active States |
| --- | --- | --- | --- | --- |
| **Steer Left / Right** | `KeyA` / `KeyD` | `ArrowLeft` / `ArrowRight` | — | Active Run |
| **Hop / Hurdle / Vault** | `KeyW` / `Space` | `ArrowUp` / `Space` | — | Active Run |
| **Belly-Slide (hold or tap)** | `KeyS` | `ArrowDown` | `ShiftLeft` / `ShiftRight` | Active Run |
| **Start / Drop Again / Confirm** | `Space` / `Enter` | `Space` / `Enter` | Click / Tap primary CTA | Title, Game Over |
| **Pause / Resume** | `Escape` / `KeyP` | `Escape` / `KeyP` | Top-right Pause button | Active Run, Pause |
| **Back to Title** | `Escape` | `Escape` | Pause / Game Over `Title` button | Pause, Game Over |
| **Toggle Art Style (`REAL` ↔ `COMIC`)** | `KeyT` | `KeyT` | `STYLE` button (Title / Pause / Game Over / Desktop corner) | All |
| **Cycle Weather** | `KeyW` (Title/Game Over only) | — | `WX` button | Title, Pause, Game Over |
| **Toggle 3P / 1P Snout Cam** | `KeyV` | `KeyV` | `CAM` button | All (except Intro) |
| **Toggle Audio Mute** | `KeyM` | `KeyM` | `SFX` button | All |

> **Input Buffering Target**: Discrete lane swaps, jumps, and belly-slides support a **`100–120 ms` input buffer** (e.g., pressing Jump `90 ms` before landing or pressing Slide mid-air fast-falls immediately into belly-slide) and show first visible motion within **≤ 1 rendered frame (`16.7 ms` at 60 Hz)**.

### 4.2 Touch & Swipe Gesture Grammar (Mobile / Coarse Pointer)

| Gesture | Threshold / Rule | Semantic Action |
| --- | --- | --- |
| **Swipe Left / Right** | `|dx| ≥ 24 px` and `|dx| > |dy|` (fires immediately on `pointermove` crossing threshold—do **NOT** wait for `touchend`, eliminating swipe-release latency!) | Steer Left / Right 1 lane |
| **Swipe Up** | `dy ≤ -24 px` and `|dy| ≥ |dx|` (fires on move) | Hop / Hurdle / Vault |
| **Quick Tap** (in Active Run) | Travel `< 20 px`, duration `< 220 ms`, outside `#btn-pause` | Hop / Hurdle / Vault |
| **Swipe Down & Hold** | `dy ≥ 24 px` and `|dy| ≥ |dx|`; remains active while finger stays held below threshold (or minimum `slideDurationSec`) | Belly-Slide under high-chassis semi |
| **Title / Game Over Tap** | Tap `DROP & RUN` / `DROP AGAIN` (or canvas on Title) | Start / Instant Retry |

> **Current Implementation Delta**: `src/main.ts` currently evaluates swipes only on `touchend` (causing ~100–180 ms perceived lag on mobile!). Firing discrete swipes immediately during `pointermove`/`touchmove` once travel crosses `24 px` (with one-gesture-per-swipe lock until release or reverse) cuts mobile response time in half.

### 4.3 Device-Mode Adaptive HUD Labels

HUD hints follow the **last intentional input device** (never hardcoded for desktop on phones):

| Observed Input Mode | Title 1-Line Hint | First-Semi Micro-Teach | Game Over Sub-Hint |
| --- | --- | --- | --- |
| **`KeyboardWASD`** | `A/D Lanes · W/Space Hop · S Slide · W Weather · V Cam` | `HOLD S · SLIDE UNDER` | `Space / Enter to drop again · W Weather · V Cam` |
| **`KeyboardArrows`** | `←/→ Lanes · ↑/Space Hop · ↓ Slide · V Cam · M Mute` | `HOLD ↓ · SLIDE UNDER` | `Space / Enter to drop again · V Cam` |
| **`Touch` (Coarse)** | `Swipe ←/→ Dodge · ↑ or Tap Hop · ↓ Hold Slide` | `SWIPE ↓ · SLIDE UNDER` | *(hidden — bottom `DROP AGAIN` & `SHARE` buttons speak for themselves)* |
| **`Gamepad`** (optional future) | `Stick/D-Pad Dodge · A Hop · B Slide` | `HOLD B · SLIDE UNDER` | `Press A to drop again` |

### 4.4 Hit-Target Floors (Mandatory Mechanical Gate)

Per `ADAPTIVE-VIEWPORT-STANDARD.md`:
- **Coarse / Touch / Unknown pointer**: Every interactive button (`DROP & RUN`, `DROP AGAIN`, `SHARE`, `PAUSE`, `WX`, `CAM`, `SFX`, `LANG`, Pause sheet buttons) MUST have a hit box **`≥ 48 × 48 CSS px`** (primary CTAs `≥ 56 px` tall).
- **Fine pointer (Desktop mouse / trackpad)**: Every interactive button MUST have a hit box **`≥ 36 × 36 CSS px`**.
- **Actionable Current Code Gap**: Current `.icon-btn` in `index.html` uses `padding: 8px 12px; font-size: 11px` (~`30 px` tall). Upgrade to `min-height: 36px; min-width: 36px` on fine pointers and `min-height: 48px; min-width: 48px` (or transparent `48×48px` hit proxy) on coarse/touch pointers.

---

## 5. Explicit Non-Goals (What NEVER Floats on Screen)

These anti-patterns are permanently banned from `pig-highway`:

1. **Zero Login Walls, Accounts, or Waitlists** — Clicking the URL drops the player straight behind the roaring livestock truck on Frame 1. No email gate, no OAuth modal, no "enter nickname to play."
2. **Zero Modal Tutorials or Wall-of-Text Help Screens** — Never freeze Frame 1 with a "How to Play" popup. The 180° truck drop, diegetic highway signs, 1-line adaptive Title hint, and single non-blocking `↓ SLIDE UNDER` micro-prompt teach everything in under 4 seconds.
3. **Zero Cluttered Sidebars, Minimaps, Speedometers, or Multi-Bar Dashboards** — No RPM tachometers, no lane radar, no side quest tracker, no currency/coin counters. Only `METERS`, `WEIGHT kg` (+ slim bar), and `CLOSE`.
4. **Zero Backend Leaderboard Blockers or Network Spinners** — `localStorage` (`bestMeters`, `lightestKg`, `bestClose`) + 1-tap client-side `SHARE` card work 100% offline with zero server latency or anti-cheat friction.
5. **Zero Persistent Virtual Joysticks or Opaque Arcade Pads During Active Run** — Never paint thumbsticks or giant D-pad overlays over the wet-asphalt highway.
6. **Zero Forced Interstitials, Revive Countdowns, or Pay-to-Continue Popups** — Game Over goes straight to the clean Highway Sign summary + instant 1-tap `DROP AGAIN`.
7. **Zero Fragile Hardware Gestures** — No required right-click, middle-click, Pointer Lock traps, or multi-finger pinch gestures.

---

## 6. Mandatory Multi-Viewport QA Verification Matrix

Any UI or layout change to `pig-highway` must pass automated verification across these canonical viewports (aligned with `ADAPTIVE-VIEWPORT-STANDARD.md` & `AGENTS.md`):

| Viewport | Studio Class | Pointer | Required Mechanical Assertions |
| --- | --- | --- | --- |
| **`375 × 667`** | `phone-compact` | `coarse` | Active Run unobstructed canvas `≥ 85%`; zero overlap between `#hud` and `#btn-pause`; all visible buttons `≥ 48px`; all 4 highway lanes visible; zero horizontal overflow. |
| **`390 × 844`** | `phone-tall` | `coarse` | Same as above + simulated `safe-top: 44px`, `safe-bottom: 34px` (and WeChat capsule `bottom: 80, left: 293` when embedded) with zero control intersection; Game Over `DROP AGAIN` sits inside bottom thumb zone. |
| **`768 × 560`** | `small-window` | `fine` | Active Run unobstructed canvas `≥ 85%`; Title `HIGHWAY PIG` 3D sign & `DROP & RUN` CTA never clip; Game Over card fits vertically without scrolling (`scrollHeight <= innerHeight`). |
| **`1440 × 900`** | `laptop` | `fine` | Active Run unobstructed canvas `≥ 90%`; all corner buttons `≥ 36px`; `consoleErrors = 0`, `pageErrors = 0`; `1200×630` `public/og.png` crisp & readable. |
| **`844 × 390`** | `mobile-landscape` | `coarse` | Slim top HUD (`≤ 48px` height), zero clipping on Game Over card, all interactive targets `≥ 48px`. |
