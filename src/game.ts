/**
 * Core Game State Machine, Physics, Fair Wave Spawner & LocalStorage (`src/game.ts`).
 * Manages:
 * - title (pig bouncing inside livestock truck trailer)
 * - intro_drop (seamless Subway Surfers-style bump → latch snap → slow-mo tumble → splash → camera whip!)
 * - playing (weight-loss morphing, inertia steering, hop, belly-slide, close calls, fair oncoming traffic)
 * - gameover (stats summary + instant retry)
 */
import {
  CLOSE_CALL_POINTS,
  INTRO_BUMP_TIME,
  INTRO_DROP_END,
  INTRO_SLIDE_END,
  INTRO_TOTAL_DURATION,
  LANE_CENTERS,
  LANE_COUNT,
  MIN_WEIGHT_KG,
  START_WEIGHT_KG,
  STORAGE_KEY,
  UNDER_SEMI_POINTS,
  WEIGHT_BURN_CLOSE_CALL,
  WEIGHT_BURN_PER_METER,
  WEIGHT_BURN_UNDER_SEMI,
  getFatness,
  getForwardSpeed,
  getJumpParams,
  getLateralSpring,
  getSlideDuration,
} from './config';
import type { ObstacleKind } from './world/traffic';

export type GamePhase = 'title' | 'intro_drop' | 'playing' | 'gameover';

export interface PersistentBest {
  bestMeters: number;
  lightestKg: number;
  bestClose: number;
}

export interface SpawnCommand {
  kind: ObstacleKind;
  lane: number;
  z: number;
  seed: number;
}

export interface GameEvents {
  onBump?: () => void;
  onSplashImpact?: (x: number, z: number, power: number, ring: boolean) => void;
  onJump?: () => void;
  onSlide?: () => void;
  onCloseCall?: (points: number, isSemi: boolean, kgLost: number, x: number, y: number) => void;
  onMilestone?: (kg: number) => void;
  onCrash?: () => void;
  onIdleOink?: () => void;
  onSpawn?: (cmd: SpawnCommand) => void;
  onClearObstacles?: () => void;
}

function loadBest(): PersistentBest {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestMeters: 0, lightestKg: START_WEIGHT_KG, bestClose: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistentBest>;
    return {
      bestMeters: Number.isFinite(parsed.bestMeters) ? Math.max(0, parsed.bestMeters!) : 0,
      lightestKg: Number.isFinite(parsed.lightestKg) ? Math.max(MIN_WEIGHT_KG, Math.min(START_WEIGHT_KG, parsed.lightestKg!)) : START_WEIGHT_KG,
      bestClose: Number.isFinite(parsed.bestClose) ? Math.max(0, parsed.bestClose!) : 0,
    };
  } catch {
    return { bestMeters: 0, lightestKg: START_WEIGHT_KG, bestClose: 0 };
  }
}

function saveBest(b: PersistentBest): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(b));
  } catch {
    // ignore private-browsing quota errors
  }
}

export class PigGameState {
  phase: GamePhase = 'title';
  simTime = 0;
  introTime = 0;
  hitstopTimer = 0;
  screenShake = 0;
  flashAlpha = 0;

  // Player pig kinematics
  targetLane = 2; // starts slightly right of center (matches truck position!)
  pigX = LANE_CENTERS[2];
  pigY = 0;
  pigZ = 0;
  latVel = 0;
  vertVel = 0;
  isAirborne = false;
  slideTimer = 0;
  slideBlend = 0;
  slideHeld = false;

  // Progression
  meters = 0;
  weightKg = START_WEIGHT_KG;
  closeCount = 0;
  currentSpeed = 19.5;
  lastMilestoneKg = START_WEIGHT_KG;

  // Truck choreography state (title + intro_drop)
  truckX = LANE_CENTERS[2];
  truckZ = -5.6;
  tailgateAngle = 0;
  truckBumpOffset = 0;
  introBumpFired = false;
  introSplashFired = false;
  idleOinkTimer = 2.6;

  // Wave spawner state
  private spawnTimer = 0.65;
  private spawnSeed = 17;
  private sweatTimer = 0;

  best: PersistentBest = loadBest();
  events: GameEvents = {};

  get fatness(): number {
    return getFatness(this.weightKg);
  }

  get isSliding(): boolean {
    return this.slideTimer > 0 || this.slideHeld;
  }

  startIntroDrop(): void {
    if (this.phase === 'intro_drop') return;
    this.events.onClearObstacles?.();
    this.phase = 'intro_drop';
    this.introTime = 0;
    this.introBumpFired = false;
    this.introSplashFired = false;
    this.hitstopTimer = 0;
    this.screenShake = 0;
    this.flashAlpha = 0;

    // Reset stats
    this.meters = 0;
    this.weightKg = START_WEIGHT_KG;
    this.lastMilestoneKg = START_WEIGHT_KG;
    this.closeCount = 0;
    this.targetLane = 2;
    this.pigX = 2.05;
    this.pigY = 1.24; // inside truck bed!
    this.pigZ = -6.55;
    this.latVel = 0;
    this.vertVel = 0;
    this.isAirborne = false;
    this.slideTimer = 0;
    this.slideBlend = 0;
    this.slideHeld = false;
    this.truckX = 2.05;
    this.truckZ = -8.4;
    this.tailgateAngle = 0;
    this.truckBumpOffset = 0;
    this.currentSpeed = 19.5;
    this.spawnTimer = 1.05;
  }

  /** Instant skip straight into active gameplay (also handy for restart / debug) */
  forcePlaying(weightKg = START_WEIGHT_KG, meters = 0): void {
    this.events.onClearObstacles?.();
    this.phase = 'playing';
    this.meters = meters;
    this.weightKg = Math.max(MIN_WEIGHT_KG, Math.min(START_WEIGHT_KG, weightKg));
    this.lastMilestoneKg = Math.ceil(this.weightKg / 20) * 20;
    this.targetLane = 1;
    this.pigX = LANE_CENTERS[1];
    this.pigY = 0;
    this.pigZ = 0;
    this.latVel = 0;
    this.vertVel = 0;
    this.isAirborne = false;
    this.slideTimer = 0;
    this.slideBlend = 0;
    this.truckZ = -180;
    this.currentSpeed = getForwardSpeed(this.weightKg, this.meters);
    this.spawnTimer = 0.25;
  }

  steer(deltaLane: number): void {
    if (this.phase !== 'playing') return;
    this.targetLane = Math.max(0, Math.min(LANE_COUNT - 1, this.targetLane + deltaLane));
  }

  jump(): void {
    if (this.phase !== 'playing') return;
    if (this.isAirborne) return;
    const jp = getJumpParams(this.weightKg);
    this.vertVel = jp.velocity;
    this.isAirborne = true;
    this.slideTimer = 0;
    this.events.onJump?.();
  }

  triggerSlide(): void {
    if (this.phase !== 'playing') return;
    if (this.isAirborne) {
      // Fast slam straight into wet belly slide!
      this.vertVel = Math.min(this.vertVel, -18.5);
    }
    this.slideTimer = getSlideDuration(this.weightKg);
    this.events.onSlide?.();
  }

  setSlideHeld(held: boolean): void {
    this.slideHeld = held;
    if (held && this.phase === 'playing' && this.slideTimer <= 0.05) {
      this.slideTimer = 0.22;
      this.events.onSlide?.();
    }
  }

  triggerCrash(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'gameover';
    this.screenShake = 0.85;
    this.flashAlpha = 0.72;

    const m = Math.round(this.meters);
    if (m > this.best.bestMeters) this.best.bestMeters = m;
    if (this.weightKg < this.best.lightestKg) this.best.lightestKg = Math.round(this.weightKg);
    if (this.closeCount > this.best.bestClose) this.best.bestClose = this.closeCount;
    saveBest(this.best);

    this.events.onCrash?.();
  }

  registerCloseCall(isSemiSlide: boolean, x: number, y: number): void {
    const pts = isSemiSlide ? UNDER_SEMI_POINTS : CLOSE_CALL_POINTS;
    const burn = isSemiSlide ? WEIGHT_BURN_UNDER_SEMI : WEIGHT_BURN_CLOSE_CALL;
    this.closeCount += pts;
    this.burnWeight(burn);
    this.screenShake = Math.max(this.screenShake, isSemiSlide ? 0.28 : 0.16);
    this.hitstopTimer = Math.max(this.hitstopTimer, isSemiSlide ? 0.045 : 0.025);
    this.events.onCloseCall?.(pts, isSemiSlide, burn, x, y);
  }

  burnWeight(kg: number): void {
    const prev = this.weightKg;
    this.weightKg = Math.max(MIN_WEIGHT_KG, this.weightKg - kg);
    // Milestone chimes every 20 kg lost (120, 100, 80, 60!)
    const thresholds = [120, 100, 80, 60];
    for (const th of thresholds) {
      if (prev > th && this.weightKg <= th && this.lastMilestoneKg > th) {
        this.lastMilestoneKg = th;
        this.events.onMilestone?.(th);
      }
    }
  }

  /** Step game simulation; returns effective scaled dt for world/animation sync */
  step(rawDt: number): number {
    const dt = Math.min(rawDt, 0.05);
    this.simTime += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 2.2);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return dt * 0.15;
    }

    if (this.phase === 'title') {
      this.currentSpeed = 19.5;
      this.truckX = 2.05;
      this.truckZ = -8.4;
      this.tailgateAngle = 0;
      this.truckBumpOffset = 0;
      this.pigX = this.truckX;
      this.pigY = 1.24;
      this.pigZ = this.truckZ + 1.85;
      this.idleOinkTimer -= dt;
      if (this.idleOinkTimer <= 0) {
        this.idleOinkTimer = 3.2 + Math.random() * 2.6;
        this.events.onIdleOink?.();
      }
      return dt;
    }

    if (this.phase === 'intro_drop') {
      // Brief comedic slow-mo peak during mid-air flying-pig tumble!
      const inSlowMo = this.introTime > 0.62 && this.introTime < 1.04;
      const effDt = inSlowMo ? dt * 0.42 : dt;
      this.introTime += effDt;
      const t = this.introTime;

      if (t < INTRO_BUMP_TIME) {
        // Truck hits pothole bump right before tailgate snaps!
        const bp = t / INTRO_BUMP_TIME;
        this.truckBumpOffset = Math.sin(bp * Math.PI * 2.2) * 0.22 * (1 - bp * 0.3);
        this.pigY = 1.02 + this.truckBumpOffset * 1.4;
        this.pigZ = this.truckZ + 2.05;
        this.tailgateAngle = 0;
      } else {
        if (!this.introBumpFired) {
          this.introBumpFired = true;
          this.screenShake = 0.34;
          this.events.onBump?.();
        }
        // Tailgate snaps violently open as a ramp (0 -> ~1.62 rad)
        const gateT = Math.min(1, (t - INTRO_BUMP_TIME) / 0.22);
        this.tailgateAngle = 1.68 * (1 - Math.pow(1 - gateT, 3));
        this.truckBumpOffset *= 0.85;

        // Truck accelerates away down the wet twilight highway!
        const accelT = t - INTRO_BUMP_TIME;
        this.truckZ = -8.4 - accelT * accelT * 18.5;

        if (t < INTRO_DROP_END) {
          // Hilarious backwards parabolic tumbling arc onto wet asphalt!
          const p = (t - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME);
          this.pigZ = -5.6 + p * 5.6; // travels toward z = 0
          this.pigY = (1 - p) * 1.18 + Math.sin(p * Math.PI) * 1.85;
          this.pigX = 2.05;
        } else if (t < INTRO_SLIDE_END) {
          if (!this.introSplashFired) {
            this.introSplashFired = true;
            this.screenShake = 0.52;
            this.flashAlpha = 0.22;
            this.events.onSplashImpact?.(this.pigX, 0, 1.35, true);
          }
          // Belly slide & spin recovery onto trotters
          const sp = (t - INTRO_DROP_END) / (INTRO_SLIDE_END - INTRO_DROP_END);
          this.pigY = 0;
          this.pigZ = 0;
          this.pigX = 2.05 - sp * 0.45;
        } else {
          // Scrambles up onto all four trotters right as camera whips behind curly tail!
          this.pigY = 0;
          this.pigZ = 0;
        }
      }

      if (t >= INTRO_TOTAL_DURATION) {
        this.phase = 'playing';
        this.targetLane = 2;
        this.pigX = LANE_CENTERS[2] - 0.4;
        this.pigY = 0;
        this.pigZ = 0;
        this.spawnTimer = 0.35;
      }
      return effDt;
    }

    if (this.phase === 'gameover') {
      this.currentSpeed = Math.max(0, this.currentSpeed - dt * 26);
      return dt;
    }

    // Active playing loop!
    this.currentSpeed = getForwardSpeed(this.weightKg, this.meters);
    const dm = this.currentSpeed * dt;
    this.meters += dm;
    this.burnWeight(dm * WEIGHT_BURN_PER_METER);

    // Keep hero livestock truck vanishing down the highway ahead
    if (this.truckZ > -260) {
      this.truckZ -= dt * 32;
    }

    // Weight-dependent lateral spring steering!
    const targetX = LANE_CENTERS[this.targetLane];
    const spring = getLateralSpring(this.weightKg);
    const force = (targetX - this.pigX) * spring.stiffness - this.latVel * spring.damping;
    this.latVel += force * dt;
    this.pigX += this.latVel * dt;

    // Vertical hop / gravity
    const jp = getJumpParams(this.weightKg);
    if (this.isAirborne || this.pigY > 0) {
      this.vertVel -= jp.gravity * dt;
      this.pigY += this.vertVel * dt;
      if (this.pigY <= 0) {
        this.pigY = 0;
        this.vertVel = 0;
        this.isAirborne = false;
        this.events.onSplashImpact?.(this.pigX, 0, 0.72, false);
      }
    }

    // Slide timer & blend
    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }
    const slideTarget = this.isSliding && !this.isAirborne ? 1 : 0;
    const blendRate = 14 + (1 - this.fatness) * 10; // leaner pig snaps in/out faster!
    this.slideBlend += (slideTarget - this.slideBlend) * Math.min(1, dt * blendRate);

    // Subtle puddle tire spray / sweat timer
    this.sweatTimer -= dt;
    if (this.sweatTimer <= 0) {
      this.sweatTimer = 0.08 + this.fatness * 0.05;
    }

    // Fair obstacle wave spawner
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      // Slightly faster cadence as pig shrinks & speeds up
      const intensity = Math.min(1, this.meters / 1200 + (1 - this.fatness) * 0.35);
      this.spawnTimer = 1.65 - intensity * 0.58 + Math.random() * 0.35;
    }

    return dt;
  }

  /** Always guarantees at least one clean escape / slide / jump lane! */
  private spawnWave(): void {
    const zBase = -118;
    const difficulty = Math.min(1, this.meters / 900);
    const lanes = [0, 1, 2, 3];
    // Fisher-Yates shuffle
    for (let i = lanes.length - 1; i > 0; i--) {
      this.spawnSeed = (this.spawnSeed * 1664525 + 1013904223) >>> 0;
      const j = this.spawnSeed % (i + 1);
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    // Pattern choice:
    // 30% chance to feature a dramatic slideable High-Clearance Semi-Trailer!
    const roll = ((this.spawnSeed >>> 4) % 100) / 100;
    if (roll < 0.30) {
      const semiLane = lanes[0];
      this.events.onSpawn?.({ kind: 'semi', lane: semiLane, z: zBase, seed: this.spawnSeed++ });
      // Block 1-2 other lanes with sedans/cones, leave >= 1 lane fully open
      const extra = difficulty > 0.35 ? 2 : 1;
      for (let i = 1; i <= extra; i++) {
        const k: ObstacleKind = (this.spawnSeed + i) % 3 === 0 ? 'cones' : 'sedan';
        this.events.onSpawn?.({ kind: k, lane: lanes[i], z: zBase - (i * 6), seed: this.spawnSeed++ });
      }
      return;
    }

    if (roll < 0.52) {
      // Jumpable roadwork cones row across 1-2 lanes + flanking van/sedan
      this.events.onSpawn?.({ kind: 'cones', lane: lanes[0], z: zBase, seed: this.spawnSeed++ });
      if (difficulty > 0.25) {
        this.events.onSpawn?.({ kind: 'cones', lane: lanes[1], z: zBase, seed: this.spawnSeed++ });
      }
      this.events.onSpawn?.({ kind: 'van', lane: lanes[2], z: zBase - 5, seed: this.spawnSeed++ });
      return;
    }

    if (roll < 0.62) {
      // Occasional livestock truck easter egg!
      this.events.onSpawn?.({ kind: 'livestock', lane: lanes[0], z: zBase, seed: this.spawnSeed++ });
      this.events.onSpawn?.({ kind: 'sedan', lane: lanes[2], z: zBase - 9, seed: this.spawnSeed++ });
      return;
    }

    // Classic oncoming highway traffic wave (max 3 blocked lanes, ALWAYS >= 1 wide open lane!)
    const blockCount = difficulty > 0.48 ? 3 : 2;
    for (let i = 0; i < blockCount; i++) {
      const pick = (this.spawnSeed + i * 7) % 10;
      const kind: ObstacleKind = pick < 5 ? 'sedan' : pick < 8 ? 'van' : 'cones';
      this.events.onSpawn?.({
        kind,
        lane: lanes[i],
        z: zBase - i * 4.5,
        seed: this.spawnSeed + i,
      });
    }
  }
}
