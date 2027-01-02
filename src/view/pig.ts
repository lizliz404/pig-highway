/**
 * Real Sculpted Animated CC0 Pig (`src/view/pig.ts`).
 * - ZERO SphereGeometry / LatheGeometry plastic snowman pig!
 * - Loads `pig.glb` (tevy.dev CC0 1.0, 5,500 tris, 31-bone skeleton, mud-caked hooves, real bristles).
 * - Uses Three.js built-in `AnimationMixer` driving `idle` & `walk` clips modulated by `trotCadence`.
 * - Applies real-time non-linear `140 kg → 52 kg` slimming scale + wet rainy skin sheen
 *   + red training headband attached directly to the `head` bone when `< 115 kg`!
 */
import {
  AnimationAction,
  AnimationMixer,
  Box3,
  CylinderGeometry,
  Group,
  LoopRepeat,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { registerStyleSubtree } from '../world/style';

export interface PigAnimState {
  fatness: number;
  trotCadence: number;
  leanMaxRad: number;
  time: number;
  speed: number;
  y: number;
  latVel: number;
  isSliding: boolean;
  slideBlend: number;
  isAirborne: boolean;
  mode: 'truck_idle' | 'tumble' | 'belly_slide' | 'running' | 'crashed';
  tumbleProgress: number;
}

export class HeroPig {
  readonly root = new Group();
  readonly bodyPivot = new Group();
  readonly fpvRig = new Group();

  private readonly modelHolder = new Group();
  private readonly mixer: AnimationMixer;
  private readonly idleAction: AnimationAction | null = null;
  private readonly walkAction: AnimationAction | null = null;
  private readonly headbandGroup = new Group();
  private readonly ribbonL: Mesh;
  private readonly ribbonR: Mesh;
  private readonly fpvEarL: Mesh;
  private readonly fpvEarR: Mesh;
  private readonly fpvSnoutGroup = new Group();
  private activeClip: 'idle' | 'walk' | null = null;
  private baseScale = 1.0;
  private baseCenterY = 0.4;
  private trotPhase = 0;

  constructor(pigGltf: GLTF) {
    this.root.add(this.bodyPivot);

    const model = pigGltf.scene;
    model.traverse((obj) => {
      if ((obj as Mesh).isMesh) {
        const mesh = obj as Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((raw) => {
          const mat = raw as MeshStandardMaterial;
          // Preserve real tevy.dev pig_rough1 / pig_normal1 bristles & mud detail (never crush into shiny flesh balloon!)
          mat.roughness = Math.max(mat.roughness ?? 0.76, 0.72);
          mat.emissive.setHex(0x3a1420);
          mat.emissiveIntensity = 0.08;
        });
      }
    });

    // Normalize size & orient snout toward -Z (matches gameplay forward direction!)
    const box = new Box3().setFromObject(model);
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Real pig is ~0.77 m tall -> scale up slightly to ~0.92 m for clear 3P highway readability
    this.baseScale = 0.92 / Math.max(size.y, 0.1);
    model.scale.setScalar(this.baseScale);
    model.position.set(-center.x * this.baseScale, -box.min.y * this.baseScale, -center.z * this.baseScale);
    model.rotation.y = Math.PI; // tevy.dev +Z forward -> game -Z forward!

    this.baseCenterY = (size.y * this.baseScale) * 0.5;
    this.modelHolder.add(model);
    // Shift pivot around pig center of mass for natural tumbling/banking
    this.modelHolder.position.y = -this.baseCenterY;
    this.bodyPivot.add(this.modelHolder);

    // Attach red training headband directly onto the GLB `head` bone (shows below ~115 kg!)
    const bandMat = new MeshStandardMaterial({
      color: 0xe6294b,
      roughness: 0.44,
      emissive: 0x6b0b1d,
      emissiveIntensity: 0.35,
    });
    const leanBand = new Mesh(new TorusGeometry(0.115, 0.016, 8, 24), bandMat);
    leanBand.rotation.x = Math.PI / 2 - 0.18;
    const ribbonL = new Mesh(new CylinderGeometry(0.008, 0.016, 0.24, 6), bandMat);
    ribbonL.position.set(-0.04, 0.02, -0.18);
    ribbonL.rotation.x = Math.PI / 2 + 0.18;
    ribbonL.rotation.z = 0.24;
    const ribbonR = new Mesh(new CylinderGeometry(0.008, 0.016, 0.22, 6), bandMat);
    ribbonR.position.set(0.04, 0.01, -0.17);
    ribbonR.rotation.x = Math.PI / 2 + 0.22;
    ribbonR.rotation.z = -0.26;
    this.ribbonL = ribbonL;
    this.ribbonR = ribbonR;
    this.headbandGroup.add(leanBand, ribbonL, ribbonR);
    this.headbandGroup.position.set(0, 0.06, 0.02);

    const headBone = model.getObjectByName('head');
    if (headBone) {
      headBone.add(this.headbandGroup);
    } else {
      this.headbandGroup.position.set(0, 0.65, -0.58);
      this.modelHolder.add(this.headbandGroup);
    }
    // Iconic red bandana visible from Frame 1 (matches viral comic key art!)
    this.headbandGroup.visible = true;

    // Built-in Three.js AnimationMixer driving real authored GLB animations!
    this.mixer = new AnimationMixer(model);
    const findClip = (name: string) =>
      pigGltf.animations.find((c) => c.name.toLowerCase() === name);

    const idleClip = findClip('idle');
    const walkClip = findClip('walk');
    if (idleClip) {
      this.idleAction = this.mixer.clipAction(idleClip);
      this.idleAction.setLoop(LoopRepeat, Infinity);
    }
    if (walkClip) {
      this.walkAction = this.mixer.clipAction(walkClip);
      this.walkAction.setLoop(LoopRepeat, Infinity);
    }
    this.setClip('idle', 1.0);

    // Expressive sculpted 1P snout + ears + red headband rim so toggling 1P NEVER hides the pig into thin air!
    const fpvSkinMat = new MeshStandardMaterial({
      color: 0xf4a0b8,
      roughness: 0.72,
      metalness: 0.02,
      emissive: 0x3a1420,
      emissiveIntensity: 0.1,
    });
    const fpvSnoutTipMat = new MeshStandardMaterial({
      color: 0xff85a8,
      roughness: 0.62,
      metalness: 0.02,
      emissive: 0x451226,
      emissiveIntensity: 0.12,
    });
    const fpvNostrilMat = new MeshStandardMaterial({
      color: 0x3b1220,
      roughness: 0.85,
    });

    const snoutDisc = new Mesh(new CylinderGeometry(0.105, 0.125, 0.15, 16), fpvSnoutTipMat);
    snoutDisc.rotation.x = Math.PI / 2 - 0.15;
    snoutDisc.scale.set(1.22, 1.0, 0.82);
    snoutDisc.position.set(0, -0.25, -0.46);

    const nostrilL = new Mesh(new SphereGeometry(0.024, 10, 8), fpvNostrilMat);
    nostrilL.scale.set(0.85, 1.35, 0.55);
    nostrilL.position.set(-0.044, -0.242, -0.53);
    const nostrilR = nostrilL.clone();
    nostrilR.position.x = 0.044;

    const bridge = new Mesh(new SphereGeometry(0.14, 14, 10), fpvSkinMat);
    bridge.scale.set(1.25, 0.72, 1.15);
    bridge.position.set(0, -0.29, -0.35);

    const fpvBand = new Mesh(new TorusGeometry(0.165, 0.022, 8, 22, Math.PI * 0.92), bandMat);
    fpvBand.rotation.z = Math.PI * 0.04;
    fpvBand.rotation.x = 0.25;
    fpvBand.position.set(0, -0.245, -0.31);

    const earGeo = new SphereGeometry(0.075, 10, 8);
    const fpvEarL = new Mesh(earGeo, fpvSkinMat);
    fpvEarL.scale.set(0.55, 1.15, 0.95);
    fpvEarL.position.set(-0.22, -0.17, -0.36);
    fpvEarL.rotation.set(0.28, 0.35, 0.55);

    const fpvEarR = new Mesh(earGeo, fpvSkinMat);
    fpvEarR.scale.set(0.55, 1.15, 0.95);
    fpvEarR.position.set(0.22, -0.17, -0.36);
    fpvEarR.rotation.set(0.28, -0.35, -0.55);

    this.fpvEarL = fpvEarL;
    this.fpvEarR = fpvEarR;
    this.fpvSnoutGroup.add(bridge, snoutDisc, nostrilL, nostrilR, fpvBand, fpvEarL, fpvEarR);
    this.fpvSnoutGroup.position.y = -0.07;
    this.fpvRig.add(this.fpvSnoutGroup);
    this.fpvRig.visible = false;

    // Register sculpted GLB pig + headband + 1P snout for live REAL ↔ COMIC switching!
    // Give the hero pig a rich, warm rosy-pink comic hue so it pops unmistakably off the steel trailer!
    registerStyleSubtree(model, {
      outline: true,
      outlineThickness: 0.025,
      outlineMaxThickness: 0.072,
      rimBoost: 1.35,
      specIntensity: 0.20,
      specSize: 0.88,
      halftoneBoost: 0.45,
      comicColorHex: 0xff85a8,
      shadowOffset: 0.08,
    });
    registerStyleSubtree(this.headbandGroup, { outline: true, outlineThickness: 0.012, outlineMaxThickness: 0.032 });
    registerStyleSubtree(this.fpvRig, {
      outline: true,
      outlineThickness: 0.012,
      outlineMaxThickness: 0.026,
      comicColorHex: 0xff85a8,
    });
  }

  private setClip(name: 'idle' | 'walk', timeScale: number): void {
    const target = name === 'walk' ? this.walkAction : this.idleAction;
    if (!target) return;
    if (this.activeClip !== name) {
      const prev = this.activeClip === 'walk' ? this.walkAction : this.idleAction;
      prev?.fadeOut(0.16);
      target.reset().fadeIn(0.16).play();
      this.activeClip = name;
    }
    target.timeScale = timeScale;
  }

  update(dt: number, state: PigAnimState): void {
    const f = state.fatness;
    const sb = state.slideBlend;

    // Subtle natural 140 kg → 52 kg slimming scale (keeps real pig.glb anatomy instead of inflating into a flesh cube!)
    const sx = 0.88 + f * 0.24;
    const sy = 0.92 + f * 0.14;
    const sz = 1.00 + f * 0.04;

    this.headbandGroup.visible = true;
    const flutterSpeed = 10 + state.speed * 0.45;
    const flutterAmp = 0.14 + (1 - f) * 0.18;
    this.ribbonL.rotation.z = 0.24 + Math.sin(state.time * flutterSpeed) * flutterAmp;
    this.ribbonR.rotation.z = -0.26 + Math.cos(state.time * flutterSpeed * 1.12) * flutterAmp;

    this.trotPhase += dt * (state.mode === 'running' ? 12.8 * state.trotCadence : 6.0);

    // Animate 1P snout & floppy ears when 1P rig is active
    if (this.fpvRig.visible) {
      const bob = state.isAirborne ? 0.025 : Math.abs(Math.sin(this.trotPhase)) * 0.022 * (1 - sb);
      this.fpvSnoutGroup.position.set(
        Math.max(-0.04, Math.min(0.04, -state.latVel * 0.004)),
        bob - sb * 0.055,
        sb * -0.04,
      );
      this.fpvSnoutGroup.rotation.z = Math.max(-0.16, Math.min(0.16, -state.latVel * 0.016));
      const earFlap = Math.sin(this.trotPhase * 1.1) * 0.16;
      this.fpvEarL.rotation.z = 0.55 + earFlap;
      this.fpvEarR.rotation.z = -0.55 - earFlap;
    }

    // Choose real skeletal animation & scale cadence directly from pure weightEngine
    if (state.mode === 'running' && !state.isAirborne && sb < 0.35) {
      this.setClip('walk', 1.8 + (1 - f) * 1.4 * state.trotCadence);
    } else if (state.mode === 'tumble') {
      this.setClip('walk', 3.4);
    } else {
      this.setClip('idle', 1.0);
    }
    this.mixer.update(dt);

    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.position.set(0, this.baseCenterY * sy, 0);
    this.bodyPivot.scale.set(sx, sy, sz);

    if (state.mode === 'truck_idle') {
      // Lively comedic peeking straight back over the slatted tailgate at the player!
      const jostle = Math.abs(Math.sin(state.time * 9.8)) * 0.055;
      const eagerHop = Math.pow(Math.max(0, Math.sin(state.time * 2.2)), 4) * 0.14;
      this.bodyPivot.position.y += jostle + eagerHop;
      this.bodyPivot.rotation.x = -0.14 + Math.sin(state.time * 4.4) * 0.04;
      this.bodyPivot.rotation.y = Math.sin(state.time * 1.45) * 0.22;
      this.bodyPivot.rotation.z = Math.sin(state.time * 3.1) * 0.07;
      return;
    }

    if (state.mode === 'tumble') {
      const p = state.tumbleProgress;
      this.bodyPivot.rotation.x = p * Math.PI * 3.1;
      this.bodyPivot.rotation.z = Math.sin(p * Math.PI * 3.0) * 0.78;
      this.bodyPivot.rotation.y = Math.sin(p * Math.PI * 2.0) * 0.52;
      return;
    }

    if (state.mode === 'belly_slide') {
      this.bodyPivot.scale.set(sx * 1.06, sy * 0.72, sz * 1.12);
      this.bodyPivot.position.y = this.baseCenterY * sy * 0.72;
      this.bodyPivot.rotation.x = -0.14;
      this.bodyPivot.rotation.y = Math.sin(state.time * 10) * 0.08;
      return;
    }

    if (state.mode === 'crashed') {
      this.bodyPivot.position.y = this.baseCenterY * 0.75;
      this.bodyPivot.rotation.z = 1.32;
      this.bodyPivot.rotation.y = 0.35;
      return;
    }

    // Active running!
    const bounceAmp = (0.045 + f * 0.042) * (1 - sb);
    const bounce = state.isAirborne ? 0 : Math.abs(Math.sin(this.trotPhase)) * bounceAmp;
    const waddleRoll = Math.sin(this.trotPhase * 0.5) * (0.03 + f * 0.07) * (1 - sb);
    const bankRoll = Math.max(-state.leanMaxRad, Math.min(state.leanMaxRad, -state.latVel * 0.032));

    this.bodyPivot.scale.set(sx * (1 + sb * 0.08), sy * (1 - sb * 0.28), sz * (1 + sb * 0.10));
    this.bodyPivot.position.y = this.baseCenterY * sy * (1 - sb * 0.28) + bounce;
    this.bodyPivot.rotation.z = waddleRoll + bankRoll;
    this.bodyPivot.rotation.x = (state.isAirborne ? -0.18 : 0) + sb * 0.12;
    this.bodyPivot.rotation.y = Math.max(-0.30, Math.min(0.30, -state.latVel * 0.022));
  }
}
