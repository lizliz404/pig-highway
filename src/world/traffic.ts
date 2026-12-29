/**
 * Procedural Highway Vehicles & Hero Livestock Transport Truck (`src/world/traffic.ts`).
 * Includes:
 * - Hero Livestock Truck (open slatted wooden trailer, hinged dropping tailgate, taillights, bounce!)
 * - Oncoming Sedan (sleek dusk-painted car with bright HDR headlights)
 * - Oncoming Delivery Van (tall cargo van with roof amber beacons)
 * - High-Clearance Slideable Semi-Trailer (towering cab + raised arch trailer with glowing "↓ SLIDE ↓" bar)
 * - Roadwork Cones (jumpable orange reflective cones + blinking amber lamp)
 */
import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import {
  createHazardStripeTexture,
  createLivestockStencilTexture,
  createPlateTexture,
  createSlideBannerTexture,
  createWoodSlatTexture,
} from '../view/textures';

export type ObstacleKind = 'sedan' | 'van' | 'semi' | 'cones' | 'livestock';

export interface VehicleObstacle {
  kind: ObstacleKind;
  mesh: Group;
  lane: number;
  x: number;
  z: number;
  ownSpeed: number;   // positive = drives toward +Z (oncoming into pig!)
  halfW: number;
  halfLen: number;
  topY: number;
  clearanceY: number; // > 0 means pig can belly-slide underneath!
  jumpable: boolean;  // true for cones
  nearMissed: boolean;
  underSlid: boolean;
  headlightZ: number; // relative offset for wet-road specular light pool
  lightColor: [number, number, number];
  lightIntensity: number;
  wheels: Mesh[];
}

const SHARED_MATERIALS = (() => {
  const wheelMat = new MeshStandardMaterial({ color: 0x16181c, roughness: 0.85, metalness: 0.08 });
  const rimMat = new MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.25, metalness: 0.82 });
  const glassMat = new MeshPhysicalMaterial({
    color: 0x14202e,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const chromeMat = new MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.16, metalness: 0.94 });
  const darkMetal = new MeshStandardMaterial({ color: 0x262a30, roughness: 0.55, metalness: 0.58 });
  const headlightMat = new MeshStandardMaterial({
    color: 0xfff6e0,
    emissive: 0xffeec8,
    emissiveIntensity: 2.35,
    roughness: 0.1,
  });
  const warmHeadlightMat = new MeshStandardMaterial({
    color: 0xffe4ad,
    emissive: 0xffc66e,
    emissiveIntensity: 2.15,
    roughness: 0.1,
  });
  const taillightMat = new MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: 0xff281a,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });
  const amberMat = new MeshStandardMaterial({
    color: 0xffaa22,
    emissive: 0xff9500,
    emissiveIntensity: 2.1,
    roughness: 0.15,
  });
  const beamMat = new MeshBasicMaterial({
    color: 0xffe5b8,
    transparent: true,
    opacity: 0.065,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const hazardTex = createHazardStripeTexture();
  const hazardMat = new MeshStandardMaterial({ map: hazardTex, roughness: 0.5 });
  const slideBannerMat = new MeshStandardMaterial({
    map: createSlideBannerTexture(),
    emissiveMap: createSlideBannerTexture(),
    emissive: 0xffbe33,
    emissiveIntensity: 1.55,
    roughness: 0.35,
  });
  const woodMat = new MeshStandardMaterial({ map: createWoodSlatTexture(), roughness: 0.82 });
  const stencilMat = new MeshStandardMaterial({ map: createLivestockStencilTexture(), roughness: 0.72 });
  const plateMat = new MeshStandardMaterial({ map: createPlateTexture('OINK 140'), roughness: 0.45 });
  const coneMat = new MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.42, emissive: 0x661a00, emissiveIntensity: 0.28 });
  const coneStripeMat = new MeshStandardMaterial({ color: 0xf4f5f7, emissive: 0xe6e6e6, emissiveIntensity: 0.42, roughness: 0.3 });

  return {
    wheelMat, rimMat, glassMat, chromeMat, darkMetal,
    headlightMat, warmHeadlightMat, taillightMat, amberMat, beamMat,
    hazardMat, slideBannerMat, woodMat, stencilMat, plateMat,
    coneMat, coneStripeMat,
  };
})();

function addHeadlightBeam(parent: Group, x: number, y: number, z: number, length = 7.5, radius = 1.65): void {
  const cone = new Mesh(new ConeGeometry(radius, length, 14, 1, true), SHARED_MATERIALS.beamMat);
  cone.rotation.x = -Math.PI / 2;
  cone.position.set(x, y - 0.16, z + length * 0.5);
  parent.add(cone);
}

const SEDAN_PAINTS = [0x2a4d6e, 0x7c2832, 0x2f353d, 0xc7ccd2, 0x264b43, 0x6b4b2a];
const VAN_PAINTS = [0xdde2e6, 0x2d435b, 0x5c646b, 0xb8c0c7];

function addWheel(parent: Group, wheels: Mesh[], x: number, y: number, z: number, radius: number, width: number): void {
  const geo = new CylinderGeometry(radius, radius, width, 16);
  geo.rotateZ(Math.PI / 2);
  const w = new Mesh(geo, SHARED_MATERIALS.wheelMat);
  w.position.set(x, y, z);
  w.castShadow = true;

  const hubGeo = new CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new Mesh(hubGeo, SHARED_MATERIALS.rimMat);
  w.add(hub);

  parent.add(w);
  wheels.push(w);
}

/**
 * Hero Livestock Transport Truck (driving away toward -Z, open slatted rear facing +Z camera!).
 * Exposes `tailgatePivot` so the intro drop snaps it open violently!
 */
export class LivestockTruck {
  readonly root = new Group();
  readonly bodyGroup = new Group();
  readonly tailgatePivot = new Group();
  readonly wheels: Mesh[] = [];
  readonly latchSparkAnchor = new Group();

  constructor() {
    this.root.add(this.bodyGroup);

    const chassis = new Mesh(new BoxGeometry(2.45, 0.34, 8.6), SHARED_MATERIALS.darkMetal);
    chassis.position.set(0, 0.72, -1.6);
    chassis.castShadow = true;
    this.bodyGroup.add(chassis);

    // Trailer floor deck (pig stands on top at y = 0.96)
    const floor = new Mesh(new BoxGeometry(2.55, 0.14, 5.4), SHARED_MATERIALS.woodMat);
    floor.position.set(0, 0.92, 0.0);
    floor.receiveShadow = true;
    this.bodyGroup.add(floor);

    // Slatted wooden side walls (so dusk light shines through!)
    for (const side of [-1, 1]) {
      const sx = side * 1.24;
      // Corner steel posts
      for (const pz of [-2.6, -0.85, 0.9, 2.6]) {
        const post = new Mesh(new BoxGeometry(0.11, 2.1, 0.11), SHARED_MATERIALS.darkMetal);
        post.position.set(sx, 2.0, pz);
        this.bodyGroup.add(post);
      }
      // Horizontal wood slats with real gaps!
      for (let i = 0; i < 4; i++) {
        const slat = new Mesh(new BoxGeometry(0.08, 0.28, 5.35), SHARED_MATERIALS.woodMat);
        slat.position.set(sx, 1.25 + i * 0.44, 0);
        slat.castShadow = true;
        this.bodyGroup.add(slat);
      }
      // Side stencil banner
      const banner = new Mesh(new PlaneGeometry(3.8, 0.72), SHARED_MATERIALS.stencilMat);
      banner.position.set(sx + side * 0.05, 1.92, 0);
      banner.rotation.y = side * Math.PI / 2;
      this.bodyGroup.add(banner);

      // Amber side marker lamps
      for (const mz of [-2.0, 0, 2.1]) {
        const lamp = new Mesh(new BoxGeometry(0.06, 0.1, 0.18), SHARED_MATERIALS.amberMat);
        lamp.position.set(sx + side * 0.05, 0.95, mz);
        this.bodyGroup.add(lamp);
      }
    }

    // Front bulkhead & open canvas roof ribs
    const frontWall = new Mesh(new BoxGeometry(2.5, 2.05, 0.12), SHARED_MATERIALS.woodMat);
    frontWall.position.set(0, 1.98, -2.65);
    this.bodyGroup.add(frontWall);

    for (const rz of [-2.5, -1.2, 0.1, 1.4, 2.55]) {
      const rib = new Mesh(new BoxGeometry(2.56, 0.09, 0.1), SHARED_MATERIALS.darkMetal);
      rib.position.set(0, 3.04, rz);
      this.bodyGroup.add(rib);
    }

    // Rear lower frame & hazard bumper
    const rearBumper = new Mesh(new BoxGeometry(2.58, 0.24, 0.18), SHARED_MATERIALS.hazardMat);
    rearBumper.position.set(0, 0.78, 2.68);
    this.bodyGroup.add(rearBumper);

    const plate = new Mesh(new PlaneGeometry(0.56, 0.18), SHARED_MATERIALS.plateMat);
    plate.position.set(0, 0.78, 2.78);
    this.bodyGroup.add(plate);

    // Bright red twin rear taillights + top amber clearance lights (reflected vividly in wet asphalt!)
    for (const side of [-1, 1]) {
      const tail = new Mesh(new BoxGeometry(0.42, 0.18, 0.08), SHARED_MATERIALS.taillightMat);
      tail.position.set(side * 0.98, 0.98, 2.74);
      this.bodyGroup.add(tail);

      const brake = new Mesh(new BoxGeometry(0.16, 0.14, 0.08), SHARED_MATERIALS.amberMat);
      brake.position.set(side * 1.15, 3.02, 2.66);
      this.bodyGroup.add(brake);
    }
    for (const cx of [-0.36, 0, 0.36]) {
      const clr = new Mesh(new BoxGeometry(0.12, 0.08, 0.06), SHARED_MATERIALS.taillightMat);
      clr.position.set(cx, 3.05, 2.66);
      this.bodyGroup.add(clr);
    }

    // Hinged rear wooden tailgate (pivots at bottom edge z=2.66, y=0.94 so it drops outward as a ramp!)
    this.tailgatePivot.position.set(0, 0.94, 2.66);
    this.bodyGroup.add(this.tailgatePivot);

    // Slatted tailgate (low enough that chubby pink pig peeks clearly over the top!)
    for (let i = 0; i < 3; i++) {
      const slat = new Mesh(new BoxGeometry(2.38, 0.24, 0.09), SHARED_MATERIALS.woodMat);
      slat.position.set(0, 0.22 + i * 0.34, 0);
      slat.castShadow = true;
      this.tailgatePivot.add(slat);
    }
    for (const sx of [-1.1, 0, 1.1]) {
      const bar = new Mesh(new BoxGeometry(0.09, 1.08, 0.12), SHARED_MATERIALS.darkMetal);
      bar.position.set(sx, 0.54, 0);
      this.tailgatePivot.add(bar);
    }
    // Hazard tape strip across upper tailgate bar
    const gateTape = new Mesh(new BoxGeometry(2.36, 0.11, 0.13), SHARED_MATERIALS.hazardMat);
    gateTape.position.set(0, 0.90, 0.01);
    this.tailgatePivot.add(gateTape);

    // Anchor point for latch-snap sparks
    this.latchSparkAnchor.position.set(1.18, 1.98, 2.66);
    this.bodyGroup.add(this.latchSparkAnchor);

    // Truck cab at front (-Z)
    const cabPaint = new MeshPhysicalMaterial({
      color: 0x992e2e,
      roughness: 0.32,
      metalness: 0.28,
      clearcoat: 0.72,
    });
    const cabBody = new Mesh(new BoxGeometry(2.36, 1.55, 2.15), cabPaint);
    cabBody.position.set(0, 1.72, -4.05);
    cabBody.castShadow = true;
    this.bodyGroup.add(cabBody);

    const cabHood = new Mesh(new BoxGeometry(2.26, 0.92, 1.25), cabPaint);
    cabHood.position.set(0, 1.38, -5.55);
    cabHood.castShadow = true;
    this.bodyGroup.add(cabHood);

    // Side mirrors
    for (const side of [-1, 1]) {
      const mirror = new Mesh(new BoxGeometry(0.14, 0.42, 0.18), SHARED_MATERIALS.chromeMat);
      mirror.position.set(side * 1.34, 2.02, -4.45);
      this.bodyGroup.add(mirror);
    }

    // Rear & front heavy truck wheels
    for (const side of [-1, 1]) {
      addWheel(this.bodyGroup, this.wheels, side * 1.16, 0.52, 1.72, 0.52, 0.34);
      addWheel(this.bodyGroup, this.wheels, side * 1.16, 0.52, 0.58, 0.52, 0.34);
      addWheel(this.bodyGroup, this.wheels, side * 1.16, 0.52, -4.85, 0.52, 0.34);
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

/** Build an oncoming obstacle facing +Z (headlights shining toward the pig & camera!). */
export function createObstacle(kind: ObstacleKind, laneX: number, z: number, seed: number): VehicleObstacle {
  const g = new Group();
  g.position.set(laneX, 0, z);
  const wheels: Mesh[] = [];

  if (kind === 'sedan') {
    const color = SEDAN_PAINTS[Math.abs(seed) % SEDAN_PAINTS.length];
    const paint = new MeshPhysicalMaterial({
      color,
      roughness: 0.24,
      metalness: 0.42,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const lower = new Mesh(new BoxGeometry(1.92, 0.62, 4.35), paint);
    lower.position.y = 0.62;
    lower.castShadow = true;
    g.add(lower);

    const cabin = new Mesh(new BoxGeometry(1.66, 0.58, 2.18), paint);
    cabin.position.set(0, 1.18, -0.15);
    cabin.castShadow = true;
    g.add(cabin);

    const windshield = new Mesh(new PlaneGeometry(1.52, 0.54), SHARED_MATERIALS.glassMat);
    windshield.position.set(0, 1.16, 0.96);
    windshield.rotation.x = -0.35;
    g.add(windshield);

    const grille = new Mesh(new BoxGeometry(1.06, 0.22, 0.08), SHARED_MATERIALS.darkMetal);
    grille.position.set(0, 0.52, 2.18);
    g.add(grille);

    const plate = new Mesh(new PlaneGeometry(0.42, 0.14), SHARED_MATERIALS.plateMat);
    plate.position.set(0, 0.40, 2.20);
    g.add(plate);

    for (const side of [-1, 1]) {
      const hl = new Mesh(new BoxGeometry(0.38, 0.15, 0.08), SHARED_MATERIALS.headlightMat);
      hl.position.set(side * 0.68, 0.66, 2.18);
      g.add(hl);
      addHeadlightBeam(g, side * 0.68, 0.62, 2.22, 6.2, 1.2);
      const tl = new Mesh(new BoxGeometry(0.34, 0.12, 0.06), SHARED_MATERIALS.taillightMat);
      tl.position.set(side * 0.66, 0.68, -2.18);
      g.add(tl);
      addWheel(g, wheels, side * 0.94, 0.34, 1.32, 0.34, 0.24);
      addWheel(g, wheels, side * 0.94, 0.34, -1.32, 0.34, 0.24);
    }

    return {
      kind, mesh: g, lane: 0, x: laneX, z,
      ownSpeed: 18 + (seed % 5) * 1.4,
      halfW: 1.0, halfLen: 2.25, topY: 1.5, clearanceY: 0, jumpable: false,
      nearMissed: false, underSlid: false,
      headlightZ: 2.2, lightColor: [1.0, 0.94, 0.80], lightIntensity: 18, wheels,
    };
  }

  if (kind === 'van') {
    const color = VAN_PAINTS[Math.abs(seed) % VAN_PAINTS.length];
    const paint = new MeshPhysicalMaterial({
      color,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.6,
    });
    const cargo = new Mesh(new BoxGeometry(2.18, 2.05, 4.95), paint);
    cargo.position.set(0, 1.44, -0.35);
    cargo.castShadow = true;
    g.add(cargo);

    const hood = new Mesh(new BoxGeometry(2.08, 0.92, 1.05), paint);
    hood.position.set(0, 0.88, 2.45);
    g.add(hood);

    const windshield = new Mesh(new BoxGeometry(1.94, 0.72, 0.08), SHARED_MATERIALS.glassMat);
    windshield.position.set(0, 1.66, 2.13);
    g.add(windshield);

    for (const side of [-1, 1]) {
      const hl = new Mesh(new BoxGeometry(0.42, 0.18, 0.08), SHARED_MATERIALS.warmHeadlightMat);
      hl.position.set(side * 0.74, 0.78, 2.98);
      g.add(hl);
      const roofLight = new Mesh(new BoxGeometry(0.14, 0.09, 0.09), SHARED_MATERIALS.amberMat);
      roofLight.position.set(side * 0.82, 2.52, 2.08);
      g.add(roofLight);
      addWheel(g, wheels, side * 1.04, 0.40, 1.88, 0.40, 0.28);
      addWheel(g, wheels, side * 1.04, 0.40, -1.78, 0.40, 0.28);
    }

    return {
      kind, mesh: g, lane: 0, x: laneX, z,
      ownSpeed: 15.5 + (seed % 4) * 1.1,
      halfW: 1.12, halfLen: 2.95, topY: 2.5, clearanceY: 0, jumpable: false,
      nearMissed: false, underSlid: false,
      headlightZ: 3.0, lightColor: [1.0, 0.84, 0.56], lightIntensity: 22, wheels,
    };
  }

  if (kind === 'semi') {
    // High-clearance slideable arch semi-trailer!
    // Designed so players unmistakably see the glowing open gap underneath to BELLY-SLIDE through!
    const trailerColor = seed % 2 === 0 ? 0x2c4e63 : 0x3b414a;
    const bodyMat = new MeshPhysicalMaterial({
      color: trailerColor,
      roughness: 0.36,
      metalness: 0.35,
      clearcoat: 0.55,
    });

    // Raised upper container deck (bottom sits at y = 1.18m — plenty of clearance for belly-slide!)
    const upperBox = new Mesh(new BoxGeometry(2.58, 2.38, 6.2), bodyMat);
    upperBox.position.set(0, 2.38, 0);
    upperBox.castShadow = true;
    g.add(upperBox);

    // Front architectural trailer detail: aluminum ribs, recessed windshield visor & chrome bumper trim
    for (const rx of [-0.96, -0.48, 0, 0.48, 0.96]) {
      const rib = new Mesh(new BoxGeometry(0.07, 1.55, 0.06), SHARED_MATERIALS.chromeMat);
      rib.position.set(rx, 2.58, 3.11);
      g.add(rib);
    }
    const headerBar = new Mesh(new BoxGeometry(2.44, 0.22, 0.08), SHARED_MATERIALS.darkMetal);
    headerBar.position.set(0, 3.42, 3.11);
    g.add(headerBar);
    const visor = new Mesh(new BoxGeometry(2.26, 0.42, 0.08), SHARED_MATERIALS.glassMat);
    visor.position.set(0, 2.02, 3.12);
    g.add(visor);
    for (const mx of [-0.45, 0, 0.45]) {
      const mLamp = new Mesh(new BoxGeometry(0.14, 0.09, 0.07), SHARED_MATERIALS.amberMat);
      mLamp.position.set(mx, 3.44, 3.15);
      g.add(mLamp);
    }

    // Steel side stilts supporting raised trailer (positioned outside pig's central slide corridor!)
    for (const side of [-1, 1]) {
      const sideBeam = new Mesh(new BoxGeometry(0.18, 0.32, 6.2), SHARED_MATERIALS.darkMetal);
      sideBeam.position.set(side * 1.18, 1.06, 0);
      g.add(sideBeam);

      // Glowing amber LED strip framing the slideable tunnel!
      const led = new Mesh(new BoxGeometry(0.08, 0.1, 6.1), SHARED_MATERIALS.amberMat);
      led.position.set(side * 1.16, 1.16, 0);
      g.add(led);

      // Outer twin wheels flanking the slide gap (clear width between inner tire faces ≈ 1.8m!)
      addWheel(g, wheels, side * 1.18, 0.50, 2.15, 0.50, 0.28);
      addWheel(g, wheels, side * 1.18, 0.50, -2.15, 0.50, 0.28);

      // Twin towering headlights on outer upper bumper corners
      const hl = new Mesh(new BoxGeometry(0.36, 0.18, 0.1), SHARED_MATERIALS.warmHeadlightMat);
      hl.position.set(side * 0.96, 1.48, 3.12);
      g.add(hl);
      addHeadlightBeam(g, side * 0.96, 1.42, 3.16, 8.8, 1.65);

      // Tall chrome exhaust stacks
      const stack = new Mesh(new CylinderGeometry(0.075, 0.075, 1.9, 10), SHARED_MATERIALS.chromeMat);
      stack.position.set(side * 1.32, 2.95, 2.85);
      g.add(stack);

      // Amber cab roof beacons
      const beacon = new Mesh(new BoxGeometry(0.18, 0.12, 0.14), SHARED_MATERIALS.amberMat);
      beacon.position.set(side * 0.88, 3.62, 3.04);
      g.add(beacon);
    }

    // Center glowing "↓ SLIDE ↓" clearance banner on front face!
    const banner = new Mesh(new PlaneGeometry(2.1, 0.42), SHARED_MATERIALS.slideBannerMat);
    banner.position.set(0, 1.42, 3.12);
    g.add(banner);

    const hazardBar = new Mesh(new BoxGeometry(2.56, 0.14, 0.12), SHARED_MATERIALS.hazardMat);
    hazardBar.position.set(0, 1.20, 3.12);
    g.add(hazardBar);

    return {
      kind, mesh: g, lane: 0, x: laneX, z,
      ownSpeed: 13.5 + (seed % 3) * 1.2,
      halfW: 1.28, halfLen: 3.12, topY: 3.6, clearanceY: 1.18, jumpable: false,
      nearMissed: false, underSlid: false,
      headlightZ: 3.12, lightColor: [1.0, 0.78, 0.42], lightIntensity: 32, wheels,
    };
  }

  if (kind === 'livestock') {
    // Easter egg oncoming livestock truck (wooden slats, flashing amber roof lights)
    const truck = new LivestockTruck();
    truck.root.rotation.y = Math.PI; // facing +Z
    g.add(truck.root);
    return {
      kind, mesh: g, lane: 0, x: laneX, z,
      ownSpeed: 14.5,
      halfW: 1.26, halfLen: 4.5, topY: 3.1, clearanceY: 0, jumpable: false,
      nearMissed: false, underSlid: false,
      headlightZ: 5.5, lightColor: [1.0, 0.88, 0.65], lightIntensity: 26, wheels: truck.wheels,
    };
  }

  // 'cones' — jumpable row of reflective orange highway cones + low wooden sawhorse
  const bar = new Mesh(new BoxGeometry(2.2, 0.24, 0.14), SHARED_MATERIALS.hazardMat);
  bar.position.set(0, 0.56, 0);
  g.add(bar);

  for (const cx of [-0.82, 0, 0.82]) {
    const base = new Mesh(new BoxGeometry(0.38, 0.06, 0.38), SHARED_MATERIALS.darkMetal);
    base.position.set(cx, 0.03, 0.18);
    g.add(base);
    const cone = new Mesh(new ConeGeometry(0.16, 0.68, 12), SHARED_MATERIALS.coneMat);
    cone.position.set(cx, 0.38, 0.18);
    cone.castShadow = true;
    const stripe = new Mesh(new CylinderGeometry(0.088, 0.115, 0.14, 12), SHARED_MATERIALS.coneStripeMat);
    stripe.position.set(cx, 0.44, 0.18);
    g.add(cone, stripe);
  }

  // Blinking amber roadwork beacon lamp on top
  const beacon = new Mesh(new CylinderGeometry(0.09, 0.09, 0.14, 10), SHARED_MATERIALS.amberMat);
  beacon.position.set(0, 0.78, 0);
  g.add(beacon);

  return {
    kind: 'cones', mesh: g, lane: 0, x: laneX, z,
    ownSpeed: 0, // stationary on road!
    halfW: 1.12, halfLen: 0.42, topY: 0.72, clearanceY: 0, jumpable: true,
    nearMissed: false, underSlid: false,
    headlightZ: 0, lightColor: [1.0, 0.62, 0.15], lightIntensity: 9, wheels,
  };
}
