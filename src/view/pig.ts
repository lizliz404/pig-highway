/**
 * Hero Procedural 3D Pig with Real-Time Weight Morphing (`src/view/pig.ts`).
 * Morphs seamlessly from a 140 kg chubby barrel pig (fatness = 1.0)
 * down to a 55 kg shredded athletic turbo-hog (fatness = 0.0)!
 * Supports idle truck bounce, hilarious tumbling arc, belly-flop slide,
 * heavy waddle trot, turbocharged gallop, jump, and 1st-person snout rig.
 */
import {
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';

export interface PigAnimState {
  fatness: number;        // 1.0 = 140 kg chubby, 0.0 = 55 kg lean
  time: number;
  speed: number;
  y: number;              // height above road
  latVel: number;         // lateral velocity for roll/bank
  isSliding: boolean;
  slideBlend: number;     // 0..1 smooth slide pose
  isAirborne: boolean;
  mode: 'truck_idle' | 'tumble' | 'belly_slide' | 'running' | 'crashed';
  tumbleProgress: number; // 0..1 during intro truck drop
}

export class HeroPig {
  readonly root = new Group();
  readonly bodyPivot = new Group();
  readonly headGroup = new Group();
  readonly snoutGroup = new Group();
  readonly tailGroup = new Group();
  readonly fpvRig = new Group();

  private readonly torso: Mesh;
  private readonly belly: Mesh;
  private readonly rump: Mesh;
  private readonly jowl: Mesh;
  private readonly shoulder: Mesh;
  private readonly earL: Mesh;
  private readonly earR: Mesh;
  private readonly legFL: Group;
  private readonly legFR: Group;
  private readonly legBL: Group;
  private readonly legBR: Group;
  private readonly skinMat: MeshPhysicalMaterial;

  private trotPhase = 0;

  constructor() {
    this.root.add(this.bodyPivot);

    // Expressive wet-sheen pig skin (catches warm sodium light & cool dusk sky nicely!)
    this.skinMat = new MeshPhysicalMaterial({
      color: 0xffa4be,
      roughness: 0.48,
      metalness: 0.0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.32,
      sheen: 0.35,
      sheenColor: 0xffd2e0,
    });

    const bellyMat = new MeshPhysicalMaterial({
      color: 0xffc0d2,
      roughness: 0.52,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    });

    const snoutMat = new MeshStandardMaterial({
      color: 0xff7da6,
      roughness: 0.36,
      metalness: 0.02,
    });

    const hoofMat = new MeshStandardMaterial({
      color: 0x3b2c2a,
      roughness: 0.55,
      metalness: 0.08,
    });

    const eyeMat = new MeshStandardMaterial({
      color: 0x161214,
      roughness: 0.12,
      metalness: 0.15,
    });

    const innerEarMat = new MeshStandardMaterial({
      color: 0xff789d,
      roughness: 0.6,
    });

    // Subtle procedural spot patch texture for charm
    const spotMat = new MeshStandardMaterial({
      color: 0xe6829f,
      roughness: 0.58,
    });

    // Torso (core cylinder-sphere barrel facing -Z)
    const torsoGeo = new SphereGeometry(0.46, 24, 20);
    this.torso = new Mesh(torsoGeo, this.skinMat);
    this.torso.scale.set(1.0, 0.96, 1.38);
    this.torso.castShadow = true;
    this.torso.receiveShadow = true;
    this.bodyPivot.add(this.torso);

    // Cute soft spot on upper-left flank
    const spotGeo = new SphereGeometry(0.18, 12, 10);
    const spot = new Mesh(spotGeo, spotMat);
    spot.position.set(-0.24, 0.28, 0.14);
    spot.scale.set(0.9, 0.4, 1.25);
    this.torso.add(spot);

    // Separate chubby hanging belly mesh (morphs dramatically from 140kg to 55kg!)
    const bellyGeo = new SphereGeometry(0.42, 20, 16);
    this.belly = new Mesh(bellyGeo, bellyMat);
    this.belly.position.set(0, -0.14, 0.02);
    this.belly.scale.set(1.12, 0.85, 1.28);
    this.belly.castShadow = true;
    this.bodyPivot.add(this.belly);

    // Plump rounded rump (the comedic hero silhouette seen from behind in 3P!)
    const rumpGeo = new SphereGeometry(0.42, 22, 18);
    this.rump = new Mesh(rumpGeo, this.skinMat);
    this.rump.position.set(0, 0.02, 0.36);
    this.rump.castShadow = true;
    this.bodyPivot.add(this.rump);

    // Athletic shoulder hump (becomes sleeker & more prominent as fatness drops!)
    const shoulderGeo = new SphereGeometry(0.36, 18, 14);
    this.shoulder = new Mesh(shoulderGeo, this.skinMat);
    this.shoulder.position.set(0, 0.10, -0.34);
    this.shoulder.castShadow = true;
    this.bodyPivot.add(this.shoulder);

    // Head group at front (-Z)
    this.headGroup.position.set(0, 0.14, -0.58);
    this.bodyPivot.add(this.headGroup);

    const headGeo = new SphereGeometry(0.34, 22, 18);
    const headMesh = new Mesh(headGeo, this.skinMat);
    headMesh.scale.set(1.06, 0.96, 1.02);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Chubby double chin / jowl (shrinks away as pig loses weight!)
    const jowlGeo = new SphereGeometry(0.28, 16, 12);
    this.jowl = new Mesh(jowlGeo, bellyMat);
    this.jowl.position.set(0, -0.16, 0.02);
    this.jowl.scale.set(1.15, 0.72, 0.95);
    this.headGroup.add(this.jowl);

    // Snout
    this.snoutGroup.position.set(0, -0.05, -0.31);
    this.headGroup.add(this.snoutGroup);

    const snoutCyl = new Mesh(new CylinderGeometry(0.145, 0.165, 0.16, 18), snoutMat);
    snoutCyl.rotation.x = Math.PI / 2;
    snoutCyl.scale.set(1.22, 1.0, 0.92);
    this.snoutGroup.add(snoutCyl);

    const nostrilGeo = new SphereGeometry(0.032, 10, 8);
    const nostrilL = new Mesh(nostrilGeo, eyeMat);
    nostrilL.position.set(-0.062, 0.01, -0.082);
    nostrilL.scale.set(0.85, 1.15, 0.5);
    const nostrilR = nostrilL.clone();
    nostrilR.position.x = 0.062;
    this.snoutGroup.add(nostrilL, nostrilR);

    // Expressive glossy eyes with white specular glint
    const eyeGeo = new SphereGeometry(0.048, 12, 10);
    const glintMat = new MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.1 });
    for (const side of [-1, 1]) {
      const eye = new Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.16, 0.10, -0.25);
      const glint = new Mesh(new SphereGeometry(0.015, 6, 6), glintMat);
      glint.position.set(side * 0.015, 0.018, -0.038);
      eye.add(glint);
      this.headGroup.add(eye);
    }

    // Floppy triangular-ish pig ears
    const makeEar = (side: number): Mesh => {
      const ear = new Mesh(new SphereGeometry(0.16, 14, 12), this.skinMat);
      ear.scale.set(0.85, 1.25, 0.36);
      ear.position.set(side * 0.24, 0.27, -0.04);
      ear.rotation.z = -side * 0.62;
      ear.rotation.x = 0.42;
      ear.rotation.y = side * 0.25;
      const inner = new Mesh(new SphereGeometry(0.11, 10, 8), innerEarMat);
      inner.position.set(0, -0.02, -0.18);
      inner.scale.set(0.8, 1.1, 0.5);
      ear.add(inner);
      return ear;
    };
    this.earL = makeEar(-1);
    this.earR = makeEar(1);
    this.headGroup.add(this.earL, this.earR);

    // Bouncy curly spiral tail (TubeGeometry along a 3D helix!)
    const tailPts: Vector3[] = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const ang = t * Math.PI * 3.8;
      const rad = 0.085 * (1 - t * 0.45);
      tailPts.push(new Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad + t * 0.09, t * 0.22));
    }
    const tailCurve = new CatmullRomCurve3(tailPts);
    const tailMesh = new Mesh(new TubeGeometry(tailCurve, 28, 0.028, 8, false), snoutMat);
    this.tailGroup.position.set(0, 0.14, 0.72);
    this.tailGroup.add(tailMesh);
    this.bodyPivot.add(this.tailGroup);

    // Little ribbon/tag on ear ("#140") for comedic slaughterhouse escape story!
    const tagTexCanvas = document.createElement('canvas');
    tagTexCanvas.width = 64;
    tagTexCanvas.height = 64;
    const tctx = tagTexCanvas.getContext('2d')!;
    tctx.fillStyle = '#ffd43b';
    tctx.fillRect(0, 0, 64, 64);
    tctx.fillStyle = '#181818';
    tctx.font = 'bold 28px sans-serif';
    tctx.textAlign = 'center';
    tctx.textBaseline = 'middle';
    tctx.fillText('140', 32, 34);
    const tagTex = new CanvasTexture(tagTexCanvas);
    const tag = new Mesh(
      new CylinderGeometry(0.055, 0.055, 0.014, 12),
      new MeshStandardMaterial({ map: tagTex, roughness: 0.4 }),
    );
    tag.rotation.x = Math.PI / 2;
    tag.position.set(-0.08, -0.09, -0.1);
    this.earL.add(tag);

    // 4 stubby legs with dark hooves
    const makeLeg = (x: number, z: number): Group => {
      const g = new Group();
      g.position.set(x, -0.22, z);
      const upper = new Mesh(new CylinderGeometry(0.11, 0.082, 0.34, 12), this.skinMat);
      upper.position.y = -0.16;
      upper.castShadow = true;
      const hoof = new Mesh(new CylinderGeometry(0.075, 0.085, 0.11, 10), hoofMat);
      hoof.position.y = -0.35;
      hoof.castShadow = true;
      g.add(upper, hoof);
      return g;
    };
    this.legFL = makeLeg(-0.24, -0.34);
    this.legFR = makeLeg(0.24, -0.34);
    this.legBL = makeLeg(-0.25, 0.36);
    this.legBR = makeLeg(0.25, 0.36);
    this.bodyPivot.add(this.legFL, this.legFR, this.legBL, this.legBR);

    // Retro red training headband wrapped snugly around brow + flapping ribbons (appears < 115 kg!)
    const headbandGroup = new Group();
    headbandGroup.name = 'headband';
    const bandMat = new MeshStandardMaterial({
      color: 0xff2b4f,
      roughness: 0.42,
      emissive: 0xff2045,
      emissiveIntensity: 0.25,
    });
    const leanBand = new Mesh(new TorusGeometry(0.325, 0.032, 8, 28), bandMat);
    leanBand.position.set(0, 0.16, -0.02);
    leanBand.rotation.x = Math.PI / 2 - 0.18;
    const ribbonL = new Mesh(new CylinderGeometry(0.018, 0.032, 0.38, 6), bandMat);
    ribbonL.position.set(-0.08, 0.14, 0.44);
    ribbonL.rotation.x = Math.PI / 2 + 0.12;
    ribbonL.rotation.z = 0.22;
    const ribbonR = new Mesh(new CylinderGeometry(0.018, 0.032, 0.34, 6), bandMat);
    ribbonR.position.set(0.09, 0.12, 0.42);
    ribbonR.rotation.x = Math.PI / 2 + 0.18;
    ribbonR.rotation.z = -0.26;
    headbandGroup.add(leanBand, ribbonL, ribbonR);
    this.headGroup.add(headbandGroup);

    // First-person snout rig (attached to camera when V cam = 1P)
    const fpvSnout = new Mesh(new CylinderGeometry(0.22, 0.25, 0.22, 20), snoutMat);
    fpvSnout.rotation.x = Math.PI / 2;
    fpvSnout.scale.set(1.3, 1.0, 0.88);
    fpvSnout.position.set(0, -0.36, -0.68);
    const fpvNL = new Mesh(new SphereGeometry(0.048, 10, 8), eyeMat);
    fpvNL.position.set(-0.09, -0.35, -0.78);
    const fpvNR = fpvNL.clone();
    fpvNR.position.x = 0.09;
    this.fpvRig.add(fpvSnout, fpvNL, fpvNR);
    this.fpvRig.visible = false;
  }

  update(dt: number, state: PigAnimState): void {
    const f = state.fatness; // 1.0 = chubby 140kg, 0.0 = shredded 55kg

    // Real-time body-fat morphing!
    const torsoX = 0.72 + f * 0.64; // 1.36 fat -> 0.72 lean
    const torsoY = 0.76 + f * 0.44; // 1.20 fat -> 0.76 lean
    const torsoZ = 1.28 + f * 0.14;
    this.torso.scale.set(torsoX, torsoY, torsoZ);

    // Belly sags lower & wider when heavy, tucks tight & muscular when lean
    this.belly.scale.set(0.66 + f * 0.76, 0.56 + f * 0.66, 0.92 + f * 0.44);
    this.belly.position.set(0, -0.05 - f * 0.18, 0.02);

    // Rump shrinks from giant plump peach to sprinter hips
    this.rump.scale.set(0.76 + f * 0.62, 0.78 + f * 0.42, 0.85 + f * 0.34);
    this.rump.position.set(0, 0.01 + (1 - f) * 0.04, 0.35);

    // Athletic shoulder widens subtly relative to hips when lean
    this.shoulder.scale.set(0.95 + (1 - f) * 0.14, 0.88 + f * 0.24, 0.95);
    this.shoulder.position.set(0, 0.11 + (1 - f) * 0.06, -0.34);

    // Double-chin / jowl melts away
    this.jowl.scale.set(0.55 + f * 0.75, 0.28 + f * 0.64, 0.6 + f * 0.48);
    this.jowl.visible = f > 0.06;

    // Head proportions tighten subtly
    const headScale = 0.94 + f * 0.14;
    this.headGroup.scale.set(headScale, headScale, headScale);
    this.headGroup.position.set(0, 0.15 + (1 - f) * 0.04, -0.58 - (1 - f) * 0.05);

    // Retro red headband appears as pig sheds weight (< 115 kg) — pure comedic anime energy!
    const band = this.headGroup.getObjectByName('headband');
    if (band) band.visible = f < 0.72;

    // Leg stance matches torso width
    const legSpanX = 0.18 + f * 0.14;
    this.legFL.position.x = -legSpanX;
    this.legFR.position.x = legSpanX;
    this.legBL.position.x = -legSpanX * 1.04;
    this.legBR.position.x = legSpanX * 1.04;

    // Slight skin warmth shift: rosy chubby pink -> vibrant athletic flush
    this.skinMat.color.setRGB(
      1.0,
      0.66 - (1 - f) * 0.08,
      0.76 - (1 - f) * 0.06,
    );

    // Trot cadence speeds up dramatically as pig loses weight!
    const cadence = (1.0 + (1 - f) * 0.95) * Math.max(0.6, state.speed / 19);
    this.trotPhase += dt * (state.mode === 'running' ? 13.5 * cadence : 6.0);

    // Base vertical ride height (belly slightly lower when fat)
    const baseHeight = 0.60 - f * 0.04;

    // Reset default pose
    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.position.set(0, baseHeight, 0);
    this.headGroup.rotation.set(0, 0, 0);

    if (state.mode === 'truck_idle') {
      // Peeking out inside the wooden slatted trailer, bouncing & looking back curiously!
      const bump = Math.abs(Math.sin(state.time * 9.5)) * 0.08 + Math.sin(state.time * 3.1) * 0.04;
      this.bodyPivot.position.y = baseHeight + bump + 0.14;
      this.bodyPivot.rotation.y = Math.PI - 0.42 + Math.sin(state.time * 1.4) * 0.22; // face peeks back toward camera!
      this.bodyPivot.rotation.x = Math.sin(state.time * 5.2) * 0.05 + 0.06;
      this.headGroup.rotation.x = -0.10 + Math.sin(state.time * 4.3) * 0.08;
      this.headGroup.rotation.y = Math.sin(state.time * 2.1) * 0.22;
      this.earL.rotation.x = 0.4 + Math.sin(state.time * 11) * 0.18;
      this.earR.rotation.x = 0.4 - Math.sin(state.time * 11) * 0.18;
      this.tailGroup.rotation.z = Math.sin(state.time * 14) * 0.45;
      this.tailGroup.rotation.y = Math.cos(state.time * 9) * 0.28;
      this.legFL.rotation.x = 0.25;
      this.legFR.rotation.x = -0.15;
      this.legBL.rotation.x = -0.15;
      this.legBR.rotation.x = 0.15;
      return;
    }

    if (state.mode === 'tumble') {
      // Hilarious flailing mid-air tumble out the tailgate!
      const p = state.tumbleProgress;
      this.bodyPivot.rotation.x = p * Math.PI * 3.4;
      this.bodyPivot.rotation.z = Math.sin(p * Math.PI * 3.0) * 0.85;
      this.bodyPivot.rotation.y = Math.sin(p * Math.PI * 2.0) * 0.65;
      const flail = Math.sin(state.time * 38) * 1.1;
      this.legFL.rotation.x = flail;
      this.legFR.rotation.x = -flail;
      this.legBL.rotation.x = -flail * 0.9;
      this.legBR.rotation.x = flail * 0.9;
      this.earL.rotation.z = 0.9 + Math.sin(state.time * 32) * 0.4;
      this.earR.rotation.z = -0.9 - Math.sin(state.time * 32) * 0.4;
      this.tailGroup.rotation.z = state.time * 28;
      return;
    }

    if (state.mode === 'belly_slide') {
      // Belly flop sliding on wet asphalt, legs kicked out, chin up!
      this.bodyPivot.position.y = 0.34;
      this.bodyPivot.rotation.x = -0.18;
      this.bodyPivot.rotation.y = Math.sin(state.time * 10) * 0.12;
      this.bodyPivot.rotation.z = Math.sin(state.time * 16) * 0.08;
      this.headGroup.rotation.x = 0.28;
      this.legFL.rotation.x = -1.1;
      this.legFR.rotation.x = -1.1;
      this.legBL.rotation.x = 1.25;
      this.legBR.rotation.x = 1.25;
      this.tailGroup.rotation.z = Math.sin(state.time * 26) * 0.65;
      return;
    }

    if (state.mode === 'crashed') {
      // Comedic dizzy flop on its side
      this.bodyPivot.position.y = 0.42;
      this.bodyPivot.rotation.z = 1.25;
      this.bodyPivot.rotation.y = 0.35;
      this.legFL.rotation.x = Math.sin(state.time * 16) * 0.45;
      this.legFR.rotation.x = -Math.sin(state.time * 16) * 0.45;
      this.tailGroup.rotation.z = Math.sin(state.time * 8) * 0.25;
      return;
    }

    // Active running mode!
    const sb = state.slideBlend;
    const bounceAmp = (0.075 + f * 0.05) * (1 - sb);
    const bounce = Math.abs(Math.sin(this.trotPhase)) * bounceAmp;
    const waddleRoll = Math.sin(this.trotPhase * 0.5) * (0.055 + f * 0.095) * (1 - sb);
    const bankRoll = Math.max(-0.42, Math.min(0.42, -state.latVel * (0.025 + f * 0.018)));

    // Belly-slide smoothly flattens and drops pig under high-clearance semi-trailers!
    this.bodyPivot.position.y = baseHeight + bounce - sb * 0.30;
    this.bodyPivot.scale.set(1 + sb * 0.16, 1 - sb * 0.44, 1 + sb * 0.18);
    this.bodyPivot.rotation.z = waddleRoll + bankRoll;
    this.bodyPivot.rotation.x = (state.isAirborne ? -0.22 : Math.sin(this.trotPhase) * 0.045) + sb * 0.16;
    this.bodyPivot.rotation.y = Math.max(-0.35, Math.min(0.35, -state.latVel * 0.024));

    // Jiggle squash-and-stretch on belly when chubby!
    const jiggle = Math.sin(this.trotPhase * 1.0 - 0.8) * (0.02 + f * 0.085);
    this.belly.scale.y += jiggle;
    this.belly.scale.x -= jiggle * 0.5;

    // Legs: diagonal trot when heavy, energetic gallop when lean, tucked/splayed when sliding
    if (sb > 0.3) {
      this.legFL.rotation.x = -1.15;
      this.legFR.rotation.x = -1.15;
      this.legBL.rotation.x = 1.25;
      this.legBR.rotation.x = 1.25;
    } else if (state.isAirborne) {
      this.legFL.rotation.x = -0.65;
      this.legFR.rotation.x = -0.55;
      this.legBL.rotation.x = 0.72;
      this.legBR.rotation.x = 0.62;
    } else {
      const stride = 0.58 + (1 - f) * 0.32;
      const a = Math.sin(this.trotPhase) * stride;
      const b = Math.sin(this.trotPhase + Math.PI) * stride;
      this.legFL.rotation.x = a;
      this.legBR.rotation.x = a;
      this.legFR.rotation.x = b;
      this.legBL.rotation.x = b;
    }

    // Expressive ear flap & curly tail wag
    this.earL.rotation.x = 0.38 + Math.sin(this.trotPhase - 0.5) * (0.2 + (1 - f) * 0.25);
    this.earR.rotation.x = 0.38 + Math.sin(this.trotPhase + 0.1) * (0.2 + (1 - f) * 0.25);
    this.tailGroup.rotation.z = Math.sin(this.trotPhase * 1.35) * (0.38 + (1 - f) * 0.3);
    this.tailGroup.rotation.x = 0.1 + sb * 0.4;
    this.headGroup.rotation.x = -sb * 0.28 + Math.sin(this.trotPhase) * 0.04;

    // Gentle FPV snout bob
    if (this.fpvRig.visible) {
      this.fpvRig.position.y = Math.abs(Math.sin(this.trotPhase)) * 0.032 - sb * 0.14;
      this.fpvRig.rotation.z = bankRoll * 0.35;
    }
  }
}
