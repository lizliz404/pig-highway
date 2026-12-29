/**
 * Core Game State Machine, 180° Orbit Intro, Fair Wave Spawner & LocalStorage (`src/game.ts`).
 *
 * Spatial choreography:
 * - Title: Livestock truck drives toward +Z, camera sits behind its rear bumper (-Z) looking toward +Z.
 * - Intro Drop: Tailgate snaps open -> pig tumbles backwards toward -Z -> lands/skids at z = 0 ->
 *   camera smoothly orbits 180° around the pig (`orbitAngle`: 0 -> PI) ending behind the pig (+Z)
 *   facing straight INTO oncoming highway traffic rushing from -Z toward +Z!
 * - Playing: Driven by pure non-linear exponential `src/sim/weightEngine.ts` (140 kg -> 52 kg).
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
  targetLane = 2;
  pigX = 2.05;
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
  currentSpeed = 19.5;     // pig forward magnitude (m/s)
  worldScrollSpeed = -19.5; // signed road scroll (+Z when pig runs -Z into traffic; -Z during title truck chase!)
  lastMilestoneKg = START_WEIGHT_KG;

  // Truck choreography state (driving toward +Z during title/intro!)
  truckX = 2.05;
  truckZ = 8.4;
  tailgateAngle = 0;
  truckBumpOffset = 0;
  orbitAngle = 0; // 0 rad (behind truck at -Z looking +Z) -> PI rad (behind pig at +Z looking -Z!)
  introBumpFired = false;
  introSplashFired = false;
  introRevealSeeded = false;
  idleOinkTimer = 2.6;

  private spawnTimer = 0.65;
  private spawnSeed = 17;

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
    this.pigZ = 6.55; // inside truck rear deck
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
    this.truckZ = 280; // safely out of view ahead in +Z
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
    if (this.phase !== 'playing') return;
    if (this.isAirborne) return;
    const p = this.physics;
    this.vertVel = p.jumpVelocity;
    this.isAirborne = true;
    this.slideTimer = 0;
    this.events.onJump?.();
  }

  triggerSlide(): void {
    if (this.phase !== 'playing') return;
    if (this.isAirborne) {
      this.vertVel = Math.min(this.vertVel, -18.5);
    }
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
    this.flashAlpha = 0.65;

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
    // Unlock callouts at exact exponential tier thresholds (105 kg HURDLE, 75 kg VAULT) + 120/60!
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
      this.worldScrollSpeed = -19.5; // road rushes toward -Z beneath truck moving toward +Z!
      this.truckX = -2.25; // sits on RIGHT side of screen when looking +Z -> leaves HIGHWAY PIG sign 100% clear!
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
        this.pigZ = this.truckZ - 1.85;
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

        // Truck accelerates away down +Z!
        const accelT = t - INTRO_BUMP_TIME;
        this.truckZ = 8.4 + accelT * accelT * 20.0;

        if (t < INTRO_DROP_END) {
          // Hilarious backwards parabolic tumble toward z = 0 (-Z from truck!)
          const p = (t - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME);
          this.pigZ = 5.6 * (1 - p);
          this.pigY = (1 - p) * 1.18 + Math.sin(p * Math.PI) * 1.85;
          this.pigX = -2.25;
          // Gently begin orbiting (0 -> 22°) during drop!
          this.orbitAngle = p * 0.38;
          this.worldScrollSpeed = -19.5 * (1 - p * 0.65);
        } else if (t < INTRO_SLIDE_END) {
          if (!this.introSplashFired) {
            this.introSplashFired = true;
            this.screenShake = 0.52;
            this.flashAlpha = 0.20;
            this.events.onSplashImpact?.(this.pigX, 0, 1.35, true);
          }
          const sp = (t - INTRO_DROP_END) / (INTRO_SLIDE_END - INTRO_DROP_END);
          this.pigY = 0;
          this.pigZ = 0;
          this.pigX = -2.25 + sp * 0.65;
          // Continue smooth 180° orbit sweep (22° -> 72°!)
          this.orbitAngle = 0.38 + sp * 0.88;
          // Decelerate to brief skid stop right around the side profile reveal!
          this.worldScrollSpeed = -6.8 * (1 - sp);
        } else {
          if (!this.introRevealSeeded) {
            this.introRevealSeeded = true;
            this.events.onSeedOncomingReveal?.();
          }
          // Dramatic final whip of the 180° orbit around the pig (72° -> 180°)!
          const op = Math.min(1, (t - INTRO_SLIDE_END) / (INTRO_ORBIT_END - INTRO_SLIDE_END));
          const ease = 1 - Math.pow(1 - op, 3);
          this.orbitAngle = 1.26 + ease * (Math.PI - 1.26);
          this.pigY = 0;
          this.pigZ = 0;
          // Reverses road smoothly from 0 -> +18.0 m/s as pig bolts straight into oncoming traffic!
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

    // Active playing loop — driven by pure exponential `weightEngine`!
    const prof = this.physics;
    this.currentSpeed = prof.forwardSpeed;
    this.worldScrollSpeed = this.currentSpeed;
    const dm = this.currentSpeed * dt;
    this.meters += dm;
    this.burnWeight(dm * WEIGHT_BURN_PER_METER);

    // Keep hero livestock truck vanishing down +Z behind player
    if (this.truckZ < 280) {
      this.truckZ += dt * 36;
    }

    // Exponential lateral spring steering!
    const targetX = LANE_CENTERS[this.targetLane];
    const nextLat = stepLateralSpring(this.pigX, this.latVel, targetX, prof, dt);
    this.pigX = nextLat.x;
    this.latVel = nextLat.vel;

    // Non-linear 3-tier hop & gravity!
    if (this.isAirborne || this.pigY > 0) {
      this.vertVel -= prof.gravity * dt;
      this.pigY += this.vertVel * dt;
      if (this.pigY <= 0) {
        this.pigY = 0;
        this.vertVel = 0;
        this.isAirborne = false;
        this.events.onSplashImpact?.(this.pigX, 0, 0.68, false);
      }
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }
    const slideTarget = this.isSliding && !this.isAirborne ? 1 : 0;
    this.slideBlend += (slideTarget - this.slideBlend) * Math.min(1, dt * prof.slideTransitionRate);

    // Fair obstacle wave spawner escalates non-linearly with `trafficIntensity`!
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave(prof);
      this.spawnTimer = (1.72 / prof.trafficIntensity) + Math.random() * 0.28;
    }

    return dt;
  }

  private spawnWave(prof: WeightPhysicsProfile): void {
    const zBase = -118;
    const lanes = [0, 1, 2, 3];
    for (let i = lanes.length - 1; i > 0; i--) {
      this.spawnSeed = (this.spawnSeed * 1664525 + 1013904223) >>> 0;
      const j = this.spawnSeed % (i + 1);
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const roll = ((this.spawnSeed >>> 4) % 100) / 100;
    if (roll < 0.30) {
      this.events.onSpawn?.({ kind: 'semi', lane: lanes[0], z: zBase, seed: this.spawnSeed++ });
      const extra = prof.trafficIntensity > 1.25 ? 2 : 1;
      for (let i = 1; i <= extra; i++) {
        const k: ObstacleKind = (this.spawnSeed + i) % 3 === 0 ? 'cones' : 'sedan';
        this.events.onSpawn?.({ kind: k, lane: lanes[i], z: zBase - i * 6, seed: this.spawnSeed++ });
      }
      return;
    }

    if (roll < 0.52) {
      this.events.onSpawn?.({ kind: 'cones', lane: lanes[0], z: zBase, seed: this.spawnSeed++ });
      if (prof.trafficIntensity > 1.15) {
        this.events.onSpawn?.({ kind: 'cones', lane: lanes[1], z: zBase, seed: this.spawnSeed++ });
      }
      this.events.onSpawn?.({ kind: 'van', lane: lanes[2], z: zBase - 5, seed: this.spawnSeed++ });
      return;
    }

    if (roll < 0.62) {
      this.events.onSpawn?.({ kind: 'livestock', lane: lanes[0], z: zBase, seed: this.spawnSeed++ });
      this.events.onSpawn?.({ kind: 'sedan', lane: lanes[2], z: zBase - 9, seed: this.spawnSeed++ });
      return;
    }

    const blockCount = prof.trafficIntensity > 1.32 ? 3 : 2;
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
