/**
 * Core Game State Machine — TRUE CONTINUOUS FREE-ROAM MOTORWAY PHYSICS (`src/game.ts`).
 * NO discrete 3-lane rail snapping! Player weaves continuously inside active lanes (`pigX ∈ [-5.75, +5.75]`)
 * using analog keyboard hold (`A/D`, `←/→`) or 1:1 mobile thumb glide (`touchTargetX`)!
 */
import {
  CLOSE_CALL_POINTS,
  INTRO_BUMP_TIME,
  INTRO_DROP_END,
  INTRO_ORBIT_END,
  INTRO_SLIDE_END,
  INTRO_TOTAL_DURATION,
  LANE_CENTERS,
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
  getWeatherPhysicsModifiers,
  samplePuddleFactor,
  stepContinuousLateral,
  type WeatherPhysicsModifiers,
  type WeightPhysicsProfile,
} from './sim/weightEngine';
import type { ObstacleKind } from './world/traffic';
import type { WeatherId } from './world/weather';

export type GamePhase = 'title' | 'intro_drop' | 'playing' | 'paused' | 'gameover';

export interface PersistentBest {
  bestMeters: number;
  lightestKg: number;
  bestClose: number;
}

export interface SpawnCommand {
  kind: ObstacleKind;
  x: number;
  z: number;
  seed: number;
}

export interface GameEvents {
  onBump?: () => void;
  onSplashImpact?: (x: number, z: number, power: number, ring: boolean) => void;
  onGuardrailScrape?: (x: number) => void;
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
    // ignore
  }
}

export class PigGameState {
  phase: GamePhase = 'title';
  simTime = 0;
  introTime = 0;
  hitstopTimer = 0;
  screenShake = 0;
  flashAlpha = 0;

  // Continuous free-roam kinematics (ZERO lane snapping!)
  pigX = -2.25;
  pigY = 1.24;
  pigZ = 6.55;
  latVel = 0;
  vertVel = 0;
  steerInput = 0;              // -1 .. +1 analog hold
  touchTargetX: number | null = null; // 1:1 mobile thumb position across motorway!
  isSkidding = false;
  isAirborne = false;
  isInPuddle = false;
  puddleDrag = 0;
  slideTimer = 0;
  slideBlend = 0;
  slideHeld = false;

  // Real physical weather coupling (`storm` puddle drag, `sunny` 1.35× sweat burn, `fog` 1.5× close bonus)
  activeWeather: WeatherId = 'twilight';
  get weatherMods(): WeatherPhysicsModifiers {
    return getWeatherPhysicsModifiers(this.activeWeather);
  }
  private puddleScrollAccum = 0;

  // Progression
  meters = 0;
  weightKg = START_WEIGHT_KG;
  closeCount = 0;
  currentSpeed = 19.5;
  worldScrollSpeed = -19.5;
  lastMilestoneKg = START_WEIGHT_KG;

  // Towering livestock semi-trailer choreography state (+Z driving during Title/Intro)
  truckX = -2.25;
  truckZ = 9.2;
  tailgateAngle = 0;
  truckBumpOffset = 0;
  orbitAngle = 0;
  introBumpFired = false;
  introSplashFired = false;
  introRevealSeeded = false;
  idleOinkTimer = 2.6;

  private spawnTimer = 0.65;
  private spawnSeed = 17;
  private lastOpenLaneIdx = -1;
  private waveCount = 0;

  best: PersistentBest = loadBest();
  private customStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void } | null = null;
  private saveEnabled = true;
  events: GameEvents = {};

  setStorage(storage: { getItem(key: string): string | null; setItem(key: string, value: string): void }): void {
    this.customStorage = storage;
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistentBest>;
      this.best = {
        bestMeters: Number.isFinite(parsed.bestMeters) ? Math.max(0, parsed.bestMeters!) : 0,
        lightestKg: Number.isFinite(parsed.lightestKg)
          ? Math.max(MIN_WEIGHT_KG, Math.min(START_WEIGHT_KG, parsed.lightestKg!))
          : START_WEIGHT_KG,
        bestClose: Number.isFinite(parsed.bestClose) ? Math.max(0, parsed.bestClose!) : 0,
      };
    } catch {
      // ignore corrupted save
    }
  }

  setSaveEnabled(enabled: boolean): void {
    this.saveEnabled = enabled;
  }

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
    this.steerInput = 0;
    this.touchTargetX = null;
    this.truckX = -2.25;
    this.truckZ = 9.2;
    this.tailgateAngle = 0;
    this.truckBumpOffset = 0;
    this.orbitAngle = 0;
    this.pigX = this.truckX;
    this.pigY = 1.48;
    this.pigZ = this.truckZ - 4.08;
    this.currentSpeed = 19.5;
    this.worldScrollSpeed = -19.5;
    this.isInPuddle = false;
    this.puddleDrag = 0;
  }

  setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') this.phase = 'paused';
    else if (!paused && this.phase === 'paused') this.phase = 'playing';
  }

  togglePause(): boolean {
    if (this.phase === 'playing') { this.phase = 'paused'; return true; }
    if (this.phase === 'paused') { this.phase = 'playing'; return false; }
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
    this.pigX = -2.25;
    this.pigY = 1.48;
    this.pigZ = 5.12;
    this.latVel = 0;
    this.vertVel = 0;
    this.steerInput = 0;
    this.touchTargetX = null;
    this.isAirborne = false;
    this.isInPuddle = false;
    this.puddleDrag = 0;
    this.slideTimer = 0;
    this.slideBlend = 0;
    this.slideHeld = false;
    this.truckX = -2.25;
    this.truckZ = 9.2;
    this.tailgateAngle = 0;
    this.truckBumpOffset = 0;
    this.orbitAngle = 0;
    this.currentSpeed = 19.5;
    this.worldScrollSpeed = -19.5;
    this.spawnTimer = 0.65;
    this.lastOpenLaneIdx = -1;
    this.waveCount = 0;
  }

  forcePlaying(weightKg = START_WEIGHT_KG, meters = 0): void {
    this.events.onClearObstacles?.();
    this.phase = 'playing';
    this.meters = meters;
    this.weightKg = Math.max(MIN_WEIGHT_KG, Math.min(START_WEIGHT_KG, weightKg));
    this.lastMilestoneKg = Math.ceil(this.weightKg / 20) * 20;
    this.pigX = -1.6;
    this.pigY = 0;
    this.pigZ = 0;
    this.latVel = 0;
    this.vertVel = 0;
    this.steerInput = 0;
    this.touchTargetX = null;
    this.isAirborne = false;
    this.slideTimer = 0;
    this.slideBlend = 0;
    this.truckZ = 280;
    this.orbitAngle = Math.PI;
    this.currentSpeed = this.physics.forwardSpeed;
    this.worldScrollSpeed = this.currentSpeed;
    this.spawnTimer = 0.25;
    this.lastOpenLaneIdx = -1;
    this.waveCount = 0;
  }

  setSteerInput(val: number): void {
    this.steerInput = Math.max(-1, Math.min(1, val));
  }

  setTouchTargetX(x: number | null): void {
    this.touchTargetX = x;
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
    this.flashAlpha = 0.55;
    this.steerInput = 0;
    this.touchTargetX = null;

    if (this.saveEnabled) {
      const m = Math.round(this.meters);
      if (m > this.best.bestMeters) this.best.bestMeters = m;
      if (this.weightKg < this.best.lightestKg) this.best.lightestKg = Math.round(this.weightKg);
      if (this.closeCount > this.best.bestClose) this.best.bestClose = this.closeCount;
      if (this.customStorage) {
        try { this.customStorage.setItem(STORAGE_KEY, JSON.stringify(this.best)); } catch { /* ignore */ }
      } else {
        saveBest(this.best);
      }
    }

    this.events.onCrash?.();
  }

  registerCloseCall(tag: 'close' | 'under_semi' | 'vault', x: number, y: number): void {
    const isSpecial = tag === 'under_semi' || tag === 'vault';
    const basePts = isSpecial ? UNDER_SEMI_POINTS : CLOSE_CALL_POINTS;
    const pts = Math.round(basePts * this.weatherMods.closeCallBonusMult);
    const burn = isSpecial ? WEIGHT_BURN_UNDER_SEMI : WEIGHT_BURN_CLOSE_CALL;
    this.closeCount += pts;
    this.burnWeight(burn);
    this.screenShake = Math.max(this.screenShake, isSpecial ? 0.25 : 0.14);
    this.hitstopTimer = Math.max(this.hitstopTimer, isSpecial ? 0.04 : 0.022);
    this.events.onCloseCall?.(pts, tag, burn, x, y);
  }

  burnWeight(kg: number): void {
    const prev = this.weightKg;
    const scaledKg = kg * this.weatherMods.burnRateMult;
    this.weightKg = Math.max(MIN_WEIGHT_KG, this.weightKg - scaledKg);
    const milestones: Array<{ kg: number; label: string }> = [
      { kg: 120, label: '120 KG · LIGHTER' },
      { kg: 105, label: '105 KG · HURDLE UNLOCKED' },
      { kg: 90, label: '90 KG · GRIP UP' },
      { kg: 75, label: '75 KG · VAULT UNLOCKED' },
      { kg: 55, label: '55 KG · TURBO HOG' },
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
      this.truckZ = 9.2;
      this.tailgateAngle = 0;
      this.truckBumpOffset = 0;
      this.orbitAngle = 0;
      this.pigX = this.truckX;
      this.pigY = 1.48;
      this.pigZ = this.truckZ - 4.08;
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
        this.pigY = 1.48 + this.truckBumpOffset * 1.3;
        this.pigZ = this.truckZ - 4.08;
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
        this.truckZ = 9.2 + accelT * accelT * 21.0;

        if (t < INTRO_DROP_END) {
          const p = (t - INTRO_BUMP_TIME) / (INTRO_DROP_END - INTRO_BUMP_TIME);
          this.pigZ = 5.12 * (1 - p);
          // High unmistakable comedic arc tumbling out of the towering semi tailgate!
          this.pigY = 1.48 * (1 - p) + Math.sin(p * Math.PI) * 1.95;
          this.pigX = -2.25;
          this.orbitAngle = p * 0.52;
          this.worldScrollSpeed = -19.5 * (1 - p * 0.65);
        } else if (t < INTRO_SLIDE_END) {
          if (!this.introSplashFired) {
            this.introSplashFired = true;
            this.screenShake = 0.48;
            this.flashAlpha = 0.16;
            this.events.onSplashImpact?.(this.pigX, 0, 1.15, true);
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
        this.pigX = -1.6;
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

    // Active continuous free-roam motorway loop + real weather physics!
    const prof = this.physics;
    const wMods = this.weatherMods;
    const puddleF = !this.isAirborne
      ? samplePuddleFactor(this.pigX, this.puddleScrollAccum, wMods.wetness, wMods.puddleThreshold)
      : 0;
    this.isInPuddle = puddleF > 0.28 && wMods.puddleDragFactor > 0;
    this.puddleDrag = puddleF * wMods.puddleDragFactor;
    this.currentSpeed = prof.forwardSpeed * (1 - this.puddleDrag);
    this.worldScrollSpeed = this.currentSpeed;
    const dm = this.currentSpeed * dt;
    this.puddleScrollAccum += dm;
    this.meters += dm;
    this.burnWeight(dm * WEIGHT_BURN_PER_METER);

    if (this.truckZ < 280) this.truckZ += dt * 36;

    const nextLat = stepContinuousLateral(
      this.pigX,
      this.latVel,
      this.steerInput,
      this.touchTargetX,
      prof,
      dt,
    );
    this.pigX = nextLat.x;
    this.latVel = nextLat.vel;
    this.isSkidding = nextLat.isSkidding && !this.isAirborne;
    if (nextLat.hitGuardrail) {
      this.screenShake = Math.max(this.screenShake, 0.22);
      this.events.onGuardrailScrape?.(this.pigX);
    }

    if (this.isAirborne || this.pigY > 0) {
      this.vertVel -= prof.gravity * dt;
      this.pigY += this.vertVel * dt;
      if (this.pigY <= 0) {
        this.pigY = 0;
        this.vertVel = 0;
        this.isAirborne = false;
        this.events.onSplashImpact?.(this.pigX, 0, 0.62, false);
      }
    }

    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    const slideTarget = this.isSliding && !this.isAirborne ? 1 : 0;
    this.slideBlend += (slideTarget - this.slideBlend) * Math.min(1, dt * prof.slideTransitionRate);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave(prof);
      // ~1.6× denser oncoming motorway flow (never leaving huge empty deserts)
      this.spawnTimer = (1.02 / prof.trafficIntensity) + Math.random() * 0.22;
    }

    return dt;
  }

  /**
   * Dense, Fair, Rotating Motorway Traffic Spawner:
   * - Cycles open gap lane so camping ANY single lane (center or outer ±4.8m!) gets swept.
   * - Outer-lane vehicles and roadwork closures sweep right across `ROAD_HALF_PLAYABLE_X` (`±5.75m`).
   * - Every wave guarantees at least 1 passable lane (never a 4-lane impossible unjumpable wall).
   */
  private spawnWave(prof: WeightPhysicsProfile): void {
    const zBase = -124;
    const rng = (): number => {
      this.spawnSeed = (this.spawnSeed * 1664525 + 1013904223) >>> 0;
      return (this.spawnSeed >>> 8) / 16777216;
    };

    const pickGapLane = (): number => {
      let idx = Math.floor(rng() * LANE_CENTERS.length);
      if (idx === this.lastOpenLaneIdx) {
        idx = (idx + 1 + Math.floor(rng() * (LANE_CENTERS.length - 1))) % LANE_CENTERS.length;
      }
      this.lastOpenLaneIdx = idx;
      return idx;
    };

    const jitter = () => (rng() - 0.5) * 0.34;
    const waveType = this.waveCount++ % 5;

    // Pattern 0 & 3: 3-lane moving wall leaving 1 rotating gap lane (zero camping!)
    if (waveType === 0 || waveType === 3) {
      const gapIdx = pickGapLane();
      for (let i = 0; i < LANE_CENTERS.length; i++) {
        if (i === gapIdx) continue;
        const r = rng();
        const kind: ObstacleKind = r < 0.28 ? 'semi' : r < 0.58 ? 'van' : 'sedan';
        const stagger = kind === 'semi' ? 0 : (i - 1.5) * 2.2 - rng() * 4.5;
        this.events.onSpawn?.({
          kind,
          x: LANE_CENTERS[i] + jitter() * (kind === 'semi' ? 0.35 : 0.7),
          z: zBase + stagger,
          seed: this.spawnSeed++,
        });
      }
      return;
    }

    // Pattern 1: Heavy semi / livestock canyon squeeze flanking an outer edge!
    if (waveType === 1) {
      const gapIdx = pickGapLane();
      const outerSides = [0, 3];
      for (const idx of outerSides) {
        if (idx === gapIdx) continue;
        const bigKind: ObstacleKind = rng() < 0.35 ? 'livestock' : 'semi';
        this.events.onSpawn?.({
          kind: bigKind,
          x: LANE_CENTERS[idx],
          z: zBase - (idx === 3 ? 5.5 : 0),
          seed: this.spawnSeed++,
        });
      }
      const midIdx = rng() < 0.5 ? 1 : 2;
      if (midIdx !== gapIdx) {
        this.events.onSpawn?.({
          kind: rng() < 0.45 ? 'van' : 'sedan',
          x: LANE_CENTERS[midIdx] + jitter(),
          z: zBase - 9.0,
          seed: this.spawnSeed++,
        });
      }
      return;
    }

    // Pattern 2: Outer-lane roadwork closure (directly kills shoulder hugging!) + fast oncoming traffic
    if (waveType === 2) {
      const closeLeft = rng() < 0.5;
      const closedIdx = closeLeft ? 0 : 3;
      const closedX = LANE_CENTERS[closedIdx];
      this.events.onSpawn?.({ kind: 'barrier', x: closedX, z: zBase, seed: this.spawnSeed++ });
      this.events.onSpawn?.({ kind: 'cones', x: closedX, z: zBase + 10.5, seed: this.spawnSeed++ });
      const innerBlockIdx = closeLeft ? 1 : 2;
      this.events.onSpawn?.({
        kind: rng() < 0.5 ? 'semi' : 'van',
        x: LANE_CENTERS[innerBlockIdx] + jitter() * 0.4,
        z: zBase - 8.5,
        seed: this.spawnSeed++,
      });
      if (prof.trafficIntensity > 1.15) {
        const oppIdx = closeLeft ? 3 : 0;
        this.events.onSpawn?.({
          kind: 'sedan',
          x: LANE_CENTERS[oppIdx] + jitter() * 0.5,
          z: zBase - 4.0,
          seed: this.spawnSeed++,
        });
      }
      this.lastOpenLaneIdx = closeLeft ? 2 : 1;
      return;
    }

    // Pattern 4: High-speed sedan/van convoy pack filling 3 lanes staggered!
    const gapIdx = pickGapLane();
    const order = [0, 1, 2, 3].filter((i) => i !== gapIdx);
    const keepCount = prof.trafficIntensity > 1.2 ? 3 : 2;
    for (let k = 0; k < keepCount; k++) {
      const idx = order[k];
      const kind: ObstacleKind = rng() < 0.32 ? 'van' : 'sedan';
      this.events.onSpawn?.({
        kind,
        x: LANE_CENTERS[idx] + jitter(),
        z: zBase - k * 6.0,
        seed: this.spawnSeed + k,
      });
    }
  }
}
