/**
 * HIGHWAY PIG V3 — Continuous Free-Roam Motorway + Bare Road-Sign UI (`src/main.ts`).
 * - ZERO discrete lane rails! Hold A/D/←/→ for continuous analog lateral drift physics,
 *   or 1:1 continuous mobile thumb slide across the entire 4-lane motorway + shoulders!
 * - Real 3D vehicle collision zones: semi left/right wheel-pair axle hitboxes + open under-chassis slide tunnel!
 * - Zero frosted-glass HTML pills! Pure bare outlined road-sign HUD (< 4% screen occlusion).
 */
import {
  AgXToneMapping,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  NoToneMapping,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import {
  INTRO_BUMP_TIME,
  INTRO_DROP_END,
  INTRO_SLIDE_END,
  LANE_CENTERS,
  START_WEIGHT_KG,
  getWeightTierLabel,
} from './config';
import {
  createFallbackPbrMaps,
  loadBackgroundAssets,
  loadPriorityAssets,
} from './assets/loaders';
import { PigAudio } from './audio/sfx';
import { PigGameState } from './game';
import { ROAD_HALF_PLAYABLE_X, canClearObstacle } from './sim/weightEngine';
import { HeroPig } from './view/pig';
import { ComicFx } from './world/comicFx';
import { HighwayParticles } from './world/particles';
import { detectQualityProfile } from './world/quality';
import { WetHighwayRoad } from './world/road';
import { HighwayRoadside } from './world/roadside';
import { TwilightSky } from './world/sky';
import { applyGlobalStyle, loadArtStyle, saveArtStyle, type ArtStyle } from './world/style';
import { setToonLightning, setToonResolution, updateToonWeather } from './world/toonShader';
import {
  LivestockTruck,
  acquireObstacle,
  initBackgroundVehicleAssets,
  initPriorityVehicleAssets,
  releaseObstacle,
  setWeatherBeamOpacity,
  type VehicleObstacle,
} from './world/traffic';
import {
  WEATHER_PRESETS,
  nextWeather,
  pickRandomWeather,
  type WeatherId,
} from './world/weather';
import { getPigFeedHost } from './hostBridge';
import './ui/shellSettings.css';
import {
  createSettingsModel,
  mountSettingsSheet,
  type SettingsSheetController,
  type ShellLang,
  type ShellSettingsStorage,
} from './ui/settingsSheet';

declare const __DISABLE_EXTERNAL_SHARE__: boolean | undefined;

const bootLoader = document.getElementById('boot-loader');
const bootProgressFill = document.getElementById('boot-progress-fill');
const bootProgressPct = document.getElementById('boot-progress-pct');

let currentBootPct = 20;
function setBootProgress(pct: number): void {
  const clamped = Math.max(currentBootPct, Math.min(100, Math.round(pct)));
  currentBootPct = clamped;
  if (bootProgressFill) bootProgressFill.style.transform = `scaleX(${(clamped / 100).toFixed(3)})`;
  if (bootProgressPct) bootProgressPct.textContent = `${clamped}%`;
}

let bootDismissed = false;
function dismissBootLoader(): void {
  if (bootDismissed || !bootLoader) return;
  bootDismissed = true;
  setBootProgress(100);
  // Wait one painted frame so the live 3D livestock semi + pig are visibly underneath the dissolve!
  requestAnimationFrame(() => {
    bootLoader.classList.add('is-ready');
    const finish = () => bootLoader.classList.add('is-gone');
    bootLoader.addEventListener('transitionend', finish, { once: true });
    window.setTimeout(finish, 420);
  });
}

const app = document.getElementById('app')!;
const titleWordmark = document.getElementById('title-wordmark');
const titleHook = document.getElementById('title-hook');
const bootWordmark = document.querySelector('.boot-wordmark');
const titleOverlay = document.getElementById('title-overlay')!;
const btnStart = document.getElementById('btn-start')!;
const btnRetry = document.getElementById('btn-retry')!;
const btnShare = document.getElementById('btn-share')!;
const btnGoTitle = document.getElementById('btn-go-title')!;
const btnTopAction = document.getElementById('btn-top-action')!;
const icoGear = document.getElementById('ico-gear')!;
const icoPause = document.getElementById('ico-pause')!;
const hudEl = document.getElementById('hud')!;
const hudMeters = document.getElementById('hud-meters')!;
const hudWeight = document.getElementById('hud-weight')!;
const hudClose = document.getElementById('hud-close')!;
const calloutEl = document.getElementById('callout')!;
const impactStampEl = document.getElementById('impact-stamp')!;
const tierBadge = document.getElementById('tier-badge')!;
const flashEl = document.getElementById('flash')!;
const gameoverEl = document.getElementById('gameover')!;
const goTag = document.getElementById('go-tag')!;
const goTitle = document.getElementById('go-title')!;
const goMeters = document.getElementById('go-meters')!;
const goLost = document.getElementById('go-lost')!;
const goBest = document.getElementById('go-best')!;
const goLightest = document.getElementById('go-lightest')!;
const goSub = document.getElementById('go-sub')!;

const isCoarseDefault = window.matchMedia?.('(pointer: coarse)').matches ?? false;
function syncInputHints(touchMode: boolean): void {
  goSub.textContent = touchMode
    ? 'Tap DROP AGAIN to run'
    : 'Space / Enter to restart';
}
syncInputHints(isCoarseDefault);

const quality = detectQualityProfile();
let activeWeatherId: WeatherId = 'twilight';
let activeWeather = WEATHER_PRESETS[activeWeatherId];
let activeStyle: ArtStyle = loadArtStyle();
document.body.dataset.style = activeStyle;

const renderer = new WebGLRenderer({
  antialias: quality.tier !== 'low',
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(quality.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = activeStyle === 'comic' ? NoToneMapping : AgXToneMapping;
renderer.toneMappingExposure = activeStyle === 'comic' ? activeWeather.comic.exposure : activeWeather.exposure;
renderer.shadowMap.enabled = quality.tier !== 'low';
renderer.localClippingEnabled = false;
app.appendChild(renderer.domElement);
setToonResolution(window.innerWidth, window.innerHeight);

const scene = new Scene();
const fog = new FogExp2(activeWeather.fogColor, activeWeather.fogDensity);
scene.fog = fog;

const camera = new PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.12, 460);
camera.position.set(1.55, 2.38, -2.4);
camera.lookAt(-1.25, 2.08, 10.5);
scene.add(camera);

const hemi = new HemisphereLight(activeWeather.hemiSky, activeWeather.hemiGround, activeWeather.hemiIntensity);
scene.add(hemi);

const sunsetKey = new DirectionalLight(activeWeather.keyColor, activeWeather.keyIntensity);
sunsetKey.position.set(...activeWeather.keyPos);
sunsetKey.castShadow = quality.tier !== 'low';
sunsetKey.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
sunsetKey.shadow.camera.near = 2;
sunsetKey.shadow.camera.far = 110;
sunsetKey.shadow.camera.left = -22;
sunsetKey.shadow.camera.right = 22;
sunsetKey.shadow.camera.top = 22;
sunsetKey.shadow.camera.bottom = -22;
scene.add(sunsetKey);

const rimFill = new DirectionalLight(activeWeather.rimColor, activeWeather.rimIntensity);
rimFill.position.set(-10, 9, 18);
scene.add(rimFill);

async function boot(): Promise<void> {
  // Progressive Non-Blocking Boot: render live procedural wet motorway + sky + scrolling gantries on Frame 1 (<50ms)!
  const fallbackAsphalt = createFallbackPbrMaps('#2e3136');
  const fallbackConcrete = createFallbackPbrMaps('#767b82');

  const sky = new TwilightSky(scene, renderer, activeWeather);
  const road = new WetHighwayRoad(scene, quality, activeWeather.fogColor, activeWeather.fogDensity, fallbackAsphalt);
  const roadside = new HighwayRoadside(scene, fallbackConcrete);
  const particles = new HighwayParticles(scene, quality.rainCount, quality.sprayMaxParticles);
  const comicFx = new ComicFx(scene);

  let heroTruck: LivestockTruck | null = null;
  let pig: HeroPig | null = null;
  let pendingStart = false;

  // Lazy-loaded post-processing (imported asynchronously AFTER Frame 1 renders!)
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let impactPass: ShaderPass | null = null;
  let postFxLoading = false;

  function initPostProcessingAsync(): void {
    if (quality.tier === 'low' || postFxLoading || composer) return;
    postFxLoading = true;
    Promise.all([
      import('three/examples/jsm/postprocessing/EffectComposer.js'),
      import('three/examples/jsm/postprocessing/RenderPass.js'),
      import('three/examples/jsm/postprocessing/ShaderPass.js'),
      import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
      import('three/examples/jsm/postprocessing/OutputPass.js'),
      import('./world/impactPass'),
    ])
      .then(([{ EffectComposer }, { RenderPass }, { ShaderPass }, { UnrealBloomPass }, { OutputPass }, { ImpactShiftShader }]) => {
        const w = Math.max(1, app.clientWidth || window.innerWidth);
        const h = Math.max(1, app.clientHeight || window.innerHeight);
        const nextComposer = new EffectComposer(renderer);
        nextComposer.addPass(new RenderPass(scene, camera));
        let nextBloom: UnrealBloomPass | null = null;
        if (quality.enableBloom) {
          const isComic = activeStyle === 'comic';
          nextBloom = new UnrealBloomPass(
            new Vector2(w * 0.5, h * 0.5),
            isComic ? activeWeather.comic.bloomStrength : activeWeather.bloomStrength,
            0.34,
            isComic ? activeWeather.comic.bloomThreshold : activeWeather.bloomThreshold,
          );
          nextComposer.addPass(nextBloom);
        }
        const nextImpact = new ShaderPass(ImpactShiftShader);
        nextImpact.uniforms.uComicMode.value = activeStyle === 'comic' ? 1.0 : 0.0;
        nextComposer.addPass(nextImpact);
        nextComposer.addPass(new OutputPass());
        nextComposer.setSize(w, h);
        bloomPass = nextBloom;
        impactPass = nextImpact;
        composer = nextComposer;
      })
      .catch((err) => {
        postFxLoading = false;
        console.warn('Post-processing lazy load skipped:', err);
      });
  }

// *The Witness* 2D Impact-Frame Shift state (140-200ms chromatic split + posterize + micro FOV punch!)
let impactStrength = 0;
let impactTimer = 0;
let impactDuration = 0.18;
let fovPunch = 0;
let stampTimer = 0;

function triggerImpact(strength: number, durationSec = 0.17, stampWord?: string): void {
  if (strength <= 0) {
    impactStrength = 0;
    impactTimer = 0;
    fovPunch = 0;
    stampTimer = 0;
    impactStampEl.classList.remove('show');
    return;
  }
  impactStrength = Math.max(impactStrength, strength);
  impactDuration = Math.max(0.10, durationSec);
  impactTimer = Math.max(impactTimer, impactDuration);
  fovPunch = Math.max(fovPunch, strength * (activeStyle === 'comic' ? 7.5 : 3.2));
  if (activeStyle === 'comic' && stampWord) {
    impactStampEl.textContent = stampWord.toUpperCase();
    impactStampEl.classList.add('show');
    stampTimer = Math.max(stampTimer, durationSec + 0.18);
    // Avoid double text-on-text clutter behind the neo-brutalist stamp!
    calloutEl.classList.remove('show');
    calloutTimer = 0;
  }
}

let firstPerson = false;
let lightningTimer = 4.5;
let lightningFlash = 0;
let settingsSheet: SettingsSheetController | null = null;

function syncToggleLabels(): void {
  settingsSheet?.refresh();
}

function applyWeather(id: WeatherId, notify = false): void {
  activeWeatherId = id;
  activeWeather = WEATHER_PRESETS[id];
  game.activeWeather = id;
  const isComic = activeStyle === 'comic';
  const cw = activeWeather.comic;

  document.body.dataset.style = activeStyle;
  renderer.toneMapping = isComic ? NoToneMapping : AgXToneMapping;
  renderer.toneMappingExposure = isComic ? cw.exposure : activeWeather.exposure;

  updateToonWeather({
    keyDir: cw.keyPos,
    keyColor: cw.toonKeyColor,
    midTint: cw.toonMidTint,
    shadowTint: cw.toonShadowTint,
    rimColor: cw.toonRimColor,
    rimStrength: cw.toonRimStrength,
    inkColor: cw.toonInkColor,
    fogColor: cw.fogColor,
    fogDensity: cw.fogDensity,
    dotScale: cw.dotScale,
    dotStrength: cw.dotStrength,
    lightning: lightningFlash * 0.85,
  });

  fog.color.setHex(isComic ? cw.fogColor : activeWeather.fogColor);
  fog.density = isComic ? cw.fogDensity : activeWeather.fogDensity;
  hemi.color.setHex(isComic ? cw.hemiSky : activeWeather.hemiSky);
  hemi.groundColor.setHex(isComic ? cw.hemiGround : activeWeather.hemiGround);
  hemi.intensity = isComic ? cw.hemiIntensity : activeWeather.hemiIntensity;
  sunsetKey.color.setHex(isComic ? cw.keyColor : activeWeather.keyColor);
  sunsetKey.intensity = isComic ? cw.keyIntensity : activeWeather.keyIntensity;
  sunsetKey.position.set(...(isComic ? cw.keyPos : activeWeather.keyPos));
  rimFill.color.setHex(isComic ? cw.rimColor : activeWeather.rimColor);
  rimFill.intensity = isComic ? cw.rimIntensity : activeWeather.rimIntensity;

  sky.applyWeather(scene, activeWeather, activeStyle);
  roadside.applyWeather(cw, activeWeatherId);
  road.applyWeather(
    isComic ? cw.fogColor : activeWeather.fogColor,
    isComic ? cw.fogDensity : activeWeather.fogDensity,
    isComic ? cw.wetness : activeWeather.wetness,
    isComic ? cw.roadLightMult : activeWeather.roadLightMult,
    activeWeather.roadBaseBrightness,
    isComic ? cw.puddleThreshold : activeWeather.puddleThreshold,
    cw,
    activeStyle,
  );
  particles.applyWeather(
    activeWeather.precipMode,
    isComic ? cw.rainOpacity : activeWeather.rainOpacity,
    isComic ? cw.rainWindX : activeWeather.rainWindX,
    isComic ? cw.rainSpeed : activeWeather.rainSpeed,
    isComic ? cw.splashColor : activeWeather.splashColor,
    isComic ? cw.rainColor : undefined,
    activeStyle,
  );
  setWeatherBeamOpacity(firstPerson ? 0 : (isComic ? cw.beamOpacity : activeWeather.beamOpacity));
  if (bloomPass) {
    bloomPass.strength = isComic ? cw.bloomStrength : activeWeather.bloomStrength;
    bloomPass.threshold = isComic ? cw.bloomThreshold : activeWeather.bloomThreshold;
  }
  applyGlobalStyle(activeStyle);
  comicFx.enabled = isComic;
  if (impactPass) {
    impactPass.uniforms.uComicMode.value = isComic ? 1.0 : 0.0;
  }
  if (!isComic) {
    comicFx.clear();
    impactStampEl.classList.remove('show');
    stampTimer = 0;
    document.documentElement.style.setProperty('--speedline-opacity', '0');
  }
  syncToggleLabels();
  if (notify) showCallout(isComic ? cw.label : activeWeather.label);
}

function setArtStyle(style: ArtStyle, persist = true, notify = false): void {
  activeStyle = style;
  if (persist) saveArtStyle(style);
  applyWeather(activeWeatherId, false);
  if (notify) showCallout(style === 'comic' ? 'COMIC' : 'REALISTIC');
}

function toggleArtStyle(): void {
  setArtStyle(activeStyle === 'real' ? 'comic' : 'real', true, true);
}

const obstacles: VehicleObstacle[] = [];
const nearLightScratch: VehicleObstacle[] = [];
const audio = new PigAudio();
const game = new PigGameState();
applyWeather(activeWeatherId, false);

let calloutTimer = 0;
let sweatEmitTimer = 0;
let sprayEmitTimer = 0;
let titleSparkTimer = 0.85;

const introCamStartPos = new Vector3(1.55, 2.38, -2.4);
const introCamStartLook = new Vector3(-1.25, 2.08, 10.5);

function clearAllObstacles(): void {
  for (const o of obstacles) {
    scene.remove(o.mesh);
    releaseObstacle(o);
  }
  obstacles.length = 0;
}

function showCallout(text: string): void {
  calloutEl.textContent = text;
  calloutEl.classList.add('show');
  calloutTimer = 0.92;
}

function seedRevealTraffic(): void {
  if (obstacles.length > 0) return;
  const o1 = acquireObstacle('semi', LANE_CENTERS[1], -36, 2);
  const o2 = acquireObstacle('sedan', LANE_CENTERS[3], -28, 1);
  const o3 = acquireObstacle('van', LANE_CENTERS[0], -50, 3);
  obstacles.push(o1, o2, o3);
  scene.add(o1.mesh, o2.mesh, o3.mesh);
}

let assetsReady = false;
function seedTitleTraffic(): void {
  clearAllObstacles();
  // Never spawn concrete barriers during initial boot before real vehicles are loaded!
  if (!assetsReady) return;
  // Oncoming lanes are +X (left side of screen when looking from -Z toward +Z).
  // Staggered live parade with headlights streaking across the wet puddles!
  const s1 = acquireObstacle('sedan', LANE_CENTERS[2], 32, 0);
  const s2 = acquireObstacle('van', LANE_CENTERS[3], 60, 2);
  const s3 = acquireObstacle('semi', LANE_CENTERS[2], 92, 4);
  // Orient oncoming vehicles facing -Z (straight toward the camera!)
  for (const v of [s1, s2, s3]) v.mesh.rotation.y = Math.PI;
  obstacles.push(s1, s2, s3);
  scene.add(s1.mesh, s2.mesh, s3.mesh);
}

game.events = {
  onBump: () => {
    audio.playLatchClang();
    audio.playSqueal(0.62);
    const sp = new Vector3(0, 1.3, game.truckZ);
    if (heroTruck) heroTruck.latchSparkAnchor.getWorldPosition(sp);
    particles.emitSparks(sp.x, sp.y, sp.z, 28);
    particles.emitShards(sp.x, sp.y, sp.z, 22, 1.15);
    comicFx.pop('BOOM', sp.x, sp.y + 0.8, sp.z, 'dark', 3.4, 0.72);
    triggerImpact(0.75, 0.14, 'BOOM');
  },
  onSplashImpact: (x, z, power, ring) => {
    audio.playSplash(power);
    if (ring) {
      audio.playOink(1.18);
      particles.emitShards(x, 0.5, z, 28, 1.25);
      comicFx.pop('BOOM', x, 1.55, z, 'dark', 3.6, 0.78);
      triggerImpact(0.95, 0.15, 'BOOM');
    }
    particles.emitSplash(x, 0.05, z, Math.round(28 * power), power, ring && activeWeather.wetness > 0.2);
  },
  onGuardrailScrape: (x) => {
    audio.playLatchClang();
    particles.emitSparks(x + Math.sign(x) * 0.4, 0.5, 0, 10);
    particles.emitShards(x, 0.6, 0, 12, 0.9);
    comicFx.pop('SKRRR', x, 1.3, 0, 'white', 2.8, 0.56);
  },
  onJump: () => {
    audio.playJump();
    audio.playOink(1.15 + game.physics.jumpTier * 0.12);
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 10, 0.45, false);
    comicFx.pop(game.physics.jumpTier >= 3 ? 'CRASH' : 'OINK', game.pigX, game.pigY + 1.55, game.pigZ, 'white', 2.8, 0.58);
  },
  onSlide: () => {
    audio.playSlide();
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 12, 0.45, false);
    particles.emitShards(game.pigX, 0.25, game.pigZ, 14, 0.95);
    comicFx.pop('SKRRR', game.pigX, 1.15, game.pigZ, 'white', 2.8, 0.58);
  },
  onCloseCall: (pts, tag, kgLost, x, y) => {
    audio.playCloseCallHorn(tag === 'under_semi');
    particles.emitSweat(x, y + 0.4, game.pigZ, tag === 'close' ? 12 : 20);
    particles.emitShards(x, y + 0.7, game.pigZ - 0.5, tag === 'under_semi' ? 26 : 16, 1.2);
    const label =
      tag === 'under_semi' ? `UNDER IT +${pts}  -${kgLost.toFixed(1)}KG`
      : tag === 'vault' ? `OVER IT +${pts}  -${kgLost.toFixed(1)}KG`
      : `CLOSE +${pts}  -${kgLost.toFixed(1)}KG`;
    const burst = tag === 'under_semi' ? 'UNDER IT' : tag === 'vault' ? 'WOOSH' : 'CLOSE';
    comicFx.pop(burst, x + 0.6, y + 1.65, game.pigZ - 0.5, tag === 'under_semi' ? 'flash' : 'white', 3.4, 0.74);
    comicFx.pop(`-${kgLost.toFixed(1)} KG`, x - 0.65, y + 2.35, game.pigZ - 0.8, 'white', 2.6, 0.7);
    showCallout(label);
    triggerImpact(tag === 'under_semi' ? 0.95 : 0.68, tag === 'under_semi' ? 0.16 : 0.12, burst);
  },
  onMilestone: (_kg, label) => {
    audio.playWeightMilestone();
    audio.playOink(1.36);
    particles.emitSweat(game.pigX, game.pigY + 0.6, game.pigZ, 22);
    particles.emitShards(game.pigX, game.pigY + 0.8, game.pigZ, 24, 1.2);
    comicFx.pop(`${_kg} KG`, game.pigX, game.pigY + 2.1, game.pigZ - 1.0, 'flash', 3.5, 0.82);
    showCallout(label);
    triggerImpact(0.85, 0.15, `${_kg} KG`);
  },
  onCrash: () => {
    calloutTimer = 0;
    calloutEl.classList.remove('show');
    audio.playCrash();
    particles.emitSparks(game.pigX, 0.6, game.pigZ, 20);
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 22, 0.85, activeWeather.wetness > 0.2);
    particles.emitShards(game.pigX, 0.8, game.pigZ, 36, 1.45);
    comicFx.pop('CRASH', game.pigX, 1.85, game.pigZ, 'flash', 4.0, 0.92);
    triggerImpact(1.0, 0.16, 'CRASH');
    updateGameOverUI();
    feedHost?.onCrash?.(Math.round(game.meters));
  },
  onIdleOink: () => audio.playOink(0.95),
  onSpawn: (cmd) => {
    const obs = acquireObstacle(cmd.kind, cmd.x, cmd.z, cmd.seed);
    obstacles.push(obs);
    scene.add(obs.mesh);
  },
  onClearObstacles: () => {
    clearAllObstacles();
    particles.clearBursts();
    comicFx.clear();
  },
  onSeedOncomingReveal: () => seedRevealTraffic(),
};

seedTitleTraffic();

function syncBodyStateClass(): void {
  document.body.className = `state-${game.phase === 'intro_drop' ? 'intro' : game.phase}`;
}

function updateGameOverUI(): void {
  const lost = Math.max(0, Math.round(START_WEIGHT_KG - game.weightKg));
  const curW = Math.round(game.weightKg);
  goTag.textContent = curW <= 60 ? 'TURBO HOG LEGEND' : lost >= 35 ? 'SHREDDED ESCAPE' : 'BACK ON THE SEMI';
  goTitle.textContent = `${START_WEIGHT_KG} KG → ${curW} KG`;
  goMeters.textContent = `${Math.round(game.meters)} m`;
  goLost.textContent = `-${lost} kg`;
  goBest.textContent = `${game.best.bestMeters} m`;
  goLightest.textContent = `${Math.round(game.best.lightestKg)} kg`;
  // Never freeze CRASH stamp or pink flash behind Game Over modal!
  triggerImpact(0);
  calloutEl.classList.remove('show');
  calloutTimer = 0;
  gameoverEl.classList.add('visible');
  openSettingsDrawer(false);
  syncBodyStateClass();
}

let settingsOpen = false;

const ICON_ART_REAL = `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill="currentColor" fill-opacity="0.16"/><path d="M16.8 6.8a7.8 7.8 0 0 1-9.6 10.6 8.3 8.3 0 0 0 9.6-10.6Z" fill="currentColor" fill-opacity="0.28" stroke="none"/><path d="M8.2 9.4a4.4 4.4 0 0 1 3.6-2.9" stroke-width="2.3"/><circle cx="7.4" cy="12.2" r="0.9" fill="currentColor" stroke="none"/></svg>`;
const ICON_ART_COMIC = `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.2 3.2l2.1 5.6 5.6 2.1-5.6 2.1-2.1 5.6-2.1-5.6-5.6-2.1 5.6-2.1 2.1-5.6Z" fill="currentColor" fill-opacity="0.2"/><path d="M18.8 16.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z" fill="currentColor" stroke="none"/></svg>`;

const safeStorage: ShellSettingsStorage = {
  getItem(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem(key, value) {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
  },
};

const defaultShellLang: ShellLang =
  (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('zh')
    ? 'zh-CN'
    : 'en';

const settingsModel = createSettingsModel(
  { sfxEnabled: !audio.isMuted(), lang: defaultShellLang },
  { storage: safeStorage, storageKey: 'pig-highway:shell-settings-v1' },
);
if (!settingsModel.getState().sfxEnabled && !audio.isMuted()) audio.toggleMute();

function applyLangToShell(lang: ShellLang): void {
  const zh = lang === 'zh-CN';
  document.documentElement.lang = lang;
  btnTopAction.setAttribute('aria-label', zh ? '设置' : 'Settings');
  if (titleWordmark) titleWordmark.textContent = zh ? '掉猪高速路' : 'HIGHWAY PIG';
  if (bootWordmark) bootWordmark.textContent = zh ? '掉猪高速路' : 'HIGHWAY PIG';
  if (titleHook) {
    titleHook.textContent = zh
      ? '140斤 → 52斤 · 逆行狂飙钻车底'
      : '140 KG → 52 KG · SLIDE UNDER SEMIS';
  }
  const startSpan = btnStart.querySelector('span');
  if (startSpan) startSpan.textContent = zh ? '开跑' : 'PLAY';
  btnRetry.textContent = zh ? '再跑一局' : 'DROP AGAIN';
  btnGoTitle.textContent = zh ? '返回标题' : 'TITLE';
}

settingsSheet = mountSettingsSheet({
  model: settingsModel,
  backdropId: 'pause-overlay',
  closeButtonId: 'btn-drawer-close',
  closeOnEscape: false,
  getHeader: (st) => {
    const zh = st.lang === 'zh-CN';
    const isRunPause = game.phase === 'paused';
    return {
      title: isRunPause ? (zh ? '已暂停' : 'PAUSED') : (zh ? '设置' : 'SETTINGS'),
      subtitle: isRunPause ? `${Math.round(game.meters)} m · ${Math.round(game.weightKg)} KG` : '',
    };
  },
  renderBody: (_grid, st, helpers) => {
    const zh = st.lang === 'zh-CN';
    const artSeg = helpers.makeSegmented(
      [
        { value: 'real', label: zh ? '写实' : 'Real', id: 'p-art-real', ariaLabel: 'Realistic', title: 'Realistic (T)', html: ICON_ART_REAL },
        { value: 'comic', label: zh ? '漫画' : 'Comic', id: 'p-art-comic', ariaLabel: 'Comic', title: 'Comic (T)', html: ICON_ART_COMIC },
      ],
      activeStyle,
      (v) => setArtStyle(v as ArtStyle, true, false),
      'sk-seg--icon',
    );
    artSeg.id = 'p-art-group';
    helpers.addRow(zh ? '画风' : 'Look', artSeg);

    helpers.addRow(
      zh ? '视角' : 'Camera',
      helpers.makeSegmented(
        [
          { value: '3p', label: '3P', id: 'p-cam-3p' },
          { value: '1p', label: '1P', id: 'p-cam-1p' },
        ],
        firstPerson ? '1p' : '3p',
        (v) => setCameraMode(v === '1p'),
      ),
    );

    const wxSeg = helpers.makeSegmented(
      [
        { value: 'twilight', label: zh ? '黄昏' : 'TWILIGHT', dataset: { weather: 'twilight' } },
        { value: 'storm', label: zh ? '暴雨' : 'STORM', dataset: { weather: 'storm' } },
        { value: 'sunny', label: zh ? '晴日' : 'SUNNY', dataset: { weather: 'sunny' } },
        { value: 'fog', label: zh ? '浓雾' : 'FOG', dataset: { weather: 'fog' } },
      ],
      activeWeatherId,
      (v) => applyWeather(v as WeatherId, false),
      'sk-seg--weather',
    );
    wxSeg.id = 'p-wx-group';
    helpers.addRow(zh ? '天气' : 'Weather', wxSeg, 'sk-sheet__row--stack sk-sheet__row--weather');

    helpers.addRow(
      zh ? '音效' : 'Sound',
      helpers.makeSegmented(
        [
          { value: 'on', label: zh ? '开' : 'ON', id: 'p-sfx-on' },
          { value: 'off', label: zh ? '关' : 'OFF', id: 'p-sfx-off' },
        ],
        audio.isMuted() ? 'off' : 'on',
        (v) => {
          audio.unlock();
          const wantMute = v === 'off';
          if (audio.isMuted() !== wantMute) audio.toggleMute();
          settingsModel.update({ sfxEnabled: !wantMute });
        },
      ),
    );

    helpers.addRow(
      zh ? '语言' : 'Language',
      helpers.makeSegmented<ShellLang>(
        [
          { value: 'zh-CN', label: '中文' },
          { value: 'en', label: 'EN' },
        ],
        st.lang,
        (v) => settingsModel.setLang(v),
      ),
    );
  },
  renderFooter: (footer, st) => {
    if (game.phase !== 'paused') return false;
    const zh = st.lang === 'zh-CN';
    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.id = 'btn-resume';
    resumeBtn.className = 'sk-btn sk-btn--accent';
    resumeBtn.textContent = zh ? '继续' : 'RESUME';
    resumeBtn.addEventListener('click', (e) => { e.stopPropagation(); handleTogglePause(); });

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.id = 'btn-pause-restart';
    restartBtn.className = 'sk-btn';
    restartBtn.textContent = zh ? '重开' : 'RESTART';
    restartBtn.addEventListener('click', (e) => { e.stopPropagation(); handleStart(true); });

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.id = 'btn-pause-title';
    titleBtn.className = 'sk-btn';
    titleBtn.textContent = zh ? '标题' : 'TITLE';
    titleBtn.addEventListener('click', (e) => { e.stopPropagation(); handleReturnTitle(); });

    footer.append(resumeBtn, restartBtn, titleBtn);
    return true;
  },
  getNote: (st) =>
    st.lang === 'zh-CN'
      ? '操作：A/D 或滑动变道 · W/空格 跳跃 · S 滑铲 · T 画风 · V 视角 · M 静音'
      : 'Controls: A/D or Drag Steer · W/Space Jump · S Slide · T Look · V Cam · M Sound',
  onRequestClose: () => handleTogglePause(),
});

settingsModel.subscribe((st) => {
  applyLangToShell(st.lang);
});
applyLangToShell(settingsModel.getState().lang);

function openSettingsDrawer(open: boolean): void {
  settingsOpen = open;
  if (open) settingsSheet?.open();
  else settingsSheet?.close();
}

function handleStart(randomizeWeather = true): void {
  audio.unlock();
  if (!assetsReady) {
    pendingStart = true;
    return;
  }
  if (game.phase === 'title' || game.phase === 'gameover' || game.phase === 'paused') {
    if (randomizeWeather && game.phase === 'gameover') {
      applyWeather(pickRandomWeather(activeWeatherId), false);
    }
    introCamStartPos.copy(camera.position);
    introCamStartLook.copy(camLookCur);
    gameoverEl.classList.remove('visible');
    openSettingsDrawer(false);
    titleOverlay.classList.add('hidden');
    calloutTimer = 0;
    calloutEl.classList.remove('show');
    game.startIntroDrop();
    syncBodyStateClass();
    audio.playOink(0.92);
  }
}

function handleReturnTitle(): void {
  gameoverEl.classList.remove('visible');
  openSettingsDrawer(false);
  titleOverlay.classList.remove('hidden');
  calloutTimer = 0;
  calloutEl.classList.remove('show');
  triggerImpact(0);
  game.returnToTitle();
  seedTitleTraffic();
  camera.position.set(1.55, 2.38, -2.4);
  camLookCur.set(-1.25, 2.08, 10.5);
  syncBodyStateClass();
}

function handleTogglePause(): void {
  if (game.phase === 'playing') {
    game.setPaused(true);
    openSettingsDrawer(true);
    audio.setRumble(0, 46);
    syncBodyStateClass();
  } else if (game.phase === 'paused') {
    game.setPaused(false);
    openSettingsDrawer(false);
    audio.setRumble(0.06, 46 + game.currentSpeed * 1.15);
    syncBodyStateClass();
  } else {
    openSettingsDrawer(!settingsOpen);
  }
}

function setCameraMode(fpv: boolean): void {
  firstPerson = fpv;
  if (pig) {
    pig.fpvRig.visible = firstPerson && game.phase === 'playing';
    pig.root.visible = !(firstPerson && game.phase === 'playing');
  }
  const isComic = activeStyle === 'comic';
  setWeatherBeamOpacity(firstPerson ? 0 : (isComic ? activeWeather.comic.beamOpacity : activeWeather.beamOpacity));
  syncToggleLabels();
}

function toggleCameraMode(): void {
  setCameraMode(!firstPerson);
}

function cycleWeather(): void { applyWeather(nextWeather(activeWeatherId), true); }
function handleMute(): void {
  audio.unlock();
  audio.toggleMute();
  settingsModel.update({ sfxEnabled: !audio.isMuted() });
  syncToggleLabels();
}

function handleShare(): void {
  if (typeof __DISABLE_EXTERNAL_SHARE__ !== 'undefined' && __DISABLE_EXTERNAL_SHARE__) return;
  const m = Math.round(game.meters);
  const w = Math.round(game.weightKg);
  const lost = Math.max(0, START_WEIGHT_KG - w);
  const text = `Fell off a livestock truck at 140 kg → ran ${m}m in ${activeWeather.shortLabel} → shredded down to ${w} kg (-${lost} kg) 🐷🔥`;
  const url = 'https://brainrush.run/pig-highway/';
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener,noreferrer');
}

btnStart.addEventListener('click', (e) => { e.stopPropagation(); handleStart(false); });
btnRetry.addEventListener('click', (e) => { e.stopPropagation(); handleStart(true); });
btnShare.addEventListener('click', (e) => { e.stopPropagation(); handleShare(); });
btnGoTitle.addEventListener('click', (e) => { e.stopPropagation(); handleReturnTitle(); });
btnTopAction.addEventListener('click', (e) => { e.stopPropagation(); handleTogglePause(); });

renderer.domElement.addEventListener('pointerdown', () => {
  if (game.phase === 'title') handleStart(false);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.phase === 'playing') handleTogglePause();
});

// Continuous analog keyboard state (`A/D` / `←/→` held smoothly!)
const keysHeld = { left: false, right: false };
function syncSteerFromKeys(): void {
  const dir = (keysHeld.right ? 1 : 0) - (keysHeld.left ? 1 : 0);
  game.setSteerInput(dir);
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) e.preventDefault();
  audio.unlock();
  syncInputHints(false);

  if (code === 'KeyT') { toggleArtStyle(); return; }
  if (code === 'KeyV') { toggleCameraMode(); return; }
  if (code === 'KeyM') { handleMute(); return; }
  if (code === 'Escape' || code === 'KeyP') {
    if (game.phase === 'playing' || game.phase === 'paused') handleTogglePause();
    else if (settingsOpen) openSettingsDrawer(false);
    else if (game.phase === 'gameover' && code === 'Escape') handleReturnTitle();
    return;
  }

  if (game.phase === 'title' || game.phase === 'gameover') {
    if (code === 'KeyW') { cycleWeather(); return; }
    if (code === 'Space' || code === 'Enter') handleStart(game.phase === 'gameover');
    return;
  }

  if (code === 'KeyA' || code === 'ArrowLeft') { keysHeld.left = true; syncSteerFromKeys(); }
  if (code === 'KeyD' || code === 'ArrowRight') { keysHeld.right = true; syncSteerFromKeys(); }

  if (game.phase !== 'playing') return;
  if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') game.jump();
  if (code === 'KeyS' || code === 'ArrowDown' || code === 'ShiftLeft' || code === 'ShiftRight') game.setSlideHeld(true);
});

window.addEventListener('blur', () => {
  keysHeld.left = false;
  keysHeld.right = false;
  syncSteerFromKeys();
  game.setSlideHeld(false);
});

window.addEventListener('touchcancel', () => {
  touchActive = false;
  touchSliding = false;
  game.setTouchTargetX(null);
  game.setSlideHeld(false);
}, { passive: true });

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyA' || e.code === 'ArrowLeft') { keysHeld.left = false; syncSteerFromKeys(); }
  if (e.code === 'KeyD' || e.code === 'ArrowRight') { keysHeld.right = false; syncSteerFromKeys(); }
  if (['KeyS', 'ArrowDown', 'ShiftLeft', 'ShiftRight'].includes(e.code)) game.setSlideHeld(false);
});

// 1:1 CONTINUOUS MOBILE THUMB GLIDE (passive: false prevents iOS/Android browser swipe hijack!)
let touchStartX = 0;
let touchStartY = 0;
let touchStartPigX = 0;
let touchStartTime = 0;
let touchActive = false;
let touchMoved = false;
let touchSliding = false;
let touchId: number | null = null;

function isUiTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.closest('button, a, input, select')) return true;
  if (settingsOpen && el.closest('#pause-overlay')) return true;
  if (game.phase === 'gameover' && el.closest('#gameover')) return true;
  return false;
}

window.addEventListener('touchstart', (e) => {
  if (isUiTarget(e.target)) return;
  if (game.phase === 'title') {
    handleStart(false);
    return;
  }
  if (e.touches.length >= 2 && game.phase === 'playing') {
    e.preventDefault();
    game.setSlideHeld(true);
    touchSliding = true;
    return;
  }
  if (e.touches.length === 0) return;
  e.preventDefault();
  syncInputHints(true);
  const t0 = e.touches[0];
  touchId = t0.identifier;
  touchActive = true;
  touchMoved = false;
  touchSliding = false;
  touchStartX = t0.clientX;
  touchStartY = t0.clientY;
  touchStartPigX = game.pigX;
  touchStartTime = performance.now();
}, { passive: false });

window.addEventListener('touchmove', (e) => {
  if (!touchActive || e.touches.length === 0) return;
  if (game.phase !== 'playing' && game.phase !== 'intro_drop') return;
  e.preventDefault();
  let t0 = e.touches[0];
  for (let i = 0; i < e.touches.length; i++) {
    if (e.touches[i].identifier === touchId) { t0 = e.touches[i]; break; }
  }
  if (game.phase !== 'playing') {
    // Re-anchor smoothly if player placed finger during intro_drop
    touchStartX = t0.clientX;
    touchStartY = t0.clientY;
    touchStartPigX = game.pigX;
    return;
  }
  const dx = t0.clientX - touchStartX;
  const dy = t0.clientY - touchStartY;
  if (Math.hypot(dx, dy) > 8) touchMoved = true;

  const roadScale = (ROAD_HALF_PLAYABLE_X * 2) / Math.min(window.innerWidth, 420);
  game.setTouchTargetX(touchStartPigX + dx * roadScale);

  if (dy > 30 && Math.abs(dy) > Math.abs(dx) * 0.72) {
    if (!touchSliding) {
      touchSliding = true;
      game.setSlideHeld(true);
    }
  } else if (touchSliding && dy < 14) {
    touchSliding = false;
    game.setSlideHeld(false);
  }
}, { passive: false });

window.addEventListener('touchend', (e) => {
  if (e.touches.length > 0) return;
  if (!touchActive) {
    if (touchSliding) { touchSliding = false; game.setSlideHeld(false); }
    return;
  }
  const ch = e.changedTouches[0];
  const dy = ch ? ch.clientY - touchStartY : 0;
  const dtMs = performance.now() - touchStartTime;
  touchActive = false;
  touchId = null;
  game.setTouchTargetX(null);
  if (touchSliding) { touchSliding = false; game.setSlideHeld(false); }
  if (game.phase === 'playing') {
    if (dy < -28 && dtMs < 360) game.jump();
    else if (!touchMoved && dtMs < 240) game.jump();
  }
}, { passive: true });

function handleViewportResize(): void {
  const w = Math.max(1, app.clientWidth || window.innerWidth);
  const h = Math.max(1, app.clientHeight || window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  setToonResolution(w, h);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w * 0.5, h * 0.5);
}

new ResizeObserver(handleViewportResize).observe(app);
window.visualViewport?.addEventListener('resize', handleViewportResize);

function computeAdaptiveFov(baseFovDeg: number): number {
  const aspect = Math.max(0.42, camera.aspect);
  if (aspect >= 1.0) return baseFovDeg;
  const minHFovRad = (72 * Math.PI) / 180;
  const neededVFovDeg = ((2 * Math.atan(Math.tan(minHFovRad / 2) / aspect)) * 180) / Math.PI;
  return Math.min(94, Math.max(baseFovDeg, neededVFovDeg));
}

let passGustShake = 0;
let underShadowDim = 0;

// REAL 3D Vehicle Collision Zones + aerodynamic slipstream gust & shadow blackout!
function updateTraffic(dt: number): void {
  const scrollSpeed = game.worldScrollSpeed;
  const prof = game.physics;
  let maxShadowDim = 0;

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (game.phase === 'title') {
      const speed = Math.max(22, o.ownSpeed + 6);
      o.z -= speed * dt;
      if (o.z < -22) {
        o.z = 98 + (Math.abs(o.x) * 4.5);
      }
      o.mesh.position.set(o.x, 0, o.z);
      if (o.wheels.length > 0) {
        const wr = (speed / 0.42) * dt;
        for (const w of o.wheels) w.rotation.x += wr;
      }
      continue;
    }

    const closingSpeed = scrollSpeed + o.ownSpeed;
    o.z += closingSpeed * dt;
    o.mesh.position.set(o.x, 0, o.z);

    if (o.wheels.length > 0 && o.ownSpeed > 0) {
      const wr = (o.ownSpeed / 0.42) * dt;
      for (const w of o.wheels) w.rotation.x += wr;
    }

    if (o.z > 28 && game.phase === 'playing') {
      scene.remove(o.mesh);
      releaseObstacle(o);
      obstacles.splice(i, 1);
      continue;
    }

    if (game.phase !== 'playing') continue;

    const pigHalfW = prof.standHalfW;
    const pigHeight = game.slideBlend > 0.35 ? prof.slideHeight : prof.standHeight;
    const dx = Math.abs(game.pigX - o.x);
    const dz = Math.abs(game.pigZ - o.z);

    // Aerodynamic slipstream gust & looming shadow blackout when heavy oncoming vehicles roar past!
    if (o.ownSpeed > 0 && dz < o.halfLen + 5.0 && dx < o.halfW + pigHalfW + 1.45) {
      const prox = Math.max(0, 1 - Math.max(0, dx - o.halfW) / 1.65);
      const zProx = Math.max(0, 1 - dz / (o.halfLen + 5.0));
      const gustPower = o.kind === 'semi' || o.kind === 'livestock' ? 1.0 : o.kind === 'van' ? 0.65 : 0.42;
      const gust = prox * zProx * gustPower;
      if (gust > 0.08) {
        passGustShake = Math.max(passGustShake, gust * 0.55);
        // Gentle real aerodynamic tug sideways away from flank (noticeable without feeling unfair)
        const awayDir = game.pigX >= o.x ? 1 : -1;
        game.latVel += awayDir * gust * (1.2 + prof.fatness * 0.8) * dt * 6.0;
        if (o.kind === 'semi' || o.kind === 'livestock') {
          maxShadowDim = Math.max(maxShadowDim, prox * zProx * 0.72);
        }
      }
    }

    const inZ = dz < o.halfLen + 0.30;
    const inX = dx < o.halfW + pigHalfW - 0.12;

    if (inZ && inX) {
      if (o.jumpable) {
        if (!canClearObstacle(game.pigY, o.topY, 0.10)) {
          game.triggerCrash();
        } else if (!o.vaulted) {
          o.vaulted = true;
          o.nearMissed = true;
          game.registerCloseCall(o.kind === 'sedan' ? 'vault' : 'close', game.pigX, game.pigY);
        }
      } else if (o.clearanceY > 0) {
        // HIGH-CHASSIS SEMI: separate left/right wheel-pair collision zones vs central belly-slide tunnel!
        const hitLeftOrRightWheels = dx + pigHalfW * 0.65 > 0.92;
        if (hitLeftOrRightWheels) {
          // Brushed or slammed into the actual outer tires/side struts!
          if (dx > 0.88 && game.pigY < 1.0) game.triggerCrash();
          else if (game.pigY + pigHeight > o.clearanceY + 0.08) game.triggerCrash();
        } else if (game.pigY + pigHeight > o.clearanceY + 0.08) {
          game.triggerCrash();
        } else if (!o.underSlid && dz < 1.3) {
          o.underSlid = true;
          game.registerCloseCall('under_semi', game.pigX, game.pigY);
        }
      } else {
        game.triggerCrash();
      }
    } else if (!o.nearMissed && o.z > -0.6 && o.z < o.halfLen + 1.3 && dx < o.halfW + pigHalfW + 0.90) {
      o.nearMissed = true;
      game.registerCloseCall('close', game.pigX, game.pigY);
    }
  }

  underShadowDim += (maxShadowDim - underShadowDim) * Math.min(1, dt * 14);
  passGustShake = Math.max(0, passGustShake - dt * 2.8);
  const baseKey = activeStyle === 'comic' ? activeWeather.comic.keyIntensity : activeWeather.keyIntensity;
  sunsetKey.intensity = baseKey * (1 - underShadowDim);
}

function updateRoadLights(): void {
  road.clearLights();
  road.clearTireWakes();
  let idx = 0;

  if (game.truckZ < 68 && game.truckZ > -30) {
    road.setLight(idx++, game.truckX - 0.96, 1.0, game.truckZ - 2.8, 18, 1.0, 0.22, 0.16);
    road.setLight(idx++, game.truckX + 0.96, 1.0, game.truckZ - 2.8, 18, 1.0, 0.22, 0.16);
  }

  nearLightScratch.length = 0;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (o.z < 20 && o.z > -95) nearLightScratch.push(o);
  }
  nearLightScratch.sort((a, b) => Math.abs(a.z) - Math.abs(b.z));

  let wakeIdx = 0;
  for (let i = 0; i < nearLightScratch.length && idx < 8; i++) {
    const o = nearLightScratch[i];
    road.setLight(
      idx++, o.x, o.kind === 'semi' ? 1.55 : 0.85, o.z + o.headlightZ,
      o.lightIntensity, o.lightColor[0], o.lightColor[1], o.lightColor[2],
    );
    // Feed oncoming moving vehicles into wet-road dry tire-track wake shader!
    if (o.ownSpeed > 0 && wakeIdx < 8) {
      const halfTrack = o.kind === 'semi' ? 1.18 : o.kind === 'van' ? 1.04 : 0.92;
      road.setTireWake(wakeIdx++, o.x, o.z, halfTrack);
    }
  }

  const lamps = roadside.getNearestStreetlights(12 - idx);
  for (let i = 0; i < lamps.length && idx < 12; i++) {
    const l = lamps[i];
    road.setLight(idx++, l.x, l.y, l.z, 26, 1.0, 0.68, 0.28);
  }
}

const camPosTarget = new Vector3(1.55, 2.38, -2.4);
const camLookTarget = new Vector3(-1.25, 2.08, 10.5);
const camLookCur = new Vector3(-1.25, 2.08, 10.5);
const orbitPosScratch = new Vector3();
const orbitLookScratch = new Vector3();

function updateCamera(dt: number): void {
  const t = game.simTime;
  const shakeX = (Math.random() - 0.5) * game.screenShake * 0.52;
  const shakeY = (Math.random() - 0.5) * game.screenShake * 0.52;
  const isPortrait = camera.aspect < 0.85;

  if (game.phase === 'title') {
    // Dynamic 3/4 hero chase shot: towering livestock semi right, bandana pig peeking right at us,
    // oncoming traffic headlights blazing past on the left, wide-open dusk sky above!
    const pullZ = isPortrait ? -4.5 : -1.85;
    const pullX = isPortrait ? 0.55 : 1.42;
    const pullY = isPortrait ? 2.48 : 2.26;
    const breatheX = Math.sin(t * 0.55) * 0.22;
    const breatheY = Math.sin(t * 0.92) * 0.06;
    camPosTarget.set(pullX + breatheX, pullY + breatheY, pullZ);
    camLookTarget.set(isPortrait ? -1.55 : -1.25, isPortrait ? 2.22 : 2.10, 10.2);
    camera.fov += (computeAdaptiveFov(isPortrait ? 58 : 54) - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
    camera.position.lerp(camPosTarget, Math.min(1, dt * 6));
    camLookCur.lerp(camLookTarget, Math.min(1, dt * 6));
    camera.lookAt(camLookCur);
    if (pig) {
      pig.fpvRig.visible = false;
      pig.root.visible = true;
    }
    return;
  }

  if (game.phase === 'intro_drop') {
    const theta = game.orbitAngle;
    const orbitProgress = Math.max(0, Math.min(1, theta / Math.PI));
    const endZ = isPortrait ? 2.45 : 1.85;
    const endY = isPortrait ? 0.96 : 0.78;
    const endXOff = isPortrait ? 0.18 : 0.24;
    const radius = (isPortrait ? 5.6 : 4.4) * (1 - orbitProgress * 0.56) + endZ * orbitProgress * 0.56;
    const archY = (2.25 + Math.sin(theta) * 0.45) * (1 - orbitProgress * orbitProgress) + endY * (orbitProgress * orbitProgress);
    orbitPosScratch.set(
      game.pigX + Math.sin(theta) * radius + endXOff * orbitProgress,
      archY,
      game.pigZ - Math.cos(theta) * radius,
    );
    orbitLookScratch.set(
      game.pigX * (0.55 + orbitProgress * 0.39),
      (game.pigY * 0.35 + 1.05) * (1 - orbitProgress) + (0.74 + game.pigY * 0.22) * orbitProgress,
      game.pigZ + Math.cos(theta) * 24.0,
    );
    const b = Math.max(0, Math.min(1, game.introTime / 0.48));
    const blend = b * b * (3 - 2 * b);
    camera.position.lerpVectors(introCamStartPos, orbitPosScratch, blend);
    camera.position.x += shakeX;
    camera.position.y += shakeY;
    camLookCur.lerpVectors(introCamStartLook, orbitLookScratch, blend);
    const targetIntroFov = 60 + orbitProgress * 16;
    camera.fov += (computeAdaptiveFov(targetIntroFov) - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
    camera.lookAt(camLookCur);
    if (pig) {
      pig.fpvRig.visible = false;
      pig.root.visible = true;
    }
    return;
  }

  if (firstPerson && game.phase === 'playing') {
    if (pig) {
      pig.fpvRig.visible = true;
      // Keep 1P snout + floppy ears cleanly nestled along bottom screen edge across portrait & desktop!
      const rigScale = isPortrait ? 0.68 : 1.0;
      pig.fpvRig.scale.setScalar(rigScale);
      pig.fpvRig.position.z = isPortrait ? -0.06 : 0.0;
      pig.root.visible = false;
    }
    const gustX = (Math.random() - 0.5) * passGustShake * 0.12;
    const gustY = (Math.random() - 0.5) * passGustShake * 0.08;
    // True pig-snout POV (`0.42m` standing, `0.22m` sliding, `FOV 80°–94°`!)
    camera.position.set(
      game.pigX + shakeX * 0.45 + gustX,
      game.pigY + 0.42 - game.slideBlend * 0.20 + shakeY * 0.45 + gustY,
      0.0,
    );
    camera.lookAt(game.pigX * 0.96, 0.58 + game.pigY * 0.15 - game.slideBlend * 0.14, -28);
    camera.rotation.z += Math.max(-0.085, Math.min(0.085, -game.latVel * 0.009));
    camera.fov += (computeAdaptiveFov(80 + game.physics.leanness * 14 + fovPunch + passGustShake * 2.4) - camera.fov) * Math.min(1, dt * 8);
    camera.updateProjectionMatrix();
    return;
  }

  if (pig) {
    pig.fpvRig.visible = false;
    pig.root.visible = true;
  }
  const baseSpeedFov = 76 + game.physics.leanness * 12 + fovPunch + passGustShake * 2.4;
  camera.fov += (computeAdaptiveFov(baseSpeedFov) - camera.fov) * Math.min(1, dt * 7);
  camera.updateProjectionMatrix();

  if (game.phase === 'gameover') {
    camPosTarget.set(game.pigX + Math.sin(t * 0.6) * 2.0 + 2.4, 2.85, isPortrait ? 7.6 : 5.8);
    camLookTarget.set(game.pigX, 0.65, -2.5);
  } else {
    // Visceral, tight, low-angle over-shoulder 3P chase cam (z≈+1.95m, y≈0.98m, FOV≈76°)!
    // Player sees the 140→52 kg red-bandana pig (full body + ears + headband) skidding through oncoming motorway traffic from frame 1!
    camPosTarget.set(
      game.pigX * (isPortrait ? 0.92 : 0.96) + (isPortrait ? 0.22 : 0.30),
      (isPortrait ? 1.14 : 0.98) - game.slideBlend * 0.24 + game.pigY * 0.28,
      (isPortrait ? 2.55 : 1.95) - game.physics.leanness * 0.14,
    );
    camLookTarget.set(game.pigX * 0.94, (isPortrait ? 0.84 : 0.80) + game.pigY * 0.22, -26.0);
  }

  const speedJitter = game.phase === 'playing' ? (0.010 + game.physics.leanness * 0.014 + passGustShake * 0.08) : 0;
  camera.position.lerp(camPosTarget, Math.min(1, dt * 10));
  camera.position.x += shakeX + (Math.random() - 0.5) * speedJitter;
  camera.position.y += shakeY + (Math.random() - 0.5) * speedJitter * 0.7;
  camLookCur.lerp(camLookTarget, Math.min(1, dt * 12));
  camera.lookAt(camLookCur);
  if (game.phase === 'playing') {
    camera.rotation.z += Math.max(-0.075, Math.min(0.075, -game.latVel * 0.0068));
  }
}

function updateHUD(dt: number): void {
  const inRun = game.phase === 'playing' || (game.phase === 'intro_drop' && game.orbitAngle > Math.PI * 0.78);
  hudEl.classList.toggle('visible', inRun);

  const showPauseIcon = game.phase === 'playing';
  icoGear.style.display = showPauseIcon ? 'none' : 'block';
  icoPause.style.display = showPauseIcon ? 'block' : 'none';
  btnTopAction.setAttribute('aria-label', showPauseIcon ? 'Pause game' : 'Settings');

  if (inRun) {
    const prof = game.physics;
    const w = Math.round(game.weightKg);
    hudMeters.textContent = `${Math.round(game.meters)} m`;
    hudWeight.textContent = `${w} KG`;
    hudWeight.classList.toggle('lean', w <= 85);
    hudClose.textContent = `CLOSE ${game.closeCount}`;
    const wxTag =
      activeWeatherId === 'sunny' ? ' · 1.35× BURN'
      : activeWeatherId === 'fog' ? ' · 1.5× CLOSE'
      : game.isInPuddle ? ' · PUDDLE DRAG'
      : '';
    tierBadge.textContent = `${getWeightTierLabel(game.weightKg)} · ${prof.jumpTierLabel}${wxTag}`;
  }

  if (calloutTimer > 0) {
    calloutTimer -= dt;
    if (calloutTimer <= 0) calloutEl.classList.remove('show');
  }

  const combinedFlash = Math.max(game.flashAlpha, lightningFlash * 0.24);
  flashEl.style.opacity = combinedFlash > 0.01 ? combinedFlash.toFixed(3) : '0';

  const speedLineAmt =
    activeStyle === 'comic' && game.phase === 'playing'
      ? Math.max(0, Math.min(0.48, 0.08 + game.physics.leanness * 0.34 + (game.slideBlend > 0.25 ? 0.14 : 0) + (impactTimer > 0 ? 0.2 : 0)))
      : 0;
  document.documentElement.style.setProperty('--speedline-opacity', speedLineAmt.toFixed(3));

  if (stampTimer > 0) {
    stampTimer -= dt;
    if (stampTimer <= 0) impactStampEl.classList.remove('show');
  }
  if (fovPunch > 0.01) fovPunch *= Math.exp(-11.0 * dt);
  else fovPunch = 0;

  if (impactTimer > 0) {
    impactTimer = Math.max(0, impactTimer - dt);
  }
  const turboPulse =
    activeStyle === 'comic' && game.phase === 'playing' && game.weightKg < 75
      ? 0.0022 + Math.sin(game.simTime * 14) * 0.0008
      : 0;
  if (impactPass) {
    const u = impactTimer > 0 ? Math.max(0, impactTimer / impactDuration) : 0;
    const isComic = activeStyle === 'comic';
    impactPass.uniforms.uTime.value = game.simTime;
    impactPass.uniforms.uComicMode.value = isComic ? 1.0 : 0.0;
    impactPass.uniforms.uSplit.value =
      turboPulse + u * impactStrength * (isComic ? 0.016 : 0.0048);
    impactPass.uniforms.uPosterize.value = isComic ? Math.pow(u, 1.35) * impactStrength : 0.0;
    impactPass.uniforms.uEdgeInk.value = u * impactStrength + (isComic && game.weightKg < 75 ? 0.22 : 0);
  }
  if (impactTimer <= 0) impactStrength = 0;
}

const feedHost = getPigFeedHost();
if ((typeof __DISABLE_EXTERNAL_SHARE__ !== 'undefined' && __DISABLE_EXTERNAL_SHARE__) || feedHost?.disableExternalShare) {
  btnShare.style.display = 'none';
}
if (feedHost?.storage) {
  game.setStorage(feedHost.storage);
}

let hostPaused = false;
let lastTime = performance.now();
const fallbackPigPos = new Vector3();

function animate(now: number): void {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastTime) * 0.001);
  lastTime = now;

  if (game.phase === 'paused' || hostPaused) {
    if (!hostPaused) {
      if (composer) composer.render();
      else renderer.render(scene, camera);
    }
    return;
  }

  feedHost?.onStep?.(rawDt);
  const effDt = game.step(rawDt);
  const scrollSpeed = game.worldScrollSpeed;
  const speedMag = game.currentSpeed;
  const prof = game.physics;

  if (activeWeather.hasLightning) {
    lightningTimer -= rawDt;
    if (lightningTimer <= 0) {
      lightningTimer = 4.2 + Math.random() * 5.8;
      lightningFlash = 1.0;
    }
    lightningFlash = Math.max(0, lightningFlash - rawDt * 3.8);
    sky.setLightning(lightningFlash);
    setToonLightning(lightningFlash * 0.85);
  } else {
    lightningFlash = 0;
    setToonLightning(0);
  }

  if (heroTruck) {
    heroTruck.root.position.set(game.truckX, 0, game.truckZ);
    heroTruck.root.visible = game.truckZ < 240 && game.truckZ > -30;
    heroTruck.update(effDt, speedMag, game.simTime, game.tailgateAngle, game.truckBumpOffset);
  }

  if (pig) {
    pig.root.position.set(game.pigX, game.pigY, game.pigZ);
    // In title, pig faces -Z (straight back at the player peeking over the rear wooden slats!).
    // During intro_drop, it tumbles backward onto the road already aligned toward -Z oncoming traffic!
    pig.root.rotation.y = 0;

    const pigMode =
      game.phase === 'title' ? 'truck_idle'
      : game.phase === 'gameover' ? 'crashed'
      : game.phase === 'intro_drop'
        ? (game.introTime < INTRO_BUMP_TIME ? 'truck_idle'
          : game.introTime < INTRO_DROP_END ? 'tumble'
          : game.introTime < INTRO_SLIDE_END ? 'belly_slide'
          : 'running')
        : 'running';

    pig.update(effDt, {
      fatness: prof.fatness,
      trotCadence: prof.trotCadence,
      leanMaxRad: prof.leanMaxRad,
      time: game.simTime,
      speed: speedMag,
      y: game.pigY,
      latVel: game.latVel,
      isSliding: game.isSliding,
      slideBlend: game.slideBlend,
      isAirborne: game.isAirborne,
      mode: pigMode,
      tumbleProgress: Math.max(0, Math.min(1, (game.introTime - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME))),
    });
  }

  if (game.phase === 'title' && heroTruck) {
    // Periodic warning sparks from the loose tailgate latch telegraph the drop before a single click!
    titleSparkTimer -= rawDt;
    if (titleSparkTimer <= 0) {
      titleSparkTimer = 1.15 + Math.random() * 1.45;
      const sp = new Vector3();
      heroTruck.latchSparkAnchor.getWorldPosition(sp);
      particles.emitSparks(sp.x, sp.y, sp.z, 7);
    }
  }

  if (game.phase === 'playing' && !game.isAirborne) {
    sprayEmitTimer -= rawDt;
    if (sprayEmitTimer <= 0) {
      sprayEmitTimer = game.isInPuddle ? 0.022 : (game.slideBlend > 0.3 || game.isSkidding ? 0.032 : 0.095);
      const sprayCount = game.isInPuddle ? 8 : (game.slideBlend > 0.3 || game.isSkidding ? 5 : 2);
      particles.emitSplash(game.pigX, 0.04, game.pigZ + 0.35, sprayCount, game.isInPuddle ? 0.56 : 0.28, false);
    }
    sweatEmitTimer -= rawDt;
    if (sweatEmitTimer <= 0) {
      // Sunny heat sweat buff -> extra visible sweat droplets!
      sweatEmitTimer = activeWeatherId === 'sunny' ? 0.11 : 0.24;
      particles.emitSweat(game.pigX, game.pigY + 0.45, game.pigZ, activeWeatherId === 'sunny' ? 4 : 2);
    }
  }

  roadside.update(effDt, scrollSpeed);
  updateTraffic(effDt);
  particles.update(effDt, scrollSpeed);
  comicFx.update(effDt);

  updateCamera(rawDt);
  sky.update(effDt, camera.position);
  road.update(effDt, scrollSpeed, camera.position, pig ? pig.root.position : fallbackPigPos);
  updateRoadLights();

  audio.setRumble(game.phase === 'gameover' ? 0.01 : game.phase === 'title' ? 0.045 : 0.06, 46 + speedMag * 1.15);

  road.renderReflection(renderer, scene, camera, app.clientWidth || window.innerWidth, app.clientHeight || window.innerHeight);
  const needComposer = composer && (quality.enableBloom || activeStyle === 'comic' || impactTimer > 0);
  if (needComposer) composer!.render();
  else renderer.render(scene, camera);

  updateHUD(rawDt);
}

// Frame 1 renders IMMEDIATELY (wet motorway + sky + scrolling gantries) before GLBs arrive!
updateCamera(0.016);
sky.update(0.016, camera.position);
road.update(0.016, game.worldScrollSpeed, camera.position, fallbackPigPos);
renderer.render(scene, camera);
setBootProgress(20);
requestAnimationFrame(animate);

// Lazy-import EffectComposer / UnrealBloomPass / OutputPass AFTER Frame 1 renders!
window.setTimeout(initPostProcessingAsync, 0);

// Deterministic verification hook
(window as unknown as { __PIG_DEBUG__?: unknown }).__PIG_DEBUG__ = {
  getState: () => ({
    phase: game.phase,
    style: activeStyle,
    weather: activeWeatherId,
    meters: Math.round(game.meters),
    weightKg: Number(game.weightKg.toFixed(1)),
    pigX: Number(game.pigX.toFixed(2)),
    orbitAngle: Number(game.orbitAngle.toFixed(2)),
    jumpTier: game.physics.jumpTier,
    quality: quality.tier,
    assetsReady,
    bootDismissed,
    composerReady: Boolean(composer),
    cameraMode: firstPerson ? '1p' : '3p',
    pigVisible: Boolean(pig && (pig.root.visible || (pig.fpvRig.visible && pig.fpvRig.children.length > 0))),
  }),
  setCameraMode: (fpv: boolean) => {
    setCameraMode(fpv);
  },
  setStyle: (style: ArtStyle) => {
    setArtStyle(style, false, false);
  },
  setWeather: (id: WeatherId, triggerLightning = false) => {
    applyWeather(id, false);
    if (triggerLightning) { lightningFlash = 0.85; sky.setLightning(0.85); setToonLightning(0.7); }
  },
  setIntroOrbit: (introTime: number, orbitRad: number, pigY = 0.4) => {
    particles.clearBursts();
    titleOverlay.classList.add('hidden');
    gameoverEl.classList.remove('visible');
    game.phase = 'intro_drop';
    game.introTime = introTime;
    game.orbitAngle = orbitRad;
    game.tailgateAngle = 1.68;
    game.truckZ = 14.5;
    game.pigX = -1.6;
    game.pigY = pigY;
    game.pigZ = 0;
    syncBodyStateClass();
    seedRevealTraffic();
  },
  stageGameplay: (weightKg: number, meters: number, closeCount: number, xPos = -1.6, slide = false) => {
    particles.clearBursts();
    gameoverEl.classList.remove('visible');
    openSettingsDrawer(false);
    titleOverlay.classList.add('hidden');
    game.forcePlaying(weightKg, meters);
    game.closeCount = closeCount;
    game.pigX = xPos;
    game.slideTimer = slide ? 0.8 : 0;
    game.slideBlend = slide ? 1 : 0;
    clearAllObstacles();
    // Dense looming motorway pack: twin towering semis + flanking van/sedans filling horizon!
    const o1 = acquireObstacle('semi', -1.6, -21, 2);
    const o2 = acquireObstacle('sedan', 1.6, -16, 1);
    const o3 = acquireObstacle('van', -4.8, -26, 3);
    const o4 = acquireObstacle('semi', 4.8, -29, 4);
    const o5 = acquireObstacle('sedan', -1.6, -38, 5);
    obstacles.push(o1, o2, o3, o4, o5);
    scene.add(o1.mesh, o2.mesh, o3.mesh, o4.mesh, o5.mesh);
    syncBodyStateClass();
    if (closeCount > 0) {
      showCallout('UNDER IT +10  -4.6KG');
      particles.emitShards(xPos, 0.8, -1.8, 32, 1.25);
      comicFx.pop('CRASH', xPos + 1.55, 2.05, -2.2, 'flash', 3.8, 2.4);
      comicFx.pop('-4.6 KG', xPos - 1.65, 2.5, -2.4, 'white', 2.8, 2.4);
      comicFx.pop('SKRRR', xPos + 0.4, 1.25, -1.2, 'dark', 2.9, 2.4);
    } else if (weightKg >= 120) {
      particles.emitShards(xPos, 0.7, -1.8, 18, 1.0);
      comicFx.pop('BOOM', xPos + 1.65, 2.0, -2.2, 'dark', 3.4, 2.4);
    }
  },
  triggerImpact: (strength = 0.9, durationSec = 0.18, word?: string) => {
    triggerImpact(strength, durationSec, word);
  },
  stageGameOver: (meters: number, weightKg: number, closeCount: number) => {
    titleOverlay.classList.add('hidden');
    game.forcePlaying(weightKg, meters);
    game.closeCount = closeCount;
    game.triggerCrash();
  },
};

// Load ONLY pig.glb + semi.glb with real byte-level progress, then dissolve the loading curtain the exact moment they appear!
const priority = await loadPriorityAssets((pct) => setBootProgress(pct));
initPriorityVehicleAssets(priority);

heroTruck = new LivestockTruck();
heroTruck.root.rotation.y = Math.PI;
scene.add(heroTruck.root);

pig = new HeroPig(priority.pig);
scene.add(pig.root);
camera.add(pig.fpvRig);

// Position immediately so the very next painted frame shows the full towering livestock semi + herd!
heroTruck.root.position.set(game.truckX, 0, game.truckZ);
heroTruck.update(0.016, game.currentSpeed, game.simTime, game.tailgateAngle, game.truckBumpOffset);
pig.root.position.set(game.pigX, game.pigY, game.pigZ);
pig.root.rotation.y = 0;
pig.update(0.016, {
  fatness: game.physics.fatness,
  trotCadence: game.physics.trotCadence,
  leanMaxRad: game.physics.leanMaxRad,
  time: game.simTime,
  speed: game.currentSpeed,
  y: game.pigY,
  latVel: game.latVel,
  isSliding: false,
  slideBlend: 0,
  isAirborne: false,
  mode: 'truck_idle',
  tumbleProgress: 0,
});
assetsReady = true;
renderer.render(scene, camera);
dismissBootLoader();

feedHost?.onAttach?.({
  startDemo: () => {
    particles.clearBursts();
    gameoverEl.classList.remove('visible');
    openSettingsDrawer(false);
    titleOverlay.classList.add('hidden');
    calloutTimer = 0;
    calloutEl.classList.remove('show');
    game.setSaveEnabled(false);
    game.forcePlaying(START_WEIGHT_KG, 0);
    syncBodyStateClass();
  },
  startHuman: (continueRun: boolean) => {
    game.setSaveEnabled(true);
    gameoverEl.classList.remove('visible');
    openSettingsDrawer(false);
    titleOverlay.classList.add('hidden');
    if (!continueRun || game.phase !== 'playing') {
      game.forcePlaying(START_WEIGHT_KG, 0);
    }
    syncBodyStateClass();
  },
  setPaused: (p: boolean) => {
    hostPaused = p;
    if (p) audio.setRumble(0, 46);
  },
  setMuted: (m: boolean) => {
    if (audio.isMuted() !== m) audio.toggleMute();
    settingsModel.update({ sfxEnabled: !m });
    syncToggleLabels();
  },
  unlockAudio: () => {
    audio.unlock();
  },
  setSteer: (dir: number) => game.setSteerInput(dir),
  jump: () => game.jump(),
  setSlideHeld: (held: boolean) => game.setSlideHeld(held),
  getState: () => ({
    phase: game.phase,
    meters: Math.round(game.meters),
    weightKg: game.weightKg,
    bestMeters: game.best.bestMeters,
    closeCount: game.closeCount,
    pigX: game.pigX,
    isAirborne: game.isAirborne,
    isSliding: game.isSliding,
    assetsReady,
    audioMuted: audio.isMuted(),
    obstacles: obstacles.map((o) => ({
      kind: o.kind,
      x: o.x,
      z: o.z,
      halfW: o.halfW,
      halfLen: o.halfLen,
      jumpable: o.jumpable,
      clearanceY: o.clearanceY,
    })),
  }),
});
feedHost?.onReady?.();

if (pendingStart) {
  pendingStart = false;
  handleStart(false);
}

  const o = acquireObstacle('semi', 0, -200, 1);
  releaseObstacle(o);
  const ob = acquireObstacle('barrier', 0, -200, 1);
  releaseObstacle(ob);
  // Refresh title oncoming parade once priority semi.glb is ready (zero barrier fallback!)
  if (game.phase === 'title') seedTitleTraffic();

// Stream sedan, suv, van + real PBR asphalt/concrete maps silently in the background!
loadBackgroundAssets()
  .then((bg) => {
    initBackgroundVehicleAssets(bg);
    road.setPbrMaps(bg.asphalt);
    roadside.setConcretePbr(bg.concrete);
    for (const kind of ['sedan', 'van'] as const) {
      const tmp = acquireObstacle(kind, 0, -200, 1);
      releaseObstacle(tmp);
    }
    // Upgrade title oncoming parade immediately to real sedans & vans once streamed!
    if (game.phase === 'title') seedTitleTraffic();
    renderer.compile(scene, camera);
  })
  .catch((err) => console.warn('Background vehicle/PBR stream skipped:', err));
} // end boot()

boot().catch((err) => {
  console.error('HIGHWAY PIG boot failed:', err);
  dismissBootLoader();
  btnStart.textContent = 'TAP TO RETRY';
  btnStart.addEventListener('click', () => window.location.reload(), { once: true });
});
