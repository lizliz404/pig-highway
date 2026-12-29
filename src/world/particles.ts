/**
 * Rain Streaks, Puddle Splashes, Tailgate Sparks & Sweat Droplets (`src/world/particles.ts`).
 * Pure GPU-lightweight BufferGeometry systems with zero per-frame allocations!
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
  Euler,
  type Scene,
} from 'three';
import type { ArtStyle } from './style';

function createSoftDotTexture(): CanvasTexture {
  // Organic multi-puff wispy spray mist texture (zero ping-pong circles!)
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 128, 128);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 65; i++) {
    const a = (i * 2.399) % (Math.PI * 2);
    const rad = Math.pow((i * 0.37) % 1, 0.78) * 34;
    const px = 64 + Math.cos(a) * rad;
    const py = 64 + Math.sin(a) * rad;
    const pr = 12 + (i % 16);
    const alpha = 0.055 * (1 - rad / 52);
    const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  ctx.globalCompositeOperation = 'multiply';
  const mask = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  mask.addColorStop(0, '#fff');
  mask.addColorStop(0.55, '#888');
  mask.addColorStop(1, '#000');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createComicDotTexture(): CanvasTexture {
  // Dry-brush angular ink splatter / jagged shard alpha mask (ZERO ping-pong circles!)
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(10, 26);
  ctx.lineTo(38, 8);
  ctx.lineTo(54, 24);
  ctx.lineTo(42, 52);
  ctx.lineTo(14, 46);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,12,24,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createRippleRingTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 34, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(200,235,255,0.0)');
  grad.addColorStop(0.45, 'rgba(210,238,255,0.0)');
  grad.addColorStop(0.68, 'rgba(225,244,255,0.72)');
  grad.addColorStop(0.84, 'rgba(180,225,255,0.22)');
  grad.addColorStop(1.0, 'rgba(180,225,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

interface BurstParticle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  r: number; g: number; b: number;
  life: number; maxLife: number;
  gravity: number;
}

interface ShardParticle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; rz: number;
  vrx: number; vry: number; vrz: number;
  scale: number;
  life: number; maxLife: number;
}

const WITNESS_SHARD_HEX = [0xff2aa6, 0x1ff0ff, 0x26ff88, 0xfffef8, 0x0c0b12];

export class HighwayParticles {
  private readonly rainLines: LineSegments;
  private readonly rainPos: Float32Array;
  private readonly rainCount: number;

  private readonly burstPoints: Points;
  private readonly burstMat: PointsMaterial;
  private readonly realDotTex: CanvasTexture;
  private readonly comicDotTex: CanvasTexture;
  private readonly burstPos: Float32Array;
  private readonly burstCol: Float32Array;
  private readonly bursts: BurstParticle[] = [];
  private readonly maxBursts: number;

  // *The Witness* flat unlit neon geometric triangle confetti shards (`witness-vfx-01/03/04`)
  private readonly shardMesh: InstancedMesh;
  private readonly shards: ShardParticle[] = [];
  private readonly maxShards = 120;
  private readonly tmpMat = new Matrix4();
  private readonly tmpPos = new Vector3();
  private readonly tmpQuat = new Quaternion();
  private readonly tmpScale = new Vector3();
  private readonly tmpEuler = new Euler();
  private isComicStyle = false;

  private readonly splashRing: Mesh;
  private splashRingLife = 0;

  // Dynamic weather particle settings
  private precipMode: 'rain' | 'dust' | 'mist' = 'rain';
  private rainWindX = 0.22;
  private rainSpeed = 24.0;
  private splashColor: [number, number, number] = [0.72, 0.88, 1.0];

  constructor(scene: Scene, rainCount: number, maxBursts: number) {
    this.rainCount = rainCount;
    this.maxBursts = maxBursts;

    // 1. Rain streaks slanted slightly by forward speed
    this.rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      this.resetRainDrop(i, true);
    }
    const rainGeo = new BufferGeometry();
    rainGeo.setAttribute('position', new BufferAttribute(this.rainPos, 3));
    const rainMat = new LineBasicMaterial({
      color: 0xaec4db,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.rainLines = new LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);

    // 2. Dynamic splash / spark / sweat burst points
    this.burstPos = new Float32Array(maxBursts * 3);
    this.burstCol = new Float32Array(maxBursts * 3);
    const bGeo = new BufferGeometry();
    bGeo.setAttribute('position', new BufferAttribute(this.burstPos, 3));
    bGeo.setAttribute('color', new BufferAttribute(this.burstCol, 3));
    this.realDotTex = createSoftDotTexture();
    this.comicDotTex = createComicDotTexture();
    const bMat = new PointsMaterial({
      size: 0.17,
      map: this.realDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      blending: AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.burstMat = bMat;
    this.burstPoints = new Points(bGeo, bMat);
    this.burstPoints.frustumCulled = false;
    scene.add(this.burstPoints);

    // 3. Delicate soft-alpha water ripple ring on asphalt for the belly-flop splash!
    const ringGeo = new RingGeometry(0.1, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new MeshBasicMaterial({
      map: createRippleRingTexture(),
      color: 0xdff2ff,
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.splashRing = new Mesh(ringGeo, ringMat);
    this.splashRing.position.y = 0.03;
    scene.add(this.splashRing);

    // 4. Flat unlit neon geometric triangle confetti shards (*The Witness* witness-vfx-01/03/04!)
    const triGeo = new BufferGeometry();
    triGeo.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([
           0.14,  0.00, 0,
          -0.10, -0.09, 0,
          -0.08,  0.10, 0,
        ]),
        3,
      ),
    );
    const triMat = new MeshBasicMaterial({
      color: 0xffffff,
      side: DoubleSide,
      fog: false,
      transparent: true,
      opacity: 0.94,
    });
    this.shardMesh = new InstancedMesh(triGeo, triMat, this.maxShards);
    this.shardMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;
    this.shardMesh.count = 0;
    this.shardMesh.visible = false;
    const c = new Color();
    for (let i = 0; i < this.maxShards; i++) {
      c.setHex(WITNESS_SHARD_HEX[i % WITNESS_SHARD_HEX.length]);
      this.shardMesh.setColorAt(i, c);
    }
    if (this.shardMesh.instanceColor) this.shardMesh.instanceColor.needsUpdate = true;
    scene.add(this.shardMesh);
  }

  applyWeather(
    mode: 'rain' | 'dust' | 'mist',
    opacity: number,
    windX: number,
    fallSpeed: number,
    splashColor: [number, number, number],
    rainColorHex?: number,
    style: ArtStyle = 'real',
  ): void {
    const modeChanged = this.precipMode !== mode;
    this.precipMode = mode;
    this.rainWindX = windX;
    this.rainSpeed = fallSpeed;
    this.splashColor = splashColor;
    const isComic = style === 'comic';
    this.isComicStyle = isComic;
    this.shardMesh.visible = isComic;
    if (!isComic) {
      this.shards.length = 0;
      this.shardMesh.count = 0;
    }
    this.rainLines.visible = mode !== 'dust';
    if (modeChanged) {
      for (let i = 0; i < this.rainCount; i++) this.resetRainDrop(i, true);
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }
    const rm = this.rainLines.material as LineBasicMaterial;
    rm.opacity = opacity;
    rm.color.setHex(
      rainColorHex ?? (mode === 'dust' ? 0xffe8b8 : mode === 'mist' ? 0xd8e4ea : 0xaec4db),
    );
    this.burstMat.map = isComic ? this.comicDotTex : this.realDotTex;
    this.burstMat.blending = isComic ? NormalBlending : AdditiveBlending;
    this.burstMat.size = isComic ? 0.16 : 0.17;
    this.burstMat.opacity = isComic ? 0.85 : 0.48;
    this.burstMat.needsUpdate = true;
  }

  private resetRainDrop(i: number, randomY: boolean): void {
    const x = (Math.random() - 0.5) * 34;
    const y = randomY ? Math.random() * 18 : 16 + Math.random() * 4;
    const z = -65 + Math.random() * 88;
    const len = this.precipMode === 'rain' ? (0.75 + Math.random() * 0.72) : this.precipMode === 'dust' ? 0.14 : 0.28;
    const idx = i * 6;
    this.rainPos[idx] = x;
    this.rainPos[idx + 1] = y;
    this.rainPos[idx + 2] = z;
    this.rainPos[idx + 3] = x + this.rainWindX * 0.16;
    this.rainPos[idx + 4] = y - len;
    this.rainPos[idx + 5] = z + (this.precipMode === 'rain' ? 0.45 : 0.08);
  }

  emitSplash(x: number, y: number, z: number, count: number, power = 1.0, showRing = false): void {
    for (let i = 0; i < count; i++) {
      if (this.bursts.length >= this.maxBursts) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.6 + Math.random() * 4.8) * power;
      this.bursts.push({
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + 0.08,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(ang) * spd + this.rainWindX * 0.45,
        vy: (2.2 + Math.random() * 5.2) * power,
        vz: Math.sin(ang) * spd + 3.2,
        r: this.splashColor[0], g: this.splashColor[1], b: this.splashColor[2],
        life: 0, maxLife: 0.35 + Math.random() * 0.42,
        gravity: this.precipMode === 'dust' ? 9.5 : 15.5,
      });
    }
    if (showRing) {
      this.splashRing.position.set(x, 0.035, z);
      this.splashRing.scale.setScalar(1);
      this.splashRingLife = 0.62;
    }
    if (this.isComicStyle) {
      this.emitShards(x, y + 0.15, z, Math.max(2, Math.round(count * 0.45)), power);
    }
  }

  emitShards(x: number, y: number, z: number, count: number, power = 1.0): void {
    if (!this.isComicStyle) return;
    for (let i = 0; i < count; i++) {
      if (this.shards.length >= this.maxShards) this.shards.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = (2.2 + Math.random() * 5.8) * power;
      this.shards.push({
        x: x + (Math.random() - 0.5) * 0.9,
        y: y + Math.random() * 0.5,
        z: z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(ang) * spd,
        vy: (1.8 + Math.random() * 4.8) * power,
        vz: Math.sin(ang) * spd + 1.8,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        rz: Math.random() * Math.PI * 2,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 14,
        vrz: (Math.random() - 0.5) * 14,
        scale: 0.65 + Math.random() * 1.15,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.55,
      });
    }
  }

  emitSparks(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.bursts.length >= this.maxBursts) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 6.5;
      this.bursts.push({
        x, y, z,
        vx: Math.cos(ang) * spd,
        vy: 1.8 + Math.random() * 4.8,
        vz: Math.sin(ang) * spd + 4.5,
        r: 1.0, g: 0.65 + Math.random() * 0.3, b: 0.16,
        life: 0, maxLife: 0.25 + Math.random() * 0.35,
        gravity: 18.0,
      });
    }
  }

  emitSweat(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.bursts.length >= this.maxBursts) break;
      this.bursts.push({
        x: x + (Math.random() - 0.5) * 0.55,
        y: y + 0.3 + Math.random() * 0.25,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: (Math.random() - 0.5) * 3.8,
        vy: 1.6 + Math.random() * 3.0,
        vz: 4.5 + Math.random() * 3.5,
        r: 1.0, g: 0.58, b: 0.78,
        life: 0, maxLife: 0.3 + Math.random() * 0.25,
        gravity: 13.0,
      });
    }
  }

  update(dt: number, speed: number): void {
    // Skip rain vertex loop completely in dry sunny weather!
    if (this.rainLines.visible) {
      const fallSpeed = this.rainSpeed;
      const zPush = speed * (this.precipMode === 'rain' ? 0.65 : 0.25);
      const xPush = this.rainWindX;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        this.rainPos[idx] += xPush * dt;
        this.rainPos[idx + 3] += xPush * dt;
        this.rainPos[idx + 1] -= fallSpeed * dt;
        this.rainPos[idx + 4] -= fallSpeed * dt;
        this.rainPos[idx + 2] += zPush * dt;
        this.rainPos[idx + 5] += zPush * dt;
        if (this.rainPos[idx + 1] < 0 || this.rainPos[idx + 2] > 24 || this.rainPos[idx + 2] < -72 || Math.abs(this.rainPos[idx]) > 22) {
          this.resetRainDrop(i, false);
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Update burst particles
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const p = this.bursts[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += (p.vz + speed * 0.35) * dt;
      if (p.y < 0.02) {
        p.y = 0.02;
        p.vy *= -0.2;
      }
    }

    for (let i = 0; i < this.maxBursts; i++) {
      const pi = i * 3;
      if (i < this.bursts.length) {
        const p = this.bursts[i];
        const fade = 1 - p.life / p.maxLife;
        this.burstPos[pi] = p.x;
        this.burstPos[pi + 1] = p.y;
        this.burstPos[pi + 2] = p.z;
        this.burstCol[pi] = p.r * fade;
        this.burstCol[pi + 1] = p.g * fade;
        this.burstCol[pi + 2] = p.b * fade;
      } else {
        this.burstPos[pi + 1] = -999;
      }
    }
    this.burstPoints.geometry.attributes.position.needsUpdate = true;
    this.burstPoints.geometry.attributes.color.needsUpdate = true;

    // Update puddle splash ring
    if (this.splashRingLife > 0) {
      this.splashRingLife -= dt;
      const p = 1 - Math.max(0, this.splashRingLife / 0.62);
      this.splashRing.scale.setScalar(0.9 + p * 3.8);
      (this.splashRing.material as MeshBasicMaterial).opacity = (1 - p) * 0.42;
    } else {
      (this.splashRing.material as MeshBasicMaterial).opacity = 0;
    }

    // Update tumbling *The Witness* neon geometric triangle shards
    if (this.isComicStyle && this.shards.length > 0) {
      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          this.shards.splice(i, 1);
          continue;
        }
        s.vy -= 10.5 * dt;
        s.x += s.vx * dt;
        s.y = Math.max(0.05, s.y + s.vy * dt);
        s.z += (s.vz + speed * 0.25) * dt;
        s.rx += s.vrx * dt;
        s.ry += s.vry * dt;
        s.rz += s.vrz * dt;
      }
      this.shardMesh.count = this.shards.length;
      for (let i = 0; i < this.shards.length; i++) {
        const s = this.shards[i];
        const fade = Math.max(0.01, 1 - Math.pow(s.life / s.maxLife, 2.0));
        this.tmpPos.set(s.x, s.y, s.z);
        this.tmpEuler.set(s.rx, s.ry, s.rz);
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpScale.setScalar(s.scale * fade);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.shardMesh.setMatrixAt(i, this.tmpMat);
      }
      this.shardMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.shardMesh.count = 0;
    }
  }

  clearBursts(): void {
    this.bursts.length = 0;
    this.shards.length = 0;
    this.shardMesh.count = 0;
    this.splashRingLife = 0;
    (this.splashRing.material as MeshBasicMaterial).opacity = 0;
  }
}
