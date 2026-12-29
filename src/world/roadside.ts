/**
 * Gritty Highway Roadside Architecture (`src/world/roadside.ts`).
 * V2 Overhaul:
 * - ZERO ConeGeometry triangle pine trees!
 * - Weathered concrete Jersey barriers (sculpted chamfered ExtrudeGeometry profile)
 * - Wet metallic W-beam guardrails + glowing reflector posts
 * - Overhead concrete motorway overpass bridges with warm sodium under-bridge lights
 * - Textured steel truss gantries (no blank green rectangles!)
 * - Soft layered distant horizon ridges & organic treeline silhouettes (both +Z Title & -Z Play!)
 * - Comedic backlit roadside billboards
 */
import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  type Scene,
} from 'three';
import { addInkOutline, createToonMaterial } from './toonShader';
import type { WeatherPreset } from './weather';
import {
  BILLBOARD_MESSAGES,
  BILLBOARD_SPACING,
  GANTRY_SPACING,
  GUARDRAIL_X,
  STREETLIGHT_COUNT,
  STREETLIGHT_SPACING,
} from '../config';
import {
  createBillboardTexture,
  createConcreteTexture,
  createHighwaySignTexture,
} from '../view/textures';

export interface StreetlightPos {
  x: number;
  y: number;
  z: number;
}

export class HighwayRoadside {
  private readonly postsGroup = new Group();
  private readonly lampGroups: Group[] = [];
  private readonly gantryGroups: Group[] = [];
  private readonly bridgeGroups: Group[] = [];
  private readonly billboardGroups: Group[] = [];
  private readonly sortedLampScratch: Group[] = [];
  private readonly lampResults: StreetlightPos[] = [];
  private readonly vergeMat: ShaderMaterial;
  private readonly hillNearMat: ShaderMaterial;
  private readonly hillFarMat: ShaderMaterial;

  private readonly totalLampSpan = STREETLIGHT_COUNT * STREETLIGHT_SPACING;

  constructor(scene: Scene) {
    const concreteTex = createConcreteTexture();
    const concreteMat = createToonMaterial({ map: concreteTex, color: 0x9aa4c2, rimBoost: 0.75 });
    const bridgeConcreteMat = createToonMaterial({ map: concreteTex, color: 0x7682a6, rimBoost: 0.7 });
    const steelMat = createToonMaterial({ color: 0x627399, rimBoost: 0.9, specIntensity: 0.3 });
    const darkSteelMat = createToonMaterial({ color: 0x262d47, rimBoost: 0.6 });
    this.vergeMat = createToonMaterial({ color: 0x32184a, rimBoost: 0.15, halftoneBoost: 0.65 });
    this.hillNearMat = createToonMaterial({ color: 0x281345, rimBoost: 0.3, halftoneBoost: 0.8 });
    this.hillFarMat = createToonMaterial({ color: 0x461c63, rimBoost: 0.2, halftoneBoost: 0.6 });
    const earthMat = this.vergeMat;
    const sodiumBulbMat = createToonMaterial({
      color: 0xffe46b,
      emissive: 0xffb830,
      emissiveIntensity: 1.4,
      unlit: true,
    });
    const redMarkerMat = createToonMaterial({
      color: 0xff3b52,
      emissive: 0xff2644,
      emissiveIntensity: 1.25,
      unlit: true,
    });

    // Sculpted Jersey barrier profile (extruded cleanly along Z!)
    const jerseyShape = new Shape();
    jerseyShape.moveTo(-0.36, 0);
    jerseyShape.lineTo(0.36, 0);
    jerseyShape.lineTo(0.32, 0.24);
    jerseyShape.lineTo(0.16, 0.54);
    jerseyShape.lineTo(0.11, 0.96);
    jerseyShape.lineTo(-0.11, 0.96);
    jerseyShape.lineTo(-0.16, 0.54);
    jerseyShape.lineTo(-0.32, 0.24);
    jerseyShape.closePath();

    const jerseyGeo = new ExtrudeGeometry(jerseyShape, { depth: 460, bevelEnabled: false });
    jerseyGeo.translate(0, 0, -230);

    for (const side of [-1, 1]) {
      const verge = new Mesh(new BoxGeometry(160, 0.4, 520), earthMat);
      verge.position.set(side * (GUARDRAIL_X + 80.5), -0.22, 0);
      scene.add(verge);

      const barrier = new Mesh(jerseyGeo, concreteMat);
      barrier.position.set(side * (GUARDRAIL_X + 0.18), 0, 0);
      barrier.receiveShadow = true;
      addInkOutline(barrier, 0.036, 0.10, 125);
      scene.add(barrier);

      // Metallic W-beam guardrail bolted slightly inner edge
      const rail = new Mesh(new BoxGeometry(0.14, 0.26, 460), steelMat);
      rail.position.set(side * (GUARDRAIL_X - 0.18), 0.72, 0);
      scene.add(rail);
    }

    // Scrolling guardrail posts & alternating amber/red reflectors
    const postGeo = new BoxGeometry(0.11, 0.92, 0.11);
    const reflectorGeo = new BoxGeometry(0.07, 0.13, 0.05);
    for (let i = 0; i < 42; i++) {
      const pz = 140 - i * 8;
      for (const side of [-1, 1]) {
        const post = new Mesh(postGeo, darkSteelMat);
        post.position.set(side * (GUARDRAIL_X - 0.25), 0.46, pz);
        const refl = new Mesh(reflectorGeo, side === 1 ? sodiumBulbMat : redMarkerMat);
        refl.position.set(-side * 0.06, 0.30, 0.03);
        post.add(refl);
        this.postsGroup.add(post);
      }
    }
    scene.add(this.postsGroup);

    // Tall warm sodium cobra-head streetlights lining both sides
    const poleGeo = new CylinderGeometry(0.085, 0.135, 8.8, 8);
    const armGeo = new BoxGeometry(2.7, 0.10, 0.11);
    const headGeo = new BoxGeometry(0.76, 0.13, 0.34);
    const bulbGeo = new BoxGeometry(0.58, 0.06, 0.24);

    for (let i = 0; i < STREETLIGHT_COUNT; i++) {
      const pair = new Group();
      pair.position.z = 54 - i * STREETLIGHT_SPACING;
      for (const side of [-1, 1]) {
        const pole = new Mesh(poleGeo, darkSteelMat);
        pole.position.set(side * (GUARDRAIL_X + 0.55), 4.4, 0);
        const arm = new Mesh(armGeo, steelMat);
        arm.position.set(side * (GUARDRAIL_X - 0.72), 8.75, 0);
        const head = new Mesh(headGeo, darkSteelMat);
        head.position.set(side * (GUARDRAIL_X - 1.9), 8.68, 0);
        const bulb = new Mesh(bulbGeo, sodiumBulbMat);
        bulb.position.set(side * (GUARDRAIL_X - 1.9), 8.59, 0);
        pair.add(pole, arm, head, bulb);
      }
      this.lampGroups.push(pair);
      this.sortedLampScratch.push(pair);
      scene.add(pair);
    }

    // Textured overhead motorway truss gantries (ZERO blank green rectangles!)
    const gantrySignTex = createHighwaySignTexture('I-95 NORTH', 'WATCH FOR LIVESTOCK ↑', 'EXIT 52');
    const gantrySignMat = createToonMaterial({
      map: gantrySignTex,
      emissiveMap: gantrySignTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.22,
      unlit: true,
    });

    for (let i = 0; i < 3; i++) {
      const g = new Group();
      g.position.z = -58 - i * GANTRY_SPACING;
      for (const side of [-1, 1]) {
        const pillar = new Mesh(new BoxGeometry(0.62, 8.6, 0.62), darkSteelMat);
        pillar.position.set(side * (GUARDRAIL_X + 0.8), 4.3, 0);
        g.add(pillar);
      }
      const trussBottom = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 2.4, 0.28, 0.45), steelMat);
      trussBottom.position.set(0, 7.6, 0);
      const trussTop = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 2.4, 0.28, 0.45), steelMat);
      trussTop.position.set(0, 8.6, 0);
      g.add(trussBottom, trussTop);

      const backing = new Mesh(new BoxGeometry(7.2, 2.35, 0.18), darkSteelMat);
      backing.position.set(0, 8.15, 0.24);
      const face = new Mesh(new PlaneGeometry(7.0, 2.2), gantrySignMat);
      face.position.set(0, 8.15, 0.35);
      g.add(backing, face);

      for (const lx of [-4.8, -1.6, 1.6, 4.8]) {
        const m = new Mesh(new BoxGeometry(0.32, 0.12, 0.08), sodiumBulbMat);
        m.position.set(lx, 7.42, 0.22);
        g.add(m);
      }
      this.gantryGroups.push(g);
      scene.add(g);
    }

    // Gritty Concrete Motorway Overpass Bridges spanning high overhead!
    for (let i = 0; i < 2; i++) {
      const b = new Group();
      b.position.z = -96 - i * 144;
      const deck = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 34, 1.8, 9.5), bridgeConcreteMat);
      deck.position.set(0, 9.8, 0);
      const lipL = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 34, 0.85, 0.42), concreteMat);
      lipL.position.set(0, 11.0, 4.65);
      const lipR = lipL.clone();
      lipR.position.z = -4.65;
      b.add(deck, lipL, lipR);
      for (const side of [-1, 1]) {
        const abutment = new Mesh(new BoxGeometry(3.2, 10.2, 10.2), bridgeConcreteMat);
        abutment.position.set(side * (GUARDRAIL_X + 2.8), 4.9, 0);
        b.add(abutment);
      }
      // Warm sodium under-bridge strip lighting reflected vividly in puddles!
      for (const ux of [-4.8, 0, 4.8]) {
        const strip = new Mesh(new BoxGeometry(1.4, 0.12, 0.4), sodiumBulbMat);
        strip.position.set(ux, 8.86, 0);
        b.add(strip);
      }
      this.bridgeGroups.push(b);
      scene.add(b);
    }

    // Comedic backlit roadside billboards
    BILLBOARD_MESSAGES.forEach((msg, idx) => {
      const side = idx % 2 === 0 ? 1 : -1;
      const g = new Group();
      g.position.set(side * (GUARDRAIL_X + 6.0), 0, -28 - idx * BILLBOARD_SPACING);

      const postL = new Mesh(new CylinderGeometry(0.18, 0.22, 6.2, 8), darkSteelMat);
      postL.position.set(-2.2, 3.1, 0);
      const postR = new Mesh(new CylinderGeometry(0.18, 0.22, 6.2, 8), darkSteelMat);
      postR.position.set(2.2, 3.1, 0);

      const tex = createBillboardTexture(msg.line1, msg.line2, msg.accent, msg.bg);
      const faceMat = createToonMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: 0.25,
        unlit: true,
      });
      const backing = new Mesh(new BoxGeometry(7.6, 3.2, 0.3), darkSteelMat);
      backing.position.set(0, 6.4, 0);
      addInkOutline(backing, 0.055, 0.14, 150);
      const face = new Mesh(new PlaneGeometry(7.35, 3.0), faceMat);
      face.position.set(0, 6.4, 0.18);

      g.rotation.y = side === 1 ? -0.22 : 0.22;
      g.add(postL, postR, backing, face);
      this.billboardGroups.push(g);
      scene.add(g);
    });

    // Organic layered distant horizon treeline & rolling ridge silhouettes (both +Z Title & -Z Play!)
    // ZERO ConeGeometry triangles!
    const buildRidgeRibbon = (zCenter: number, xOffset: number, depthLen: number, maxH: number, seed: number, mat: ShaderMaterial): Mesh => {
      const shape = new Shape();
      shape.moveTo(0, -1);
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * depthLen;
        const canopy =
          Math.sin(u * Math.PI * 6.0 + seed) * 0.32 +
          Math.sin(u * Math.PI * 15.0 + seed * 1.7) * 0.18 +
          Math.sin(u * Math.PI * 33.0 + seed * 2.9) * 0.10 +
          Math.cos(u * Math.PI * 4.0 + seed * 0.5) * 0.25;
        const h = Math.max(1.8, maxH * (0.58 + canopy * 0.45));
        shape.lineTo(x, h);
      }
      shape.lineTo(depthLen, -1);
      shape.closePath();

      const geo = new ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
      geo.rotateY(Math.PI / 2); // stretch along Z axis!
      const mesh = new Mesh(geo, mat);
      mesh.position.set(xOffset, 0, zCenter + depthLen * 0.5);
      return mesh;
    };

    for (const side of [-1, 1]) {
      scene.add(buildRidgeRibbon(0, side * (GUARDRAIL_X + 18), 460, 12.5, side === 1 ? 1.3 : 4.2, this.hillNearMat));
      scene.add(buildRidgeRibbon(0, side * (GUARDRAIL_X + 46), 480, 26.0, side === 1 ? 2.7 : 5.9, this.hillFarMat));
    }

    // Subtle distant twilight valley/town pinprick lights
    const townLightWarm = createToonMaterial({ color: 0xffe46b, emissive: 0xffb830, emissiveIntensity: 1.4, unlit: true });
    const townLightCool = createToonMaterial({ color: 0x9cf0ff, emissive: 0x52c4ff, emissiveIntensity: 1.25, unlit: true });
    const pinGeo = new BoxGeometry(0.45, 0.32, 0.45);
    for (let i = 0; i < 64; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lx = side * (GUARDRAIL_X + 24 + ((i * 19) % 34));
      const ly = 2.0 + ((i * 13) % 14) * 0.65;
      const lz = 180 - ((i * 29) % 360);
      const pin = new Mesh(pinGeo, i % 4 === 0 ? townLightCool : townLightWarm);
      pin.position.set(lx, ly, lz);
      scene.add(pin);
    }
  }

  applyWeather(preset: WeatherPreset): void {
    this.vergeMat.uniforms.uBaseColor.value.setHex(preset.vergeColor);
    this.hillNearMat.uniforms.uBaseColor.value.setHex(preset.hillNearColor);
    this.hillFarMat.uniforms.uBaseColor.value.setHex(preset.hillFarColor);
  }

  update(dt: number, speed: number): void {
    const dz = speed * dt;

    this.postsGroup.position.z += dz;
    while (this.postsGroup.position.z >= 8) this.postsGroup.position.z -= 8;
    while (this.postsGroup.position.z < -8) this.postsGroup.position.z += 8;

    for (const lamp of this.lampGroups) {
      lamp.position.z += dz;
      if (lamp.position.z > 64) lamp.position.z -= this.totalLampSpan;
      else if (lamp.position.z < 64 - this.totalLampSpan) lamp.position.z += this.totalLampSpan;
    }

    const gSpan = GANTRY_SPACING * this.gantryGroups.length;
    for (const g of this.gantryGroups) {
      g.position.z += dz;
      if (g.position.z > 32) g.position.z -= gSpan;
      else if (g.position.z < 32 - gSpan) g.position.z += gSpan;
    }

    const bSpan = 288;
    for (const b of this.bridgeGroups) {
      b.position.z += dz;
      if (b.position.z > 42) b.position.z -= bSpan;
      else if (b.position.z < 42 - bSpan) b.position.z += bSpan;
    }

    const bbSpan = BILLBOARD_SPACING * this.billboardGroups.length;
    for (const b of this.billboardGroups) {
      b.position.z += dz;
      if (b.position.z > 34) b.position.z -= bbSpan;
      else if (b.position.z < 34 - bbSpan) b.position.z += bbSpan;
    }
  }

  /** Zero-allocation nearest streetlights query for wet-road GGX sodium pools. */
  getNearestStreetlights(maxCount: number): StreetlightPos[] {
    this.sortedLampScratch.sort(
      (a, b) => Math.abs(a.position.z + 18) - Math.abs(b.position.z + 18),
    );
    this.lampResults.length = 0;
    for (let i = 0; i < Math.min(maxCount, this.sortedLampScratch.length); i++) {
      const z = this.sortedLampScratch[i].position.z;
      if (z < 20 && z > -110) {
        this.lampResults.push({ x: -(GUARDRAIL_X - 1.9), y: 8.5, z });
        if (this.lampResults.length >= maxCount) break;
        this.lampResults.push({ x: GUARDRAIL_X - 1.9, y: 8.5, z });
        if (this.lampResults.length >= maxCount) break;
      }
    }
    return this.lampResults;
  }
}
