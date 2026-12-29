/**
 * HIGHWAY PIG — Main Three.js WebGL2 Entry (`src/main.ts`).
 * Wires:
 * - 4 randomized weather presets (`storm`, `twilight`, `sunny`, `fog`) + lightning flashes
 * - Real-time planar-reflective wet asphalt highway (switches smoothly to dry glare in sunny!)
 * - Exact Subway Surfers-style 180° orbit truck-drop intro (ZERO black screen, ZERO cut!)
 * - Pure exponential `weightEngine` driving 140 kg -> 52 kg morphing, 3 jump tiers, hitbox & tempo
 * - Adaptive quality + selective bloom + ACESFilmicToneMapping + procedural WebAudio SFX
 */
import {
  ACESFilmicToneMapping,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import {
  INTRO_BUMP_TIME,
  INTRO_DROP_END,
  INTRO_SLIDE_END,
  LANE_CENTERS,
  START_WEIGHT_KG,
  getWeightTierLabel,
} from './config';
import { PigAudio } from './audio/sfx';
import { PigGameState } from './game';
import { HeroPig } from './view/pig';
import { HighwayParticles } from './world/particles';
import { detectQualityProfile } from './world/quality';
import { WetHighwayRoad } from './world/road';
import { HighwayRoadside } from './world/roadside';
import { TitleHighwaySign } from './world/signs';
import { TwilightSky } from './world/sky';
import { LivestockTruck, createObstacle, type VehicleObstacle } from './world/traffic';
import {
  WEATHER_PRESETS,
  nextWeather,
  pickRandomWeather,
  type WeatherId,
} from './world/weather';

const app = document.getElementById('app')!;
const titleOverlay = document.getElementById('title-overlay')!;
const btnStart = document.getElementById('btn-start')!;
const btnRetry = document.getElementById('btn-retry')!;
const btnWeather = document.getElementById('btn-weather')!;
const btnCam = document.getElementById('btn-cam')!;
const btnMute = document.getElementById('btn-mute')!;
const hudEl = document.getElementById('hud')!;
const hudMeters = document.getElementById('hud-meters')!;
const hudWeight = document.getElementById('hud-weight')!;
const hudWeightFill = document.getElementById('hud-weight-fill')!;
const hudClose = document.getElementById('hud-close')!;
const calloutEl = document.getElementById('callout')!;
const tierBadge = document.getElementById('tier-badge')!;
const flashEl = document.getElementById('flash')!;
const gameoverEl = document.getElementById('gameover')!;
const goTag = document.getElementById('go-tag')!;
const goTitle = document.getElementById('go-title')!;
const goMeters = document.getElementById('go-meters')!;
const goLost = document.getElementById('go-lost')!;
const goBest = document.getElementById('go-best')!;
const goLightest = document.getElementById('go-lightest')!;

const quality = detectQualityProfile();
// Start on iconic Wet Twilight on first frame; every subsequent run randomizes across all 4 presets!
let activeWeatherId: WeatherId = 'twilight';
let activeWeather = WEATHER_PRESETS[activeWeatherId];

const renderer = new WebGLRenderer({
  antialias: quality.tier !== 'low',
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(quality.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = activeWeather.exposure;
renderer.shadowMap.enabled = quality.tier !== 'low';
renderer.localClippingEnabled = false;
app.appendChild(renderer.domElement);

const scene = new Scene();
const fog = new FogExp2(activeWeather.fogColor, activeWeather.fogDensity);
scene.fog = fog;

const camera = new PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.12, 460);
// Initialize directly behind the Title livestock truck bumper so frame 1 is instantly movie-poster crisp!
camera.position.set(1.05, 2.75, -4.6);
camera.lookAt(-0.35, 1.95, 16.5);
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

const sky = new TwilightSky(scene, renderer, activeWeather);
const road = new WetHighwayRoad(scene, quality, activeWeather.fogColor, activeWeather.fogDensity);
const roadside = new HighwayRoadside(scene);
const titleSign = new TitleHighwaySign(scene);
const particles = new HighwayParticles(scene, quality.rainCount, quality.sprayMaxParticles);
const heroTruck = new LivestockTruck();
// Truck drives toward +Z during Title & Intro, so rear slatted tailgate & OINK 140 face -Z camera!
heroTruck.root.rotation.y = Math.PI;
scene.add(heroTruck.root);

const pig = new HeroPig();
scene.add(pig.root);
camera.add(pig.fpvRig);

let composer: EffectComposer | null = null;
let bloomPass: UnrealBloomPass | null = null;
if (quality.enableBloom) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new Vector2(window.innerWidth * 0.5, window.innerHeight * 0.5),
    activeWeather.bloomStrength,
    0.36,
    activeWeather.bloomThreshold,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}

let lightningTimer = 4.5;
let lightningFlash = 0;

function applyWeather(id: WeatherId, notify = false): void {
  activeWeatherId = id;
  activeWeather = WEATHER_PRESETS[id];
  fog.color.setHex(activeWeather.fogColor);
  fog.density = activeWeather.fogDensity;
  hemi.color.setHex(activeWeather.hemiSky);
  hemi.groundColor.setHex(activeWeather.hemiGround);
  hemi.intensity = activeWeather.hemiIntensity;
  sunsetKey.color.setHex(activeWeather.keyColor);
  sunsetKey.intensity = activeWeather.keyIntensity;
  sunsetKey.position.set(...activeWeather.keyPos);
  rimFill.color.setHex(activeWeather.rimColor);
  rimFill.intensity = activeWeather.rimIntensity;
  renderer.toneMappingExposure = activeWeather.exposure;

  sky.applyWeather(scene, activeWeather);
  road.applyWeather(
    activeWeather.fogColor,
    activeWeather.fogDensity,
    activeWeather.wetness,
    activeWeather.roadLightMult,
    activeWeather.roadBaseBrightness,
    activeWeather.puddleThreshold,
  );
  particles.applyWeather(
    activeWeather.precipMode,
    activeWeather.rainOpacity,
    activeWeather.rainWindX,
    activeWeather.rainSpeed,
    activeWeather.splashColor,
  );
  if (bloomPass) {
    bloomPass.strength = activeWeather.bloomStrength;
    bloomPass.threshold = activeWeather.bloomThreshold;
  }
  btnWeather.textContent = `WX: ${activeWeather.shortLabel}`;
  if (notify) showCallout(activeWeather.label);
}

applyWeather(activeWeatherId, false);

const obstacles: VehicleObstacle[] = [];
const audio = new PigAudio();
const game = new PigGameState();

let firstPerson = false;
let calloutTimer = 0;
let sweatEmitTimer = 0;
let sprayEmitTimer = 0;

function clearAllObstacles(): void {
  for (const o of obstacles) scene.remove(o.mesh);
  obstacles.length = 0;
}

function showCallout(text: string): void {
  calloutEl.textContent = text;
  calloutEl.classList.add('show');
  calloutTimer = 0.92;
}

// Seed dramatic oncoming vehicles right ahead along -Z as the 180° orbit reveals the highway!
function seedRevealTraffic(): void {
  if (obstacles.length > 0) return;
  const o1 = createObstacle('semi', LANE_CENTERS[1], -36, 2);
  o1.lane = 1;
  const o2 = createObstacle('sedan', LANE_CENTERS[3], -28, 1);
  o2.lane = 3;
  const o3 = createObstacle('van', LANE_CENTERS[0], -50, 3);
  o3.lane = 0;
  obstacles.push(o1, o2, o3);
  scene.add(o1.mesh, o2.mesh, o3.mesh);
}

game.events = {
  onBump: () => {
    audio.playLatchClang();
    audio.playSqueal(0.62);
    const sp = new Vector3();
    heroTruck.latchSparkAnchor.getWorldPosition(sp);
    particles.emitSparks(sp.x, sp.y, sp.z, 34);
  },
  onSplashImpact: (x, z, power, ring) => {
    audio.playSplash(power);
    if (ring) audio.playOink(1.18);
    particles.emitSplash(x, 0.05, z, Math.round(38 * power), power, ring && activeWeather.wetness > 0.2);
  },
  onJump: () => {
    audio.playJump();
    audio.playOink(1.15 + game.physics.jumpTier * 0.12);
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 12, 0.52, false);
  },
  onSlide: () => {
    audio.playSlide();
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 14, 0.52, false);
  },
  onCloseCall: (pts, isSemi, kgLost, x, y) => {
    audio.playCloseCallHorn(isSemi);
    particles.emitSweat(x, y + 0.4, game.pigZ, isSemi ? 24 : 14);
    showCallout(isSemi ? `UNDER-SLIDE +${pts}  -${kgLost.toFixed(1)}KG` : `CLOSE +${pts}  -${kgLost.toFixed(1)}KG`);
  },
  onMilestone: (_kg, label) => {
    audio.playWeightMilestone();
    audio.playOink(1.36);
    particles.emitSweat(game.pigX, game.pigY + 0.6, game.pigZ, 28);
    showCallout(label);
  },
  onCrash: () => {
    audio.playCrash();
    particles.emitSparks(game.pigX, 0.6, game.pigZ, 24);
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 28, 0.95, activeWeather.wetness > 0.2);
    updateGameOverUI();
  },
  onIdleOink: () => audio.playOink(0.95),
  onSpawn: (cmd) => {
    const obs = createObstacle(cmd.kind, LANE_CENTERS[cmd.lane], cmd.z, cmd.seed);
    obs.lane = cmd.lane;
    obstacles.push(obs);
    scene.add(obs.mesh);
  },
  onClearObstacles: () => {
    clearAllObstacles();
    particles.clearBursts();
  },
  onSeedOncomingReveal: () => seedRevealTraffic(),
};

// Seed distant ambient cars in far left lanes behind truck during Title screen
function seedTitleTraffic(): void {
  clearAllObstacles();
  const s1 = createObstacle('sedan', LANE_CENTERS[0], 46, 0);
  s1.lane = 0;
  obstacles.push(s1);
  scene.add(s1.mesh);
}
seedTitleTraffic();

function updateGameOverUI(): void {
  const lost = Math.max(0, Math.round(START_WEIGHT_KG - game.weightKg));
  const curW = Math.round(game.weightKg);
  goTag.textContent = curW <= 60 ? 'TURBO HOG LEGEND' : lost >= 35 ? 'SHREDDED ESCAPE' : 'CAUGHT BY TRAFFIC';
  goTitle.textContent = `${START_WEIGHT_KG} KG → ${curW} KG`;
  goMeters.textContent = `${Math.round(game.meters)} m`;
  goLost.textContent = `-${lost} kg`;
  goBest.textContent = `${game.best.bestMeters} m`;
  goLightest.textContent = `${Math.round(game.best.lightestKg)} kg`;
  gameoverEl.classList.add('visible');
}

function handleStart(randomizeWeather = true): void {
  audio.unlock();
  if (game.phase === 'title' || game.phase === 'gameover') {
    if (randomizeWeather && game.phase === 'gameover') {
      applyWeather(pickRandomWeather(activeWeatherId), true);
    }
    gameoverEl.classList.remove('visible');
    titleOverlay.classList.add('hidden');
    titleSign.reset();
    game.startIntroDrop();
    audio.playOink(0.92);
  }
}

function toggleCameraMode(): void {
  firstPerson = !firstPerson;
  btnCam.textContent = firstPerson ? 'CAM: 1P' : 'CAM: 3P';
  pig.fpvRig.visible = firstPerson && game.phase === 'playing';
  pig.root.visible = !(firstPerson && game.phase === 'playing');
}

function cycleWeather(): void {
  applyWeather(nextWeather(activeWeatherId), true);
}

btnStart.addEventListener('click', (e) => {
  e.stopPropagation();
  handleStart(false);
});
btnRetry.addEventListener('click', (e) => {
  e.stopPropagation();
  handleStart(true);
});
btnWeather.addEventListener('click', (e) => {
  e.stopPropagation();
  cycleWeather();
});
btnCam.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleCameraMode();
});
btnMute.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  const m = audio.toggleMute();
  btnMute.textContent = m ? 'SFX: OFF' : 'SFX: ON';
});

renderer.domElement.addEventListener('pointerdown', () => {
  if (game.phase === 'title') handleStart(false);
});

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
    e.preventDefault();
  }
  audio.unlock();

  if (code === 'KeyV') {
    toggleCameraMode();
    return;
  }
  if (code === 'KeyM') {
    const m = audio.toggleMute();
    btnMute.textContent = m ? 'SFX: OFF' : 'SFX: ON';
    return;
  }

  if (game.phase === 'title' || game.phase === 'gameover') {
    if (code === 'KeyW') {
      cycleWeather();
      return;
    }
    if (code === 'Space' || code === 'Enter') {
      handleStart(game.phase === 'gameover');
    }
    return;
  }

  if (game.phase !== 'playing') return;

  if (code === 'KeyA' || code === 'ArrowLeft') game.steer(-1);
  if (code === 'KeyD' || code === 'ArrowRight') game.steer(1);
  if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') game.jump();
  if (code === 'KeyS' || code === 'ArrowDown') game.setSlideHeld(true);
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyS' || e.code === 'ArrowDown') game.setSlideHeld(false);
});

// Touch Swipe Controls
let touchStartX = 0;
let touchStartY = 0;
let touchActive = false;

window.addEventListener('touchstart', (e) => {
  if (e.touches.length === 0) return;
  touchActive = true;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });

window.addEventListener('touchend', (e) => {
  if (!touchActive || e.changedTouches.length === 0) return;
  touchActive = false;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (game.phase !== 'playing') return;
  if (Math.max(absX, absY) < 28) {
    game.jump();
    return;
  }
  if (absX > absY) game.steer(dx > 0 ? 1 : -1);
  else if (dy < 0) game.jump();
  else game.triggerSlide();
}, { passive: true });

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w * 0.5, h * 0.5);
});

function updateTraffic(dt: number): void {
  const scrollSpeed = game.worldScrollSpeed;
  const prof = game.physics;

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (game.phase === 'title') {
      // Distant oncoming car scrolling smoothly past behind truck along +Z
      o.z -= 12 * dt;
      if (o.z < -26) o.z = 78;
      o.mesh.position.set(o.x, 0, o.z);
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
      obstacles.splice(i, 1);
      continue;
    }

    if (game.phase !== 'playing') continue;

    // Non-linear shrinking hitbox envelope from pure `weightEngine`!
    const pigHalfW = prof.standHalfW;
    const pigHeight = game.slideBlend > 0.35 ? prof.slideHeight : prof.standHeight;
    const dx = Math.abs(game.pigX - o.x);
    const dz = Math.abs(game.pigZ - o.z);

    const inZ = dz < o.halfLen + 0.32;
    const inX = dx < o.halfW + pigHalfW - 0.14;

    if (inZ && inX) {
      if (o.jumpable) {
        if (game.pigY + 0.08 < o.topY) {
          game.triggerCrash();
        } else if (!o.nearMissed) {
          o.nearMissed = true;
          game.registerCloseCall(false, game.pigX, game.pigY);
        }
      } else if (o.clearanceY > 0) {
        if (game.pigY + pigHeight > o.clearanceY + 0.08) {
          game.triggerCrash();
        } else if (!o.underSlid && dz < 1.2) {
          o.underSlid = true;
          game.registerCloseCall(true, game.pigX, game.pigY);
        }
      } else {
        game.triggerCrash();
      }
    } else if (!o.nearMissed && o.z > -0.6 && o.z < o.halfLen + 1.4 && dx < o.halfW + pigHalfW + 1.15) {
      o.nearMissed = true;
      game.registerCloseCall(false, game.pigX, game.pigY);
    }
  }
}

function updateRoadLights(): void {
  road.clearLights();
  let idx = 0;

  if (game.truckZ < 68 && game.truckZ > -30) {
    road.setLight(idx++, game.truckX - 0.96, 1.0, game.truckZ - 2.8, 18, 1.0, 0.22, 0.16);
    road.setLight(idx++, game.truckX + 0.96, 1.0, game.truckZ - 2.8, 18, 1.0, 0.22, 0.16);
  }

  const nearVehicles = [...obstacles]
    .filter((o) => o.z < 20 && o.z > -95)
    .sort((a, b) => Math.abs(a.z) - Math.abs(b.z));

  for (const o of nearVehicles) {
    if (idx >= 8) break;
    road.setLight(
      idx++,
      o.x,
      o.kind === 'semi' ? 1.55 : 0.85,
      o.z + o.headlightZ,
      o.lightIntensity,
      o.lightColor[0],
      o.lightColor[1],
      o.lightColor[2],
    );
  }

  const lamps = roadside.getNearestStreetlights(12 - idx);
  for (const l of lamps) {
    if (idx >= 12) break;
    road.setLight(idx++, l.x, l.y, l.z, 26, 1.0, 0.68, 0.28);
  }
}

// Exact 180° Orbit Camera Choreography!
const camPosTarget = new Vector3(1.05, 2.75, -4.6);
const camLookTarget = new Vector3(-0.35, 1.95, 16.5);
const camLookCur = new Vector3(-0.35, 1.95, 16.5);

function updateCamera(dt: number): void {
  const t = game.simTime;
  const shakeX = (Math.random() - 0.5) * game.screenShake * 0.55;
  const shakeY = (Math.random() - 0.5) * game.screenShake * 0.55;

  if (game.phase === 'title') {
    // Behind livestock truck's rear bumper (-Z) looking forward (+Z) -> truck on RIGHT, sign 100% clear!
    camPosTarget.set(
      1.05 + Math.sin(t * 0.45) * 0.22,
      2.75 + Math.sin(t * 0.75) * 0.06,
      -4.6,
    );
    camLookTarget.set(-0.35, 1.95, 16.5);
    camera.fov += (56 - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
    camera.position.lerp(camPosTarget, Math.min(1, dt * 5));
    camLookCur.lerp(camLookTarget, Math.min(1, dt * 5));
    camera.lookAt(camLookCur);
    pig.fpvRig.visible = false;
    pig.root.visible = true;
    return;
  }

  if (game.phase === 'intro_drop') {
    // Smooth 180° clockwise circular orbit around the tumbling/landing pig!
    // theta = 0  -> camera at (pigX, y, -R) looking toward +Z (behind truck!)
    // theta = PI/2 -> camera at (pigX + R, y, 0) dramatic side-profile whip!
    // theta = PI -> camera at (pigX, y, +R) looking toward -Z (right behind pig's butt facing oncoming traffic!)
    const theta = game.orbitAngle;
    const radius = 4.9 + Math.sin(theta) * 1.15;
    const camY = 2.25 + Math.sin(theta) * 0.45 - (1 - Math.sin(theta)) * 0.12;
    const cx = game.pigX + Math.sin(theta) * radius;
    const cz = game.pigZ - Math.cos(theta) * radius;
    const lookZ = game.pigZ + Math.cos(theta) * 16.0;
    const lookY = game.pigY * 0.35 + 1.05 + (1 - Math.sin(theta * 0.5)) * 0.6;

    camPosTarget.set(cx + shakeX, camY + shakeY, cz);
    camLookTarget.set(game.pigX * 0.55, lookY, lookZ);
    camera.fov += (62 - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
    camera.position.copy(camPosTarget);
    camLookCur.lerp(camLookTarget, Math.min(1, dt * 14));
    camera.lookAt(camLookCur);
    return;
  }

  if (firstPerson && game.phase === 'playing') {
    pig.fpvRig.visible = true;
    pig.root.visible = false;
    camera.position.set(game.pigX + shakeX * 0.5, game.pigY + 0.92 - game.slideBlend * 0.48 + shakeY * 0.5, -0.35);
    camera.lookAt(game.pigX * 0.5, 0.78 - game.slideBlend * 0.25, -24);
    const targetFov = 66 + game.physics.leanness * 14;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  } else {
    pig.fpvRig.visible = false;
    pig.root.visible = true;
    const speedFov = 60 + game.physics.leanness * 13;
    camera.fov += (speedFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();

    if (game.phase === 'gameover') {
      camPosTarget.set(game.pigX + Math.sin(t * 0.6) * 2.2 + 2.4, 2.85, 5.8);
      camLookTarget.set(game.pigX, 0.65, -2.5);
    } else {
      camPosTarget.set(
        game.pigX * 0.76,
        2.22 - game.slideBlend * 0.35 + game.pigY * 0.28,
        4.65 - game.physics.leanness * 0.35,
      );
      camLookTarget.set(game.pigX * 0.44, 1.02 + game.pigY * 0.22, -16.5);
    }

    camera.position.lerp(camPosTarget, Math.min(1, dt * 9));
    camera.position.x += shakeX;
    camera.position.y += shakeY;
    camLookCur.lerp(camLookTarget, Math.min(1, dt * 11));
    camera.lookAt(camLookCur);
  }
}

function updateHUD(dt: number): void {
  const inRun = game.phase === 'playing' || (game.phase === 'intro_drop' && game.orbitAngle > Math.PI * 0.78);
  hudEl.classList.toggle('visible', inRun);
  tierBadge.classList.toggle('visible', inRun);

  if (inRun) {
    const prof = game.physics;
    const w = Math.round(game.weightKg);
    hudMeters.textContent = `${Math.round(game.meters)}`;
    hudWeight.textContent = `${w} kg`;
    hudWeight.classList.toggle('lean', w <= 85);
    hudWeightFill.style.transform = `scaleX(${Math.max(0.04, prof.fatness)})`;
    hudClose.textContent = `${game.closeCount}`;
    tierBadge.textContent = `${w} KG · ${getWeightTierLabel(game.weightKg)} · ${prof.jumpTierLabel}`;
  }

  if (calloutTimer > 0) {
    calloutTimer -= dt;
    if (calloutTimer <= 0) calloutEl.classList.remove('show');
  }

  const combinedFlash = Math.max(game.flashAlpha, lightningFlash * 0.28);
  flashEl.style.opacity = combinedFlash > 0.01 ? combinedFlash.toFixed(3) : '0';
}

let lastTime = performance.now();

function animate(now: number): void {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastTime) * 0.001);
  lastTime = now;

  const effDt = game.step(rawDt);
  const scrollSpeed = game.worldScrollSpeed;
  const speedMag = game.currentSpeed;

  // Storm distant lightning pulse!
  if (activeWeather.hasLightning) {
    lightningTimer -= rawDt;
    if (lightningTimer <= 0) {
      lightningTimer = 4.2 + Math.random() * 5.8;
      lightningFlash = 1.0;
    }
    lightningFlash = Math.max(0, lightningFlash - rawDt * 3.8);
    sky.setLightning(lightningFlash);
  } else {
    lightningFlash = 0;
  }

  titleSign.update(effDt, game.phase !== 'title', scrollSpeed);
  heroTruck.root.position.set(game.truckX, 0, game.truckZ);
  heroTruck.root.visible = game.truckZ < 240 && game.truckZ > -30;
  heroTruck.update(effDt, speedMag, game.simTime, game.tailgateAngle, game.truckBumpOffset);

  // Sync hero pig mesh & rotation (faces -Z camera inside truck during title, then faces -Z oncoming traffic in play!)
  pig.root.position.set(game.pigX, game.pigY, game.pigZ);
  if (game.phase === 'title') {
    pig.root.rotation.y = Math.PI; // pig faces back over tailgate toward -Z camera!
  } else if (game.phase === 'intro_drop') {
    const turnT = Math.max(0, Math.min(1, (game.orbitAngle - 0.5) / 1.4));
    pig.root.rotation.y = Math.PI * (1 - turnT);
  } else {
    pig.root.rotation.y = 0; // faces straight down -Z into oncoming traffic!
  }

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
    fatness: game.fatness,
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

  if (game.phase === 'playing' && !game.isAirborne) {
    sprayEmitTimer -= rawDt;
    if (sprayEmitTimer <= 0) {
      sprayEmitTimer = game.slideBlend > 0.3 ? 0.03 : 0.09;
      particles.emitSplash(game.pigX, 0.04, game.pigZ + 0.35, game.slideBlend > 0.3 ? 6 : 2, 0.35, false);
    }
    sweatEmitTimer -= rawDt;
    if (sweatEmitTimer <= 0) {
      sweatEmitTimer = 0.22;
      particles.emitSweat(game.pigX, game.pigY + 0.45, game.pigZ, 2);
    }
  }

  roadside.update(effDt, scrollSpeed);
  updateTraffic(effDt);
  particles.update(effDt, scrollSpeed);

  updateCamera(rawDt);
  sky.update(effDt, camera.position);
  road.update(effDt, scrollSpeed, camera.position, pig.root.position);
  updateRoadLights();

  audio.setRumble(
    game.phase === 'gameover' ? 0.01 : game.phase === 'title' ? 0.045 : 0.06,
    46 + speedMag * 1.15,
  );

  road.renderReflection(renderer, scene, camera, window.innerWidth, window.innerHeight);

  if (composer) composer.render();
  else renderer.render(scene, camera);

  updateHUD(rawDt);
}

requestAnimationFrame(animate);

// Deterministic QA capture hook
(window as unknown as { __PIG_DEBUG__?: unknown }).__PIG_DEBUG__ = {
  getState: () => ({
    phase: game.phase,
    weather: activeWeatherId,
    meters: Math.round(game.meters),
    weightKg: Number(game.weightKg.toFixed(1)),
    orbitAngle: Number(game.orbitAngle.toFixed(2)),
    jumpTier: game.physics.jumpTier,
    quality: quality.tier,
  }),
  setWeather: (id: WeatherId, triggerLightning = false) => {
    applyWeather(id, false);
    if (triggerLightning) {
      lightningFlash = 0.85;
      sky.setLightning(0.85);
    }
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
    game.pigX = 1.6;
    game.pigY = pigY;
    game.pigZ = 0;
    seedRevealTraffic();
  },
  stageGameplay: (weightKg: number, meters: number, closeCount: number, lane = 1, slide = false) => {
    particles.clearBursts();
    gameoverEl.classList.remove('visible');
    titleOverlay.classList.add('hidden');
    game.forcePlaying(weightKg, meters);
    game.closeCount = closeCount;
    game.targetLane = lane;
    game.pigX = LANE_CENTERS[lane];
    game.slideTimer = slide ? 0.8 : 0;
    game.slideBlend = slide ? 1 : 0;
    titleSign.root.visible = false;
    clearAllObstacles();
    const o1 = createObstacle('semi', LANE_CENTERS[1], -17, 2);
    o1.lane = 1;
    const o2 = createObstacle('sedan', LANE_CENTERS[2], -12, 1);
    o2.lane = 2;
    const o3 = createObstacle('van', LANE_CENTERS[0], -26, 3);
    o3.lane = 0;
    const o4 = createObstacle('cones', LANE_CENTERS[3], -14, 4);
    o4.lane = 3;
    obstacles.push(o1, o2, o3, o4);
    scene.add(o1.mesh, o2.mesh, o3.mesh, o4.mesh);
    if (closeCount > 0) showCallout(`UNDER-SLIDE +10  -4.6KG`);
  },
  stageGameOver: (meters: number, weightKg: number, closeCount: number) => {
    titleOverlay.classList.add('hidden');
    game.forcePlaying(weightKg, meters);
    game.closeCount = closeCount;
    game.triggerCrash();
  },
};
