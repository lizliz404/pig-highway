/**
 * Real CC0 GLB Vehicles + Zero-Leak Object Pooling (`src/world/traffic.ts`).
 * - ZERO hand-coded BoxGeometry/ExtrudeGeometry cars, vans, pickups, or semi cabs!
 * - Loads real sculpted CC0 GLBs (`sedan`, `suv`, `van`, `semi`, `pickup`, `cone`) from `tevy.dev`.
 * - Adds glowing headlight Mie glare sprites, boosted taillight emissives, grounded contact shadows,
 *   rotating wheel nodes, and Poly Haven PBR concrete Jersey barrier (`barrier`).
 */
import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { HighwayAssets, RoadPbrMaps } from '../assets/loaders';
import {
  createContactShadowTexture,
  createHazardStripeTexture,
  createLivestockStencilTexture,
  createPlateTexture,
  createSlideBannerTexture,
  createWoodSlatTexture,
} from '../view/textures';
import { registerStyleSubtree } from './style';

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
  wheels: Object3D[];
}

function createGlareSpriteTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255,248,232,1.0)');
  grad.addColorStop(0.18, 'rgba(255,228,175,0.72)');
  grad.addColorStop(0.45, 'rgba(255,198,125,0.20)');
  grad.addColorStop(1.0, 'rgba(255,180,95,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const SHARED = (() => {
  const darkMetal = new MeshStandardMaterial({ color: 0x22262c, roughness: 0.56, metalness: 0.62 });
  const headlightMat = new MeshStandardMaterial({ color: 0xfff5dc, emissive: 0xffe8be, emissiveIntensity: 2.5, roughness: 0.1 });
  const taillightMat = new MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff281a, emissiveIntensity: 2.6, roughness: 0.15 });
  const amberMat = new MeshStandardMaterial({ color: 0xffa620, emissive: 0xff9100, emissiveIntensity: 2.2, roughness: 0.15 });
  const beamMat = new SpriteMaterial({
    map: createGlareSpriteTexture(),
    color: 0xffe4b8,
    transparent: true,
    opacity: 0.62,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const shadowMat = new MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const hazardMat = new MeshStandardMaterial({ map: createHazardStripeTexture(), roughness: 0.52 });
  const slideTex = createSlideBannerTexture();
  const slideBannerMat = new MeshStandardMaterial({
    map: slideTex,
    emissiveMap: slideTex,
    emissive: 0xffbe33,
    emissiveIntensity: 1.5,
    roughness: 0.35,
  });
  const woodMat = new MeshStandardMaterial({ map: createWoodSlatTexture(), roughness: 0.84 });
  const stencilMat = new MeshStandardMaterial({ map: createLivestockStencilTexture(), roughness: 0.72 });
  const heroPlateMat = new MeshStandardMaterial({ map: createPlateTexture('OINK 140'), roughness: 0.45 });
  const concreteMat = new MeshStandardMaterial({ color: 0x8e9298, roughness: 0.9 });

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

  const shadowGeo = new PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const unitBox = new BoxGeometry(1, 1, 1);
  const unitPlane = new PlaneGeometry(1, 1);
  const unitCyl = new CylinderGeometry(1, 1, 1, 10);

  return {
    darkMetal, headlightMat, taillightMat, amberMat, beamMat, shadowMat,
    hazardMat, slideBannerMat, woodMat, stencilMat, heroPlateMat, concreteMat,
    hurdleGeo, shadowGeo, unitBox, unitPlane, unitCyl,
  };
})();

const CAR_TINTS = [0x243b55, 0x6b2029, 0x262a31, 0xa2aab2, 0x1d3f36, 0x5c4632];
const VAN_TINTS = [0xd4d8dc, 0x2a3b4e, 0x525a62, 0xa2a9b0];

interface LoadedVehicleTemplates {
  sedan: GLTF;
  suv: GLTF;
  van: GLTF;
  semi: GLTF;
  pickup: GLTF;
  cone: GLTF;
}

let TEMPLATES: LoadedVehicleTemplates | null = null;

export function initVehicleAssets(assets: HighwayAssets): void {
  TEMPLATES = {
    sedan: assets.sedan,
    suv: assets.suv,
    van: assets.van,
    semi: assets.semi,
    pickup: assets.pickup,
    cone: assets.cone,
  };
  const c: RoadPbrMaps = assets.concrete;
  SHARED.concreteMat.map = c.diff;
  SHARED.concreteMat.normalMap = c.nor;
  SHARED.concreteMat.roughnessMap = c.rough;
  SHARED.concreteMat.needsUpdate = true;
}

export function setWeatherBeamOpacity(opacity: number): void {
  const scaled = Math.min(0.62, opacity * 6.2);
  SHARED.beamMat.opacity = scaled;
  SHARED.beamMat.visible = scaled > 0.01;
}

function addContactShadow(parent: Group, width: number, length: number): void {
  const s = new Mesh(SHARED.shadowGeo, SHARED.shadowMat);
  s.position.set(0, 0.02, 0);
  s.scale.set(width, 1, length);
  parent.add(s);
}

function addHeadlightGlare(parent: Group, x: number, y: number, z: number, radius: number): void {
  const sprite = new Sprite(SHARED.beamMat);
  sprite.position.set(x, y, z + 0.14);
  const s = radius * 1.38;
  sprite.scale.set(s * 1.25, s * 0.78, 1);
  parent.add(sprite);
}

/** Ground a cloned GLB so its bottom rests cleanly on y=0 and return its size + wheel nodes. */
function cloneAndPrepVehicle(
  gltf: GLTF,
  paintTint: number | null,
  emissiveBoost = true,
): { root: Group; size: Vector3; wheels: Object3D[]; tailgate: Object3D | null } {
  const wrapper = new Group();
  const clone = gltf.scene.clone(true);
  const wheels: Object3D[] = [];
  let tailgate: Object3D | null = null;

  const paintColor = paintTint !== null ? new Color(paintTint) : null;

  clone.traverse((obj) => {
    const name = obj.name.toLowerCase();
    if (name.includes('wheel') && !name.includes('mesh') && !name.includes('steering')) {
      wheels.push(obj);
    }
    if (name === 'tailgate') tailgate = obj;

    if ((obj as Mesh).isMesh) {
      const m = obj as Mesh;
      m.castShadow = true;
      m.receiveShadow = true;

      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = mats.map((raw) => {
        const mat = raw.clone() as MeshStandardMaterial | MeshPhysicalMaterial;
        const mn = (mat.name || '').toLowerCase();

        // Repaint clearcoat vehicle body paint cleanly when tint requested
        if (paintColor && mn.includes('paint')) {
          mat.color.copy(paintColor);
          mat.roughness = 0.34;
          mat.metalness = Math.max(mat.metalness, 0.30);
          if ('clearcoat' in mat) {
            (mat as MeshPhysicalMaterial).clearcoat = 0.65;
            (mat as MeshPhysicalMaterial).clearcoatRoughness = 0.14;
          }
        }

        // Enhance glass realism in wet twilight/storm HDRI
        if (mn.includes('glass') && !mn.includes('mirror')) {
          mat.roughness = 0.08;
          mat.metalness = 0.22;
        }

        // Boost emissive lamps so bloom & wet road reflections catch them!
        if (emissiveBoost) {
          if (mn.includes('light_front') || mn === 'lamp') {
            mat.emissive = new Color(0xffe8b8);
            mat.emissiveIntensity = 3.2;
          } else if (mn.includes('lamp_red') || mn.includes('light_rear') || mn === 'red') {
            mat.emissive = new Color(0xff2818);
            mat.emissiveIntensity = 2.8;
          } else if (mn.includes('amber') || mn.includes('beacon')) {
            mat.emissive = new Color(0xff9b18);
            mat.emissiveIntensity = 2.6;
          }
        }
        return mat;
      });
      m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
    }
  });

  // Ground cleanly onto y = 0 and center X/Z
  const box = new Box3().setFromObject(clone);
  const center = new Vector3();
  const size = new Vector3();
  box.getCenter(center);
  box.getSize(size);
  clone.position.set(-center.x, -box.min.y, -center.z);

  wrapper.add(clone);
  return { root: wrapper, size, wheels, tailgate };
}

/**
 * Hero Livestock Transport Truck — built on the real CC0 `pickup.glb` crew-cab + bed + real `tailgate` node!
 * Adds weathered wooden livestock slats, iron corner posts, `OINK EXPRESS` stencil & `OINK 140` plate.
 */
export class LivestockTruck {
  readonly root = new Group();
  readonly bodyGroup = new Group();
  readonly tailgatePivot = new Group();
  readonly wheels: Object3D[] = [];
  readonly latchSparkAnchor = new Group();
  private realTailgate: Object3D | null = null;
  private realTailgateBaseRotX = 0;

  constructor() {
    this.root.add(this.bodyGroup);
    addContactShadow(this.root, 3.0, 6.2);

    if (TEMPLATES) {
      const { root, wheels, tailgate } = cloneAndPrepVehicle(TEMPLATES.pickup, 0x5d2020, true);
      // Orient pickup front toward -Z inside LivestockTruck (matches Title chase cam behind +Z tailgate!)
      root.rotation.y = Math.PI;
      this.bodyGroup.add(root);
      this.wheels.push(...wheels);
      this.realTailgate = tailgate;
      if (tailgate) this.realTailgateBaseRotX = tailgate.rotation.x;
      // Add subtle soft red taillight glare sprites instead of chunky box pegs
      for (const side of [-1, 1]) {
        const gl = new Sprite(new SpriteMaterial({
          map: SHARED.beamMat.map,
          color: 0xff2c1a,
          transparent: true,
          opacity: 0.72,
          blending: AdditiveBlending,
          depthWrite: false,
        }));
        gl.position.set(side * 0.96, 1.00, 2.66);
        gl.scale.set(0.65, 0.55, 1);
        this.bodyGroup.add(gl);
      }
    }

    // Wooden slatted livestock cage mounted cleanly onto the pickup truck bed (z from 0.45 to 2.55)
    const addBar = (mat: MeshStandardMaterial, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const m = new Mesh(SHARED.unitBox, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      this.bodyGroup.add(m);
    };

    for (const side of [-1, 1]) {
      const sx = side * 0.98;
      for (const pz of [0.55, 1.52, 2.48]) {
        addBar(SHARED.darkMetal, sx, 1.62, pz, 0.07, 1.18, 0.07);
      }
      for (let i = 0; i < 3; i++) {
        addBar(SHARED.woodMat, sx, 1.24 + i * 0.34, 1.52, 0.055, 0.22, 2.02);
      }
      const banner = new Mesh(SHARED.unitPlane, SHARED.stencilMat);
      banner.position.set(sx + side * 0.04, 1.58, 1.52);
      banner.scale.set(1.9, 0.38, 1);
      banner.rotation.y = side * (Math.PI / 2);
      this.bodyGroup.add(banner);
    }
    // Front bulkhead behind cab
    addBar(SHARED.woodMat, 0, 1.62, 0.52, 1.98, 1.16, 0.08);

    // Rear bumper hazard bar + `OINK 140` farm plate
    addBar(SHARED.hazardMat, 0, 0.52, 2.66, 2.08, 0.16, 0.10);
    const plate = new Mesh(SHARED.unitPlane, SHARED.heroPlateMat);
    plate.position.set(0, 0.52, 2.72);
    plate.scale.set(0.46, 0.15, 1);
    this.bodyGroup.add(plate);

    // Rear slatted wooden tailgate gate (swings downward with sparks on bump!)
    this.tailgatePivot.position.set(0, 0.98, 2.52);
    this.bodyGroup.add(this.tailgatePivot);
    for (let i = 0; i < 3; i++) {
      const slat = new Mesh(SHARED.unitBox, SHARED.woodMat);
      slat.position.set(0, 0.24 + i * 0.34, 0);
      slat.scale.set(1.92, 0.22, 0.07);
      this.tailgatePivot.add(slat);
    }
    for (const sx of [-0.90, 0.90]) {
      const st = new Mesh(SHARED.unitBox, SHARED.darkMetal);
      st.position.set(sx, 0.56, 0);
      st.scale.set(0.07, 1.12, 0.09);
      this.tailgatePivot.add(st);
    }

    this.latchSparkAnchor.position.set(0.96, 1.85, 2.54);
    this.bodyGroup.add(this.latchSparkAnchor);

    registerStyleSubtree(this.bodyGroup, {
      outline: true,
      outlineThickness: 0.028,
      outlineMaxThickness: 0.085,
      rimBoost: 1.15,
    });
  }

  update(dt: number, wheelSpeed: number, time: number, tailgateAngle: number, bumpOffset: number): void {
    this.bodyGroup.position.y = bumpOffset + Math.sin(time * 8.4) * 0.022;
    this.bodyGroup.rotation.z = Math.sin(time * 5.6) * 0.008;
    this.tailgatePivot.rotation.x = tailgateAngle;
    if (this.realTailgate) {
      this.realTailgate.rotation.x = this.realTailgateBaseRotX + tailgateAngle * 0.85;
    }
    const rot = (wheelSpeed / 0.42) * dt;
    for (const w of this.wheels) w.rotation.x -= rot;
  }
}

const POOL = new Map<ObstacleKind, VehicleObstacle[]>();

function finalizeObstacleStyle(obs: VehicleObstacle): VehicleObstacle {
  registerStyleSubtree(obs.mesh, {
    outline: true,
    outlineThickness: obs.kind === 'semi' ? 0.032 : obs.kind === 'cones' ? 0.018 : 0.026,
    outlineMaxThickness: obs.kind === 'semi' ? 0.095 : 0.075,
    rimBoost: obs.kind === 'semi' ? 1.2 : 1.05,
  });
  return obs;
}

function buildObstacleFresh(kind: ObstacleKind, seed: number): VehicleObstacle {
  const g = new Group();
  const wheels: Object3D[] = [];

  if (!TEMPLATES) {
    throw new Error('Vehicle GLB templates not initialized. Call initVehicleAssets() before spawning.');
  }

  if (kind === 'sedan') {
    const useSuv = Math.abs(seed) % 3 === 1;
    const tint = CAR_TINTS[Math.abs(seed) % CAR_TINTS.length];
    const { root, size, wheels: wNodes } = cloneAndPrepVehicle(useSuv ? TEMPLATES.suv : TEMPLATES.sedan, tint, true);
    wheels.push(...wNodes);
    g.add(root);
    addContactShadow(g, size.x * 1.32, size.z * 1.14);

    const hz = size.z * 0.5;
    const hy = useSuv ? 0.86 : 0.68;
    for (const side of [-1, 1]) {
      const lx = side * size.x * 0.34;
      addHeadlightGlare(g, lx, hy, hz - 0.06, 1.25);
    }

    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 18 + (seed % 5) * 1.3,
      halfW: size.x * 0.49,
      halfLen: size.z * 0.49,
      topY: size.y,
      clearanceY: 0,
      jumpable: !useSuv, // sedan jumpable at Tier 3 VAULT!
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: hz, lightColor: [1.0, 0.94, 0.82], lightIntensity: 20, wheels,
    };
  }

  if (kind === 'van') {
    const tint = VAN_TINTS[Math.abs(seed) % VAN_TINTS.length];
    const { root, size, wheels: wNodes } = cloneAndPrepVehicle(TEMPLATES.van, tint, true);
    wheels.push(...wNodes);
    g.add(root);
    addContactShadow(g, size.x * 1.32, size.z * 1.12);

    const hz = size.z * 0.5;
    for (const side of [-1, 1]) {
      const lx = side * size.x * 0.36;
      addHeadlightGlare(g, lx, 0.92, hz - 0.06, 1.35);
    }

    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 15.5 + (seed % 4) * 1.1,
      halfW: size.x * 0.48,
      halfLen: size.z * 0.48,
      topY: size.y,
      clearanceY: 0,
      jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: hz, lightColor: [1.0, 0.86, 0.62], lightIntensity: 24, wheels,
    };
  }

  if (kind === 'semi') {
    // Real CC0 long-nose sleeper tractor + trailer (`semi.glb`)!
    // Slightly scale length down (0.58x) so it fits crisp motorway arcade pacing while staying HUGE & imposing!
    const { root, size, wheels: wNodes } = cloneAndPrepVehicle(TEMPLATES.semi, null, true);
    root.scale.set(0.92, 0.94, 0.58);
    // Raise chassis cleanly slightly so belly-slide tunnel reads unmistakably
    root.position.y = 0.0;
    wheels.push(...wNodes);
    g.add(root);

    const effW = size.x * 0.92;
    const effH = size.y * 0.94;
    const effL = size.z * 0.58;
    const hz = effL * 0.5;
    addContactShadow(g, effW * 1.18, effL * 1.05);

    for (const side of [-1, 1]) {
      const lx = side * 0.96;
      addHeadlightGlare(g, lx, 1.25, hz - 0.10, 1.65);
    }

    // Iconic readable `↓ SLIDE ↓` clearance strip cleanly mounted across the semi's front bumper (keeps windshield visible!)
    const banner = new Mesh(SHARED.unitPlane, SHARED.slideBannerMat);
    banner.scale.set(1.88, 0.34, 1);
    banner.position.set(0, 0.78, hz + 0.06);
    g.add(banner);
    const haz = new Mesh(SHARED.unitBox, SHARED.hazardMat);
    haz.scale.set(2.38, 0.12, 0.08);
    haz.position.set(0, 0.54, hz + 0.04);
    g.add(haz);

    return {
      kind, mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 13.5 + (seed % 3) * 1.2,
      halfW: Math.min(1.32, effW * 0.44),
      halfLen: Math.min(5.8, effL * 0.48),
      topY: effH,
      clearanceY: 1.18,
      jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: hz, lightColor: [1.0, 0.80, 0.48], lightIntensity: 34, wheels,
    };
  }

  if (kind === 'barrier') {
    // Tier 2 HURDLE obstacle (`topY: 1.32m`, Poly Haven PBR concrete Jersey barrier!)
    addContactShadow(g, 2.9, 1.3);
    const slab = new Mesh(SHARED.hurdleGeo, SHARED.concreteMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
    const haz = new Mesh(SHARED.unitBox, SHARED.hazardMat);
    haz.position.set(0, 1.18, 0);
    haz.scale.set(2.42, 0.24, 0.14);
    g.add(haz);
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
      halfW: 1.15, halfLen: 2.75, topY: 2.4, clearanceY: 0, jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 2.8, lightColor: [1.0, 0.88, 0.65], lightIntensity: 26, wheels: truck.wheels,
    };
  }

  // 'cones' — real scuffed CC0 traffic cones (`cone.glb`)!
  addContactShadow(g, 2.7, 1.1);
  const bar = new Mesh(SHARED.unitBox, SHARED.hazardMat);
  bar.position.set(0, 0.56, 0);
  bar.scale.set(2.2, 0.22, 0.12);
  g.add(bar);
  for (const cx of [-0.82, 0, 0.82]) {
    const { root } = cloneAndPrepVehicle(TEMPLATES.cone, null, false);
    root.position.set(cx, 0, 0.18);
    g.add(root);
  }
  const beacon = new Mesh(SHARED.unitCyl, SHARED.amberMat);
  beacon.scale.set(0.085, 0.13, 0.085);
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

export function acquireObstacle(kind: ObstacleKind, laneX: number, z: number, seed: number): VehicleObstacle {
  const bucket = POOL.get(kind);
  const obs = bucket && bucket.length > 0 ? bucket.pop()! : finalizeObstacleStyle(buildObstacleFresh(kind, seed));
  obs.x = laneX;
  obs.z = z;
  obs.nearMissed = false;
  obs.underSlid = false;
  obs.vaulted = false;
  obs.mesh.position.set(laneX, 0, z);
  obs.mesh.visible = true;
  return obs;
}

export function releaseObstacle(obs: VehicleObstacle): void {
  obs.mesh.visible = false;
  let bucket = POOL.get(obs.kind);
  if (!bucket) {
    bucket = [];
    POOL.set(obs.kind, bucket);
  }
  bucket.push(obs);
}
