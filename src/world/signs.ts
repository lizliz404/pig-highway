/**
 * Diegetic 3D Highway Overhead Title Sign (`src/world/signs.ts`).
 * Frames the roaring livestock truck on the Title screen so the game reads like a movie shot!
 * Scrolls smoothly overhead once the player triggers the truck drop.
 */
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  type Scene,
} from 'three';
import { GUARDRAIL_X } from '../config';
import { createHighwaySignTexture, createYellowSignTexture } from '../view/textures';
import { registerStyleSubtree } from './style';

export class TitleHighwaySign {
  readonly root = new Group();
  // Positioned ahead of the Title truck along +Z, rotated PI so its face looks back toward -Z camera!
  private readonly initialZ = 18.5;

  constructor(scene: Scene) {
    const steelMat = new MeshStandardMaterial({ color: 0x3b424c, roughness: 0.45, metalness: 0.72 });
    const darkMat = new MeshStandardMaterial({ color: 0x1e242c, roughness: 0.6, metalness: 0.5 });

    // Overhead steel gantry legs
    for (const side of [-1, 1]) {
      const pillar = new Mesh(new BoxGeometry(0.55, 8.8, 0.55), darkMat);
      pillar.position.set(side * (GUARDRAIL_X + 0.5), 4.4, 0);
      this.root.add(pillar);
    }

    const beam = new Mesh(new BoxGeometry(GUARDRAIL_X * 2 + 1.8, 0.36, 0.42), steelMat);
    beam.position.set(0, 7.0, 0);
    this.root.add(beam);

    // Main interstate green title sign ("HIGHWAY PIG" / "DROP & RUN ↑")
    const mainTex = createHighwaySignTexture('HIGHWAY PIG', '140 KG → 52 KG · DROP & RUN ↑', 'EXIT 140');
    const mainFaceMat = new MeshStandardMaterial({
      map: mainTex,
      emissiveMap: mainTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.46,
      roughness: 0.38,
    });
    const signBacking = new Mesh(new BoxGeometry(9.8, 3.2, 0.24), darkMat);
    signBacking.position.set(0, 7.65, 0.16);
    const signFace = new Mesh(new PlaneGeometry(9.55, 3.05), mainFaceMat);
    signFace.position.set(0, 7.65, 0.30);
    this.root.add(signBacking, signFace);

    // Overhead downward floodlight hoods illuminating sign slightly
    for (const lx of [-2.8, 0, 2.8]) {
      const lamp = new Mesh(
        new BoxGeometry(0.65, 0.12, 0.36),
        new MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffcf78, emissiveIntensity: 1.75 }),
      );
      lamp.position.set(lx, 5.95, 0.85);
      this.root.add(lamp);
    }

    // Secondary yellow warning plaque hanging subtly on the left
    const warnTex = createYellowSignTexture('WATCH FOR PIGS');
    const warnMat = new MeshStandardMaterial({
      map: warnTex,
      emissiveMap: warnTex,
      emissive: 0xffd147,
      emissiveIntensity: 0.36,
      roughness: 0.35,
    });
    const warnSign = new Mesh(new PlaneGeometry(3.4, 1.05), warnMat);
    warnSign.position.set(-4.8, 5.35, 0.28);
    this.root.add(warnSign);

    this.root.position.set(0, 0, this.initialZ);
    this.root.rotation.y = Math.PI; // faces -Z toward camera behind truck's rear bumper!
    scene.add(this.root);
    registerStyleSubtree(this.root, { outline: true, outlineThickness: 0.028, outlineMaxThickness: 0.085 });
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
