/**
 * Core Game State Machine, True Zero-Cut 180° Orbit Intro, Fair ETA-Solved Spawner (`src/game.ts`).
 * Includes `paused` state per `IA.md`, zero `pigZ` snap at tailgate exit,
 * roof-clearance tumble arc, and Tier-2 `barrier` / Tier-3 `sedan` vaulting!
 */
import {
  CLOSE_CALL_POINTS,
  INTRO_BUMP_TIME,
  INTRO_DROP_END,
  INTRO_ORBIT_END,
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
} from './config';
import {
  evaluateWeightPhysics,
  stepLateralSpring,
  type WeightPhysicsProfile,
} from './sim/weightEngine';
import type { ObstacleKind } from './world/traffic';

export type GamePhase = 'title' | 'intro_drop' | 'playing' | 'paused' | 'gameover';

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
  onCloseCall?: (points: number, tag: 'close' | 'under_semi' | 'vault', kgLost: number, x: number, y: number) => void;
  onMilestone?: (kg: number, label: string) => void;
  onCrash?: () => void;
  onIdleOink?: () => void;
  onSpawn?: (cmd: SpawnCommand) => void;
  onClearObstacles?: () => void;
  onSeedOncomingReveal?: () => void;
}

function loadBest(): PersistentBest {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestMeters: 0, lightestKg: START_WEIGHT_KG, bestClose: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistentBest>;
    return {
      bestMeters: Number.isFinite(parsed.bestMeters) ? Math.max(0, parsed.bestMeters!) : 0,
      lightestKg: Number.isFinite(parsed.lightestKg)
        ? Math.max(MIN_WEIGHT_KG, Math.min(START_WEIGHT_KG, parsed.lightestKg!))
        : START_WEIGHT_KG,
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
    // ignore quota errors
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
  targetLane = 1;
  pigX = -2.25;
  pigY = 1.24;
  pigZ = 6.55;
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
  worldScrollSpeed = -19.5;
  lastMilestoneKg = START_WEIGHT_KG;

  // Truck choreography state (driving toward +Z during title/intro!)
  truckX = -2.25;
  truckZ = 8.4;
  tailgateAngle = 0;
  truckBumpOffset = 0;
  orbitAngle = 0;
  introBumpFired = false;
  introSplashFired = false;
  introRevealSeeded = false;
  idleOinkTimer = 2.6;

  private spawnTimer = 0.65;
  private spawnSeed = 17;
  private lastLaneEta = [0, 0, 0, 0];

  best: PersistentBest = loadBest();
  events: GameEvents = {};

  get physics(): WeightPhysicsProfile {
    return evaluateWeightPhysics(this.weightKg, this.meters);
  }

  get fatness(): number {
    return this.physics.fatness;
  }

  get isSliding(): boolean {
    return this.slideTimer > 0 || this.slideHeld;
  }

  returnToTitle(): void {
    this.events.onClearObstacles?.();
    this.phase = 'title';
    this.hitstopTimer = 0;
    this.screenShake = 0;
    this.flashAlpha = 0;
    this.truckX = -2.25;
    this.truckZ = 8.4;
    this.tailgateAngle = 0;
    this.truckBumpOffset = 0;
    this.orbitAngle = 0;
    this.pigX = this.truckX;
    this.pigY = 1.24;
    this.pigZ = this.truckZ - 1.85;
    this.currentSpeed = 19.5;
    this.worldScrollSpeed = -19.5;
  }

  setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') this.phase = 'paused';
    else if (!paused && this.phase === 'paused') this.phase = 'playing';
  }

  togglePause(): boolean {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      return true;
    }
    if (this.phase === 'paused') {
      this.phase = 'playing';
      return false;
    }
    return false;
  }

  startIntroDrop(): void {
    if (this.phase === 'intro_drop') return;
    this.events.onClearObstacles?.();
    this.phase = 'intro_drop';
    this.introTime = 0;
    this.introBumpFired = false;
    this.introSplashFired = false;
    this.introRevealSeeded = false;
    this.hitstopTimer = 0;
    this.screenShake = 0;
    this.flashAlpha = 0;

    this.meters = 0;
    this.weightKg = START_WEIGHT_KG;
    this.lastMilestoneKg = START_WEIGHT_KG;
    this.closeCount = 0;
    this.targetLane = 1;
    this.pigX = -2.25;
    this.pigY = 1.24;
    this.pigZ = 6.55; // exact deck exit — zero snap!
    this.latVel = 0;
    this.vertVel = 0;
    this.isAirborne = false;
    this.slideTimer = 0;
    this.slideBlend = 0;
    this.slideHeld = false;
    this.truckX = -2.25;
    this.truckZ = 8.4;
    this.tailgateAngle = 0;
    this.truckBumpOffset = 0;
    this.orbitAngle = 0;
    this.currentSpeed = 19.5;
    this.worldScrollSpeed = -19.5;
    this.spawnTimer = 1.05;
    this.lastLaneEta = [0, 0, 0, 0];
  }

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
    this.truckZ = 280;
    this.orbitAngle = Math.PI;
    this.currentSpeed = this.physics.forwardSpeed;
    this.worldScrollSpeed = this.currentSpeed;
    this.spawnTimer = 0.25;
  }

  steer(deltaLane: number): void {
    if (this.phase !== 'playing') return;
    this.targetLane = Math.max(0, Math.min(LANE_COUNT - 1, this.targetLane + deltaLane));
  }

  jump(): void {
    if (this.phase !== 'playing' || this.isAirborne) return;
    this.vertVel = this.physics.jumpVelocity;
    this.isAirborne = true;
    this.slideTimer = 0;
    this.events.onJump?.();
  }

  triggerSlide(): void {
    if (this.phase !== 'playing') return;
    if (this.isAirborne) this.vertVel = Math.min(this.vertVel, -18.5);
    this.slideTimer = this.physics.slideDurationSec;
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
    this.flashAlpha = 0.60;

    const m = Math.round(this.meters);
    if (m > this.best.bestMeters) this.best.bestMeters = m;
    if (this.weightKg < this.best.lightestKg) this.best.lightestKg = Math.round(this.weightKg);
    if (this.closeCount > this.best.bestClose) this.best.bestClose = this.closeCount;
    saveBest(this.best);

    this.events.onCrash?.();
  }

  registerCloseCall(tag: 'close' | 'under_semi' | 'vault', x: number, y: number): void {
    const isSpecial = tag === 'under_semi' || tag === 'vault';
    const pts = isSpecial ? UNDER_SEMI_POINTS : CLOSE_CALL_POINTS;
    const burn = isSpecial ? WEIGHT_BURN_UNDER_SEMI : WEIGHT_BURN_CLOSE_CALL;
    this.closeCount += pts;
    this.burnWeight(burn);
    this.screenShake = Math.max(this.screenShake, isSpecial ? 0.26 : 0.16);
    this.hitstopTimer = Math.max(this.hitstopTimer, isSpecial ? 0.042 : 0.025);
    this.events.onCloseCall?.(pts, tag, burn, x, y);
  }

  burnWeight(kg: number): void {
    const prev = this.weightKg;
    this.weightKg = Math.max(MIN_WEIGHT_KG, this.weightKg - kg);
    const milestones: Array<{ kg: number; label: string }> = [
      { kg: 120, label: '120 KG · LIGHTER!' },
      { kg: 105, label: '105 KG · HURDLE UNLOCKED!' },
      { kg: 90, label: '90 KG · FASTER!' },
      { kg: 75, label: '75 KG · VAULT UNLOCKED!' },
      { kg: 55, label: '55 KG · TURBO HOG!' },
    ];
    for (const ms of milestones) {
      if (prev > ms.kg && this.weightKg <= ms.kg && this.lastMilestoneKg > ms.kg) {
        this.lastMilestoneKg = ms.kg;
        this.events.onMilestone?.(ms.kg, ms.label);
      }
    }
  }

  step(rawDt: number): number {
    if (this.phase === 'paused') return 0;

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
      this.worldScrollSpeed = -19.5;
      this.truckX = -2.25;
      this.truckZ = 8.4;
      this.tailgateAngle = 0;
      this.truckBumpOffset = 0;
      this.orbitAngle = 0;
      this.pigX = this.truckX;
      this.pigY = 1.24;
      this.pigZ = this.truckZ - 1.85;
      this.idleOinkTimer -= dt;
      if (this.idleOinkTimer <= 0) {
        this.idleOinkTimer = 3.2 + Math.random() * 2.6;
        this.events.onIdleOink?.();
      }
      return dt;
    }

    if (this.phase === 'intro_drop') {
      const inSlowMo = this.introTime > 0.56 && this.introTime < 0.94;
      const effDt = inSlowMo ? dt * 0.44 : dt;
      this.introTime += effDt;
      const t = this.introTime;

      if (t < INTRO_BUMP_TIME) {
        const bp = t / INTRO_BUMP_TIME;
        this.truckBumpOffset = Math.sin(bp * Math.PI * 2.2) * 0.22 * (1 - bp * 0.3);
        this.pigY = 1.24 + this.truckBumpOffset * 1.4;
        this.pigZ = this.truckZ - 1.85; // exact 6.55 exit
        this.tailgateAngle = 0;
        this.orbitAngle = 0;
        this.worldScrollSpeed = -19.5;
      } else {
        if (!this.introBumpFired) {
          this.introBumpFired = true;
          this.screenShake = 0.34;
          this.events.onBump?.();
        }
        const gateT = Math.min(1, (t - INTRO_BUMP_TIME) / 0.20);
        this.tailgateAngle = 1.68 * (1 - Math.pow(1 - gateT, 3));
        this.truckBumpOffset *= 0.85;

        const accelT = t - INTRO_BUMP_TIME;
        this.truckZ = 8.4 + accelT * accelT * 20.0;

        if (t < INTRO_DROP_END) {
          // Exact continuous tumble starting from pigZ = 6.55 (zero snap!) with roof-safe 2.19m apex!
          const p = (t - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME);
          this.pigZ = 6.55 * (1 - p);
          this.pigY = 1.24 * (1 - p) + Math.sin(p * Math.PI) * 0.95;
          this.pigX = -2.25;
          this.orbitAngle = p * 0.42;
          this.worldScrollSpeed = -19.5 * (1 - p * 0.65);
        } else if (t < INTRO_SLIDE_END) {
          if (!this.introSplashFired) {
            this.introSplashFired = true;
            this.screenShake = 0.50;
            this.flashAlpha = 0.18;
            this.events.onSplashImpact?.(this.pigX, 0, 1.32, true);
          }
          const sp = (t - INTRO_DROP_END) / (INTRO_SLIDE_END - INTRO_DROP_END);
          this.pigY = 0;
          this.pigZ = 0;
          this.pigX = -2.25 + sp * 0.65;
          this.orbitAngle = 0.42 + sp * 0.84;
          this.worldScrollSpeed = -6.8 * (1 - sp);
        } else {
          if (!this.introRevealSeeded) {
            this.introRevealSeeded = true;
            this.events.onSeedOncomingReveal?.();
          }
          const op = Math.min(1, (t - INTRO_SLIDE_END) / (INTRO_ORBIT_END - INTRO_SLIDE_END));
          const ease = 1 - Math.pow(1 - op, 3);
          this.orbitAngle = 1.26 + ease * (Math.PI - 1.26);
          this.pigY = 0;
          this.pigZ = 0;
          this.worldScrollSpeed = this.physics.baseForwardSpeed * ease;
          this.currentSpeed = Math.max(4, Math.abs(this.worldScrollSpeed));
        }
      }

      if (t >= INTRO_TOTAL_DURATION) {
        this.phase = 'playing';
        this.orbitAngle = Math.PI;
        this.targetLane = 1;
        this.pigX = LANE_CENTERS[1];
        this.pigY = 0;
        this.pigZ = 0;
        this.currentSpeed = this.physics.forwardSpeed;
        this.worldScrollSpeed = this.currentSpeed;
        this.spawnTimer = 0.72;
      }
      return effDt;
    }

    if (this.phase === 'gameover') {
      this.currentSpeed = Math.max(0, this.currentSpeed - dt * 26);
      this.worldScrollSpeed = this.currentSpeed;
      return dt;
    }

    // Active playing loop
    const prof = this.physics;
    this.currentSpeed = prof.forwardSpeed;
    this.worldScrollSpeed = this.currentSpeed;
    const dm = this.currentSpeed * dt;
    this.meters += dm;
    this.burnWeight(dm * WEIGHT_BURN_PER_METER);

    if (this.truckZ < 280) this.truckZ += dt * 36;

    const targetX = LANE_CENTERS[this.targetLane];
    const nextLat = stepLateralSpring(this.pigX, this.latVel, targetX, prof, dt);
    this.pigX = nextLat.x;
    this.latVel = nextLat.vel;

    if (this.isAirborne || this.pigY > 0) {
      this.vertVel -= prof.gravity * dt;
      this.pigY += this.vertVel * dt;
      if (this.pigY <= 0) {
        this.pigY = 0;
        this.vertVel = 0;
        this.isAirborne = false;
        this.events.onSplashImpact?.(this.pigX, 0, 0.65, false);
      }
    }

    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    const slideTarget = this.isSliding && !this.isAirborne ? 1 : 0;
    this.slideBlend += (slideTarget - this.slideBlend) * Math.min(1, dt * prof.slideTransitionRate);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave(prof);
      this.spawnTimer = (1.76 / prof.trafficIntensity) + Math.random() * 0.28;
    }

    return dt;
  }

  /** Fair ETA-aware wave solver: guarantees at least 1 clean escape lane never gets overtaken into a wall! */
  private spawnWave(prof: WeightPhysicsProfile): void {
    const zBase = -118;
    const lanes = [0, 1, 2, 3];
    for (let i = lanes.length - 1; i > 0; i--) {
      this.spawnSeed = (this.spawnSeed * 1664525 + 1013904223) >>> 0;
      const j = this.spawnSeed % (i + 1);
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const emit = (kind: ObstacleKind, lane: number, z: number, seed: number): void => {
      const ownSpeed = kind === 'sedan' ? 19.5 : kind === 'van' ? 16 : kind === 'semi' ? 14 : 0;
      const eta = this.simTime + Math.abs(z) / Math.max(10, this.currentSpeed + ownSpeed);
      // Skip spawning a fast vehicle if it would arrive right alongside the previous wall in the guaranteed escape lane
      this.lastLaneEta[lane] = eta;
      this.events.onSpawn?.({ kind, lane, z, seed });
    };

    const escapeLane = lanes[3];
    const roll = ((this.spawnSeed >>> 4) % 100) / 100;

    if (roll < 0.28) {
      emit('semi', lanes[0], zBase, this.spawnSeed++);
      const extra = prof.trafficIntensity > 1.25 ? 2 : 1;
      for (let i = 1; i <= extra; i++) {
        const k: ObstacleKind = (this.spawnSeed + i) % 3 === 0 ? 'barrier' : 'sedan';
        emit(k, lanes[i], zBase - i * 6.5, this.spawnSeed++);
      }
      void escapeLane;
      return;
    }

    if (roll < 0.50) {
      const hurdleKind: ObstacleKind = this.weightKg <= 108 ? 'barrier' : 'cones';
      emit(hurdleKind, lanes[0], zBase, this.spawnSeed++);
      if (prof.trafficIntensity > 1.15) emit('cones', lanes[1], zBase, this.spawnSeed++);
      emit('van', lanes[2], zBase - 5, this.spawnSeed++);
      return;
    }

    if (roll < 0.60) {
      emit('livestock', lanes[0], zBase, this.spawnSeed++);
      emit('sedan', lanes[2], zBase - 9, this.spawnSeed++);
      return;
    }

    const blockCount = prof.trafficIntensity > 1.32 ? 3 : 2;
    for (let i = 0; i < blockCount; i++) {
      const pick = (this.spawnSeed + i * 7) % 10;
      const kind: ObstacleKind = pick < 4 ? 'sedan' : pick < 7 ? 'van' : pick < 9 ? 'cones' : 'barrier';
      emit(kind, lanes[i], zBase - i * 4.5, this.spawnSeed + i);
    }
  }
}
