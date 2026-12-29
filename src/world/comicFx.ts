/**
 * Ultra-lean 3D Comic-Book Onomatopoeia Starbursts (`src/world/comicFx.ts`).
 * Reuses built-in `THREE.Sprite` + cached `CanvasTexture` — zero custom shaders, zero leaks!
 */
import { CanvasTexture, Sprite, SpriteMaterial, type Scene } from 'three';

interface ActivePop {
  sprite: Sprite;
  age: number;
  maxAge: number;
  baseScale: number;
  vy: number;
  tilt: number;
}

const texCache = new Map<string, CanvasTexture>();

function makeStarburstTexture(text: string, fillHex: string, textHex = '#110c1c'): CanvasTexture {
  const key = `${text}|${fillHex}|${textHex}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const cx = 256;
  const cy = 128;

  // Jagged comic starburst polygon with hard black offset shadow!
  const spikes = 14;
  const drawBurst = (ox: number, oy: number) => {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const rx = i % 2 === 0 ? 228 : 156;
      const ry = i % 2 === 0 ? 112 : 72;
      const px = cx + ox + Math.cos(a) * rx;
      const py = cy + oy + Math.sin(a) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  drawBurst(12, 12);
  ctx.fillStyle = '#090612';
  ctx.fill();

  drawBurst(0, 0);
  ctx.fillStyle = fillHex;
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#090612';
  ctx.lineJoin = 'miter';
  ctx.stroke();

  // Tilted ALL-CAPS neo-brutalist comic lettering with silkscreen cyan/magenta misprint echo!
  ctx.save();
  ctx.translate(cx, cy + 4);
  ctx.rotate(-0.08);
  const label = text.toUpperCase();
  const fontSize = label.length > 9 ? 54 : label.length > 6 ? 68 : 88;
  ctx.font = `900 italic ${fontSize}px "Inter", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Chromatic silkscreen offset shadows (The Witness 2D print registration clash!)
  ctx.fillStyle = '#00f0ff';
  ctx.fillText(label, -7, 4);
  ctx.fillStyle = '#ff1f7a';
  ctx.fillText(label, 7, -4);

  ctx.lineWidth = 15;
  ctx.strokeStyle = '#090612';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = textHex === '#110c1c' ? '#fffef2' : textHex;
  ctx.fillText(label, 0, 0);
  ctx.restore();

  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  texCache.set(key, tex);
  return tex;
}

export class ComicFx {
  private readonly scene: Scene;
  private readonly active: ActivePop[] = [];
  enabled = false;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  pop(text: string, x: number, y: number, z: number, fillHex = '#ffe438', scale = 2.6, maxAge = 0.78): void {
    if (!this.enabled) return;
    const tex = makeStarburstTexture(text, fillHex);
    const mat = new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    const sprite = new Sprite(mat);
    sprite.renderOrder = 20;
    sprite.position.set(x, y, z);
    const tilt = (Math.random() - 0.5) * 0.28;
    mat.rotation = tilt;
    sprite.scale.set(0.01, 0.01, 1);
    this.scene.add(sprite);
    this.active.push({ sprite, age: 0, maxAge, baseScale: scale, vy: 2.1, tilt });
    if (this.active.length > 10) {
      const old = this.active.shift()!;
      this.scene.remove(old.sprite);
      (old.sprite.material as SpriteMaterial).dispose();
    }
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.sprite);
        (p.sprite.material as SpriteMaterial).dispose();
        this.active.splice(i, 1);
        continue;
      }
      const u = p.age / p.maxAge;
      // Juicy elastic pop-in then snappy shrink-out!
      const popScale = u < 0.16 ? 0.25 + (u / 0.16) * 1.05 : u < 0.30 ? 1.30 - ((u - 0.16) / 0.14) * 0.30 : u > 0.78 ? 1.0 - ((u - 0.78) / 0.22) : 1.0;
      p.sprite.position.y += p.vy * dt;
      p.vy *= Math.exp(-3.2 * dt);
      p.sprite.scale.set(p.baseScale * popScale, p.baseScale * 0.5 * popScale, 1);
      (p.sprite.material as SpriteMaterial).opacity = u > 0.72 ? (1 - u) / 0.28 : 1.0;
    }
  }

  clear(): void {
    for (const p of this.active) {
      this.scene.remove(p.sprite);
      (p.sprite.material as SpriteMaterial).dispose();
    }
    this.active.length = 0;
  }
}
