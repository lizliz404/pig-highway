/**
 * Real Towering CC0 Livestock Semi-Trailer + Motorway Traffic Pool (`src/world/traffic.ts`).
 * - Title `LivestockTruck` is built on the full-size towering `semi.glb` tractor + long slatted
 *   steel/wood livestock semi-trailer packed with 6 animated herd pigs (`SkeletonUtils.clone`
 *   with staggered idle phases!) jostling inside the cage while the player pig tumbles out!
 * - Zero `pickup.glb` / `cone.glb` downloads — progressive 2-stage boot loads `semi` + `pig` first,
 *   then streams `sedan`, `suv`, and `van` seamlessly in the background.
 */
import {
  AdditiveBlending,
  AnimationMixer,
  Box3,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LoopRepeat,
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
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { BackgroundAssets, PriorityAssets, RoadPbrMaps } from '../assets/loaders';
import {
  createContactShadowTexture,
  createHazardStripeTexture,
  createLivestockStencilTexture,
  createPlateTexture,
  createSlideBannerTexture,
  createWoodSlatTexture,
} from '../view/textures';
import { registerStyleMesh, registerStyleSubtree } from './style';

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
  // Crisp incandescent headlight flare curve matching wrongwaychicken's world.js shader:
  // `exp(-r*r*60)*2.2 + 0.1*pow(1-r, 3)` — blinding pin-sharp halogen core + delicate soft halo!
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const half = size * 0.5;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const nx = (px + 0.5 - half) / half;
      const ny = (py + 0.5 - half) / half;
      const r = Math.hypot(nx, ny);
      if (r >= 1) continue;
      const core = Math.exp(-r * r * 42.0) * 1.45;
      const halo = 0.18 * Math.pow(Math.max(0, 1.0 - r), 3.0);
      const a = Math.min(1, core + halo);
      const idx = (py * size + px) * 4;
      d[idx] = 255;
      d[idx + 1] = Math.round(230 + Math.min(1, core) * 25);
      d[idx + 2] = Math.round(182 + Math.min(1, core) * 73);
      d[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const SHARED = (() => {
  const darkMetal = new MeshStandardMaterial({ color: 0x22262c, roughness: 0.56, metalness: 0.62 });
  const alumMetal = new MeshStandardMaterial({ color: 0x8d959e, roughness: 0.36, metalness: 0.78 });
  const tireMat = new MeshStandardMaterial({ color: 0x181a1f, roughness: 0.88, metalness: 0.06 });
  const coneMat = new MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.52 });
  const headlightMat = new MeshStandardMaterial({ color: 0xfff5dc, emissive: 0xffe8be, emissiveIntensity: 2.5, roughness: 0.1 });
  const taillightMat = new MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff281a, emissiveIntensity: 2.8, roughness: 0.15 });
  const amberMat = new MeshStandardMaterial({ color: 0xffa620, emissive: 0xff9100, emissiveIntensity: 2.4, roughness: 0.15 });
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
  const wheelGeo = new CylinderGeometry(0.48, 0.48, 0.34, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const coneGeo = new CylinderGeometry(0.05, 0.22, 0.68, 10);

  return {
    darkMetal, alumMetal, tireMat, coneMat, headlightMat, taillightMat, amberMat, beamMat, shadowMat,
    hazardMat, slideBannerMat, woodMat, stencilMat, heroPlateMat, concreteMat,
    hurdleGeo, shadowGeo, unitBox, unitPlane, unitCyl, wheelGeo, coneGeo,
  };
})();

const CAR_TINTS = [0x243b55, 0x6b2029, 0x262a31, 0xa2aab2, 0x1d3f36, 0x5c4632];
const VAN_TINTS = [0xd4d8dc, 0x2a3b4e, 0x525a62, 0xa2a9b0];

interface LoadedVehicleTemplates {
  pig: GLTF | null;
  semi: GLTF | null;
  sedan: GLTF | null;
  suv: GLTF | null;
  van: GLTF | null;
}

const TEMPLATES: LoadedVehicleTemplates = {
  pig: null,
  semi: null,
  sedan: null,
  suv: null,
  van: null,
};

export function initPriorityVehicleAssets(assets: PriorityAssets): void {
  TEMPLATES.pig = assets.pig;
  TEMPLATES.semi = assets.semi;
}

export function initBackgroundVehicleAssets(assets: BackgroundAssets): void {
  TEMPLATES.sedan = assets.sedan;
  TEMPLATES.suv = assets.suv;
  TEMPLATES.van = assets.van;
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
  const s = radius * 1.15;
  sprite.scale.set(s * 1.12, s * 0.96, 1);
  parent.add(sprite);
}

function cloneAndPrepVehicle(
  gltf: GLTF,
  paintTint: number | null,
  emissiveBoost = true,
): { root: Group; size: Vector3; wheels: Object3D[] } {
  const wrapper = new Group();
  const clone = gltf.scene.clone(true);
  const wheels: Object3D[] = [];
  const paintColor = paintTint !== null ? new Color(paintTint) : null;

  clone.traverse((obj) => {
    const name = obj.name.toLowerCase();
    if (name.includes('wheel') && !name.includes('mesh') && !name.includes('steering')) {
      wheels.push(obj);
    }

    if ((obj as Mesh).isMesh) {
      const m = obj as Mesh;
      m.castShadow = true;
      m.receiveShadow = true;

      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nextMats = mats.map((raw) => {
        const mat = raw.clone() as MeshStandardMaterial | MeshPhysicalMaterial;
        const mn = (mat.name || '').toLowerCase();

        if (paintColor && mn.includes('paint')) {
          mat.color.copy(paintColor);
          mat.roughness = 0.34;
          mat.metalness = Math.max(mat.metalness, 0.30);
          if ('clearcoat' in mat) {
            (mat as MeshPhysicalMaterial).clearcoat = 0.65;
            (mat as MeshPhysicalMaterial).clearcoatRoughness = 0.14;
          }
        }
        if (mn.includes('glass') && !mn.includes('mirror')) {
          mat.roughness = 0.08;
          mat.metalness = 0.22;
        }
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

  const box = new Box3().setFromObject(clone);
  const center = new Vector3();
  const size = new Vector3();
  box.getCenter(center);
  box.getSize(size);
  clone.position.set(-center.x, -box.min.y, -center.z);
  wrapper.add(clone);
  return { root: wrapper, size, wheels };
}

/**
 * Towering Real Livestock Semi-Trailer (`semi.glb` tractor + custom slatted steel/wood semi-trailer
 * packed with 6 animated herd pigs using `SkeletonUtils.clone`!).
 * Inside local coords: tractor faces `-Z` (forward along `+Z` after `root.rotation.y = Math.PI`),
 * open rear slatted tailgate faces `+Z` (directly facing the Title chase camera!).
 */
export class LivestockTruck {
  readonly root = new Group();
  readonly bodyGroup = new Group();
  readonly tailgatePivot = new Group();
  readonly wheels: Object3D[] = [];
  readonly latchSparkAnchor = new Group();
  private readonly herdMixers: Array<{ mixer: AnimationMixer; root: Group; baseY: number; phase: number }> = [];

  constructor() {
    this.root.add(this.bodyGroup);
    addContactShadow(this.root, 3.6, 11.4);

    // 1. Real towering `semi.glb` tractor cab parked ahead of our slatted trailer (`z = -3.4`)
    if (TEMPLATES.semi) {
      const { root, size, wheels } = cloneAndPrepVehicle(TEMPLATES.semi, 0x6b2024, true);
      // Scale semi.glb slightly compact in length so full rig reads dramatically from Title chase cam
      root.scale.set(0.95, 0.96, 0.56);
      root.rotation.y = Math.PI; // tractor nose toward -Z
      // Shift forward so trailer sits cleanly right behind sleeper cab
      root.position.set(0, 0, -2.55);
      this.bodyGroup.add(root);
      this.wheels.push(...wheels);
      void size;
    }

    // 2. Towering Slatted Steel/Wood Livestock Semi-Trailer (`x ∈ [-1.26, 1.26]`, `z ∈ [-0.6, 4.9]`, floor `y = 1.18`, roof `y = 3.72`)
    const tZ0 = -0.6;
    const tZ1 = 4.95;
    const tLen = tZ1 - tZ0;
    const tCenterZ = (tZ0 + tZ1) * 0.5;
    const halfW = 1.26;
    const floorY = 1.18;
    const roofY = 3.72;

    const addBar = (mat: MeshStandardMaterial, x: number, y: number, z: number, sx: number, sy: number, sz: number, tag?: string) => {
      const m = new Mesh(SHARED.unitBox, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      if (tag) m.name = tag;
      this.bodyGroup.add(m);
    };

    // Trailer floor deck + heavy steel I-beam undercarriage + rear bumper + `OINK 140` farm plate
    addBar(SHARED.darkMetal, 0, floorY - 0.12, tCenterZ, halfW * 2, 0.24, tLen);
    addBar(SHARED.woodMat, 0, floorY + 0.02, tCenterZ, halfW * 1.96, 0.08, tLen - 0.08);
    addBar(SHARED.hazardMat, 0, 0.58, tZ1 + 0.06, halfW * 2.02, 0.20, 0.12);
    const plate = new Mesh(SHARED.unitPlane, SHARED.heroPlateMat);
    plate.position.set(0, 0.58, tZ1 + 0.13);
    plate.scale.set(0.56, 0.18, 1);
    this.bodyGroup.add(plate);

    // Tandem dual rear trailer wheels
    for (const side of [-1, 1]) {
      for (const wz of [3.35, 4.35]) {
        const w = new Mesh(SHARED.wheelGeo, SHARED.tireMat);
        w.position.set(side * (halfW - 0.18), 0.48, wz);
        this.bodyGroup.add(w);
        this.wheels.push(w);
      }
      // Glowing red rear marker/brake lamps + upper amber clearance markers
      const tl = new Mesh(SHARED.unitBox, SHARED.taillightMat);
      tl.position.set(side * (halfW - 0.22), 0.92, tZ1 + 0.07);
      tl.scale.set(0.32, 0.14, 0.06);
      this.bodyGroup.add(tl);
      const gl = new Sprite(new SpriteMaterial({
        map: SHARED.beamMat.map,
        color: 0xff2c1a,
        transparent: true,
        opacity: 0.78,
        blending: AdditiveBlending,
        depthWrite: false,
      }));
      gl.position.set(side * (halfW - 0.22), 0.92, tZ1 + 0.18);
      gl.scale.set(0.95, 0.72, 1);
      this.bodyGroup.add(gl);

      const mk = new Mesh(SHARED.unitBox, SHARED.amberMat);
      mk.position.set(side * (halfW - 0.08), roofY - 0.06, tZ1 + 0.04);
      mk.scale.set(0.14, 0.10, 0.05);
      this.bodyGroup.add(mk);
    }

    // Center upper triple red ICC marker lights (classic towering North American semi silhouette!)
    for (const mx of [-0.24, 0, 0.24]) {
      const m = new Mesh(SHARED.unitBox, SHARED.taillightMat);
      m.position.set(mx, roofY - 0.06, tZ1 + 0.05);
      m.scale.set(0.12, 0.09, 0.05);
      this.bodyGroup.add(m);
    }

    // Side structural aluminum/steel ribs + wooden livestock slats + open air gaps so pigs read cleanly!
    for (const side of [-1, 1]) {
      const sx = side * halfW;
      for (const pz of [tZ0, 0.78, 2.16, 3.55, tZ1]) {
        addBar(SHARED.alumMetal, sx, (floorY + roofY) * 0.5, pz, 0.10, roofY - floorY, 0.12);
      }
      for (const sy of [1.46, 1.92, 2.48, 3.04, 3.50]) {
        addBar(side === 1 ? SHARED.woodMat : SHARED.alumMetal, sx, sy, tCenterZ, 0.07, 0.22, tLen);
      }
      // `OINK EXPRESS` stencil side banner
      const banner = new Mesh(SHARED.unitPlane, SHARED.stencilMat);
      banner.position.set(sx + side * 0.05, 1.92, tCenterZ + 0.4);
      banner.scale.set(3.2, 0.58, 1);
      banner.rotation.y = side * (Math.PI / 2);
      this.bodyGroup.add(banner);
    }

    // Solid roof + dark interior front bulkhead so the bright pink hero pig & herd pop!
    addBar(SHARED.alumMetal, 0, roofY + 0.06, tCenterZ, halfW * 2 + 0.12, 0.12, tLen + 0.08);
    addBar(SHARED.darkMetal, 0, (floorY + roofY) * 0.5, tZ0, halfW * 2, roofY - floorY, 0.12, 'trailerBulkhead');

    // 3. Lower slatted wooden rear tailgate (swings downward with sparks on bump!)
    this.tailgatePivot.position.set(0, floorY, tZ1);
    this.bodyGroup.add(this.tailgatePivot);
    for (const sy of [0.22, 0.62, 1.04]) {
      const slat = new Mesh(SHARED.unitBox, SHARED.woodMat);
      slat.position.set(0, sy, 0);
      slat.scale.set(halfW * 1.92, 0.21, 0.08);
      this.tailgatePivot.add(slat);
    }
    for (const sx of [-1.14, 0, 1.14]) {
      const st = new Mesh(SHARED.unitBox, SHARED.darkMetal);
      st.position.set(sx, 0.64, 0);
      st.scale.set(0.08, 1.28, 0.10);
      this.tailgatePivot.add(st);
    }
    // Upper rear frame bar (open gap above tailgate lets the entire herd peek right out!)
    addBar(SHARED.alumMetal, 0, roofY - 0.12, tZ1, halfW * 2, 0.16, 0.12);

    // 4. HERD OF 6 ANIMATED CC0 `pig.glb` PIGS PACKED INSIDE THE TRAILER!
    if (TEMPLATES.pig) {
      const pigBox = new Box3().setFromObject(TEMPLATES.pig.scene);
      const pigSize = new Vector3();
      pigBox.getSize(pigSize);
      const idleClip = TEMPLATES.pig.animations.find((c) => c.name.toLowerCase() === 'idle');

      // 2 tiers / rows packed realistically so silhouettes peek above the rear tailgate & between slats!
      const slots: Array<[number, number, number, number, number]> = [
        [-0.70, 3.85, 0.96,  0.22, 0.4],
        [ 0.72, 3.72, 1.04, -0.30, 1.7],
        [-0.12, 3.12, 1.08,  0.08, 2.9],
        [-0.74, 2.15, 0.98,  0.40, 4.1],
        [ 0.68, 2.08, 0.95, -0.35, 5.2],
        [ 0.02, 1.15, 1.06,  0.14, 0.9],
      ];

      slots.forEach(([px, pz, scaleMult, yaw, phase]) => {
        const cloned = cloneSkinned(TEMPLATES.pig!.scene);
        const s = (0.94 / Math.max(pigSize.y, 0.1)) * scaleMult;
        cloned.scale.setScalar(s);
        // Face rear tailgate (`+Z` local inside LivestockTruck -> looks straight at player behind truck!)
        cloned.rotation.y = yaw;
        cloned.position.set(0, -pigBox.min.y * s, 0);

        const holder = new Group();
        holder.add(cloned);
        holder.position.set(px, floorY + 0.06, pz);
        this.bodyGroup.add(holder);

        const mixer = new AnimationMixer(cloned);
        if (idleClip) {
          const act = mixer.clipAction(idleClip);
          act.setLoop(LoopRepeat, Infinity);
          act.time = phase * 0.4;
          act.timeScale = 0.85 + (phase % 3) * 0.18;
          act.play();
        }
        this.herdMixers.push({ mixer, root: holder, baseY: floorY + 0.06, phase });
      });
    }

    this.latchSparkAnchor.position.set(1.18, floorY + 1.18, tZ1 + 0.06);
    this.bodyGroup.add(this.latchSparkAnchor);
    // Blinking amber hazard beacon right beside the loose rear latch draws the eye immediately!
    const latchBeacon = new Mesh(SHARED.unitBox, SHARED.amberMat);
    latchBeacon.position.set(1.18, floorY + 1.18, tZ1 + 0.12);
    latchBeacon.scale.set(0.16, 0.16, 0.10);
    this.bodyGroup.add(latchBeacon);
    const latchGlow = new Sprite(new SpriteMaterial({
      map: SHARED.beamMat.map,
      color: 0xffaa20,
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
    }));
    latchGlow.position.set(1.18, floorY + 1.18, tZ1 + 0.22);
    latchGlow.scale.set(0.75, 0.75, 1);
    latchGlow.name = 'latchGlow';
    this.bodyGroup.add(latchGlow);

    // Give wood slats & interior bulkhead richer comic hues so the rosy pink hero pig pops!
    this.bodyGroup.traverse((obj) => {
      if ((obj as Mesh).isMesh && (obj as Mesh).material === SHARED.woodMat) {
        registerStyleMesh(obj as Mesh, {
          outline: true,
          outlineThickness: 0.022,
          outlineMaxThickness: 0.068,
          comicColorHex: 0x8f4e2a,
          halftoneBoost: 0.65,
        });
      } else if ((obj as Mesh).isMesh && obj.name === 'trailerBulkhead') {
        registerStyleMesh(obj as Mesh, {
          outline: false,
          comicColorHex: 0x1d182b,
          halftoneBoost: 0.9,
        });
      }
    });
    registerStyleSubtree(this.bodyGroup, {
      outline: true,
      outlineThickness: 0.028,
      outlineMaxThickness: 0.088,
      rimBoost: 1.15,
    });
  }

  update(dt: number, wheelSpeed: number, time: number, tailgateAngle: number, bumpOffset: number): void {
    this.bodyGroup.position.y = bumpOffset + Math.sin(time * 7.8) * 0.02;
    this.bodyGroup.rotation.z = Math.sin(time * 5.2) * 0.007;
    this.tailgatePivot.rotation.x = tailgateAngle;
    const lg = this.bodyGroup.getObjectByName('latchGlow') as Sprite | undefined;
    if (lg) {
      const pulse = tailgateAngle < 0.05 ? (0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(time * 9.5), 3)) : 0;
      (lg.material as SpriteMaterial).opacity = pulse * 0.9;
      lg.scale.setScalar(0.52 + pulse * 0.42);
    }
    const rot = (wheelSpeed / 0.48) * dt;
    for (const w of this.wheels) w.rotation.x -= rot;

    // Jostle the 6 herd pigs naturally with truck suspension bumps!
    for (let i = 0; i < this.herdMixers.length; i++) {
      const h = this.herdMixers[i];
      h.mixer.update(dt);
      h.root.position.y = h.baseY + Math.abs(Math.sin(time * 8.6 + h.phase)) * 0.035;
      h.root.rotation.y = Math.sin(time * 1.6 + h.phase) * 0.12;
    }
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

  // Graceful fallback while background vehicles stream in asynchronously
  if (kind === 'sedan' && !TEMPLATES.sedan) {
    kind = TEMPLATES.semi ? 'semi' : 'barrier';
  }
  if (kind === 'van' && !TEMPLATES.van) {
    kind = TEMPLATES.semi ? 'semi' : 'barrier';
  }

  if (kind === 'sedan' && TEMPLATES.sedan) {
    const useSuv = Math.abs(seed) % 3 === 1 && TEMPLATES.suv !== null;
    const src = useSuv ? TEMPLATES.suv! : TEMPLATES.sedan;
    const tint = CAR_TINTS[Math.abs(seed) % CAR_TINTS.length];
    const { root, size, wheels: wNodes } = cloneAndPrepVehicle(src, tint, true);
    wheels.push(...wNodes);
    g.add(root);
    addContactShadow(g, size.x * 1.32, size.z * 1.14);

    const hz = size.z * 0.5;
    const hy = useSuv ? 0.86 : 0.68;
    for (const side of [-1, 1]) {
      addHeadlightGlare(g, side * size.x * 0.34, hy, hz - 0.06, 1.25);
    }

    return {
      kind: 'sedan', mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 26 + (seed % 5) * 1.5,
      halfW: size.x * 0.49, halfLen: size.z * 0.49, topY: size.y, clearanceY: 0,
      jumpable: !useSuv, nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: hz, lightColor: [1.0, 0.94, 0.82], lightIntensity: 24, wheels,
    };
  }

  if (kind === 'van' && TEMPLATES.van) {
    const tint = VAN_TINTS[Math.abs(seed) % VAN_TINTS.length];
    const { root, size, wheels: wNodes } = cloneAndPrepVehicle(TEMPLATES.van, tint, true);
    wheels.push(...wNodes);
    g.add(root);
    addContactShadow(g, size.x * 1.32, size.z * 1.12);

    const hz = size.z * 0.5;
    for (const side of [-1, 1]) {
      addHeadlightGlare(g, side * size.x * 0.36, 0.92, hz - 0.06, 1.35);
    }

    return {
      kind: 'van', mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 21.5 + (seed % 4) * 1.4,
      halfW: size.x * 0.48, halfLen: size.z * 0.48, topY: size.y, clearanceY: 0,
      jumpable: false, nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: hz, lightColor: [1.0, 0.86, 0.62], lightIntensity: 28, wheels,
    };
  }

  if (kind === 'semi' && TEMPLATES.semi) {
    const { root, size, wheels: wNodes } = cloneAndPrepVehicle(TEMPLATES.semi, null, true);
    root.scale.set(0.92, 0.94, 0.58);
    wheels.push(...wNodes);
    g.add(root);

    const effW = size.x * 0.92;
    const effH = size.y * 0.94;
    const effL = size.z * 0.58;
    const hz = effL * 0.5;
    addContactShadow(g, effW * 1.18, effL * 1.05);

    for (const side of [-1, 1]) {
      addHeadlightGlare(g, side * 0.96, 1.25, hz - 0.10, 1.65);
    }

    const banner = new Mesh(SHARED.unitPlane, SHARED.slideBannerMat);
    banner.scale.set(1.88, 0.34, 1);
    banner.position.set(0, 0.78, hz + 0.06);
    g.add(banner);
    const haz = new Mesh(SHARED.unitBox, SHARED.hazardMat);
    haz.scale.set(2.38, 0.12, 0.08);
    haz.position.set(0, 0.54, hz + 0.04);
    g.add(haz);

    return {
      kind: 'semi', mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 18.5 + (seed % 3) * 1.5,
      halfW: Math.min(1.32, effW * 0.44), halfLen: Math.min(5.8, effL * 0.48),
      topY: effH, clearanceY: 1.18, jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: hz, lightColor: [1.0, 0.80, 0.48], lightIntensity: 40, wheels,
    };
  }

  if (kind === 'livestock' && TEMPLATES.semi) {
    const truck = new LivestockTruck();
    truck.root.rotation.y = Math.PI;
    g.add(truck.root);
    return {
      kind: 'livestock', mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 17.5,
      halfW: 1.32, halfLen: 5.2, topY: 3.7, clearanceY: 0, jumpable: false,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 4.8, lightColor: [1.0, 0.88, 0.65], lightIntensity: 32, wheels: truck.wheels,
    };
  }

  if (kind === 'barrier') {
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
      kind: 'barrier', mesh: g, lane: 0, x: 0, z: 0,
      ownSpeed: 0,
      halfW: 1.22, halfLen: 0.48, topY: 1.32, clearanceY: 0, jumpable: true,
      nearMissed: false, underSlid: false, vaulted: false,
      headlightZ: 0, lightColor: [1.0, 0.65, 0.18], lightIntensity: 11, wheels,
    };
  }

  // Zero-download ultra-rare procedural shoulder cone
  addContactShadow(g, 2.7, 1.1);
  const bar = new Mesh(SHARED.unitBox, SHARED.hazardMat);
  bar.position.set(0, 0.56, 0);
  bar.scale.set(2.2, 0.22, 0.12);
  g.add(bar);
  for (const cx of [-0.82, 0, 0.82]) {
    const c = new Mesh(SHARED.coneGeo, SHARED.coneMat);
    c.position.set(cx, 0.34, 0.18);
    g.add(c);
  }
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
  obs.mesh.rotation.set(0, 0, 0);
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
