/**
 * *The Witness* (Love, Death + Robots S01E03) World-Space Graphic VFX (`src/world/comicFx.ts`).
 *
 * Replaces generic cartoon speech-bubble starbursts with the exact raw 3D×2D VFX grammar
 * from `docs/refs/the-witness/witness-vfx-01..04.jpg`:
 * - Naked distressed ALL-CAPS stencil/sans-serif text (`BOOM`, `CRASH`, `SKRRR`, `OINK`, `UNDER IT`, `-4.6 KG`)
 *   in stark white or raw dark-green/black — ZERO speech bubble, ZERO thick cartoon outline!
 * - Thin erratic jagged black / acid-green kinetic scratch lines slashing across the impact!
 * - Stark pure-white asymmetrical jagged 2D flash shard behind high-energy impacts (`witness-vfx-04`).
 * - Tiny flat unlit neon magenta / cyan / acid-green / black triangles scattered into 3D space.
 */
import { CanvasTexture, Sprite, SpriteMaterial, type Scene } from 'three';

interface ActivePop {
  sprite: Sprite;
  age: number;
  maxAge: number;
  baseScale: number;
  vy: number;
  vx: number;
  hasShard: boolean;
}

const texCache = new Map<string, CanvasTexture>();

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeWitnessGraphicTexture(text: string, tone: string, withShard: boolean): CanvasTexture {
  const key = `${text}|${tone}|${withShard ? 1 : 0}`;
  const cached = texCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext('2d')!;
  const cx = 320;
  const cy = 180;
  const rnd = makeRng(hashSeed(key));

  // 1. Optional stark pure-white asymmetrical jagged 2D flash shard (`witness-vfx-04`)
  if (withShard) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    const rays = 10;
    for (let i = 0; i < rays * 2; i++) {
      const a = (i / (rays * 2)) * Math.PI * 2 + (rnd() - 0.5) * 0.24;
      const isTip = i % 2 === 0;
      const rx = isTip ? (190 + rnd() * 115) : (32 + rnd() * 48);
      const ry = isTip ? (105 + rnd() * 68) : (22 + rnd() * 34);
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 254, 248, 0.94)';
    ctx.fill();
    ctx.restore();
  }

  // 2. Thin erratic jagged black / dark-green / acid-green kinetic scratch lines (`witness-vfx-01`)
  const lineCount = withShard ? 9 : 6;
  for (let i = 0; i < lineCount; i++) {
    const baseAngle = (i / lineCount) * Math.PI * 2 + (rnd() - 0.5) * 0.45;
    const len = 135 + rnd() * 165;
    const r0 = 8 + rnd() * 28;
    const x0 = cx + Math.cos(baseAngle) * r0;
    const y0 = cy + Math.sin(baseAngle) * r0 * 0.6;
    const xm = cx + Math.cos(baseAngle + (rnd() - 0.5) * 0.35) * len * 0.55;
    const ym = cy + Math.sin(baseAngle + (rnd() - 0.5) * 0.35) * len * 0.4;
    const x1 = cx + Math.cos(baseAngle + (rnd() - 0.5) * 0.25) * len;
    const y1 = cy + Math.sin(baseAngle + (rnd() - 0.5) * 0.25) * len * 0.62;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(xm, ym);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = i % 3 === 0 ? '#18ff76' : i % 3 === 1 ? '#0e301d' : '#09090d';
    ctx.lineWidth = i % 2 === 0 ? 2.4 : 3.4;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'square';
    ctx.stroke();
  }

  // 3. Raw tiny flat neon geometric triangles scattered along the kinetic lines (`witness-vfx-01/03`)
  const shardColors = ['#ff2aa6', '#1ff0ff', '#28ff86', '#fffef8', '#0c0c12'];
  const triCount = withShard ? 14 : 8;
  for (let i = 0; i < triCount; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = 60 + rnd() * 195;
    const tx = cx + Math.cos(a) * dist;
    const ty = cy + Math.sin(a) * dist * 0.58;
    const size = 9 + rnd() * 16;
    const rot = rnd() * Math.PI * 2;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.65, -size * 0.55);
    ctx.lineTo(-size * 0.55, size * 0.62);
    ctx.closePath();
    ctx.fillStyle = shardColors[i % shardColors.length];
    ctx.fill();
    ctx.restore();
  }

  // 4. Raw distressed ALL-CAPS stencil/sans-serif typography — ZERO speech bubble!
  const label = text.replace(/!+$/g, '').trim().toUpperCase();
  const isDarkText = tone === 'dark' || tone === '#0b110d' || tone === '#110c1c';
  const fontSize = label.length > 8 ? 78 : label.length > 5 ? 96 : 118;

  ctx.save();
  ctx.translate(cx, cy + 4);
  ctx.rotate((rnd() - 0.5) * 0.14);
  ctx.font = `900 ${fontSize}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Subtle raw print misregistration ghost (thin, never a fat cartoon bubble!)
  ctx.fillStyle = isDarkText ? 'rgba(24, 255, 118, 0.55)' : 'rgba(255, 42, 166, 0.45)';
  ctx.fillText(label, -5, 3);
  ctx.fillStyle = isDarkText ? 'rgba(31, 240, 255, 0.45)' : 'rgba(12, 14, 18, 0.65)';
  ctx.fillText(label, 5, -2);

  // Main raw stark white or near-black letterform
  ctx.fillStyle = isDarkText ? '#0d1a12' : '#fffef8';
  ctx.fillText(label, 0, 0);

  // Distress dry-brush scratches punched directly through the text (`witness-vfx-01/03`)
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 16; i++) {
    const sx = (rnd() - 0.5) * 320;
    const sy = (rnd() - 0.5) * 84;
    ctx.fillStyle = `rgba(0,0,0,${0.35 + rnd() * 0.5})`;
    ctx.fillRect(sx, sy, 2 + rnd() * 14, 1.5 + rnd() * 4);
  }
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

  /**
   * Pop a raw *The Witness* world-space graphic callout.
   * `tone`: `'dark'` (ink/emerald for bright impacts), `'white'` (stark white over dark road/smoke),
   * or `'flash'` (stark white + huge white jagged 2D flash shard!).
   */
  pop(
    text: string,
    x: number,
    y: number,
    z: number,
    tone = 'white',
    scale = 3.2,
    maxAge = 0.72,
  ): void {
    if (!this.enabled) return;
    const upper = text.toUpperCase();
    const withShard =
      tone === 'flash' ||
      upper.includes('BOOM') ||
      upper.includes('CRASH') ||
      upper.includes('SPLAT') ||
      upper.includes('UNDER');
    // Alternate dark/white authentically like witness-vfx-01 (dark BOOM) & witness-vfx-03 (white CRASH)
    const effectiveTone = tone === 'dark' || tone === '#eaff24' ? 'dark' : 'white';
    const tex = makeWitnessGraphicTexture(text, effectiveTone, withShard);
    const mat = new SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    const sprite = new Sprite(mat);
    sprite.renderOrder = 22;
    sprite.position.set(x, y, z);
    sprite.scale.set(0.01, 0.01, 1);
    this.scene.add(sprite);
    this.active.push({
      sprite,
      age: 0,
      maxAge,
      baseScale: scale,
      vy: 1.85,
      vx: (Math.random() - 0.5) * 0.8,
      hasShard: withShard,
    });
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
      // Snappy frame-stepped Witness pop (instant slam-in, fast drift fade)
      const popScale =
        u < 0.09 ? 0.55 + (u / 0.09) * 0.65
        : u < 0.20 ? 1.20 - ((u - 0.09) / 0.11) * 0.18
        : 1.02 + u * 0.12;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.x += p.vx * dt;
      p.vy *= Math.exp(-3.6 * dt);
      p.sprite.scale.set(p.baseScale * popScale, p.baseScale * 0.56 * popScale, 1);
      (p.sprite.material as SpriteMaterial).opacity = u > 0.62 ? (1 - u) / 0.38 : 1.0;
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
