/**
 * Highway Roadside Architecture (`src/world/roadside.ts`).
 * Guardrails, warm sodium cobra-head streetlights, steel overhead gantry bridges,
 * comedic backlit billboards, and distant twilight tree/hill embankments.
 */
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  type Scene,
} from 'three';
import {
  BILLBOARD_MESSAGES,
  BILLBOARD_SPACING,
  GANTRY_SPACING,
  GUARDRAIL_X,
  STREETLIGHT_COUNT,
  STREETLIGHT_SPACING,
} from '../config';
import { createBillboardTexture } from '../view/textures';

export interface StreetlightPos {
  x: number;
  y: number;
  z: number;
}

export class HighwayRoadside {
  private readonly postsGroup = new Group();
  private readonly lampGroups: Group[] = [];
  private readonly gantryGroups: Group[] = [];
  private readonly billboardGroups: Group[] = [];
  private readonly treeGroups: Group[] = [];

  private readonly totalLampSpan = STREETLIGHT_COUNT * STREETLIGHT_SPACING;

  constructor(scene: Scene) {
    const steelMat = new MeshStandardMaterial({ color: 0x5c646d, roughness: 0.46, metalness: 0.72 });
    const darkSteelMat = new MeshStandardMaterial({ color: 0x262d36, roughness: 0.55, metalness: 0.65 });
    const concreteMat = new MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.88, metalness: 0.05 });
    const earthMat = new MeshStandardMaterial({ color: 0x161b1d, roughness: 0.96, metalness: 0.02 });
    const treeMat = new MeshStandardMaterial({ color: 0x12191c, roughness: 0.95 });
    const sodiumBulbMat = new MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffa638,
      emissiveIntensity: 3.4,
      roughness: 0.12,
    });
    const redMarkerMat = new MeshStandardMaterial({
      color: 0xff4433,
      emissive: 0xff3322,
      emissiveIntensity: 2.2,
    });

    // Continuous outer embankments & twilight ground verges
    for (const side of [-1, 1]) {
      const verge = new Mesh(new BoxGeometry(120, 0.4, 480), earthMat);
      verge.position.set(side * (GUARDRAIL_X + 60.5), -0.22, -100);
      scene.add(verge);

      // Raised concrete Jersey barrier base + metallic W-beam guardrail
      const barrier = new Mesh(new BoxGeometry(0.55, 0.68, 460), concreteMat);
      barrier.position.set(side * (GUARDRAIL_X + 0.15), 0.34, -100);
      scene.add(barrier);

      const rail = new Mesh(new BoxGeometry(0.18, 0.30, 460), steelMat);
      rail.position.set(side * (GUARDRAIL_X - 0.16), 0.78, -100);
      scene.add(rail);
    }

    // Scrolling guardrail reflector posts
    const postGeo = new BoxGeometry(0.12, 0.92, 0.12);
    const reflectorGeo = new BoxGeometry(0.08, 0.14, 0.06);
    for (let i = 0; i < 36; i++) {
      const pz = 24 - i * 8;
      for (const side of [-1, 1]) {
        const post = new Mesh(postGeo, darkSteelMat);
        post.position.set(side * (GUARDRAIL_X - 0.25), 0.46, pz);
        const refl = new Mesh(reflectorGeo, side === 1 ? sodiumBulbMat : redMarkerMat);
        refl.position.set(-side * 0.06, 0.32, 0.04);
        post.add(refl);
        this.postsGroup.add(post);
      }
    }
    scene.add(this.postsGroup);

    // Tall warm sodium cobra-head streetlights lining both sides!
    const poleGeo = new CylinderGeometry(0.09, 0.14, 8.6, 8);
    const armGeo = new BoxGeometry(2.6, 0.11, 0.12);
    const headGeo = new BoxGeometry(0.75, 0.14, 0.34);
    const bulbGeo = new BoxGeometry(0.58, 0.06, 0.24);

    for (let i = 0; i < STREETLIGHT_COUNT; i++) {
      const pair = new Group();
      pair.position.z = 26 - i * STREETLIGHT_SPACING;
      for (const side of [-1, 1]) {
        const pole = new Mesh(poleGeo, darkSteelMat);
        pole.position.set(side * (GUARDRAIL_X + 0.5), 4.3, 0);
        const arm = new Mesh(armGeo, steelMat);
        arm.position.set(side * (GUARDRAIL_X - 0.7), 8.55, 0);
        const head = new Mesh(headGeo, darkSteelMat);
        head.position.set(side * (GUARDRAIL_X - 1.85), 8.48, 0);
        const bulb = new Mesh(bulbGeo, sodiumBulbMat);
        bulb.position.set(side * (GUARDRAIL_X - 1.85), 8.39, 0);
        pair.add(pole, arm, head, bulb);
      }
      this.lampGroups.push(pair);
      scene.add(pair);
    }

    // Steel overhead motorway truss gantry bridges (give dramatic reflections & speed parallax!)
    for (let i = 0; i < 3; i++) {
      const g = new Group();
      g.position.z = -58 - i * GANTRY_SPACING;
      for (const side of [-1, 1]) {
        const pillar = new Mesh(new BoxGeometry(0.65, 8.4, 0.65), darkSteelMat);
        pillar.position.set(side * (GUARDRAIL_X + 0.8), 4.2, 0);
        g.add(pillar);
      }
      const trussBottom = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 2.4, 0.28, 0.45), steelMat);
      trussBottom.position.set(0, 7.6, 0);
      const trussTop = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 2.4, 0.28, 0.45), steelMat);
      trussTop.position.set(0, 8.6, 0);
      g.add(trussBottom, trussTop);

      // Overhead green directional panel on right lanes
      const panel = new Mesh(new BoxGeometry(6.8, 1.85, 0.16), new MeshStandardMaterial({ color: 0x055e3c, roughness: 0.45 }));
      panel.position.set(2.4, 8.15, 0.3);
      const border = new Mesh(new BoxGeometry(7.05, 2.05, 0.12), new MeshStandardMaterial({ color: 0xdfe6dc, roughness: 0.4 }));
      border.position.set(2.4, 8.15, 0.25);
      g.add(border, panel);

      // Overhead amber lane-open markers
      for (const lx of [-4.8, -1.6, 1.6, 4.8]) {
        const m = new Mesh(new BoxGeometry(0.32, 0.12, 0.08), sodiumBulbMat);
        m.position.set(lx, 7.42, 0.22);
        g.add(m);
      }

      this.gantryGroups.push(g);
      scene.add(g);
    }

    // Comedic backlit roadside billboards!
    BILLBOARD_MESSAGES.forEach((msg, idx) => {
      const side = idx % 2 === 0 ? 1 : -1;
      const g = new Group();
      g.position.set(side * (GUARDRAIL_X + 5.8), 0, -28 - idx * BILLBOARD_SPACING);

      const postL = new Mesh(new CylinderGeometry(0.18, 0.22, 6.2, 8), darkSteelMat);
      postL.position.set(-2.2, 3.1, 0);
      const postR = new Mesh(new CylinderGeometry(0.18, 0.22, 6.2, 8), darkSteelMat);
      postR.position.set(2.2, 3.1, 0);

      const tex = createBillboardTexture(msg.line1, msg.line2, msg.accent, msg.bg);
      const faceMat = new MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: 0.88,
        roughness: 0.35,
      });
      const backing = new Mesh(new BoxGeometry(7.6, 3.2, 0.3), darkSteelMat);
      backing.position.set(0, 6.4, 0);
      const face = new Mesh(new PlaneGeometry(7.35, 3.0), faceMat);
      face.position.set(0, 6.4, 0.18);

      g.rotation.y = side === 1 ? -0.22 : 0.22;
      g.add(postL, postR, backing, face);
      this.billboardGroups.push(g);
      scene.add(g);
    });

    // Multi-tiered dark twilight evergreen pines + distant rolling hills flanking the highway
    const tier1Geo = new ConeGeometry(3.2, 5.2, 8);
    const tier2Geo = new ConeGeometry(2.4, 4.6, 8);
    const tier3Geo = new ConeGeometry(1.5, 3.8, 7);
    const trunkGeo = new CylinderGeometry(0.28, 0.38, 2.4, 6);
    const hillGeo = new CylinderGeometry(16, 28, 9, 10);
    const hillMat = new MeshStandardMaterial({ color: 0x0f141e, roughness: 0.98 });

    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hill = new Mesh(hillGeo, hillMat);
      hill.scale.set(1.6, 1.0 + (i % 3) * 0.45, 2.4);
      hill.position.set(side * (GUARDRAIL_X + 46 + (i % 3) * 14), 2.5, -18 - i * 44);
      scene.add(hill);
    }

    for (let i = 0; i < 24; i++) {
      const g = new Group();
      const side = i % 2 === 0 ? -1 : 1;
      const scale = 0.78 + ((i * 37) % 100) / 145;
      g.position.set(side * (GUARDRAIL_X + 10.5 + ((i * 19) % 16)), 0, 20 - i * 14);
      const trunk = new Mesh(trunkGeo, treeMat);
      trunk.position.y = 1.2 * scale;
      const c1 = new Mesh(tier1Geo, treeMat);
      c1.position.y = 4.0 * scale;
      c1.scale.setScalar(scale);
      const c2 = new Mesh(tier2Geo, treeMat);
      c2.position.y = 6.4 * scale;
      c2.scale.setScalar(scale);
      const c3 = new Mesh(tier3Geo, treeMat);
      c3.position.y = 8.4 * scale;
      c3.scale.setScalar(scale);
      g.add(trunk, c1, c2, c3);
      this.treeGroups.push(g);
      scene.add(g);
    }
  }

  update(dt: number, speed: number): void {
    const dz = speed * dt;

    // Bidirectional wrap for seamless 180° truck-chase -> oncoming-traffic transition!
    this.postsGroup.position.z += dz;
    while (this.postsGroup.position.z >= 8) this.postsGroup.position.z -= 8;
    while (this.postsGroup.position.z < -8) this.postsGroup.position.z += 8;

    for (const lamp of this.lampGroups) {
      lamp.position.z += dz;
      if (lamp.position.z > 34) lamp.position.z -= this.totalLampSpan;
      else if (lamp.position.z < 34 - this.totalLampSpan) lamp.position.z += this.totalLampSpan;
    }

    const gSpan = GANTRY_SPACING * this.gantryGroups.length;
    for (const g of this.gantryGroups) {
      g.position.z += dz;
      if (g.position.z > 30) g.position.z -= gSpan;
      else if (g.position.z < 30 - gSpan) g.position.z += gSpan;
    }

    const bSpan = BILLBOARD_SPACING * this.billboardGroups.length;
    for (const b of this.billboardGroups) {
      b.position.z += dz;
      if (b.position.z > 30) b.position.z -= bSpan;
      else if (b.position.z < 30 - bSpan) b.position.z += bSpan;
    }

    const tSpan = 24 * 14;
    for (const t of this.treeGroups) {
      t.position.z += dz;
      if (t.position.z > 30) t.position.z -= tSpan;
      else if (t.position.z < 30 - tSpan) t.position.z += tSpan;
    }
  }

  /** Return nearest streetlights in front of camera for wet-road anisotropic sodium pools. */
  getNearestStreetlights(maxCount: number): StreetlightPos[] {
    const result: StreetlightPos[] = [];
    const sorted = [...this.lampGroups].sort(
      (a, b) => Math.abs(a.position.z + 18) - Math.abs(b.position.z + 18),
    );
    for (let i = 0; i < Math.min(maxCount, sorted.length); i++) {
      const z = sorted[i].position.z;
      if (z < 12 && z > -110) {
        result.push({ x: -(GUARDRAIL_X - 1.85), y: 8.3, z });
        if (result.length >= maxCount) break;
        result.push({ x: GUARDRAIL_X - 1.85, y: 8.3, z });
        if (result.length >= maxCount) break;
      }
    }
    return result;
  }
}
