/**
 * Stylized Comic-Book Highway Overhead Title Sign (`src/world/signs.ts`).
 * Crisp ink-outlined gantry + vibrant highway green/yellow comic sign plates framing the Title truck!
 */
import {
  BoxGeometry,
  Group,
  Mesh,
  PlaneGeometry,
  type Scene,
} from 'three';
import { GUARDRAIL_X } from '../config';
import { createHighwaySignTexture, createYellowSignTexture } from '../view/textures';
import { addInkOutline, createToonMaterial } from './toonShader';

export class TitleHighwaySign {
  readonly root = new Group();
  private readonly initialZ = 18.5;

  constructor(scene: Scene) {
    const steelMat = createToonMaterial({ color: 0x5c6f94, rimBoost: 0.9, specIntensity: 0.25 });
    const darkMat = createToonMaterial({ color: 0x262d47, rimBoost: 0.6, specIntensity: 0.12 });

    // Overhead steel gantry legs with crisp black comic ink outlines
    for (const side of [-1, 1]) {
      const pillar = new Mesh(new BoxGeometry(0.62, 8.9, 0.62), darkMat);
      pillar.position.set(side * (GUARDRAIL_X + 0.5), 4.45, 0);
      addInkOutline(pillar, 0.036, 0.12, 130);
      this.root.add(pillar);
    }

    const beam = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 1.9, 0.42, 0.48), steelMat);
    beam.position.set(0, 7.0, 0);
    addInkOutline(beam, 0.036, 0.12, 130);
    this.root.add(beam);

    // Main interstate green comic title sign
    const mainTex = createHighwaySignTexture('HIGHWAY PIG', '140 KG → 52 KG · DROP & RUN ↑', 'EXIT 140');
    const mainFaceMat = createToonMaterial({
      map: mainTex,
      unlit: true,
      emissive: 0xffffff,
      emissiveMap: mainTex,
      emissiveIntensity: 0.18,
    });
    const signBacking = new Mesh(new BoxGeometry(10.2, 3.4, 0.28), darkMat);
    signBacking.position.set(0, 7.7, 0.16);
    addInkOutline(signBacking, 0.055, 0.14, 150);
    const signFace = new Mesh(new PlaneGeometry(9.9, 3.15), mainFaceMat);
    signFace.position.set(0, 7.7, 0.32);
    this.root.add(signBacking, signFace);

    // Bold glowing warm floodlight hoods
    const lampMat = createToonMaterial({
      color: 0xffe978,
      emissive: 0xffd24d,
      emissiveIntensity: 1.35,
      unlit: true,
    });
    for (const lx of [-2.9, 0, 2.9]) {
      const lamp = new Mesh(new BoxGeometry(0.7, 0.16, 0.38), lampMat);
      lamp.position.set(lx, 5.95, 0.85);
      addInkOutline(lamp, 0.024, 0.08, 120);
      this.root.add(lamp);
    }

    // Punchy tilted yellow warning plaque hanging playfully on the left!
    const warnTex = createYellowSignTexture('WATCH FOR PIGS!');
    const warnMat = createToonMaterial({
      map: warnTex,
      unlit: true,
      emissive: 0xffd84d,
      emissiveIntensity: 0.12,
    });
    const warnBack = new Mesh(new BoxGeometry(3.65, 1.18, 0.12), darkMat);
    warnBack.position.set(-4.75, 5.32, 0.24);
    warnBack.rotation.z = 0.07;
    addInkOutline(warnBack, 0.038, 0.1, 120);
    const warnSign = new Mesh(new PlaneGeometry(3.52, 1.06), warnMat);
    warnSign.position.set(-4.75, 5.32, 0.31);
    warnSign.rotation.z = 0.07;
    this.root.add(warnBack, warnSign);

    this.root.position.set(0, 0, this.initialZ);
    this.root.rotation.y = Math.PI;
    scene.add(this.root);
  }

  reset(): void {
    this.root.position.z = this.initialZ;
    this.root.visible = true;
  }

  update(dt: number, isLeaving: boolean, scrollSpeed: number): void {
    if (!isLeaving) {
      this.root.position.z = this.initialZ;
      this.root.visible = true;
      return;
    }
    if (this.root.visible) {
      this.root.position.z += scrollSpeed * dt;
      if (this.root.position.z < -26 || this.root.position.z > 48) {
        this.root.visible = false;
      }
    }
  }
}
