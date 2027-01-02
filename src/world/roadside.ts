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
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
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
import {
  createBillboardTexture,
  createHighwaySignTexture,
} from '../view/textures';
import type { RoadPbrMaps } from '../assets/loaders';
import { registerStyleMesh, registerStyleSubtree } from './style';
import type { ComicWeatherScript } from './weather';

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
  private readonly comicVergeMats: ShaderMaterial[] = [];
  private readonly comicHillNearMats: ShaderMaterial[] = [];
  private readonly comicHillFarMats: ShaderMaterial[] = [];
  private readonly realHillNearMats: MeshStandardMaterial[] = [];
  private readonly realHillFarMats: MeshStandardMaterial[] = [];
  private readonly townLightsGroup = new Group();
  private readonly concreteMat: MeshStandardMaterial;
  private readonly bridgeConcreteMat: MeshStandardMaterial;

  private readonly totalLampSpan = STREETLIGHT_COUNT * STREETLIGHT_SPACING;

  constructor(scene: Scene, concretePbr: RoadPbrMaps) {
    const concreteMat = new MeshStandardMaterial({
      map: concretePbr.diff,
      normalMap: concretePbr.nor,
      roughnessMap: concretePbr.rough,
      color: 0x7a8088,
      roughness: 0.92,
      metalness: 0.04,
    });
    const bridgeConcreteMat = new MeshStandardMaterial({
      map: concretePbr.diff,
      normalMap: concretePbr.nor,
      roughnessMap: concretePbr.rough,
      color: 0x545960,
      roughness: 0.88,
      metalness: 0.06,
    });
    this.concreteMat = concreteMat;
    this.bridgeConcreteMat = bridgeConcreteMat;
    const steelMat = new MeshStandardMaterial({ color: 0x59626c, roughness: 0.42, metalness: 0.78 });
    const darkSteelMat = new MeshStandardMaterial({ color: 0x222830, roughness: 0.52, metalness: 0.68 });
    const earthMat = new MeshStandardMaterial({ color: 0x090c10, roughness: 0.96, metalness: 0.02 });
    const sodiumBulbMat = new MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffa638,
      emissiveIntensity: 3.1,
      roughness: 0.12,
    });
    const redMarkerMat = new MeshStandardMaterial({
      color: 0xff4433,
      emissive: 0xff3322,
      emissiveIntensity: 2.0,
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
      const vt = registerStyleMesh(verge, { outline: false, halftoneBoost: 0.75, specIntensity: 0.02 });
      if (vt) this.comicVergeMats.push(vt);

      const barrier = new Mesh(jerseyGeo, concreteMat);
      barrier.position.set(side * (GUARDRAIL_X + 0.18), 0, 0);
      barrier.receiveShadow = true;
      scene.add(barrier);
      registerStyleMesh(barrier, { outline: true, outlineThickness: 0.026, outlineMaxThickness: 0.075 });

      // Metallic W-beam guardrail bolted slightly inner edge
      const rail = new Mesh(new BoxGeometry(0.14, 0.26, 460), steelMat);
      rail.position.set(side * (GUARDRAIL_X - 0.18), 0.72, 0);
      scene.add(rail);
      registerStyleMesh(rail, { outline: true, outlineThickness: 0.02, outlineMaxThickness: 0.06 });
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
    registerStyleSubtree(this.postsGroup, { outline: true, outlineThickness: 0.018, outlineMaxThickness: 0.05 });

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
      registerStyleSubtree(pair, { outline: true, outlineThickness: 0.022, outlineMaxThickness: 0.065 });
    }

    // Textured overhead motorway truss gantries (ZERO blank green rectangles!)
    const gantrySignTex = createHighwaySignTexture('I-95 NORTH', 'WATCH FOR LIVESTOCK ↑', 'EXIT 52');
    const gantrySignMat = new MeshStandardMaterial({
      map: gantrySignTex,
      emissiveMap: gantrySignTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.32,
      roughness: 0.44,
    });

    for (let i = 0; i < 3; i++) {
      const g = new Group();
      g.position.z = -90 - i * GANTRY_SPACING;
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
      registerStyleSubtree(g, { outline: true, outlineThickness: 0.028, outlineMaxThickness: 0.085 });
    }

    // Gritty Concrete Motorway Overpass Bridges spanning high overhead!
    // Placed well clear of the Title camera lens (z = -2.4) so the opening dusk sky stays wide open!
    for (let i = 0; i < 2; i++) {
      const b = new Group();
      b.position.z = 114 - i * 210;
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
      registerStyleSubtree(b, { outline: true, outlineThickness: 0.03, outlineMaxThickness: 0.095 });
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
      const faceMat = new MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: 0.78,
        roughness: 0.38,
      });
      const backing = new Mesh(new BoxGeometry(7.6, 3.2, 0.3), darkSteelMat);
      backing.position.set(0, 6.4, 0);
      const face = new Mesh(new PlaneGeometry(7.35, 3.0), faceMat);
      face.position.set(0, 6.4, 0.18);

      g.rotation.y = side === 1 ? -0.22 : 0.22;
      g.add(postL, postR, backing, face);
      this.billboardGroups.push(g);
      scene.add(g);
      registerStyleSubtree(g, { outline: true, outlineThickness: 0.026, outlineMaxThickness: 0.085 });
    });

    // Organic layered distant horizon treeline & rolling ridge silhouettes (both +Z Title & -Z Play!)
    // ZERO ConeGeometry triangles & ZERO pure-black cliff cutouts!
    const buildRidgeRibbon = (
      zCenter: number,
      xOffset: number,
      depthLen: number,
      maxH: number,
      seed: number,
      colorHex: number,
      emissiveHex: number,
    ): { mesh: Mesh; mat: MeshStandardMaterial } => {
      const shape = new Shape();
      shape.moveTo(0, -1.5);
      const steps = 84;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * depthLen;
        // Smooth cosine end-taper prevents harsh vertical cliff walls at the horizon edges
        const endFade = Math.min(1, Math.sin(u * Math.PI) * 3.8);
        const ridge =
          Math.sin(u * Math.PI * 4.0 + seed) * 0.34 +
          Math.sin(u * Math.PI * 9.0 + seed * 1.6) * 0.16 +
          Math.cos(u * Math.PI * 2.5 + seed * 0.6) * 0.24;
        const h = Math.max(0.8, maxH * (0.48 + ridge * 0.38) * endFade);
        shape.lineTo(x, h);
      }
      shape.lineTo(depthLen, -1.5);
      shape.closePath();

      const geo = new ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
      geo.rotateY(Math.PI / 2); // stretch along Z axis!
      const mat = new MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity: 0.24,
        roughness: 0.96,
        metalness: 0.0,
      });
      const mesh = new Mesh(geo, mat);
      mesh.position.set(xOffset, 0, zCenter + depthLen * 0.5);
      return { mesh, mat };
    };

    for (const side of [-1, 1]) {
      // Near organic rolling ridge (spans both behind Title truck +Z and far down Play -Z!)
      const near = buildRidgeRibbon(0, side * (GUARDRAIL_X + 20), 460, 10.5, side === 1 ? 1.3 : 4.2, 0x1b2434, 0x0f1624);
      scene.add(near.mesh);
      this.realHillNearMats.push(near.mat);
      const nt = registerStyleMesh(near.mesh, { outline: false, halftoneBoost: 0.42, specIntensity: 0.0 });
      if (nt) this.comicHillNearMats.push(nt);

      // Distant atmospheric mountain ridge layer for rich depth parallax
      const far = buildRidgeRibbon(0, side * (GUARDRAIL_X + 52), 480, 22.0, side === 1 ? 2.7 : 5.9, 0x26344a, 0x182336);
      scene.add(far.mesh);
      this.realHillFarMats.push(far.mat);
      const ft = registerStyleMesh(far.mesh, { outline: false, halftoneBoost: 0.28, specIntensity: 0.0 });
      if (ft) this.comicHillFarMats.push(ft);
    }

    // Subtle distant twilight valley/town pinprick lights (keeps dusk/storm mountains alive, not dead black!)
    const townLightWarm = new MeshStandardMaterial({ color: 0xffd596, emissive: 0xffad42, emissiveIntensity: 2.2 });
    const townLightCool = new MeshStandardMaterial({ color: 0xd0e6ff, emissive: 0x8fbaff, emissiveIntensity: 1.8 });
    const pinGeo = new BoxGeometry(0.45, 0.32, 0.45);
    for (let i = 0; i < 64; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lx = side * (GUARDRAIL_X + 24 + ((i * 19) % 34));
      const ly = 2.0 + ((i * 13) % 14) * 0.65;
      const lz = 180 - ((i * 29) % 360);
      const pin = new Mesh(pinGeo, i % 4 === 0 ? townLightCool : townLightWarm);
      pin.position.set(lx, ly, lz);
      this.townLightsGroup.add(pin);
    }
    scene.add(this.townLightsGroup);
  }

  setConcretePbr(concretePbr: RoadPbrMaps): void {
    for (const mat of [this.concreteMat, this.bridgeConcreteMat]) {
      mat.map = concretePbr.diff;
      mat.normalMap = concretePbr.nor;
      mat.roughnessMap = concretePbr.rough;
      mat.needsUpdate = true;
    }
  }

  applyWeather(comic: ComicWeatherScript, weatherId?: string): void {
    this.townLightsGroup.visible = weatherId !== 'sunny';
    for (const m of this.comicVergeMats) m.uniforms.uBaseColor.value.setHex(comic.vergeColor);
    for (const m of this.comicHillNearMats) m.uniforms.uBaseColor.value.setHex(comic.hillNearColor);
    for (const m of this.comicHillFarMats) m.uniforms.uBaseColor.value.setHex(comic.hillFarColor);

    // Keep REAL mode ridges atmospherically tinted instead of pure-black triangle cutouts
    const realPalette =
      weatherId === 'sunny' ? { near: 0x3b634e, nearE: 0x1d3528, far: 0x5c84a3, farE: 0x2c4864 }
      : weatherId === 'fog' ? { near: 0x5c6872, nearE: 0x353f46, far: 0x7a858c, farE: 0x4c565c }
      : weatherId === 'storm' ? { near: 0x121d2d, nearE: 0x0a1320, far: 0x1b2b42, farE: 0x111d2e }
      : { near: 0x1e2538, nearE: 0x151829, far: 0x2d334c, farE: 0x241d32 };
    for (const m of this.realHillNearMats) {
      m.color.setHex(realPalette.near);
      m.emissive.setHex(realPalette.nearE);
    }
    for (const m of this.realHillFarMats) {
      m.color.setHex(realPalette.far);
      m.emissive.setHex(realPalette.farE);
    }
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

    const bSpan = 340;
    for (const b of this.bridgeGroups) {
      b.position.z += dz;
      if (b.position.z > 130) b.position.z -= bSpan;
      else if (b.position.z < 130 - bSpan) b.position.z += bSpan;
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
