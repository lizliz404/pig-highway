/**
 * Procedural CanvasTexture generators (`src/view/textures.ts`).
 * Replaceable skin layer: highway signs, comedic billboards, livestock truck slats,
 * hazard chevrons, and wet trailer plates — zero external image files.
 */
import { CanvasTexture, LinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Interstate green overhead highway title sign */
export function createHighwaySignTexture(
  title: string,
  subtitle: string,
  badge?: string,
): CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 340);

  // Subtle weathered highway green gradient
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#04784c');
  grad.addColorStop(0.5, '#006640');
  grad.addColorStop(1, '#004e31');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Retroreflective micro-sheen speckles
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 650; i++) {
    const rx = (i * 197) % c.width;
    const ry = (i * 89) % c.height;
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Crisp interstate white rounded border
  ctx.strokeStyle = '#f7f7ee';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(16, 16, c.width - 32, c.height - 32, 22);
  ctx.stroke();

  // Optional yellow exit tab on top-right
  if (badge) {
    ctx.fillStyle = '#f6bf26';
    ctx.beginPath();
    ctx.roundRect(c.width - 285, 36, 240, 56, 10);
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.font = '900 30px "Inter", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, c.width - 165, 65);
  }

  // Main title
  ctx.fillStyle = '#fffef8';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.font = '900 124px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, c.width * 0.5, subtitle ? 168 : 178);

  // Subtitle / directional prompt
  if (subtitle) {
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#ffdf6b';
    ctx.font = '800 46px "Inter", "Arial", sans-serif';
    ctx.fillText(subtitle, c.width * 0.5, 266);
  }

  return finalizeTexture(c);
}

/** Yellow highway warning/arrow sub-sign */
export function createYellowSignTexture(text: string): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#ffd447');
  grad.addColorStop(1, '#e8a818');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = '#181612';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(12, 12, c.width - 24, c.height - 24, 16);
  ctx.stroke();

  ctx.fillStyle = '#141210';
  ctx.font = '900 54px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  return finalizeTexture(c);
}

/** Roadside comedic backlit billboard */
export function createBillboardTexture(
  line1: string,
  line2: string,
  accent: string,
  bg: string,
): CanvasTexture {
  const [c, ctx] = makeCanvas(768, 320);

  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#0b0e14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle diagonal glow bar
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.moveTo(0, c.height);
  ctx.lineTo(c.width * 0.42, 0);
  ctx.lineTo(c.width * 0.62, 0);
  ctx.lineTo(c.width * 0.2, c.height);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Frame border
  ctx.strokeStyle = accent;
  ctx.lineWidth = 12;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#fffef9';
  ctx.font = '900 84px "Inter", "Arial Black", sans-serif';
  ctx.fillText(line1, c.width / 2, 118);

  ctx.fillStyle = accent;
  ctx.font = '900 58px "Inter", "Arial Black", sans-serif';
  ctx.fillText(line2, c.width / 2, 224);

  return finalizeTexture(c);
}

/** Red/white or yellow/black diagonal hazard chevron texture */
export function createHazardStripeTexture(colorA = '#f5b822', colorB = '#18181a'): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = colorB;
  const stripeW = 32;
  for (let x = -64; x < c.width + 64; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - 32, c.height);
    ctx.lineTo(x - 32, c.height);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(c, 2, 1);
}

/** "SLIDE ↓" neon amber clearance bar texture for high-clearance semi-trailers */
export function createSlideBannerTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#181512';
  ctx.fillRect(0, 0, c.width, c.height);

  // Glowing diagonal chevrons at edges
  ctx.fillStyle = '#ffbe2e';
  for (let i = 0; i < 3; i++) {
    const lx = 26 + i * 24;
    ctx.fillRect(lx, 12, 10, c.height - 24);
    ctx.fillRect(c.width - lx - 10, 12, 10, c.height - 24);
  }

  ctx.fillStyle = '#ffd35c';
  ctx.font = '900 50px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('↓ SLIDE ↓', c.width / 2, c.height / 2 + 2);
  return finalizeTexture(c);
}

/** Subtle license plate texture for vehicles */
export function createPlateTexture(text: string, bg = '#f1efe6'): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 80);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = '#162030';
  ctx.font = '900 42px "Inter", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  return finalizeTexture(c);
}

/** Brushed weathered wood texture for the livestock trailer slats */
export function createWoodSlatTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#735036';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const shade = Math.sin(y * 0.14) * 14 + ((y * 37) % 15) - 7;
    ctx.fillStyle = `rgb(${Math.round(118 + shade)}, ${Math.round(80 + shade * 0.7)}, ${Math.round(52 + shade * 0.5)})`;
    ctx.fillRect(0, y, 256, 3);
  }
  return finalizeTexture(c, 1, 1);
}

/** Side stencil for the hero livestock transport truck */
export function createLivestockStencilTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#6e472b';
  for (let y = 0; y < c.height; y += 16) {
    ctx.fillRect(0, y, c.width, 3);
  }
  ctx.fillStyle = '#fff5df';
  ctx.globalAlpha = 0.92;
  ctx.font = '900 44px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OINK EXPRESS · 140 KG', c.width / 2, c.height / 2 + 2);
  return finalizeTexture(c);
}
