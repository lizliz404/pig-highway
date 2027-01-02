import {
  AnimationMixer,
  Box3,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  LinearFilter,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const START_WEIGHT_KG = 140;
export const MIN_WEIGHT_KG = 52;
export const LANE_CENTERS = [-4.5, -1.5, 1.5, 4.5];
export const ROAD_HALF_X = 5.5;

export function getWeightProfile(weightKg, meters) {
  const fatness = Math.max(0, Math.min(1, (weightKg - MIN_WEIGHT_KG) / (START_WEIGHT_KG - MIN_WEIGHT_KG)));
  const leanness = 1 - fatness;
  const paceRamp = Math.min(1, meters / 900);
  return {
    fatness,
    leanness,
    forwardSpeed: 21 + leanness * 17 + paceRamp * 8,
    lateralAccel: 22 + leanness * 28,
    lateralGrip: 4.5 + leanness * 5.0,
    jumpVelocity: 11.4 + leanness * 3.8,
    gravity: 34,
    standHalfW: 0.42 + fatness * 0.14,
    standHeight: 0.86 + fatness * 0.08,
    slideHeight: 0.42 + fatness * 0.04,
  };
}

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Wet twilight comic asphalt with rain-slick specular streaks
  ctx.fillStyle = '#1b1d30';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle wet puddle reflection sheen
  const sheen = ctx.createLinearGradient(0, 0, 512, 0);
  sheen.addColorStop(0.0, 'rgba(255,42,166,0.12)');
  sheen.addColorStop(0.25, 'rgba(38,232,242,0.14)');
  sheen.addColorStop(0.5, 'rgba(255,228,56,0.14)');
  sheen.addColorStop(0.75, 'rgba(38,232,242,0.14)');
  sheen.addColorStop(1.0, 'rgba(255,42,166,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(28, 0, 456, 512);

  // Outer solid white shoulder lines
  ctx.fillStyle = '#f2ebd9';
  ctx.fillRect(26, 0, 10, 512);
  ctx.fillRect(476, 0, 10, 512);

  // Double yellow center lines
  ctx.fillStyle = '#ffe438';
  ctx.fillRect(247, 0, 7, 512);
  ctx.fillRect(258, 0, 7, 512);

  // Dashed inner lane dividers
  ctx.fillStyle = '#eef2ff';
  for (let y = 24; y < 512; y += 128) {
    ctx.fillRect(138, y, 7, 68);
    ctx.fillRect(367, y, 7, 68);
  }

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function makeSlideBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffe438';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#110c1c';
  for (let x = -32; x < 288; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 12, 0);
    ctx.lineTo(x - 4, 64);
    ctx.lineTo(x - 16, 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffe438';
  ctx.fillRect(52, 8, 152, 48);
  ctx.fillStyle = '#110c1c';
  ctx.font = '900 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('↓ SLIDE ↓', 128, 34);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function buildFallbackPig() {
  const g = new Group();
  const bodyMat = new MeshStandardMaterial({ color: 0xff88aa, roughness: 0.65 });
  const snoutMat = new MeshStandardMaterial({ color: 0xff6b98, roughness: 0.55 });
  const hoofMat = new MeshStandardMaterial({ color: 0x3b2329, roughness: 0.85 });
  const bandMat = new MeshStandardMaterial({ color: 0xe6294b, emissive: 0x6b0b1d, emissiveIntensity: 0.4, roughness: 0.45 });

  const body = new Mesh(new SphereGeometry(0.42, 14, 10), bodyMat);
  body.scale.set(0.95, 0.85, 1.38);
  body.position.set(0, 0.46, 0);

  const head = new Mesh(new SphereGeometry(0.28, 12, 10), bodyMat);
  head.position.set(0, 0.56, -0.52);

  const snout = new Mesh(new CylinderGeometry(0.11, 0.13, 0.16, 12), snoutMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.52, -0.78);

  const band = new Mesh(new TorusGeometry(0.24, 0.036, 8, 20), bandMat);
  band.rotation.x = Math.PI / 2 - 0.15;
  band.position.set(0, 0.67, -0.49);

  const ribL = new Mesh(new BoxGeometry(0.06, 0.03, 0.32), bandMat);
  ribL.position.set(-0.10, 0.68, -0.24);
  ribL.rotation.y = 0.25;
  const ribR = ribL.clone();
  ribR.position.x = 0.10;
  ribR.rotation.y = -0.25;

  const earGeo = new SphereGeometry(0.11, 8, 8);
  const earL = new Mesh(earGeo, bodyMat);
  earL.scale.set(0.45, 1.1, 0.8);
  earL.position.set(-0.20, 0.78, -0.46);
  earL.rotation.z = 0.45;
  const earR = earL.clone();
  earR.position.x = 0.20;
  earR.rotation.z = -0.45;

  const legGeo = new CylinderGeometry(0.065, 0.05, 0.34, 8);
  for (const [lx, lz] of [[-0.22, -0.32], [0.22, -0.32], [-0.22, 0.32], [0.22, 0.32]]) {
    const leg = new Mesh(legGeo, hoofMat);
    leg.position.set(lx, 0.17, lz);
    g.add(leg);
  }
  const tail = new Mesh(new TorusGeometry(0.075, 0.022, 6, 12), snoutMat);
  tail.position.set(0, 0.56, 0.58);
  g.add(body, head, snout, band, ribL, ribR, earL, earR, tail);
  return g;
}

function buildHeadband() {
  const grp = new Group();
  const mat = new MeshStandardMaterial({
    color: 0xe6294b,
    emissive: 0x7a0d22,
    emissiveIntensity: 0.42,
    roughness: 0.42,
  });
  const band = new Mesh(new TorusGeometry(0.12, 0.018, 8, 22), mat);
  band.rotation.x = Math.PI / 2 - 0.18;
  const ribL = new Mesh(new CylinderGeometry(0.008, 0.016, 0.24, 6), mat);
  ribL.position.set(-0.04, 0.02, -0.18);
  ribL.rotation.set(Math.PI / 2 + 0.18, 0, 0.25);
  const ribR = new Mesh(new CylinderGeometry(0.008, 0.016, 0.22, 6), mat);
  ribR.position.set(0.04, 0.01, -0.17);
  ribR.rotation.set(Math.PI / 2 + 0.22, 0, -0.25);
  grp.add(band, ribL, ribR);
  grp.position.set(0, 0.06, 0.02);
  return { grp, ribL, ribR };
}

function buildFallbackVehicle(kind, slideBannerTex) {
  const g = new Group();
  const lampMat = new MeshBasicMaterial({ color: 0xfff5ba });
  const tailMat = new MeshBasicMaterial({ color: 0xff3b5c });

  if (kind === 'semi') {
    const cabMat = new MeshStandardMaterial({ color: 0x224b8a, roughness: 0.45, metalness: 0.25 });
    const trailerMat = new MeshStandardMaterial({ color: 0xdbe3ee, roughness: 0.55 });
    const wheelMat = new MeshStandardMaterial({ color: 0x181b22, roughness: 0.9 });
    // Elevated chassis leaving clear open slide tunnel underneath!
    const cab = new Mesh(new BoxGeometry(2.35, 2.3, 2.8), cabMat);
    cab.position.set(0, 2.1, 3.1);
    const trailer = new Mesh(new BoxGeometry(2.45, 2.6, 6.2), trailerMat);
    trailer.position.set(0, 2.35, -1.6);
    const bumper = new Mesh(new PlaneGeometry(2.2, 0.42), new MeshBasicMaterial({ map: slideBannerTex }));
    bumper.position.set(0, 1.05, 4.52);
    const hlL = new Mesh(new BoxGeometry(0.42, 0.22, 0.1), lampMat);
    hlL.position.set(-0.82, 1.38, 4.52);
    const hlR = hlL.clone();
    hlR.position.x = 0.82;
    const wheelGeo = new CylinderGeometry(0.50, 0.50, 0.34, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wz of [3.2, 0.4, -3.6]) {
      for (const wx of [-1.18, 1.18]) {
        const w = new Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.50, wz);
        g.add(w);
      }
    }
    g.add(cab, trailer, bumper, hlL, hlR);
  } else if (kind === 'van') {
    const body = new Mesh(new BoxGeometry(2.05, 1.95, 4.8), new MeshStandardMaterial({ color: 0xe6e8f0, roughness: 0.5 }));
    body.position.set(0, 1.15, 0);
    const hlL = new Mesh(new BoxGeometry(0.38, 0.20, 0.1), lampMat);
    hlL.position.set(-0.72, 0.82, 2.42);
    const hlR = hlL.clone();
    hlR.position.x = 0.72;
    g.add(body, hlL, hlR);
  } else if (kind === 'sedan') {
    const body = new Mesh(new BoxGeometry(1.92, 0.78, 4.1), new MeshStandardMaterial({ color: 0xff477e, roughness: 0.4 }));
    body.position.set(0, 0.58, 0);
    const roof = new Mesh(new BoxGeometry(1.62, 0.54, 2.0), new MeshStandardMaterial({ color: 0x1d2538, roughness: 0.3 }));
    roof.position.set(0, 1.12, -0.2);
    const hlL = new Mesh(new BoxGeometry(0.36, 0.16, 0.1), lampMat);
    hlL.position.set(-0.68, 0.62, 2.08);
    const hlR = hlL.clone();
    hlR.position.x = 0.68;
    const tl = new Mesh(new BoxGeometry(1.4, 0.14, 0.08), tailMat);
    tl.position.set(0, 0.62, -2.07);
    g.add(body, roof, hlL, hlR, tl);
  } else {
    // Highway construction barrier (jumpable!)
    const bar = new Mesh(new BoxGeometry(2.35, 0.78, 0.65), new MeshStandardMaterial({ color: 0xff6b2b, roughness: 0.6 }));
    bar.position.set(0, 0.39, 0);
    const stripe = new Mesh(new BoxGeometry(2.38, 0.18, 0.68), new MeshBasicMaterial({ color: 0xfffef5 }));
    stripe.position.set(0, 0.56, 0);
    g.add(bar, stripe);
  }
  return g;
}

export function createHighwayWorld(scene, camera) {
  scene.background = new Color(0x1b1530);
  scene.fog = new FogExp2(0x261d3d, 0.0115);

  const hemi = new HemisphereLight(0xa38cc4, 0x221a30, 1.25);
  const key = new DirectionalLight(0xffe0b2, 2.2);
  key.position.set(14, 24, 18);
  const rim = new DirectionalLight(0x30ebff, 1.1);
  rim.position.set(-14, 12, -22);
  scene.add(hemi, key, rim);

  const worldGroup = new Group();
  scene.add(worldGroup);

  const roadTex = makeRoadTexture();
  const slideBannerTex = makeSlideBannerTexture();
  const roadMat = new MeshStandardMaterial({
    map: roadTex,
    roughness: 0.32,
    metalness: 0.18,
  });
  const road = new Mesh(new PlaneGeometry(16.4, 260), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -90);
  worldGroup.add(road);

  // Guardrails & glowing sodium streetlights lining the motorway
  const railMat = new MeshStandardMaterial({ color: 0x3b4459, roughness: 0.55, metalness: 0.45 });
  const vergeMat = new MeshStandardMaterial({ color: 0x161426, roughness: 0.95 });
  for (const side of [-1, 1]) {
    const rail = new Mesh(new BoxGeometry(0.28, 0.85, 260), railMat);
    rail.position.set(side * 8.4, 0.42, -90);
    const verge = new Mesh(new PlaneGeometry(120, 260), vergeMat);
    verge.rotation.x = -Math.PI / 2;
    verge.position.set(side * 68.4, -0.05, -90);
    worldGroup.add(rail, verge);
  }

  // Horizon retro sunset glow disc
  const sunDisc = new Mesh(
    new SphereGeometry(18, 18, 14),
    new MeshBasicMaterial({ color: 0xff9a44, fog: false }),
  );
  sunDisc.position.set(0, 12, -195);
  worldGroup.add(sunDisc);

  const lamps = [];
  const poleGeo = new CylinderGeometry(0.09, 0.13, 8.2, 6);
  const armGeo = new BoxGeometry(2.4, 0.12, 0.12);
  const bulbGeo = new BoxGeometry(0.75, 0.14, 0.32);
  const poleMat = new MeshStandardMaterial({ color: 0x262c3d, roughness: 0.6 });
  const bulbMat = new MeshBasicMaterial({ color: 0xffd07a });
  for (let i = 0; i < 8; i++) {
    const pair = new Group();
    pair.position.z = 10 - i * 26;
    for (const side of [-1, 1]) {
      const pole = new Mesh(poleGeo, poleMat);
      pole.position.set(side * 8.9, 4.1, 0);
      const arm = new Mesh(armGeo, poleMat);
      arm.position.set(side * 7.7, 8.15, 0);
      const bulb = new Mesh(bulbGeo, bulbMat);
      bulb.position.set(side * 6.7, 8.05, 0);
      pair.add(pole, arm, bulb);
    }
    lamps.push(pair);
    worldGroup.add(pair);
  }

  // Hero Pig root (instant procedural bandana pig on Frame 1 -> async swap to real 31-bone pig.glb!)
  const pigRoot = new Group();
  const pigPivot = new Group();
  pigRoot.add(pigPivot);
  let fallbackPig = buildFallbackPig();
  pigPivot.add(fallbackPig);
  worldGroup.add(pigRoot);

  let pigMixer = null;
  let pigWalkAction = null;
  let pigBandana = null;
  let pigGlbLoaded = false;

  // Cached GLB vehicle prototypes (populated asynchronously)
  const vehicleTemplates = { semi: null, van: null, sedan: null };
  const loader = new GLTFLoader();

  function normalizeModel(root, targetHeight, faceForwardZ = true) {
    const box = new Box3().setFromObject(root);
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);
    const scale = targetHeight / Math.max(size.y, 0.1);
    root.scale.setScalar(scale);
    root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    if (faceForwardZ) root.rotation.y = Math.PI;
    const holder = new Group();
    holder.add(root);
    return holder;
  }

  // Non-blocking async GLB hydration (never blocks Frame 1 ready()!)
  loader.load('assets/models/pig.glb', (gltf) => {
    const model = gltf.scene;
    model.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.color) m.color.setHex(0xff9ab8);
          if (m.emissive) { m.emissive.setHex(0x4a1628); m.emissiveIntensity = 0.18; }
          m.roughness = Math.max(m.roughness ?? 0.72, 0.70);
        }
      }
    });
    const holder = normalizeModel(model, 0.96, true);
    pigBandana = buildHeadband();
    const headBone = model.getObjectByName('head');
    if (headBone) headBone.add(pigBandana.grp);
    else {
      pigBandana.grp.position.set(0, 0.68, -0.52);
      holder.add(pigBandana.grp);
    }
    pigMixer = new AnimationMixer(model);
    const walkClip = gltf.animations.find((c) => c.name.toLowerCase() === 'walk') || gltf.animations[0];
    if (walkClip) {
      pigWalkAction = pigMixer.clipAction(walkClip);
      pigWalkAction.setLoop(LoopRepeat, Infinity);
      pigWalkAction.play();
    }
    if (fallbackPig) {
      pigPivot.remove(fallbackPig);
      fallbackPig = null;
    }
    pigPivot.add(holder);
    pigGlbLoaded = true;
  }, undefined, () => {
    // Keep procedural bandana pig seamlessly on failure
  });

  for (const [kind, file, h] of [
    ['semi', 'assets/models/semi.glb', 3.4],
    ['van', 'assets/models/van.glb', 2.05],
    ['sedan', 'assets/models/sedan.glb', 1.42],
  ]) {
    loader.load(file, (gltf) => {
      const m = gltf.scene;
      const holder = normalizeModel(m, h, false);
      if (kind === 'semi') {
        // Lift semi body slightly + add iconic high-contrast `↓ SLIDE ↓` hazard banner
        holder.position.y = 0.15;
        const banner = new Mesh(new PlaneGeometry(2.1, 0.38), new MeshBasicMaterial({ map: slideBannerTex }));
        banner.position.set(0, 1.02, 3.6);
        holder.add(banner);
      }
      vehicleTemplates[kind] = holder;
    }, undefined, () => {});
  }

  // Active traffic obstacles
  const obstacles = [];
  let spawnSeed = 19;
  let lastGap = -1;
  let waveCount = 0;

  function clearObstacles() {
    for (const o of obstacles) worldGroup.remove(o.mesh);
    obstacles.length = 0;
  }

  function spawnObstacle(kind, x, z) {
    let mesh;
    if (vehicleTemplates[kind]) {
      mesh = vehicleTemplates[kind].clone(true);
    } else {
      mesh = buildFallbackVehicle(kind, slideBannerTex);
    }
    mesh.position.set(x, 0, z);
    worldGroup.add(mesh);

    const spec =
      kind === 'semi' ? { halfW: 1.15, halfLen: 4.1, ownSpeed: 13, jumpable: false, topY: 3.4, clearanceY: 0.78 }
      : kind === 'van' ? { halfW: 1.0, halfLen: 2.3, ownSpeed: 15, jumpable: false, topY: 2.0, clearanceY: 0 }
      : kind === 'sedan' ? { halfW: 0.94, halfLen: 1.95, ownSpeed: 17, jumpable: true, topY: 1.28, clearanceY: 0 }
      : { halfW: 1.12, halfLen: 0.52, ownSpeed: 0, jumpable: true, topY: 0.78, clearanceY: 0 };

    obstacles.push({ kind, x, z, mesh, nearMissed: false, underSlid: false, vaulted: false, ...spec });
  }

  function spawnWave(zBase = -105) {
    const rng = () => {
      spawnSeed = (spawnSeed * 1664525 + 1013904223) >>> 0;
      return (spawnSeed >>> 8) / 16777216;
    };
    let gap = Math.floor(rng() * 4);
    if (gap === lastGap) gap = (gap + 1) % 4;
    lastGap = gap;
    const type = waveCount++ % 3;
    for (let i = 0; i < 4; i++) {
      if (i === gap) continue;
      const r = rng();
      const kind = type === 2 && i === ((gap + 2) % 4)
        ? 'barrier'
        : r < 0.34 ? 'semi' : r < 0.64 ? 'van' : 'sedan';
      spawnObstacle(kind, LANE_CENTERS[i], zBase - (i % 2) * 5.5);
    }
  }

  // Seed visible oncoming traffic immediately on Frame 1 while leaving the pig's starting lane open for fair reaction!
  function seedInitialTraffic() {
    clearObstacles();
    spawnObstacle('semi', LANE_CENTERS[2], -26);
    spawnObstacle('sedan', LANE_CENTERS[0], -22);
    spawnObstacle('van', LANE_CENTERS[3], -36);
    spawnObstacle('semi', LANE_CENTERS[1], -74);
  }
  seedInitialTraffic();

  // Simulation state (shared across Feed & Detail!)
  const sim = {
    mode: 'feed', // 'feed' | 'detail'
    phase: 'playing', // 'playing' | 'gameover'
    meters: 0,
    weightKg: START_WEIGHT_KG,
    closeCount: 0,
    bestMeters: 0,
    lightestKg: START_WEIGHT_KG,
    pigX: -1.5,
    pigY: 0,
    latVel: 0,
    vertVel: 0,
    touchTargetX: null,
    isAirborne: false,
    slideTimer: 0,
    slideBlend: 0,
    spawnTimer: 0.75,
    shake: 0,
    callout: '',
    calloutTimer: 0,
    time: 0,
    feedTapCount: 0,
    trotPhase: 0,
  };

  function burnWeight(kg) {
    sim.weightKg = Math.max(MIN_WEIGHT_KG, sim.weightKg - kg);
    if (sim.weightKg < sim.lightestKg) sim.lightestKg = Math.round(sim.weightKg);
  }

  function setCallout(text, dur = 1.15) {
    sim.callout = text;
    sim.calloutTimer = dur;
  }

  function resetRun() {
    sim.phase = 'playing';
    sim.meters = 0;
    sim.weightKg = START_WEIGHT_KG;
    sim.closeCount = 0;
    sim.pigX = -1.5;
    sim.pigY = 0;
    sim.latVel = 0;
    sim.vertVel = 0;
    sim.touchTargetX = null;
    sim.isAirborne = false;
    sim.slideTimer = 0;
    sim.slideBlend = 0;
    sim.spawnTimer = 0.85;
    sim.shake = 0;
    sim.callout = '';
    sim.calloutTimer = 0;
    seedInitialTraffic();
  }

  function jump() {
    if (sim.phase !== 'playing' || sim.isAirborne) return false;
    const prof = getWeightProfile(sim.weightKg, sim.meters);
    sim.vertVel = prof.jumpVelocity;
    sim.isAirborne = true;
    sim.slideTimer = 0;
    return true;
  }

  function slide() {
    if (sim.phase !== 'playing') return false;
    if (sim.isAirborne) sim.vertVel = Math.min(sim.vertVel, -18);
    sim.slideTimer = 0.65;
    setCallout('贴地滑铲！', 0.75);
    return true;
  }

  function feedDodgeTap() {
    // Feed single-tap action: hop + zip cleanly to a safe open lane + shed weight!
    sim.feedTapCount += 1;
    let bestLane = LANE_CENTERS[1];
    let bestScore = -Infinity;
    for (const lx of LANE_CENTERS) {
      let minDist = 999;
      for (const o of obstacles) {
        if (o.z > 2 || o.z < -42) continue;
        if (Math.abs(o.x - lx) < 1.6) minDist = Math.min(minDist, Math.abs(o.z));
      }
      const changeBonus = Math.abs(lx - sim.pigX) > 1.2 ? 6 : 0;
      const sc = minDist + changeBonus;
      if (sc > bestScore) {
        bestScore = sc;
        bestLane = lx;
      }
    }
    sim.touchTargetX = bestLane;
    if (!sim.isAirborne) {
      sim.vertVel = 11.8;
      sim.isAirborne = true;
    }
    burnWeight(3.8);
    sim.closeCount += 5;
    sim.shake = 0.22;
    setCallout(`急闪甩肉 -3.8KG！`, 1.0);
  }

  function update(dt) {
    sim.time += dt;
    sim.shake = Math.max(0, sim.shake - dt * 2.4);
    if (sim.calloutTimer > 0) {
      sim.calloutTimer = Math.max(0, sim.calloutTimer - dt);
      if (sim.calloutTimer <= 0) sim.callout = '';
    }

    const prof = getWeightProfile(sim.weightKg, sim.meters);
    const speed = sim.phase === 'gameover' ? 0 : prof.forwardSpeed;

    // Scroll wet asphalt & streetlights
    roadTex.offset.y -= speed * dt * 0.085;
    for (const lp of lamps) {
      lp.position.z += speed * dt;
      if (lp.position.z > 22) lp.position.z -= 208;
    }

    if (sim.phase === 'playing') {
      sim.meters += speed * dt;
      if (sim.meters > sim.bestMeters) sim.bestMeters = Math.round(sim.meters);
      burnWeight(speed * dt * 0.068);

      // In Feed preview mode, keep gentle auto-safety steering so the pig never crashes on passive scroll
      if (sim.mode === 'feed') {
        const threat = obstacles.find((o) => o.z < 2 && o.z > -22 && Math.abs(o.x - sim.pigX) < o.halfW + 0.72);
        if (threat) {
          let safest = LANE_CENTERS[0];
          let bestDist = -1;
          for (const lx of LANE_CENTERS) {
            let nearest = 99;
            for (const o of obstacles) {
              if (o.z > 2 || o.z < -34) continue;
              if (Math.abs(o.x - lx) < 1.5) nearest = Math.min(nearest, Math.abs(o.z));
            }
            if (nearest > bestDist) { bestDist = nearest; safest = lx; }
          }
          sim.touchTargetX = safest;
        }
      }

      // Continuous lateral physics
      if (sim.touchTargetX !== null) {
        const target = Math.max(-ROAD_HALF_X, Math.min(ROAD_HALF_X, sim.touchTargetX));
        const err = target - sim.pigX;
        const desiredVel = Math.max(-18, Math.min(18, err * 12));
        sim.latVel += (desiredVel - sim.latVel) * Math.min(1, dt * 16);
      } else {
        sim.latVel *= Math.exp(-prof.lateralGrip * dt);
      }
      sim.pigX = Math.max(-ROAD_HALF_X, Math.min(ROAD_HALF_X, sim.pigX + sim.latVel * dt));

      // Jump & gravity
      if (sim.isAirborne || sim.pigY > 0) {
        sim.vertVel -= prof.gravity * dt;
        sim.pigY += sim.vertVel * dt;
        if (sim.pigY <= 0) {
          sim.pigY = 0;
          sim.vertVel = 0;
          sim.isAirborne = false;
        }
      }

      // Slide blend
      if (sim.slideTimer > 0) sim.slideTimer = Math.max(0, sim.slideTimer - dt);
      const slideTarget = sim.slideTimer > 0 && !sim.isAirborne ? 1 : 0;
      sim.slideBlend += (slideTarget - sim.slideBlend) * Math.min(1, dt * 14);

      // Traffic waves & collision
      sim.spawnTimer -= dt;
      if (sim.spawnTimer <= 0) {
        spawnWave(-106);
        sim.spawnTimer = Math.max(0.72, 1.18 - prof.leanness * 0.34);
      }

      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        o.z += (speed + o.ownSpeed) * dt;
        o.mesh.position.set(o.x, 0, o.z);
        if (o.z > 20) {
          worldGroup.remove(o.mesh);
          obstacles.splice(i, 1);
          continue;
        }

        if (sim.mode === 'feed') continue;

        const dx = Math.abs(sim.pigX - o.x);
        const dz = Math.abs(o.z);
        const pigH = sim.slideBlend > 0.35 ? prof.slideHeight : prof.standHeight;
        const inZ = dz < o.halfLen + 0.25;
        const inX = dx < o.halfW + prof.standHalfW - 0.14;

        if (inZ && inX) {
          if (o.jumpable && sim.pigY >= o.topY - 0.18) {
            if (!o.vaulted) {
              o.vaulted = true;
              o.nearMissed = true;
              sim.closeCount += 10;
              burnWeight(3.4);
              setCallout('凌空跃车 +10 · -3.4KG', 1.1);
            }
          } else if (o.clearanceY > 0 && sim.pigY + pigH <= o.clearanceY + 0.14 && dx < 0.88) {
            if (!o.underSlid) {
              o.underSlid = true;
              sim.closeCount += 10;
              burnWeight(4.6);
              sim.shake = 0.28;
              setCallout('钻过半挂车底 +10 · -4.6KG', 1.25);
            }
          } else {
            sim.phase = 'gameover';
            sim.shake = 0.65;
            setCallout('撞车回运猪车！', 2.0);
          }
        } else if (!o.nearMissed && o.z > -0.5 && o.z < o.halfLen + 1.1 && dx < o.halfW + prof.standHalfW + 0.85) {
          o.nearMissed = true;
          sim.closeCount += 5;
          burnWeight(2.4);
          sim.shake = 0.14;
          setCallout('贴脸擦肩 +5 · -2.4KG', 0.9);
        }
      }
    }

    // Animate Hero Pig (140 -> 52 kg slimming + trot + lean + belly-slide!)
    sim.trotPhase += dt * (sim.phase === 'playing' ? 12 + prof.leanness * 5 : 2);
    const sx = 0.88 + prof.fatness * 0.24;
    const sy = (0.92 + prof.fatness * 0.14) * (1 - sim.slideBlend * 0.32);
    const sz = (1.0 + prof.fatness * 0.04) * (1 + sim.slideBlend * 0.12);
    const bounce = sim.isAirborne || sim.phase !== 'playing' ? 0 : Math.abs(Math.sin(sim.trotPhase)) * 0.06 * (1 - sim.slideBlend);
    pigRoot.position.set(sim.pigX, sim.pigY + bounce, 0);
    pigPivot.scale.set(sx, sy, sz);
    pigPivot.rotation.set(
      sim.isAirborne ? -0.18 : sim.slideBlend * 0.12,
      Math.max(-0.28, Math.min(0.28, -sim.latVel * 0.02)),
      sim.phase === 'gameover' ? 1.28 : Math.max(-0.32, Math.min(0.32, -sim.latVel * 0.032)) + Math.sin(sim.trotPhase * 0.5) * 0.05 * (1 - sim.slideBlend),
    );

    if (pigMixer) {
      if (pigWalkAction) pigWalkAction.timeScale = sim.phase === 'playing' ? 2.0 + prof.leanness * 1.4 : 0.2;
      pigMixer.update(dt);
    }
    if (pigBandana) {
      const fl = Math.sin(sim.time * 18) * 0.22;
      pigBandana.ribL.rotation.z = 0.25 + fl;
      pigBandana.ribR.rotation.z = -0.25 - fl;
    }

    // Centered, punchy portrait 3P chase camera so the ENTIRE bandana pig + 4 lanes + sunset + semis frame cleanly!
    const sxShake = (Math.random() - 0.5) * sim.shake * 0.32;
    const syShake = (Math.random() - 0.5) * sim.shake * 0.32;
    const targetCamX = sim.pigX * 0.92 + 0.06;
    const targetCamY = 1.68 - sim.slideBlend * 0.24 + sim.pigY * 0.28;
    const targetCamZ = 4.15 - prof.leanness * 0.22;
    camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 10);
    camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 10);
    camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 10);
    camera.position.x += sxShake;
    camera.position.y += syShake;
    camera.lookAt(sim.pigX * 0.92, 0.86 + sim.pigY * 0.2, -26);
    const targetFov = 70 + prof.leanness * 10;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
  }

  function dispose() {
    roadTex.dispose();
    slideBannerTex.dispose();
    worldGroup.traverse((obj) => {
      obj.geometry?.dispose?.();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) m?.dispose?.();
    });
    scene.remove(worldGroup);
  }

  return {
    sim,
    get pigGlbLoaded() { return pigGlbLoaded; },
    update,
    resetRun,
    jump,
    slide,
    feedDodgeTap,
    dispose,
  };
}
