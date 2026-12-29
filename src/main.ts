/**
 * HIGHWAY PIG — Main Three.js WebGL2 Entry (`src/main.ts`).
 * Wires:
 * - Twilight sky + PMREM IBL + FogExp2
 * - Real-time planar-reflective wet asphalt highway
 * - Adaptive quality + selective UnrealBloomPass + ACESFilmicToneMapping
 * - Hero livestock truck + seamless Subway Surfers opening drop + dynamic camera whip
 * - Real-time fat-to-lean 3D pig + oncoming vehicles + roadside + particles
 * - Procedural WebAudio SFX + keyboard & touch swipe controls + minimal viral HUD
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
  INTRO_TOTAL_DURATION,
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

const FOG_COLOR = 0x161b29;
const FOG_DENSITY = 0.0082;

const app = document.getElementById('app')!;
const titleOverlay = document.getElementById('title-overlay')!;
const btnStart = document.getElementById('btn-start')!;
const btnRetry = document.getElementById('btn-retry')!;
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

// WebGL2 Renderer
const renderer = new WebGLRenderer({
  antialias: quality.tier !== 'low',
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true, // clean screenshot capture
});
renderer.setPixelRatio(quality.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = quality.tier !== 'low';
renderer.localClippingEnabled = false;
app.appendChild(renderer.domElement);

// Scene & Atmospheric Fog
const scene = new Scene();
scene.fog = new FogExp2(FOG_COLOR, FOG_DENSITY);

// Camera
const camera = new PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.12, 460);
scene.add(camera);

// Lighting Rig (moody twilight overcast + warm amber sunset horizon rim!)
const hemi = new HemisphereLight(0x6d82a8, 0x262028, 1.05);
scene.add(hemi);

const sunsetKey = new DirectionalLight(0xffb470, 2.15);
sunsetKey.position.set(14, 18, -42);
sunsetKey.castShadow = quality.tier !== 'low';
sunsetKey.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
sunsetKey.shadow.camera.near = 2;
sunsetKey.shadow.camera.far = 110;
sunsetKey.shadow.camera.left = -22;
sunsetKey.shadow.camera.right = 22;
sunsetKey.shadow.camera.top = 22;
sunsetKey.shadow.camera.bottom = -22;
scene.add(sunsetKey);

// Warm rear bounce fill so our pink chubby pig looks juicy & expressive from behind!
const rimFill = new DirectionalLight(0xffd2b8, 0.95);
rimFill.position.set(-10, 9, 18);
scene.add(rimFill);

// Build World Modules
const sky = new TwilightSky(scene, renderer);
const road = new WetHighwayRoad(scene, quality, FOG_COLOR, FOG_DENSITY);
const roadside = new HighwayRoadside(scene);
const titleSign = new TitleHighwaySign(scene);
const particles = new HighwayParticles(scene, quality.rainCount, quality.sprayMaxParticles);
const heroTruck = new LivestockTruck();
scene.add(heroTruck.root);

const pig = new HeroPig();
scene.add(pig.root);
camera.add(pig.fpvRig);

// Selective Bloom Post-Processing (only HDR headlights, streetlights & taillights glow!)
let composer: EffectComposer | null = null;
let bloomPass: UnrealBloomPass | null = null;
if (quality.enableBloom) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new Vector2(window.innerWidth * 0.5, window.innerHeight * 0.5),
    0.20,
    0.36,
    1.35,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}

// Active oncoming vehicles
const obstacles: VehicleObstacle[] = [];
const audio = new PigAudio();
const game = new PigGameState();

let firstPerson = false;
let calloutTimer = 0;
let sweatEmitTimer = 0;
let sprayEmitTimer = 0;

function clearAllObstacles(): void {
  for (const o of obstacles) {
    scene.remove(o.mesh);
  }
  obstacles.length = 0;
}

function showCallout(text: string): void {
  calloutEl.textContent = text;
  calloutEl.classList.add('show');
  calloutTimer = 0.88;
}

// Hook Game Events → Particles + Audio + HUD Juice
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
    particles.emitSplash(x, 0.05, z, Math.round(42 * power), power, ring);
  },
  onJump: () => {
    audio.playJump();
    audio.playOink(1.22);
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 12, 0.55, false);
  },
  onSlide: () => {
    audio.playSlide();
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 14, 0.55, false);
  },
  onCloseCall: (pts, isSemi, kgLost, x, y) => {
    audio.playCloseCallHorn(isSemi);
    particles.emitSweat(x, y + 0.4, game.pigZ, isSemi ? 24 : 14);
    showCallout(isSemi ? `UNDER-SLIDE +${pts}  -${kgLost.toFixed(1)}KG` : `CLOSE +${pts}  -${kgLost.toFixed(1)}KG`);
  },
  onMilestone: (kg) => {
    audio.playWeightMilestone();
    audio.playOink(1.38);
    particles.emitSweat(game.pigX, game.pigY + 0.6, game.pigZ, 28);
    showCallout(`${kg} KG! FASTER!`);
  },
  onCrash: () => {
    audio.playCrash();
    particles.emitSparks(game.pigX, 0.6, game.pigZ, 24);
    particles.emitSplash(game.pigX, 0.05, game.pigZ, 30, 1.0, true);
    updateGameOverUI();
  },
  onIdleOink: () => {
    audio.playOink(0.95);
  },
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
};

// Seed distant ambient twilight traffic on the far-left lane during Title screen for instant life!
function seedTitleTraffic(): void {
  clearAllObstacles();
  const s1 = createObstacle('sedan', LANE_CENTERS[0], -42, 0);
  s1.lane = 0;
  const s2 = createObstacle('semi', LANE_CENTERS[1], -88, 2);
  s2.lane = 1;
  obstacles.push(s1, s2);
  scene.add(s1.mesh, s2.mesh);
}
seedTitleTraffic();

function updateGameOverUI(): void {
  const lost = Math.max(0, Math.round(START_WEIGHT_KG - game.weightKg));
  const curW = Math.round(game.weightKg);
  goTag.textContent = curW <= 65 ? 'TURBO HOG LEGEND' : lost >= 30 ? 'SHREDDED ESCAPE' : 'CAUGHT BY TRAFFIC';
  goTitle.textContent = `${START_WEIGHT_KG} KG → ${curW} KG`;
  goMeters.textContent = `${Math.round(game.meters)} m`;
  goLost.textContent = `-${lost} kg`;
  goBest.textContent = `${game.best.bestMeters} m`;
  goLightest.textContent = `${Math.round(game.best.lightestKg)} kg`;
  gameoverEl.classList.add('visible');
}

function handleStart(): void {
  audio.unlock();
  if (game.phase === 'title' || game.phase === 'gameover') {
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

// Button listeners
btnStart.addEventListener('click', (e) => {
  e.stopPropagation();
  handleStart();
});
btnRetry.addEventListener('click', (e) => {
  e.stopPropagation();
  handleStart();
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

// Clicking anywhere on canvas during title starts the truck-drop immediately
renderer.domElement.addEventListener('pointerdown', () => {
  if (game.phase === 'title') {
    handleStart();
  }
});

// Keyboard Controls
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
    if (code === 'Space' || code === 'Enter') {
      handleStart();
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
  if (e.code === 'KeyS' || e.code === 'ArrowDown') {
    game.setSlideHeld(false);
  }
});

// Touch Swipe Controls (mobile first!)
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
  if (absX > absY) {
    game.steer(dx > 0 ? 1 : -1);
  } else if (dy < 0) {
    game.jump();
  } else {
    game.triggerSlide();
  }
}, { passive: true });

// Resize handling
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w * 0.5, h * 0.5);
});

// Obstacle update, collision, close-call & under-semi detection
function updateTraffic(dt: number): void {
  const worldSpeed = game.currentSpeed;
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    if (game.phase === 'title') {
      // Gentle cruising background traffic on left lanes during Title
      o.z += (o.ownSpeed * 0.65) * dt;
      if (o.z > 20) o.z = -125 - Math.random() * 25;
      o.mesh.position.set(o.x, 0, o.z);
      for (const w of o.wheels) w.rotation.x += (o.ownSpeed / 0.4) * dt;
      continue;
    }

    const closingSpeed = worldSpeed + o.ownSpeed;
    o.z += closingSpeed * dt;
    o.mesh.position.set(o.x, 0, o.z);

    // Spin wheels forward toward +Z
    if (o.wheels.length > 0 && o.ownSpeed > 0) {
      const wr = (o.ownSpeed / 0.42) * dt;
      for (const w of o.wheels) w.rotation.x += wr;
    }

    // Remove passed vehicles cleanly
    if (o.z > 24) {
      scene.remove(o.mesh);
      obstacles.splice(i, 1);
      continue;
    }

    if (game.phase !== 'playing') continue;

    // Collision & close-call checks around pig at z = 0
    const pigHalfW = 0.28 + game.fatness * 0.22; // pig literally squeezes tighter as it slims down!
    const pigHeight = game.slideBlend > 0.4 ? 0.52 : 1.02;
    const dx = Math.abs(game.pigX - o.x);
    const dz = Math.abs(game.pigZ - o.z);

    const inZ = dz < o.halfLen + 0.34;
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
        // High-clearance slideable semi-trailer!
        // Safe if pig slides down underneath OR hops cleanly outside; hit if standing too tall inside chassis!
        if (game.pigY + pigHeight > o.clearanceY + 0.08) {
          game.triggerCrash();
        } else if (!o.underSlid && dz < 1.2) {
          o.underSlid = true;
          game.registerCloseCall(true, game.pigX, game.pigY);
        }
      } else {
        // Solid sedan / van / livestock truck
        game.triggerCrash();
      }
    } else if (!o.nearMissed && o.z > -0.6 && o.z < o.halfLen + 1.4 && dx < o.halfW + pigHalfW + 1.15) {
      // Heroic close-call pass right beside an oncoming vehicle!
      o.nearMissed = true;
      game.registerCloseCall(false, game.pigX, game.pigY);
    }
  }
}

// Feed nearest headlights, taillights & sodium streetlights to wet-road GGX specular shader!
function updateRoadLights(): void {
  road.clearLights();
  let idx = 0;

  // Truck twin red taillights during title / intro
  if (game.truckZ > -65) {
    road.setLight(idx++, game.truckX - 0.96, 1.0, game.truckZ + 2.8, 18, 1.0, 0.22, 0.16);
    road.setLight(idx++, game.truckX + 0.96, 1.0, game.truckZ + 2.8, 18, 1.0, 0.22, 0.16);
  }

  // Closest oncoming vehicles' headlights
  const nearVehicles = [...obstacles]
    .filter((o) => o.z < 10 && o.z > -95)
    .sort((a, b) => Math.abs(a.z + 10) - Math.abs(b.z + 10));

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

  // Closest warm sodium streetlights
  const lamps = roadside.getNearestStreetlights(12 - idx);
  for (const l of lamps) {
    if (idx >= 12) break;
    road.setLight(idx++, l.x, l.y, l.z, 26, 1.0, 0.68, 0.28);
  }
}

// Dynamic Cinematic Camera Choreography (ZERO cut between Title → Drop → Gameplay!)
const camPosTarget = new Vector3();
const camLookTarget = new Vector3();
const camLookCur = new Vector3(0, 1.6, -12);

function updateCamera(dt: number): void {
  const t = game.simTime;
  const shakeX = (Math.random() - 0.5) * game.screenShake * 0.6;
  const shakeY = (Math.random() - 0.5) * game.screenShake * 0.6;

  if (game.phase === 'title') {
    // Movie-poster framing: truck on right lane with peeking pink pig face,
    // 100% unobstructed "HIGHWAY PIG" green overhead sign, crisp wet asphalt reflections!
    camPosTarget.set(
      -0.85 + Math.sin(t * 0.45) * 0.25,
      2.65 + Math.sin(t * 0.75) * 0.06,
      4.4,
    );
    camLookTarget.set(0.15, 2.05, -16.5);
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
    const it = game.introTime;
    if (it < INTRO_BUMP_TIME) {
      // Push in slightly toward the bouncing tailgate
      camPosTarget.set(game.truckX + 1.25, 2.05, 1.85);
      camLookTarget.set(game.truckX, 1.65, -4.8);
    } else if (it < INTRO_DROP_END) {
      // Sweeping side-back action shot following the tumbling pig in slow-mo!
      const p = (it - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME);
      camPosTarget.set(game.pigX + 2.45 - p * 1.15, 1.62 + p * 0.45, 3.6 + p * 0.9);
      camLookTarget.set(game.pigX, game.pigY + 0.55, game.pigZ - 1.5);
      camera.fov += (66 - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    } else if (it < INTRO_SLIDE_END) {
      // Low splash impact angle!
      camPosTarget.set(game.pigX + 0.9, 1.25, 4.15);
      camLookTarget.set(game.pigX, 0.72, -6.5);
    } else {
      // Smooth Subway Surfers camera whip directly behind the curly tail!
      const wp = Math.min(1, (it - INTRO_SLIDE_END) / (INTRO_TOTAL_DURATION - INTRO_SLIDE_END));
      const ease = 1 - Math.pow(1 - wp, 3);
      camPosTarget.set(
        game.pigX * (0.72 + 0.08 * ease),
        1.25 + ease * 0.95,
        4.15 + ease * 0.45,
      );
      camLookTarget.set(game.pigX * 0.42, 0.75 + ease * 0.35, -16.0);
    }

    camera.position.lerp(camPosTarget, Math.min(1, dt * 8.5));
    camera.position.x += shakeX;
    camera.position.y += shakeY;
    camLookCur.lerp(camLookTarget, Math.min(1, dt * 9.5));
    camera.lookAt(camLookCur);
    return;
  }

  // Playing or Game Over camera
  if (firstPerson && game.phase === 'playing') {
    pig.fpvRig.visible = true;
    pig.root.visible = false;
    camera.position.set(game.pigX + shakeX * 0.5, game.pigY + 0.92 - game.slideBlend * 0.48 + shakeY * 0.5, -0.35);
    camera.lookAt(game.pigX * 0.5, 0.78 - game.slideBlend * 0.25, -24);
    const targetFov = 66 + (1 - game.fatness) * 14;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  } else {
    pig.fpvRig.visible = false;
    pig.root.visible = true;
    const speedFov = 60 + (1 - game.fatness) * 12;
    camera.fov += (speedFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();

    if (game.phase === 'gameover') {
      // Slow pull-up orbit showcasing dizzy pig on wet reflective highway
      camPosTarget.set(game.pigX + Math.sin(t * 0.6) * 2.2 + 2.4, 2.85, 5.8);
      camLookTarget.set(game.pigX, 0.65, -2.5);
    } else {
      camPosTarget.set(
        game.pigX * 0.76,
        2.22 - game.slideBlend * 0.35 + game.pigY * 0.28,
        4.65 - (1 - game.fatness) * 0.35,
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

// HUD sync
function updateHUD(dt: number): void {
  const inRun = game.phase === 'playing' || (game.phase === 'intro_drop' && game.introTime > INTRO_SLIDE_END);
  hudEl.classList.toggle('visible', inRun);
  tierBadge.classList.toggle('visible', inRun);

  if (inRun) {
    const w = Math.round(game.weightKg);
    hudMeters.textContent = `${Math.round(game.meters)}`;
    hudWeight.textContent = `${w} kg`;
    hudWeight.classList.toggle('lean', w <= 85);
    hudWeightFill.style.transform = `scaleX(${Math.max(0.04, game.fatness)})`;
    hudClose.textContent = `${game.closeCount}`;
    tierBadge.textContent = `${w} KG · ${getWeightTierLabel(game.weightKg)}`;
  }

  if (calloutTimer > 0) {
    calloutTimer -= dt;
    if (calloutTimer <= 0) calloutEl.classList.remove('show');
  }

  flashEl.style.opacity = game.flashAlpha > 0.01 ? game.flashAlpha.toFixed(3) : '0';
}

// Main Animation Loop
let lastTime = performance.now();

function animate(now: number): void {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastTime) * 0.001);
  lastTime = now;

  const effDt = game.step(rawDt);
  const speed = game.currentSpeed;

  // Update world & actors
  titleSign.update(effDt, game.phase !== 'title', speed);
  heroTruck.root.position.set(game.truckX, 0, game.truckZ);
  heroTruck.root.visible = game.truckZ > -220;
  heroTruck.update(effDt, speed, game.simTime, game.tailgateAngle, game.truckBumpOffset);

  // Sync hero pig mesh & morphing
  pig.root.position.set(game.pigX, game.pigY, game.pigZ);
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
    speed,
    y: game.pigY,
    latVel: game.latVel,
    isSliding: game.isSliding,
    slideBlend: game.slideBlend,
    isAirborne: game.isAirborne,
    mode: pigMode,
    tumbleProgress: Math.max(0, Math.min(1, (game.introTime - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME))),
  });

  // Subtle wet tire/hoof spray & weight-burn sweat while running!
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

  roadside.update(effDt, speed);
  updateTraffic(effDt);
  particles.update(effDt, speed);

  updateCamera(rawDt);
  sky.update(effDt, camera.position);
  road.update(effDt, speed, camera.position, pig.root.position);
  updateRoadLights();

  // Audio continuous rumble scales with speed & state
  audio.setRumble(
    game.phase === 'gameover' ? 0.01 : game.phase === 'title' ? 0.045 : 0.06,
    46 + speed * 1.15,
  );

  // Real-time planar reflection pass (renders sky, lights, truck, traffic & pig upside-down into RT!)
  road.renderReflection(renderer, scene, camera, window.innerWidth, window.innerHeight);

  // Main render pass with selective bloom
  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }

  updateHUD(rawDt);
}

requestAnimationFrame(animate);

// Debug / deterministic capture hook (used strictly by scripts/capture.mjs for real WebGL2 QA!)
(window as unknown as { __PIG_DEBUG__?: unknown }).__PIG_DEBUG__ = {
  getState: () => ({
    phase: game.phase,
    meters: Math.round(game.meters),
    weightKg: Number(game.weightKg.toFixed(1)),
    fatness: Number(game.fatness.toFixed(2)),
    closeCount: game.closeCount,
    introTime: Number(game.introTime.toFixed(2)),
    obstacles: obstacles.length,
    quality: quality.tier,
  }),
  startIntro: () => handleStart(),
  setIntroTime: (t: number) => {
    if (game.phase !== 'intro_drop') handleStart();
    game.introTime = t;
    if (t >= INTRO_BUMP_TIME) {
      game.introBumpFired = true;
      game.tailgateAngle = 1.68;
      const accelT = t - INTRO_BUMP_TIME;
      game.truckZ = -8.4 - accelT * accelT * 18.5;
    }
    if (t >= INTRO_BUMP_TIME && t < INTRO_DROP_END) {
      const p = (t - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME);
      game.pigZ = -5.6 + p * 5.6;
      game.pigY = (1 - p) * 1.18 + Math.sin(p * Math.PI) * 1.85;
      game.pigX = 2.05;
      particles.emitSparks(game.truckX + 1.1, 1.9, game.truckZ + 2.6, 20);
    } else if (t >= INTRO_DROP_END) {
      game.pigY = 0;
      game.pigZ = 0;
      particles.emitSplash(game.pigX, 0.05, 0, 32, 1.1, true);
    }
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
    // Stage cinematic oncoming headlights + towering semi right ahead for clear framing!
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
    if (closeCount > 0) showCallout(`UNDER-SLIDE +10  -4.2KG`);
  },
  stageGameOver: (meters: number, weightKg: number, closeCount: number) => {
    titleOverlay.classList.add('hidden');
    game.forcePlaying(weightKg, meters);
    game.closeCount = closeCount;
    game.triggerCrash();
  },
};
