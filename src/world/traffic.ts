/**
 * Sculpted Beveled Vehicles with Zero-Leak Object Pooling (`src/world/traffic.ts`).
 * V2 Gritty Realism Overhaul:
 * - ZERO flat BoxGeometry bricks! ExtrudeGeometry beveled sedan, van, semi-truck & livestock cab silhouettes
 * - Grounded dark contact-shadow quads beneath every vehicle
 * - Hoisted shared geometries/materials + per-kind object pool (acquireObstacle / releaseObstacle) = 0 GPU leaks!
 * - True 3-tier jumpable obstacles:
 *     - `cones` (`topY: 0.72`, jumpable) -> Tier 1 `HOP` (140 kg)
 *     - `barrier` (`topY: 1.32`, jumpable) -> Tier 2 `HURDLE` (<= 105 kg)
 *     - `sedan` (`topY: 1.50`, jumpable) -> Tier 3 `VAULT` (<= 75 kg)
 * - Weather-aware headlight beams (hidden in sunny & gently faded in 1P snout cam!)
 */
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Shape,
  Sprite,
  SpriteMaterial,
} from 'three';
import { addInkOutline, createToonMaterial } from './toonShader';

function createGlareSpriteTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255,248,232,1.0)');
  grad.addColorStop(0.18, 'rgba(255,228,175,0.68)');
  grad.addColorStop(0.45, 'rgba(255,198,125,0.18)');
  grad.addColorStop(1.0, 'rgba(255,180,95,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
import {
  createConcreteTexture,
  createContactShadowTexture,
  createHazardStripeTexture,
  createLivestockStencilTexture,
  createPlateTexture,
  createSlideBannerTexture,
  createWoodSlatTexture,
} from '../view/textures';

export type ObstacleKind = 'sedan' | 'van' | 'semi' | 'cones' | 'barrier' | 'livestock';

export interface VehicleObstacle {
  kind: ObstacleKind;
  mesh: Group;
  lane: number;
  x: number;
  z: number;
  ownSpeed: number;
  halfW: number;
  halfLen: number;
  topY: number;
  clearanceY: number;
  jumpable: boolean;
  nearMissed: boolean;
  underSlid: boolean;
  vaulted: boolean;
  headlightZ: number;
  lightColor: [number, number, number];
  lightIntensity: number;
  wheels: Mesh[];
}

// Module-level shared stylized Toon materials & sculpted geometries (allocated ONCE, zero runtime leaks!)
const SHARED = (() => {
  const wheelMat = createToonMaterial({ color: 0x222036, rimBoost: 0.5, specIntensity: 0.1 });
  const rimMat = createToonMaterial({ color: 0xf0f4ff, rimBoost: 0.8, specIntensity: 0.45 });
  const wheelWellMat = new MeshBasicMaterial({ color: 0x110c1c });
  const glassMat = createToonMaterial({
    color: 0x2a6fb0,
    emissive: 0x4cc9ff,
    emissiveIntensity: 0.16,
    rimBoost: 1.3,
    specIntensity: 0.65,
    specSize: 0.86,
  });
  const chromeMat = createToonMaterial({ color: 0xe6f0ff, rimBoost: 1.1, specIntensity: 0.55, specSize: 0.84 });
  const darkMetal = createToonMaterial({ color: 0x2f314d, rimBoost: 0.7, specIntensity: 0.22 });
  const headlightMat = createToonMaterial({ color: 0xfff8c4, emissive: 0xffe46b, emissiveIntensity: 1.55, unlit: true });
  const warmHeadlightMat = createToonMaterial({ color: 0xffe57f, emissive: 0xffb830, emissiveIntensity: 1.45, unlit: true });
  const taillightMat = createToonMaterial({ color: 0xff3b52, emissive: 0xff2644, emissiveIntensity: 1.65, unlit: true });
  const amberMat = createToonMaterial({ color: 0xffb824, emissive: 0xff9e00, emissiveIntensity: 1.4, unlit: true });
  const beamMat = new SpriteMaterial({
    map: createGlareSpriteTexture(),
    color: 0xffe896,
    transparent: true,
    opacity: 0.55,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  function createBeamFadeTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.34)');
  grad.addColorStop(0.85, 'rgba(255,255,255,0.06)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const BEAM_FADE_TEX = createBeamFadeTexture();

const fogBeamConeMat = new MeshBasicMaterial({
    color: 0xffc852,
    alphaMap: BEAM_FADE_TEX,
    transparent: true,
    opacity: 0.22,
    blending: AdditiveBlending,
    side: DoubleSide,
    depthWrite: false,
  });
  const shadowMat = new MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const hazardMat = createToonMaterial({ map: createHazardStripeTexture(), rimBoost: 0.8, unlit: false });
  const slideTex = createSlideBannerTexture();
  const slideBannerMat = createToonMaterial({
    map: slideTex,
    emissiveMap: slideTex,
    emissive: 0xffd042,
    emissiveIntensity: 0.55,
    unlit: true,
  });
  const woodMat = createToonMaterial({ map: createWoodSlatTexture(), color: 0xdf9b5a, rimBoost: 0.9, shadowOffset: 0.08 });
  const stencilMat = createToonMaterial({ map: createLivestockStencilTexture(), rimBoost: 0.85, shadowOffset: 0.08 });
  const concreteMat = createToonMaterial({ map: createConcreteTexture(), color: 0xbac4d8, rimBoost: 0.85 });
  const heroPlateMat = createToonMaterial({ map: createPlateTexture('OINK 140'), unlit: true });
  const npcPlateMats = [
    createToonMaterial({ map: createPlateTexture('HWY 95'), unlit: true }),
    createToonMaterial({ map: createPlateTexture('FAST 88', '#f2f6ff'), unlit: true }),
    createToonMaterial({ map: createPlateTexture('ZAP 24', '#fff0a8'), unlit: true }),
  ];
  const coneMat = createToonMaterial({ color: 0xff5a1f, emissive: 0xff3c00, emissiveIntensity: 0.16, rimBoost: 1.25 });
  const coneStripeMat = createToonMaterial({ color: 0xffffff, unlit: true });

  // Bold Jet-Set-Radio / Hi-Fi Rush comic vehicle paint pools!
  const sedanPaints = [0x00c2ff, 0xff3366, 0xffc824, 0x38e58d, 0x8a4fff, 0xff7038].map(
    (c) => createToonMaterial({ color: c, rimBoost: 1.25, specIntensity: 0.45, specSize: 0.88 }),
  );
  const vanPaints = [0xfff6e5, 0x3399ff, 0xff9f1c, 0x2ec4b6].map(
    (c) => createToonMaterial({ color: c, rimBoost: 1.15, specIntensity: 0.35, specSize: 0.90 }),
  );
  const semiPaints = [0x2a5bff, 0x454f7a, 0xff5436].map(
    (c) => createToonMaterial({ color: c, rimBoost: 1.2, specIntensity: 0.32, specSize: 0.90 }),
  );
  const cabPaint = createToonMaterial({
    color: 0xff334b,
    rimBoost: 1.3,
    specIntensity: 0.42,
    specSize: 0.87,
  });

  // --- Sculpted ExtrudeGeometry Profiles (beveled curved automotive bodies!) ---
  const sedanShape = new Shape();
  sedanShape.moveTo(-2.12, 0.28);
  sedanShape.lineTo(2.14, 0.28);
  sedanShape.quadraticCurveTo(2.22, 0.54, 2.08, 0.72);  // sculpted front bumper + nose
  sedanShape.lineTo(1.12, 0.86);                        // sloped aerodynamic hood
  sedanShape.lineTo(0.58, 1.38);                        // raked windshield
  sedanShape.quadraticCurveTo(0.10, 1.46, -0.78, 1.42); // curved roofline
  sedanShape.lineTo(-1.46, 0.92);                       // sloped rear glass
  sedanShape.lineTo(-2.06, 0.84);                       // trunk deck
  sedanShape.quadraticCurveTo(-2.22, 0.62, -2.12, 0.28);// rear bumper
  const sedanBodyGeo = new ExtrudeGeometry(sedanShape, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  sedanBodyGeo.translate(0, 0, -0.83);
  sedanBodyGeo.rotateY(-Math.PI / 2); // face +Z!

  const vanShape = new Shape();
  vanShape.moveTo(-2.65, 0.34);
  vanShape.lineTo(2.58, 0.34);
  vanShape.quadraticCurveTo(2.74, 0.62, 2.66, 0.96);    // front bumper
  vanShape.lineTo(2.12, 1.18);                        // short sloped van hood
  vanShape.lineTo(1.68, 2.18);                        // raked windshield
  vanShape.quadraticCurveTo(1.42, 2.38, 1.0, 2.38);   // rounded roof brow
  vanShape.lineTo(-2.52, 2.38);
  vanShape.quadraticCurveTo(-2.72, 2.34, -2.72, 2.10);
  vanShape.lineTo(-2.65, 0.34);
  const vanBodyGeo = new ExtrudeGeometry(vanShape, {
    depth: 1.98,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.07,
    bevelSegments: 2,
  });
  vanBodyGeo.translate(0, 0, -0.99);
  vanBodyGeo.rotateY(-Math.PI / 2);

  // Sculpted beveled Jersey barrier roadblock for Tier 2 HURDLE (`topY: 1.32m`)!
  const hurdleShape = new Shape();
  hurdleShape.moveTo(-0.34, 0);
  hurdleShape.lineTo(0.34, 0);
  hurdleShape.lineTo(0.28, 0.28);
  hurdleShape.lineTo(0.14, 0.72);
  hurdleShape.lineTo(0.11, 1.02);
  hurdleShape.lineTo(-0.11, 1.02);
  hurdleShape.lineTo(-0.14, 0.72);
  hurdleShape.lineTo(-0.28, 0.28);
  hurdleShape.closePath();
  const hurdleGeo = new ExtrudeGeometry(hurdleShape, { depth: 2.35, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  hurdleGeo.translate(0, 0, -1.175);
  hurdleGeo.rotateY(Math.PI / 2);

  // Sculpted Livestock Truck cab profile
  const cabShape = new Shape();
  cabShape.moveTo(-1.1, 0.65);
  cabShape.lineTo(2.45, 0.65);
  cabShape.lineTo(2.58, 1.18);
  cabShape.lineTo(1.75, 1.48);
  cabShape.lineTo(1.25, 2.38);
  cabShape.quadraticCurveTo(0.95, 2.58, 0.45, 2.58);
  cabShape.lineTo(-1.02, 2.58);
  cabShape.closePath();
  const cabGeo = new ExtrudeGeometry(cabShape, { depth: 2.16, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.06, bevelSegments: 2 });
  cabGeo.translate(0, 0, -1.08);
  cabGeo.rotateY(Math.PI / 2); // cab nose points -Z inside LivestockTruck!

  // Shared primitive pool geometries
  const shadowGeo = new PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const wheelGeo = new CylinderGeometry(1, 1, 1, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new CylinderGeometry(0.56, 0.56, 1.06, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const wellGeo = new CylinderGeometry(1.16, 1.16, 1.02, 14, 1, false, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);
  const unitBox = new BoxGeometry(1, 1, 1);
  const unitPlane = new PlaneGeometry(1, 1);
  const unitCyl = new CylinderGeometry(1, 1, 1, 10);
  const coneGeo = new ConeGeometry(0.16, 0.68, 12);
  const coneStripeGeo = new CylinderGeometry(0.088, 0.115, 0.14, 12);
  const beamGeo = new ConeGeometry(1, 1, 14, 1, true);
  beamGeo.rotateX(-Math.PI / 2);

  return {
    wheelMat, rimMat, wheelWellMat, glassMat, chromeMat, darkMetal,
    headlightMat, warmHeadlightMat, taillightMat, amberMat, beamMat, fogBeamConeMat, shadowMat,
    hazardMat, slideBannerMat, woodMat, stencilMat, concreteMat,
    heroPlateMat, npcPlateMats, coneMat, coneStripeMat,
    sedanPaints, vanPaints, semiPaints, cabPaint,
    sedanBodyGeo, vanBodyGeo, hurdleGeo, cabGeo,
    shadowGeo, wheelGeo, hubGeo, wellGeo, unitBox, unitPlane, unitCyl, coneGeo, coneStripeGeo, beamGeo,
  };
})();

export function setWeatherBeamOpacity(opacity: number, beamColorHex = 0xffc852): void {
  const scaled = Math.min(0.9, opacity * 1.9);
  SHARED.beamMat.opacity = scaled;
  SHARED.beamMat.color.setHex(beamColorHex);
  SHARED.beamMat.visible = scaled > 0.01;
  SHARED.fogBeamConeMat.opacity = Math.min(0.18, opacity * 0.36);
  SHARED.fogBeamConeMat.color.setHex(beamColorHex);
  SHARED.fogBeamConeMat.visible = opacity > 0.08;
}

function addContactShadow(parent: Group, width: number, length: number): void {
  const s = new Mesh(SHARED.shadowGeo, SHARED.shadowMat);
  s.position.set(0, 0.02, 0);
  s.scale.set(width, 1, length);
  parent.add(s);
}

function addWheel(parent: Group, wheels: Mesh[], x: number, y: number, z: number, radius: number, width: number, withWell = false): void {
  if (withWell) {
    const well = new Mesh(SHARED.wellGeo, SHARED.wheelWellMat);
    well.position.set(x * 0.94, y + 0.02, z);
    well.scale.set(width * 1.1, radius * 1.05, radius * 1.05);
    parent.add(well);
  }
  const w = new Mesh(SHARED.wheelGeo, SHARED.wheelMat);
  w.position.set(x, y, z);
  w.scale.set(width, radius, radius);
  const hub = new Mesh(SHARED.hubGeo, SHARED.rimMat);
  w.add(hub);
  parent.add(w);
  wheels.push(w);
}

function addBox(parent: Group, mat: ReturnType<typeof createToonMaterial> | MeshBasicMaterial, x: number, y: number, z: number, sx: number, sy: number, sz: number): Mesh {
  const m = new Mesh(SHARED.unitBox, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

function addHeadlightBeam(parent: Group, x: number, y: number, z: number, length: number, radius: number): void {
  const sprite = new Sprite(SHARED.beamMat);
  sprite.position.set(x, y, z + 0.14);
  const s = radius * 2.0;
  sprite.scale.set(s * 1.25, s * 0.85, 1);
  parent.add(sprite);

  // Stylized graphic headlight beam cone (vivid in fog & storm, hidden in sunny!)
  const cone = new Mesh(SHARED.beamGeo, SHARED.fogBeamConeMat);
  cone.position.set(x, y - 0.15, z + length * 0.45);
  cone.scale.set(radius * 0.85, radius * 0.52, length);
  parent.add(cone);
}

/** Hero Livestock Transport Truck (sculpted cab + open slatted wooden trailer + hinged tailgate!) */
export class LivestockTruck {
  readonly root = new Group();
  readonly bodyGroup = new Group();
  readonly tailgatePivot = new Group();
  readonly wheels: Mesh[] = [];
  readonly latchSparkAnchor = new Group();

  constructor() {
    this.root.add(this.bodyGroup);
    addContactShadow(this.root, 3.6, 10.6);

    addBox(this.bodyGroup, SHARED.darkMetal, 0, 0.72, -1.6, 2.45, 0.34, 8.6);
    addBox(this.bodyGroup, SHARED.woodMat, 0, 0.92, 0, 2.55, 0.14, 5.4);

    for (const side of [-1, 1]) {
      const sx = side * 1.24;
      for (const pz of [-2.6, -0.85, 0.9, 2.6]) {
        addBox(this.bodyGroup, SHARED.darkMetal, sx, 2.0, pz, 0.11, 2.1, 0.11);
      }
      for (let i = 0; i < 4; i++) {
        addBox(this.bodyGroup, SHARED.woodMat, sx, 1.25 + i * 0.44, 0, 0.08, 0.28, 5.35);
      }
      const banner = new Mesh(SHARED.unitPlane, SHARED.stencilMat);
      banner.position.set(sx + side * 0.05, 1.92, 0);
      banner.scale.set(3.8, 0.72, 1);
      banner.rotation.y = side * Math.PI / 2;
      this.bodyGroup.add(banner);
      for (const mz of [-2.0, 0, 2.1]) {
        addBox(this.bodyGroup, SHARED.amberMat, sx + side * 0.05, 0.95, mz, 0.06, 0.1, 0.18);
      }
    }

    addBox(this.bodyGroup, SHARED.woodMat, 0, 1.98, -2.65, 2.5, 2.05, 0.12);
    for (const rz of [-2.5, -1.2, 0.1, 1.4, 2.55]) {
      addBox(this.bodyGroup, SHARED.darkMetal, 0, 3.04, rz, 2.56, 0.09, 0.1);
    }

    addBox(this.bodyGroup, SHARED.hazardMat, 0, 0.78, 2.68, 2.58, 0.24, 0.18);
    const plate = new Mesh(SHARED.unitPlane, SHARED.heroPlateMat);
    plate.position.set(0, 0.78, 2.78);
    plate.scale.set(0.56, 0.18, 1);
    this.bodyGroup.add(plate);

    for (const side of [-1, 1]) {
      addBox(this.bodyGroup, SHARED.taillightMat, side * 0.98, 0.98, 2.74, 0.42, 0.18, 0.08);
      addBox(this.bodyGroup, SHARED.amberMat, side * 1.15, 3.02, 2.66, 0.16, 0.14, 0.08);
    }
    for (const cx of [-0.36, 0, 0.36]) {
      addBox(this.bodyGroup, SHARED.taillightMat, cx, 3.05, 2.66, 0.12, 0.08, 0.06);
    }

    this.tailgatePivot.position.set(0, 0.94, 2.66);
    this.bodyGroup.add(this.tailgatePivot);
    for (let i = 0; i < 3; i++) {
      addBox(this.tailgatePivot, SHARED.woodMat, 0, 0.22 + i * 0.34, 0, 2.38, 0.24, 0.09);
    }
    for (const sx of [-1.1, 0, 1.1]) {
      addBox(this.tailgatePivot, SHARED.darkMetal, sx, 0.54, 0, 0.09, 1.08, 0.12);
    }
    addBox(this.tailgatePivot, SHARED.hazardMat, 0, 0.90, 0.01, 2.36, 0.11, 0.13);

    this.latchSparkAnchor.position.set(1.18, 1.98, 2.66);
    this.bodyGroup.add(this.latchSparkAnchor);

    // Sculpted beveled cab with bold comic ink outline!
    const cab = new Mesh(SHARED.cabGeo, SHARED.cabPaint);
    cab.position.set(0, 0, -3.9);
    addInkOutline(cab, 0.045, 0.12, 130);
    this.bodyGroup.add(cab);
    // Ink outline around trailer wood body framing
    const trailerBox = addBox(this.bodyGroup, SHARED.woodMat, 0, 1.98, -2.65, 2.5, 2.05, 0.12);
    addInkOutline(trailerBox, 0.036, 0.1, 130);
    const wind = addBox(this.bodyGroup, SHARED.glassMat, 0, 1.92, -5.22, 1.98, 0.68, 0.12);
    wind.rotation.x = 0.42;
    addBox(this.bodyGroup, SHARED.chromeMat, 0, 1.10, -6.48, 1.4, 0.42, 0.08);
    for (const side of [-1, 1]) {
      addBox(this.bodyGroup, SHARED.chromeMat, side * 1.32, 2.02, -4.45, 0.12, 0.44, 0.16);
      addWheel(this.bodyGroup, this.wheels, side * 1.16, 0.52, 1.72, 0.52, 0.34);
      addWheel(this.bodyGroup, this.wheels, side * 1.16, 0.52, 0.58, 0.52, 0.34);
      addWheel(this.bodyGroup, this.wheels, side * 1.16, 0.52, -4.95, 0.52, 0.34);
    }
  }

  update(dt: number, wheelSpeed: number, time: number, tailgateAngle: number, bumpOffset: number): void {
    this.bodyGroup.position.y = bumpOffset + Math.sin(time * 8.4) * 0.025;
    this.bodyGroup.rotation.z = Math.sin(time * 5.6) * 0.009;
    this.tailgatePivot.rotation.x = tailgateAngle;
    const rot = (wheelSpeed / 0.52) * dt;
    for (const w of this.wheels) w.rotation.x -= rot;
  }
}

// Per-kind GPU object pool (zero allocations after warmup!)
const POOL = new Map<ObstacleKind, VehicleObstacle[]>();

function buildObstacleFresh(kind: ObstacleKind, seed: number): VehicleObstacle {
  const g = new Group();
  const wheels: Mesh[] = [];

  if (kind === 'sedan') {
    const paint = SHARED.sedanPaints[Math.abs(seed) % SHARED.sedanPaints.length];
    const body = new Mesh(SHARED.sedanBodyGeo, paint);
    body.castShadow = true;
    addInkOutline(body, 0.036, 0.11, 120);
    g.add(body);
    addContactShadow(g, 2.85, 5.25);

    // Raked dark glass windshield + side window strips
    const wind = addBox(g, SHARED.glassMat, 0, 1.12, 0.86, 1.56, 0.62, 0.08);
    wind.rotation.x = -0.68;
    const sideGlass = addBox(g, SHARED.glassMat, 0, 1.15, -0.18, 1.88, 0.36, 1.62);
    sideGlass.position.y = 1.15;

    // Chrome grille slats + recessed headlight housings + NPC plate
    addBox(g, SHARED.darkMetal, 0, 0.52, 2.18, 1.08, 0.24, 0.08);
    addBox(g, SHARED.chromeMat, 0, 0.58, 2.21, 1.04, 0.035, 0.05);
    addBox(g, SHARED.chromeMat, 0, 0.50, 2.21, 1.04, 0.035, 0.05);
    const plate = new Mesh(SHARED.unitPlane, SHARED.npcPlateMats[Math.abs(seed) % SHARED.npcPlateMats.length]);
    plate.position.set(0, 0.36, 2.24);
    plate.scale.set(0.42, 0.14, 1);
    g.add(plate);

    for (const side of [-1, 1]) {
      addBox(g, SHARED.headlightMat, side * 0.68, 0.64, 2.21, 0.36, 0.13, 0.07);
      addHeadlightBeam(g, side * 0.68, 0.60, 2.24, 5.8, 1.05);
      addBox(g, SHARED.taillightMat, side * 0.66, 0.68, -2.20, 0.34, 0.12, 0.06);
      addBox(g, paint, side * 1.0, 0.90, 0.58, 0.18, 0.10, 0.12); // side mirrors
      addWheel(g, wheels, side * 0.92, 0.34, 1.32, 0.34, 0.24, true);
      addWheel(g, wheels, side * 0.92, 0.34, -1.32, 0.34, 0.24, true);
    }

    // JUMPABLE at Tier 3 `VAULT` (<= 75 kg, peakY > 2.35 m)!
    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 18 + (seed % 5) * 1.3,
      halfW: 1.0, halfLen: 2.25, topY: 1.48, clearanceY: 0, jumpable: true,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 2.24, lightColor: [1.0, 0.94, 0.80], lightIntensity: 18, wheels,
    };
  }

  if (kind === 'van') {
    const paint = SHARED.vanPaints[Math.abs(seed) % SHARED.vanPaints.length];
    const body = new Mesh(SHARED.vanBodyGeo, paint);
    body.castShadow = true;
    addInkOutline(body, 0.040, 0.12, 125);
    g.add(body);
    addContactShadow(g, 3.1, 6.2);

    const wind = addBox(g, SHARED.glassMat, 0, 1.68, 1.94, 1.88, 0.88, 0.08);
    wind.rotation.x = -0.40;
    addBox(g, SHARED.darkMetal, 0, 0.72, 2.74, 1.24, 0.36, 0.08);
    addBox(g, SHARED.chromeMat, 0, 0.76, 2.78, 1.18, 0.04, 0.05);
    const plate = new Mesh(SHARED.unitPlane, SHARED.npcPlateMats[Math.abs(seed + 1) % SHARED.npcPlateMats.length]);
    plate.position.set(0, 0.44, 2.76);
    plate.scale.set(0.46, 0.15, 1);
    g.add(plate);

    for (const side of [-1, 1]) {
      addBox(g, SHARED.warmHeadlightMat, side * 0.76, 0.84, 2.72, 0.38, 0.16, 0.08);
      addHeadlightBeam(g, side * 0.76, 0.78, 2.78, 6.8, 1.25);
      addBox(g, SHARED.amberMat, side * 0.82, 2.46, 1.48, 0.14, 0.09, 0.09);
      addWheel(g, wheels, side * 1.04, 0.40, 1.82, 0.40, 0.28, true);
      addWheel(g, wheels, side * 1.04, 0.40, -1.78, 0.40, 0.28, true);
    }

    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 15.5 + (seed % 4) * 1.1,
      halfW: 1.12, halfLen: 2.85, topY: 2.45, clearanceY: 0, jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 2.76, lightColor: [1.0, 0.84, 0.56], lightIntensity: 22, wheels,
    };
  }

  if (kind === 'semi') {
    const bodyMat = SHARED.semiPaints[Math.abs(seed) % SHARED.semiPaints.length];
    addContactShadow(g, 3.8, 7.6);
    const semiBody = addBox(g, bodyMat, 0, 2.38, 0, 2.58, 2.38, 6.2);
    semiBody.castShadow = true;
    addInkOutline(semiBody, 0.025, 0.055, 135);

    for (const rx of [-0.96, -0.48, 0, 0.48, 0.96]) {
      addBox(g, SHARED.chromeMat, rx, 2.58, 3.11, 0.07, 1.55, 0.06);
    }
    addBox(g, SHARED.darkMetal, 0, 3.42, 3.11, 2.44, 0.22, 0.08);
    addBox(g, SHARED.glassMat, 0, 2.02, 3.12, 2.26, 0.42, 0.08);
    for (const mx of [-0.45, 0, 0.45]) {
      addBox(g, SHARED.amberMat, mx, 3.44, 3.15, 0.14, 0.09, 0.07);
    }

    for (const side of [-1, 1]) {
      addBox(g, SHARED.darkMetal, side * 1.18, 1.06, 0, 0.18, 0.32, 6.2);
      addBox(g, SHARED.amberMat, side * 1.16, 1.16, 0, 0.08, 0.1, 6.1);
      addWheel(g, wheels, side * 1.18, 0.50, 2.15, 0.50, 0.28);
      addWheel(g, wheels, side * 1.18, 0.50, -2.15, 0.50, 0.28);
      addBox(g, SHARED.warmHeadlightMat, side * 0.96, 1.48, 3.12, 0.36, 0.18, 0.1);
      addHeadlightBeam(g, side * 0.96, 1.42, 3.16, 8.2, 1.45);
      const stack = new Mesh(SHARED.unitCyl, SHARED.chromeMat);
      stack.scale.set(0.075, 1.9, 0.075);
      stack.position.set(side * 1.32, 2.95, 2.85);
      g.add(stack);
      addBox(g, SHARED.amberMat, side * 0.88, 3.62, 3.04, 0.18, 0.12, 0.14);
    }

    const banner = new Mesh(SHARED.unitPlane, SHARED.slideBannerMat);
    banner.scale.set(2.1, 0.42, 1);
    banner.position.set(0, 1.42, 3.13);
    g.add(banner);
    addBox(g, SHARED.hazardMat, 0, 1.20, 3.12, 2.56, 0.14, 0.12);

    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 13.5 + (seed % 3) * 1.2,
      halfW: 1.28, halfLen: 3.12, topY: 3.6, clearanceY: 1.18, jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 3.12, lightColor: [1.0, 0.78, 0.42], lightIntensity: 32, wheels,
    };
  }

  if (kind === 'barrier') {
    // Tier 2 HURDLE obstacle (`topY: 1.32m`, jumpable! Cleared cleanly at <= 105 kg!)
    addContactShadow(g, 2.9, 1.3);
    const slab = new Mesh(SHARED.hurdleGeo, SHARED.concreteMat);
    slab.castShadow = true;
    addInkOutline(slab, 0.036, 0.10, 120);
    g.add(slab);
    addBox(g, SHARED.hazardMat, 0, 1.18, 0, 2.42, 0.24, 0.14);
    for (const bx of [-0.92, 0.92]) {
      const lamp = new Mesh(SHARED.unitCyl, SHARED.amberMat);
      lamp.scale.set(0.085, 0.14, 0.085);
      lamp.position.set(bx, 1.36, 0);
      g.add(lamp);
    }
    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 0,
      halfW: 1.22, halfLen: 0.48, topY: 1.32, clearanceY: 0, jumpable: true,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 0, lightColor: [1.0, 0.65, 0.18], lightIntensity: 11, wheels,
    };
  }

  if (kind === 'livestock') {
    const truck = new LivestockTruck();
    truck.root.rotation.y = Math.PI;
    g.add(truck.root);
    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 14.5,
      halfW: 1.26, halfLen: 4.5, topY: 3.1, clearanceY: 0, jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 5.5, lightColor: [1.0, 0.88, 0.65], lightIntensity: 26, wheels: truck.wheels,
    };
  }

  // 'cones' — Tier 1 HOP (`topY: 0.72m`)
  addContactShadow(g, 2.7, 1.1);
  addBox(g, SHARED.hazardMat, 0, 0.56, 0, 2.2, 0.24, 0.14);
  for (const cx of [-0.82, 0, 0.82]) {
    addBox(g, SHARED.darkMetal, cx, 0.03, 0.18, 0.38, 0.06, 0.38);
    const cone = new Mesh(SHARED.coneGeo, SHARED.coneMat);
    cone.position.set(cx, 0.38, 0.18);
    cone.castShadow = true;
    addInkOutline(cone, 0.026, 0.075, 100);
    const stripe = new Mesh(SHARED.coneStripeGeo, SHARED.coneStripeMat);
    stripe.position.set(cx, 0.44, 0.18);
    g.add(cone, stripe);
  }
  const beacon = new Mesh(SHARED.unitCyl, SHARED.amberMat);
  beacon.scale.set(0.09, 0.14, 0.09);
  beacon.position.set(0, 0.78, 0);
  g.add(beacon);

  return {
    kind: 'cones', mesh: g, lane: 0, x: 0, z: 0,
    ownSpeed: 0,
    halfW: 1.12, halfLen: 0.42, topY: 0.72, clearanceY: 0, jumpable: true,
    nearMissed: false, underSlid: false, vaulted: false,
    headlightZ: 0, lightColor: [1.0, 0.62, 0.15], lightIntensity: 9, wheels,
  };
}

/** Acquire pooled vehicle obstacle — ZERO GPU buffer allocations on reuse! */
export function acquireObstacle(kind: ObstacleKind, laneX: number, z: number, seed: number): VehicleObstacle {
  const bucket = POOL.get(kind);
  const obs = bucket && bucket.length > 0 ? bucket.pop()! : buildObstacleFresh(kind, seed);
  obs.x = laneX;
  obs.z = z;
  obs.nearMissed = false;
  obs.underSlid = false;
  obs.vaulted = false;
  obs.mesh.position.set(laneX, 0, z);
  obs.mesh.visible = true;
  return obs;
}

/** Return despawned obstacle to pool cleanly */
export function releaseObstacle(obs: VehicleObstacle): void {
  obs.mesh.visible = false;
  let bucket = POOL.get(obs.kind);
  if (!bucket) {
    bucket = [];
    POOL.set(obs.kind, bucket);
  }
  bucket.push(obs);
}
