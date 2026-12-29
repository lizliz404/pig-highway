/**
 * Organic Sculpted Anatomical 3D Pig (`src/view/pig.ts`).
 * V2 Gritty Realism Overhaul:
 * - Replaces plastic snowman spheres with a smooth anatomical `LatheGeometry` body
 *   (arched spine, broad shoulders, muscular haunches, sagging/tucked belly, tapered neck!)
 * - Gritty rain-sheen pig dermis CanvasTexture with subtle bristle grain & lower-belly mud splatters
 * - Subtle warm pink emissive lift so silhouette pops cleanly even in cold `storm` & `fog`
 * - Jointed 2-segment trotters, beveled floppy ears, sculpted snout, curly helical tail, ear tag #140
 * - Properly consumes `trotCadence` and `leanMaxRad` directly from `src/sim/weightEngine.ts`
 * - Fixed 1P snout rig (nostrils stay visibly framed during belly-slide!)
 */
import {
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { addInkOutline, createToonMaterial } from '../world/toonShader';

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
  panic?: number; // 0..1 when oncoming semi/traffic is dangerously close!
  mode: 'truck_idle' | 'tumble' | 'belly_slide' | 'running' | 'crashed';
  tumbleProgress: number;
}

interface LegRig {
  hip: Group;
  knee: Group;
}

export class HeroPig {
  readonly root = new Group();
  readonly bodyPivot = new Group();
  readonly headGroup = new Group();
  readonly snoutGroup = new Group();
  readonly tailGroup = new Group();
  readonly fpvRig = new Group();

  private readonly bodyMesh: Mesh;
  private readonly bellySac: Mesh;
  private readonly jowl: Mesh;
  private readonly earL: Mesh;
  private readonly earR: Mesh;
  private readonly legFL: LegRig;
  private readonly legFR: LegRig;
  private readonly legBL: LegRig;
  private readonly legBR: LegRig;
  private readonly skinMat: ShaderMaterial;
  private readonly headbandGroup: Group;
  private readonly eyeGroups: Group[] = [];
  private readonly browMeshes: Mesh[] = [];
  private readonly sweatDrops: Mesh[] = [];
  private prevAirborne = false;
  private squashAmt = 0;

  private trotPhase = 0;

  constructor() {
    this.root.add(this.bodyPivot);

    // Vibrant animated-movie coral-pink Toon skin + Ben-Day shadow dots + crisp rim!
    this.skinMat = createToonMaterial({
      color: 0xff8ab8,
      emissive: 0xff3b7a,
      emissiveIntensity: 0.05,
      rimBoost: 0.95,
      specIntensity: 0.18,
      specSize: 0.90,
      shadowOffset: 0.06,
      halftoneBoost: 1.25,
    });

    const snoutMat = createToonMaterial({
      color: 0xff6e9f,
      rimBoost: 1.1,
      specIntensity: 0.25,
      specSize: 0.86,
      shadowOffset: 0.08,
    });

    const hoofMat = createToonMaterial({
      color: 0x2a1c30,
      rimBoost: 0.55,
      specIntensity: 0.18,
    });

    const eyeMat = new MeshBasicMaterial({ color: 0x140b24 });
    const scleraMat = new MeshBasicMaterial({ color: 0xffffff });
    const innerEarMat = createToonMaterial({
      color: 0xff6e9f,
      unlit: true,
    });

    // Organic LatheGeometry anatomical torso profile rotated along Z (tail +Z -> neck -Z)!
    const profile: Vector2[] = [
      new Vector2(0.02, -0.78), // tail root tip
      new Vector2(0.18, -0.72), // rear tail crease
      new Vector2(0.36, -0.58), // sculpted rounded ham/rump
      new Vector2(0.45, -0.34), // muscular haunches
      new Vector2(0.46, -0.02), // mid ribcage
      new Vector2(0.44, 0.28),  // strong barrel chest
      new Vector2(0.38, 0.52),  // broad pig shoulders
      new Vector2(0.28, 0.68),  // thick neck collar
      new Vector2(0.02, 0.74),  // neck cap
    ];
    const bodyGeo = new LatheGeometry(profile, 24);
    bodyGeo.rotateX(-Math.PI / 2); // head end points toward -Z!
    this.bodyMesh = new Mesh(bodyGeo, this.skinMat);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    addInkOutline(this.bodyMesh, 0.032, 0.085, 95);
    this.bodyPivot.add(this.bodyMesh);

    // Subtle soft underside belly volume (tucks tight when lean, sags round when 140 kg!)
    const bellyGeo = new LatheGeometry([
      new Vector2(0.02, -0.52),
      new Vector2(0.28, -0.36),
      new Vector2(0.39, 0.0),
      new Vector2(0.30, 0.36),
      new Vector2(0.02, 0.52),
    ], 18);
    bellyGeo.rotateX(-Math.PI / 2);
    this.bellySac = new Mesh(bellyGeo, this.skinMat);
    this.bellySac.position.set(0, -0.14, 0.04);
    this.bellySac.castShadow = true;
    this.bodyPivot.add(this.bellySac);

    // Sculpted head group
    this.headGroup.position.set(0, 0.14, -0.64);
    this.bodyPivot.add(this.headGroup);

    const headGeo = new LatheGeometry([
      new Vector2(0.02, -0.34),
      new Vector2(0.21, -0.26),
      new Vector2(0.31, -0.08),
      new Vector2(0.30, 0.12),
      new Vector2(0.19, 0.28),
      new Vector2(0.02, 0.34),
    ], 20);
    headGeo.rotateX(-Math.PI / 2);
    const headMesh = new Mesh(headGeo, this.skinMat);
    headMesh.scale.set(1.08, 1.0, 1.06);
    headMesh.castShadow = true;
    addInkOutline(headMesh, 0.028, 0.075, 95);
    this.headGroup.add(headMesh);

    // Jowl / double chin (melts away as pig loses weight!)
    this.jowl = new Mesh(new SphereGeometry(0.24, 14, 10), this.skinMat);
    this.jowl.position.set(0, -0.16, 0.06);
    this.jowl.scale.set(1.12, 0.65, 0.88);
    this.headGroup.add(this.jowl);

    // Tapered organic pig snout
    this.snoutGroup.position.set(0, -0.05, -0.32);
    this.headGroup.add(this.snoutGroup);
    const snoutGeo = new CylinderGeometry(0.132, 0.168, 0.18, 18);
    snoutGeo.rotateX(Math.PI / 2);
    const snoutMesh = new Mesh(snoutGeo, snoutMat);
    snoutMesh.scale.set(1.26, 0.95, 1.02);
    addInkOutline(snoutMesh, 0.020, 0.055, 80);
    this.snoutGroup.add(snoutMesh);

    const nostrilGeo = new SphereGeometry(0.036, 10, 8);
    for (const side of [-1, 1]) {
      const nostril = new Mesh(nostrilGeo, eyeMat);
      nostril.position.set(side * 0.068, 0.010, -0.09);
      nostril.scale.set(0.85, 1.2, 0.45);
      this.snoutGroup.add(nostril);
    }

    // BIG expressive anime/cartoon eyes (white sclera + oversized pupil + twin glints + brows!)
    const scleraGeo = new SphereGeometry(0.082, 12, 10);
    const pupilGeo = new SphereGeometry(0.048, 10, 8);
    const glintMat = new MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new MeshBasicMaterial({ color: 0xff4d88, transparent: true, opacity: 0.72 });
    const browGeo = new CylinderGeometry(0.014, 0.014, 0.125, 6);
    browGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const eg = new Group();
      eg.position.set(side * 0.175, 0.11, -0.245);
      const sclera = new Mesh(scleraGeo, scleraMat);
      sclera.scale.set(0.95, 1.08, 0.58);
      addInkOutline(sclera, 0.014, 0.04, 70);
      const pupil = new Mesh(pupilGeo, eyeMat);
      pupil.position.set(0, 0.0, -0.036);
      pupil.scale.set(0.9, 1.05, 0.55);
      const glint1 = new Mesh(new SphereGeometry(0.017, 6, 6), glintMat);
      glint1.position.set(side * 0.015, 0.018, -0.058);
      const glint2 = new Mesh(new SphereGeometry(0.009, 6, 6), glintMat);
      glint2.position.set(-side * 0.014, -0.014, -0.056);
      eg.add(sclera, pupil, glint1, glint2);
      this.eyeGroups.push(eg);
      this.headGroup.add(eg);

      // Expressive anime eyebrow
      const brow = new Mesh(browGeo, eyeMat);
      brow.position.set(side * 0.175, 0.225, -0.27);
      brow.rotation.z = side * 0.22;
      this.browMeshes.push(brow);
      this.headGroup.add(brow);

      // Cute rosy anime cheek blush!
      const blush = new Mesh(new SphereGeometry(0.062, 8, 6), blushMat);
      blush.position.set(side * 0.23, 0.01, -0.21);
      blush.scale.set(0.9, 0.52, 0.35);
      this.headGroup.add(blush);
    }

    // 3D anime cyan sweat drops orbiting temples when running fast / panicked!
    const sweatMat = new MeshBasicMaterial({ color: 0x5ce8ff });
    const sweatGeo = new SphereGeometry(0.042, 8, 6);
    for (let i = 0; i < 3; i++) {
      const sd = new Mesh(sweatGeo, sweatMat);
      sd.scale.set(0.7, 1.55, 0.7);
      sd.position.set((i % 2 === 0 ? 1 : -1) * (0.34 + i * 0.05), 0.24 + i * 0.08, -0.06 + i * 0.07);
      sd.rotation.z = (i % 2 === 0 ? -0.45 : 0.45);
      addInkOutline(sd, 0.012, 0.035, 65);
      sd.visible = false;
      this.sweatDrops.push(sd);
      this.headGroup.add(sd);
    }

    // Flopped beveled ExtrudeGeometry ears!
    const earShape = new Shape();
    earShape.moveTo(0, 0);
    earShape.quadraticCurveTo(0.14, 0.12, 0.10, 0.30);
    earShape.quadraticCurveTo(0.02, 0.34, -0.08, 0.24);
    earShape.quadraticCurveTo(-0.12, 0.08, 0, 0);
    const earGeo = new ExtrudeGeometry(earShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
    earGeo.translate(0, 0, -0.02);

    const makeEar = (side: number): Mesh => {
      const ear = new Mesh(earGeo, this.skinMat);
      ear.position.set(side * 0.19, 0.22, -0.02);
      ear.rotation.z = -side * 0.65;
      ear.rotation.x = 0.56;
      ear.rotation.y = side * 0.28;
      addInkOutline(ear, 0.020, 0.055, 80);
      const inner = new Mesh(new SphereGeometry(0.075, 8, 6), innerEarMat);
      inner.position.set(0.02, 0.14, -0.035);
      inner.scale.set(0.85, 1.2, 0.25);
      ear.add(inner);
      return ear;
    };
    this.earL = makeEar(-1);
    this.earR = makeEar(1);
    this.headGroup.add(this.earL, this.earR);

    // Yellow slaughterhouse ear tag "#140"
    const tagCanvas = document.createElement('canvas');
    tagCanvas.width = 64;
    tagCanvas.height = 64;
    const tctx = tagCanvas.getContext('2d')!;
    tctx.fillStyle = '#efc43e';
    tctx.fillRect(0, 0, 64, 64);
    tctx.fillStyle = '#181818';
    tctx.font = 'bold 28px sans-serif';
    tctx.textAlign = 'center';
    tctx.textBaseline = 'middle';
    tctx.fillText('140', 32, 34);
    const tag = new Mesh(
      new CylinderGeometry(0.052, 0.052, 0.014, 12),
      createToonMaterial({ map: new CanvasTexture(tagCanvas), unlit: true }),
    );
    tag.rotation.x = Math.PI / 2;
    tag.position.set(-0.04, 0.09, -0.045);
    this.earL.add(tag);

    // Bouncy curly spiral tail (TubeGeometry helix!)
    const tailPts: Vector3[] = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const ang = t * Math.PI * 3.8;
      const rad = 0.082 * (1 - t * 0.45);
      tailPts.push(new Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad + t * 0.08, t * 0.22));
    }
    const tailMesh = new Mesh(new TubeGeometry(new CatmullRomCurve3(tailPts), 28, 0.032, 8, false), snoutMat);
    addInkOutline(tailMesh, 0.016, 0.045, 70);
    this.tailGroup.position.set(0, 0.14, 0.72);
    this.tailGroup.add(tailMesh);
    this.bodyPivot.add(this.tailGroup);

    // 4 jointed 2-segment trotters (thigh/shoulder + lower shin + cloven hoof!)
    const makeLeg = (x: number, z: number): LegRig => {
      const hip = new Group();
      hip.position.set(x, -0.16, z);
      const upper = new Mesh(new CylinderGeometry(0.118, 0.088, 0.24, 12), this.skinMat);
      upper.position.y = -0.12;
      upper.castShadow = true;
      addInkOutline(upper, 0.020, 0.055, 80);
      hip.add(upper);

      const knee = new Group();
      knee.position.y = -0.22;
      const shin = new Mesh(new CylinderGeometry(0.082, 0.070, 0.18, 10), this.skinMat);
      shin.position.y = -0.09;
      shin.castShadow = true;
      addInkOutline(shin, 0.018, 0.05, 80);
      const hoof = new Mesh(new CylinderGeometry(0.072, 0.082, 0.09, 10), hoofMat);
      hoof.position.y = -0.20;
      hoof.castShadow = true;
      addInkOutline(hoof, 0.016, 0.045, 80);
      knee.add(shin, hoof);
      hip.add(knee);
      return { hip, knee };
    };

    this.legFL = makeLeg(-0.22, -0.38);
    this.legFR = makeLeg(0.22, -0.38);
    this.legBL = makeLeg(-0.24, 0.36);
    this.legBR = makeLeg(0.24, 0.36);
    this.bodyPivot.add(this.legFL.hip, this.legFR.hip, this.legBL.hip, this.legBR.hip);

    // Blazing red anime training headband + fluttering ribbons (appears below ~118 kg!)
    this.headbandGroup = new Group();
    const bandMat = createToonMaterial({
      color: 0xff2644,
      emissive: 0xff1e3c,
      emissiveIntensity: 0.22,
      rimBoost: 1.2,
    });
    const leanBand = new Mesh(new TorusGeometry(0.325, 0.036, 8, 28), bandMat);
    leanBand.position.set(0, 0.15, -0.02);
    leanBand.rotation.x = Math.PI / 2 - 0.16;
    addInkOutline(leanBand, 0.016, 0.045, 75);
    const ribbonL = new Mesh(new CylinderGeometry(0.018, 0.036, 0.48, 6), bandMat);
    ribbonL.position.set(-0.08, 0.15, 0.48);
    ribbonL.rotation.x = Math.PI / 2 + 0.12;
    ribbonL.rotation.z = 0.22;
    addInkOutline(ribbonL, 0.014, 0.04, 70);
    const ribbonR = new Mesh(new CylinderGeometry(0.018, 0.036, 0.44, 6), bandMat);
    ribbonR.position.set(0.09, 0.13, 0.46);
    ribbonR.rotation.x = Math.PI / 2 + 0.18;
    ribbonR.rotation.z = -0.26;
    addInkOutline(ribbonR, 0.014, 0.04, 70);
    this.headbandGroup.add(leanBand, ribbonL, ribbonR);
    this.headGroup.add(this.headbandGroup);

    // Fixed 1P snout rig (nostrils stay clearly framed on lower edge even when belly-sliding!)
    const fpvSnoutGeo = new CylinderGeometry(0.19, 0.22, 0.20, 20);
    fpvSnoutGeo.rotateX(Math.PI / 2);
    const fpvSnout = new Mesh(fpvSnoutGeo, snoutMat);
    fpvSnout.scale.set(1.28, 0.86, 1.0);
    fpvSnout.position.set(0, -0.32, -0.72);
    addInkOutline(fpvSnout, 0.018, 0.04, 20);
    for (const side of [-1, 1]) {
      const n = new Mesh(new SphereGeometry(0.044, 10, 8), eyeMat);
      n.position.set(side * 0.082, -0.28, -0.82);
      n.scale.set(0.85, 1.1, 0.42);
      this.fpvRig.add(n);
    }
    this.fpvRig.add(fpvSnout);
    this.fpvRig.visible = false;
  }

  update(dt: number, state: PigAnimState): void {
    const f = state.fatness;

    // Organic real-time fat-to-lean anatomical morph!
    this.bodyMesh.scale.set(0.76 + f * 0.56, 0.80 + f * 0.36, 1.0 + f * 0.08);
    this.bellySac.scale.set(0.62 + f * 0.72, 0.44 + f * 0.70, 0.90 + f * 0.26);
    this.bellySac.position.set(0, -0.05 - f * 0.19, 0.04);

    this.jowl.scale.set(0.55 + f * 0.72, 0.26 + f * 0.58, 0.55 + f * 0.44);
    this.jowl.visible = f > 0.08;

    const headScale = 1.0 + f * 0.16;
    this.headGroup.scale.set(headScale, headScale, headScale);
    this.headGroup.position.set(0, 0.14 + (1 - f) * 0.05, -0.64 - (1 - f) * 0.04);
    this.headbandGroup.visible = f < 0.78;
    if (this.headbandGroup.visible) {
      this.headbandGroup.rotation.x = Math.sin(state.time * 18) * 0.05;
    }

    // Panic widening eyes + animated eyebrows + 3D anime sweat drops!
    const panic = state.panic ?? 0;
    const eyeScale = 1.0 + panic * 0.32 + (state.mode === 'tumble' ? 0.25 : 0);
    for (const eg of this.eyeGroups) eg.scale.setScalar(eyeScale);
    this.browMeshes.forEach((b, i) => {
      const side = i === 0 ? -1 : 1;
      b.position.y = 0.225 + panic * 0.045;
      b.rotation.z = side * (panic > 0.3 ? -0.32 : 0.24 + (1 - f) * 0.18);
    });
    const showSweat = state.mode === 'running' && (panic > 0.25 || f < 0.85);
    this.sweatDrops.forEach((sd, i) => {
      sd.visible = showSweat;
      if (showSweat) {
        const ph = (state.time * 3.8 + i * 0.37) % 1;
        sd.position.y = 0.22 + ph * 0.26;
        sd.scale.set(0.65 * (1 - ph * 0.4), 1.45 * (1 - ph * 0.35), 0.65);
      }
    });

    // Landing squash-and-stretch impulse!
    if (this.prevAirborne && !state.isAirborne && state.mode === 'running') {
      this.squashAmt = 1.0;
    }
    this.prevAirborne = state.isAirborne;
    this.squashAmt = Math.max(0, this.squashAmt - dt * 6.5);

    const legSpanX = 0.17 + f * 0.13;
    this.legFL.hip.position.x = -legSpanX;
    this.legFR.hip.position.x = legSpanX;
    this.legBL.hip.position.x = -legSpanX * 1.05;
    this.legBR.hip.position.x = legSpanX * 1.05;

    // Directly drive trot cadence & max bank roll from pure `weightEngine`!
    this.trotPhase += dt * (state.mode === 'running' ? 12.8 * state.trotCadence : 6.0);
    const baseHeight = 0.62 - f * 0.04;

    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.position.set(0, baseHeight, 0);
    this.bodyPivot.scale.set(1, 1, 1);
    this.headGroup.rotation.set(0, 0, 0);

    const setLegPose = (leg: LegRig, hipX: number, kneeX: number): void => {
      leg.hip.rotation.x = hipX;
      leg.knee.rotation.x = kneeX;
    };

    if (state.mode === 'truck_idle') {
      const bump = Math.abs(Math.sin(state.time * 9.5)) * 0.08 + Math.sin(state.time * 3.1) * 0.04;
      this.bodyPivot.position.y = baseHeight + bump + 0.12;
      this.bodyPivot.rotation.y = 0.35 + Math.sin(state.time * 1.4) * 0.20;
      this.headGroup.rotation.x = -0.10 + Math.sin(state.time * 4.3) * 0.08;
      this.earL.rotation.x = 0.56 + Math.sin(state.time * 11) * 0.16;
      this.earR.rotation.x = 0.56 - Math.sin(state.time * 11) * 0.16;
      this.tailGroup.rotation.z = Math.sin(state.time * 14) * 0.45;
      setLegPose(this.legFL, 0.22, -0.35);
      setLegPose(this.legFR, -0.12, -0.25);
      setLegPose(this.legBL, -0.14, 0.25);
      setLegPose(this.legBR, 0.14, 0.25);
      return;
    }

    if (state.mode === 'tumble') {
      const p = state.tumbleProgress;
      this.bodyPivot.rotation.x = p * Math.PI * 3.1;
      this.bodyPivot.rotation.z = Math.sin(p * Math.PI * 3.0) * 0.80;
      this.bodyPivot.rotation.y = Math.sin(p * Math.PI * 2.0) * 0.58;
      const flail = Math.sin(state.time * 38) * 1.05;
      setLegPose(this.legFL, flail, -0.45);
      setLegPose(this.legFR, -flail, -0.35);
      setLegPose(this.legBL, -flail * 0.9, 0.38);
      setLegPose(this.legBR, flail * 0.9, 0.38);
      this.tailGroup.rotation.z = state.time * 28;
      return;
    }

    if (state.mode === 'belly_slide') {
      this.bodyPivot.position.y = 0.34;
      this.bodyPivot.rotation.x = -0.16;
      this.bodyPivot.rotation.y = Math.sin(state.time * 10) * 0.10;
      this.headGroup.rotation.x = 0.26;
      setLegPose(this.legFL, -1.1, 0.2);
      setLegPose(this.legFR, -1.1, 0.2);
      setLegPose(this.legBL, 1.2, -0.2);
      setLegPose(this.legBR, 1.2, -0.2);
      this.tailGroup.rotation.z = Math.sin(state.time * 26) * 0.65;
      return;
    }

    if (state.mode === 'crashed') {
      this.bodyPivot.position.y = 0.42;
      this.bodyPivot.rotation.z = 1.25;
      this.bodyPivot.rotation.y = 0.35;
      setLegPose(this.legFL, Math.sin(state.time * 16) * 0.4, -0.3);
      setLegPose(this.legFR, -Math.sin(state.time * 16) * 0.4, -0.3);
      setLegPose(this.legBL, -0.2, 0.3);
      setLegPose(this.legBR, 0.2, 0.3);
      return;
    }

    // Active running!
    const sb = state.slideBlend;
    const bounceAmp = (0.072 + f * 0.048) * (1 - sb);
    const bounce = Math.abs(Math.sin(this.trotPhase)) * bounceAmp;
    const waddleRoll = Math.sin(this.trotPhase * 0.5) * (0.045 + f * 0.095) * (1 - sb);
    const bankRoll = Math.max(-state.leanMaxRad, Math.min(state.leanMaxRad, -state.latVel * 0.032));

    const sq = this.squashAmt * 0.28;
    const airStretch = state.isAirborne ? 0.14 : 0;
    this.bodyPivot.position.y = baseHeight + bounce - sb * 0.30 - sq * 0.22;
    this.bodyPivot.scale.set(
      1 + sb * 0.18 + sq - airStretch * 0.45,
      1 - sb * 0.44 - sq * 0.85 + airStretch,
      1 + sb * 0.16 + sq * 0.5,
    );
    this.bodyPivot.rotation.z = waddleRoll + bankRoll;
    this.bodyPivot.rotation.x = (state.isAirborne ? -0.20 : Math.sin(this.trotPhase) * 0.042) + sb * 0.15;
    this.bodyPivot.rotation.y = Math.max(-0.32, Math.min(0.32, -state.latVel * 0.022));

    const jiggle = Math.sin(this.trotPhase - 0.8) * (0.015 + f * 0.082);
    this.bellySac.scale.y += jiggle;
    this.bellySac.scale.x -= jiggle * 0.45;

    if (sb > 0.3) {
      setLegPose(this.legFL, -1.12, 0.15);
      setLegPose(this.legFR, -1.12, 0.15);
      setLegPose(this.legBL, 1.22, -0.15);
      setLegPose(this.legBR, 1.22, -0.15);
    } else if (state.isAirborne) {
      setLegPose(this.legFL, -0.62, -0.55);
      setLegPose(this.legFR, -0.52, -0.45);
      setLegPose(this.legBL, 0.70, 0.35);
      setLegPose(this.legBR, 0.62, 0.30);
    } else {
      const stride = 0.56 + (1 - f) * 0.30;
      const a = Math.sin(this.trotPhase) * stride;
      const b = Math.sin(this.trotPhase + Math.PI) * stride;
      setLegPose(this.legFL, a, -Math.max(0, -a) * 0.65);
      setLegPose(this.legBR, a, Math.max(0, a) * 0.45);
      setLegPose(this.legFR, b, -Math.max(0, -b) * 0.65);
      setLegPose(this.legBL, b, Math.max(0, b) * 0.45);
    }

    this.earL.rotation.x = 0.56 + Math.sin(this.trotPhase - 0.5) * (0.18 + (1 - f) * 0.22);
    this.earR.rotation.x = 0.56 + Math.sin(this.trotPhase + 0.1) * (0.18 + (1 - f) * 0.22);
    this.tailGroup.rotation.z = Math.sin(this.trotPhase * 1.35) * (0.38 + (1 - f) * 0.28);
    this.headGroup.rotation.x = -sb * 0.24 + Math.sin(this.trotPhase) * 0.04;

    if (this.fpvRig.visible) {
      this.fpvRig.position.y = Math.abs(Math.sin(this.trotPhase)) * 0.028 - sb * 0.05; // nostrils stay clearly visible!
      this.fpvRig.rotation.z = bankRoll * 0.3;
    }
  }
}
