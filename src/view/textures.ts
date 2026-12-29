/**
 * Procedural CanvasTexture generators (`src/view/textures.ts`).
 * Replaceable skin layer: weathered interstate signs, comedic billboards,
 * gritty asphalt cracks/aggregate, freckled wet pig dermis with mud splatters,
 * contact shadow blobs, wood slats, and NPC plates — ZERO external assets!
 */
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';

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
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/** Interstate green overhead highway sign with subtle rain grime & weathering */
export function createHighwaySignTexture(
  title: string,
  subtitle: string,
  badge?: string,
): CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 340);

  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#096342');
  grad.addColorStop(0.55, '#075236');
  grad.addColorStop(1, '#043c27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle vertical rain streaks & grime patina
  for (let i = 0; i < 42; i++) {
    const gx = (i * 29 + 11) % c.width;
    const w = 4 + (i % 7) * 3;
    const g = ctx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, 'rgba(0,0,0,0.16)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.03)');
    g.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(gx, 0, w, c.height);
  }

  // Retroreflective micro-sheen speckles
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 720; i++) {
    ctx.fillRect((i * 197) % c.width, (i * 89) % c.height, 2, 2);
  }

  // Crisp weathered white rounded border
  ctx.strokeStyle = '#ecebe0';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.roundRect(16, 16, c.width - 32, c.height - 32, 22);
  ctx.stroke();

  if (badge) {
    ctx.fillStyle = '#e8b326';
    ctx.beginPath();
    ctx.roundRect(c.width - 285, 36, 240, 56, 10);
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.font = '900 30px "Inter", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, c.width - 165, 65);
  }

  ctx.fillStyle = '#f7f6ee';
  ctx.shadowColor = 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.font = '900 120px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, c.width * 0.5, subtitle ? 166 : 176);

  if (subtitle) {
    ctx.shadowBlur = 6;
    ctx.fillStyle = '#f5d061';
    ctx.font = '800 44px "Inter", "Arial", sans-serif';
    ctx.fillText(subtitle, c.width * 0.5, 266);
  }

  return finalizeTexture(c);
}

/** Yellow highway warning/arrow sub-sign */
export function createYellowSignTexture(text: string): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, '#efc43e');
  grad.addColorStop(1, '#cf9416');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let i = 0; i < 20; i++) ctx.fillRect((i * 37) % c.width, 0, 5, c.height);

  ctx.strokeStyle = '#181612';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(12, 12, c.width - 24, c.height - 24, 16);
  ctx.stroke();

  ctx.fillStyle = '#141210';
  ctx.font = '900 52px "Inter", "Arial Black", sans-serif';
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
  grad.addColorStop(1, '#090c12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.12;
  ctx.beginPath();
  ctx.moveTo(0, c.height);
  ctx.lineTo(c.width * 0.42, 0);
  ctx.lineTo(c.width * 0.62, 0);
  ctx.lineTo(c.width * 0.2, c.height);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = accent;
  ctx.lineWidth = 11;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#f5f4ec';
  ctx.font = '900 84px "Inter", "Arial Black", sans-serif';
  ctx.fillText(line1, c.width / 2, 118);

  ctx.fillStyle = accent;
  ctx.font = '900 58px "Inter", "Arial Black", sans-serif';
  ctx.fillText(line2, c.width / 2, 224);

  return finalizeTexture(c);
}

/** Diagonal hazard chevron texture */
export function createHazardStripeTexture(colorA = '#e3a620', colorB = '#18181a'): CanvasTexture {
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

/** "↓ SLIDE ↓" amber clearance banner texture for high-clearance semi-trailers */
export function createSlideBannerTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = '#15120f';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#f5b629';
  for (let i = 0; i < 3; i++) {
    const lx = 26 + i * 24;
    ctx.fillRect(lx, 12, 10, c.height - 24);
    ctx.fillRect(c.width - lx - 10, 12, 10, c.height - 24);
  }

  ctx.fillStyle = '#ffd15c';
  ctx.font = '900 50px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('↓ SLIDE ↓', c.width / 2, c.height / 2 + 2);
  return finalizeTexture(c);
}

/** License plate texture */
export function createPlateTexture(text: string, bg = '#ece9df'): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 80);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#1d2228';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = '#162030';
  ctx.font = '900 42px "Inter", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  return finalizeTexture(c);
}

/** Weathered wood plank slats for livestock trailer */
export function createWoodSlatTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#65442d';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const grain = Math.sin(y * 0.17) * 14 + Math.cos(y * 0.43) * 6 + ((y * 37) % 13) - 6;
    ctx.fillStyle = `rgb(${Math.round(104 + grain)}, ${Math.round(70 + grain * 0.68)}, ${Math.round(45 + grain * 0.5)})`;
    ctx.fillRect(0, y, 256, 2);
  }
  // Subtle grime & knots
  for (let i = 0; i < 6; i++) {
    const kx = (i * 53 + 20) % 230;
    const ky = (i * 71 + 15) % 230;
    ctx.fillStyle = 'rgba(32,18,10,0.28)';
    ctx.beginPath();
    ctx.ellipse(kx, ky, 14, 5, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, 1, 1);
}

/** Side stencil for hero livestock transport truck */
export function createLivestockStencilTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#734c30';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#573720';
  for (let y = 0; y < c.height; y += 16) ctx.fillRect(0, y, c.width, 3);
  ctx.fillStyle = '#f4ead2';
  ctx.globalAlpha = 0.88;
  ctx.font = '900 42px "Inter", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OINK EXPRESS · 140 KG', c.width / 2, c.height / 2 + 2);
  return finalizeTexture(c);
}

/** Weathered concrete barrier & bridge surface texture */
export function createConcreteTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4b4e52';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 151) % 256;
    const v = 56 + ((i * 29) % 44);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Vertical expansion seam & water streak stains
  ctx.fillStyle = 'rgba(18,20,24,0.45)';
  ctx.fillRect(126, 0, 3, 256);
  const stain = ctx.createLinearGradient(0, 0, 0, 180);
  stain.addColorStop(0, 'rgba(15,18,20,0.34)');
  stain.addColorStop(1, 'rgba(15,18,20,0)');
  ctx.fillStyle = stain;
  ctx.fillRect(42, 0, 28, 180);
  ctx.fillRect(184, 0, 22, 160);
  return finalizeTexture(c, 4, 1);
}

/** Organic gritty wet pig dermis with subtle skin pores, bristle variation & lower-belly mud splatters! */
export function createPigSkinTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  // Base warm healthy pig pink gradient (slightly darker/muddier toward belly bottom v->1)
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#eab0bc');
  grad.addColorStop(0.55, '#e298a8');
  grad.addColorStop(0.84, '#cf8090');
  grad.addColorStop(1.0, '#9c6860');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle rosy mottling & fine dermis grain (clean cute pig, zero polka-dots!)
  for (let i = 0; i < 36; i++) {
    const x = (i * 83 + 17) % 256;
    const y = (i * 59 + 11) % 210;
    const r = 8 + (i % 12);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,218,228,0.12)' : 'rgba(180,104,120,0.08)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine pale bristle ticks
  ctx.strokeStyle = 'rgba(255,232,228,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 340; i++) {
    const x = (i * 67) % 256;
    const y = (i * 109) % 220;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2, y + 4);
    ctx.stroke();
  }

  // Subtle gritty wet-road mist & mud dust only along lower belly edge
  for (let i = 0; i < 42; i++) {
    const x = (i * 47 + 13) % 256;
    const y = 205 + ((i * 23) % 50);
    const rx = 1.5 + (i % 4);
    const ry = 1.2 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(84,58,48,0.20)' : 'rgba(104,76,62,0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, ((i * 19) % 10) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, 1, 1);
}

/** Soft grounded oval contact shadow blob texture placed beneath every vehicle */
export function createContactShadowTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(0,0,0,0.82)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.85, 'rgba(0,0,0,0.14)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural tileable fine mineral asphalt aggregate (ZERO MS-Paint worm cracks!) */
export function createAsphaltDetailTexture(): CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle macro tonal blotches (real weathered pavement patches)
  for (let i = 0; i < 64; i++) {
    const x = (i * 89 + 19) % 512;
    const y = (i * 173 + 31) % 512;
    const r = 24 + (i % 38);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155,155,158,0.08)' : 'rgba(92,92,96,0.10)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine longitudinal rubber & tire wear streaks
  for (let x = 0; x < 512; x += 3) {
    const v = 120 + Math.round(Math.sin(x * 0.11) * 10 + Math.cos(x * 0.37) * 6);
    ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    ctx.fillRect(x, 0, 2, 512);
  }

  // High-frequency crisp mineral granite aggregate speckle
  for (let i = 0; i < 16000; i++) {
    const x = (i * 137 + ((i >> 4) * 29)) % 512;
    const y = (i * 293 + ((i >> 3) * 17)) % 512;
    const v = 78 + ((i * 53) % 104);
    ctx.fillStyle = `rgba(${v},${v},${v},0.65)`;
    ctx.fillRect(x, y, 1, 1);
  }

  return finalizeTexture(c, 6, 6);
}
