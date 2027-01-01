/**
 * Pure Non-Linear / Exponential Weight-Physics Engine (`src/sim/weightEngine.ts`).
 * ZERO DOM, ZERO Three.js, ZERO localStorage dependencies.
 *
 * Drives CONTINUOUS free-roam motorway physics (`pigX ∈ [-7.2, +7.2]`):
 * - Normalized leanness L = clamp((START_WEIGHT_KG - kg) / (START_WEIGHT_KG - MIN_WEIGHT_KG), 0, 1)
 * - Heavy boar drift inertia & wide wet-asphalt turn radius at 140 kg
 * - Exponentially tightening lateral acceleration, wet grip & body width (0.54m -> 0.26m)
 *   so leaner pigs thread tight 1m gaps between oncoming trucks!
 * - 3 discrete jump clearance tiers (`HOP` / `HURDLE` <= 105 kg / `VAULT` <= 75 kg)
 */

export const START_WEIGHT_KG = 140;
export const MIN_WEIGHT_KG = 52;
export const WEIGHT_SPAN_KG = START_WEIGHT_KG - MIN_WEIGHT_KG; // 88 kg

export const ROAD_HALF_PLAYABLE_X = 5.75; // strictly inside active 4 lanes — zero safe shoulder cheat corridor!
export const JUMP_TIER_2_KG = 105;
export const JUMP_TIER_3_KG = 75;

export type JumpTier = 1 | 2 | 3;

export interface WeightPhysicsProfile {
  weightKg: number;
  leanness: number;        // 0.0 (140 kg) -> 1.0 (52 kg)
  fatness: number;         // 1.0 -> 0.0

  // Continuous free-roam steering & wet-asphalt drift inertia
  lateralAccel: number;    // m/s^2 holding A/D (16.5 heavy drift -> 46.0 razor snap!)
  lateralMaxSpeed: number; // m/s max sideways weave speed (6.8 -> 13.8)
  lateralGrip: number;     // exponential friction/drag when releasing or reversing (2.4 -> 8.8!)
  driftSkidThreshold: number; // latVel ratio where wet hooves throw skid spray
  leanMaxRad: number;      // comedic heavy body roll -> crisp carve

  // Jump clearance tiers
  jumpTier: JumpTier;
  jumpTierLabel: string;
  jumpVelocity: number;
  gravity: number;
  estimatedPeakY: number;

  // Hitbox & belly-slide envelope (non-linear gap threading!)
  standHalfW: number;      // 0.54 m chubby -> 0.26 m sleek
  standHeight: number;     // 1.12 m tall -> 0.90 m crouched athletic
  slideHeight: number;     // 0.60 m fat belly -> 0.36 m pancake slide
  slideDurationSec: number;
  slideTransitionRate: number;

  // Tempo & escalation
  baseForwardSpeed: number;
  forwardSpeed: number;
  trafficIntensity: number;
  trotCadence: number;
}

export function clampWeightKg(weightKg: number): number {
  if (!Number.isFinite(weightKg)) return START_WEIGHT_KG;
  return Math.max(MIN_WEIGHT_KG, Math.min(START_WEIGHT_KG, weightKg));
}

export function getLeanness(weightKg: number): number {
  return (START_WEIGHT_KG - clampWeightKg(weightKg)) / WEIGHT_SPAN_KG;
}

export function getFatness(weightKg: number): number {
  return 1 - getLeanness(weightKg);
}

export function getJumpTier(weightKg: number): { tier: JumpTier; label: string } {
  const kg = clampWeightKg(weightKg);
  if (kg <= JUMP_TIER_3_KG) return { tier: 3, label: 'VAULT' };
  if (kg <= JUMP_TIER_2_KG) return { tier: 2, label: 'HURDLE' };
  return { tier: 1, label: 'HOP' };
}

export function getWeightTierLabel(weightKg: number): string {
  const kg = clampWeightKg(weightKg);
  if (kg >= 122) return 'HEAVY BOAR';
  if (kg >= 105) return 'CHONK DRIFT';
  if (kg >= 82) return 'HURDLE TRIM';
  if (kg >= 64) return 'VAULT SPRINTER';
  return 'TURBO HOG';
}

export function evaluateWeightPhysics(weightKg: number, meters = 0): WeightPhysicsProfile {
  const kg = clampWeightKg(weightKg);
  const L = getLeanness(kg);
  const F = 1 - L;
  const safeMeters = Math.max(0, Number.isFinite(meters) ? meters : 0);

  // Exponential continuous steering & wet-asphalt grip (`pow(L, 1.8)`)!
  const lateralAccel = 16.5 + Math.pow(L, 1.8) * 29.5;     // 16.5 -> 46.0 m/s^2
  const lateralMaxSpeed = 6.8 + Math.pow(L, 1.35) * 7.0;   // 6.8 -> 13.8 m/s
  const lateralGrip = 2.4 + Math.pow(L, 1.65) * 6.4;       // 2.4 slippery boar -> 8.8 rally grip!
  const driftSkidThreshold = 0.55 + L * 0.25;
  const leanMaxRad = 0.36 - Math.pow(L, 1.15) * 0.22;

  // 3-tier jump clearance curves
  const jt = getJumpTier(kg);
  const tierBonusVel = jt.tier === 3 ? 0.85 : jt.tier === 2 ? 0.42 : 0;
  const jumpVelocity = 8.8 + Math.pow(L, 1.2) * 3.15 + tierBonusVel;
  const gravity = 28.0 + Math.pow(L, 1.1) * 1.4;
  const estimatedPeakY = (jumpVelocity * jumpVelocity) / (2 * gravity);

  // Non-linear body width & crouch height (threading tight gaps!)
  const standHalfW = 0.54 - Math.pow(L, 1.25) * 0.28;   // 0.54 -> 0.26 m
  const standHeight = 1.12 - Math.pow(L, 1.2) * 0.22;   // 1.12 -> 0.90 m
  const slideHeight = 0.60 - Math.pow(L, 1.35) * 0.24;  // 0.60 -> 0.36 m
  const slideDurationSec = 0.72 + Math.pow(L, 0.9) * 0.20;
  const slideTransitionRate = 10.5 + Math.pow(L, 1.4) * 17.5;

  // Highway tempo synced to agility
  const baseForwardSpeed = 18.0 + Math.pow(L, 1.35) * 15.5;
  const enduranceRamp = Math.min(8.5, Math.pow(safeMeters / 400, 0.85) * 2.1);
  const forwardSpeed = baseForwardSpeed + enduranceRamp;
  const trafficIntensity = 1.0 + Math.pow(L, 1.25) * 0.58 + Math.min(0.35, safeMeters / 2200);
  const trotCadence = 1.0 + L * 1.1;

  return {
    weightKg: kg,
    leanness: L,
    fatness: F,
    lateralAccel,
    lateralMaxSpeed,
    lateralGrip,
    driftSkidThreshold,
    leanMaxRad,
    jumpTier: jt.tier,
    jumpTierLabel: jt.label,
    jumpVelocity,
    gravity,
    estimatedPeakY,
    standHalfW,
    standHeight,
    slideHeight,
    slideDurationSec,
    slideTransitionRate,
    baseForwardSpeed,
    forwardSpeed,
    trafficIntensity,
    trotCadence,
  };
}

/**
 * Step continuous free-roam analog lateral physics with drift inertia & guardrail bounds!
 * When `touchTargetX !== null`, tracks 1:1 continuous thumb slide through weight-dependent grip!
 */
export function stepContinuousLateral(
  x: number,
  vel: number,
  steerInput: number, // -1 .. +1 keyboard analog hold
  touchTargetX: number | null,
  profile: WeightPhysicsProfile,
  dt: number,
): { x: number; vel: number; hitGuardrail: boolean; isSkidding: boolean } {
  let nextVel = vel;

  if (touchTargetX !== null) {
    // 1:1 responsive thumb glide filtered by pig weight inertia (feels buttery yet heavy at 140 kg!)
    const clampedTarget = Math.max(-ROAD_HALF_PLAYABLE_X, Math.min(ROAD_HALF_PLAYABLE_X, touchTargetX));
    const gain = 8.5 + Math.pow(profile.leanness, 1.5) * 18.0;
    const desiredVel = Math.max(-profile.lateralMaxSpeed * 1.35, Math.min(profile.lateralMaxSpeed * 1.35, (clampedTarget - x) * gain));
    const blend = Math.min(1, dt * (6.5 + Math.pow(profile.leanness, 1.4) * 14.0));
    nextVel = vel + (desiredVel - vel) * blend;
  } else {
    const inp = Math.max(-1, Math.min(1, steerInput));
    if (Math.abs(inp) > 0.01) {
      // Extra drift lag when reversing direction at heavy weight!
      const reversing = Math.sign(inp) !== Math.sign(vel) && Math.abs(vel) > 0.8;
      const accelMult = reversing ? (0.85 + profile.leanness * 0.65) : 1.0;
      nextVel += inp * profile.lateralAccel * accelMult * dt;
      nextVel = Math.max(-profile.lateralMaxSpeed, Math.min(profile.lateralMaxSpeed, nextVel));
    } else {
      // Exponential wet-asphalt grip decay (140 kg keeps drifting; 52 kg stops on a dime!)
      nextVel *= Math.exp(-profile.lateralGrip * dt);
      if (Math.abs(nextVel) < 0.04) nextVel = 0;
    }
  }

  let nextX = x + nextVel * dt;
  let hitGuardrail = false;
  const maxX = ROAD_HALF_PLAYABLE_X - profile.standHalfW * 0.6;
  if (nextX > maxX) {
    nextX = maxX;
    if (nextVel > 2.0) hitGuardrail = true;
    nextVel = -Math.max(0.85, nextVel * 0.32);
  } else if (nextX < -maxX) {
    nextX = -maxX;
    if (nextVel < -2.0) hitGuardrail = true;
    nextVel = Math.max(0.85, -nextVel * 0.32);
  }

  const isSkidding = Math.abs(nextVel) > profile.lateralMaxSpeed * profile.driftSkidThreshold;
  return { x: nextX, vel: nextVel, hitGuardrail, isSkidding };
}

export function canClearObstacle(pigY: number, obstacleTopY: number, footMargin = 0.10): boolean {
  return pigY + footMargin >= obstacleTopY;
}

/** Check if pig can physically thread a gap between two oncoming vehicles! */
export function canFitThroughGap(profile: WeightPhysicsProfile, gapWidthMeters: number): boolean {
  return gapWidthMeters > profile.standHalfW * 2;
}

/** Real physical weather modifiers tied directly to simulation physics! */
export interface WeatherPhysicsModifiers {
  /** Multiplier on weight burn rate (Sunny heat = 1.35× faster sweat burn!). */
  burnRateMult: number;
  /** Multiplier on close-call / under-slide bonus (Fog low visibility = 1.5×!). */
  closeCallBonusMult: number;
  /** Max speed drag when splashing through standing rain puddles (Storm = 0.18!). */
  puddleDragFactor: number;
  /** Road wetness (0..1) controlling puddle formation. */
  wetness: number;
  /** Puddle noise threshold matching the visual road shader. */
  puddleThreshold: number;
}

export function getWeatherPhysicsModifiers(weatherId: 'storm' | 'twilight' | 'sunny' | 'fog'): WeatherPhysicsModifiers {
  switch (weatherId) {
    case 'storm':
      return { burnRateMult: 1.0, closeCallBonusMult: 1.15, puddleDragFactor: 0.18, wetness: 0.98, puddleThreshold: 0.30 };
    case 'twilight':
      return { burnRateMult: 1.0, closeCallBonusMult: 1.0, puddleDragFactor: 0.10, wetness: 0.80, puddleThreshold: 0.45 };
    case 'sunny':
      return { burnRateMult: 1.35, closeCallBonusMult: 1.0, puddleDragFactor: 0.0, wetness: 0.05, puddleThreshold: 0.92 };
    case 'fog':
      return { burnRateMult: 1.0, closeCallBonusMult: 1.5, puddleDragFactor: 0.05, wetness: 0.36, puddleThreshold: 0.62 };
  }
}

/** Deterministic standing-puddle sampler matching `road.ts` so splashing slows speed physically! */
export function samplePuddleFactor(x: number, scrollDist: number, wetness: number, threshold: number): number {
  if (wetness < 0.25) return 0;
  const rx = x * 0.21;
  const ry = -scrollDist * 0.075;
  const n =
    Math.sin(rx * 2.7 + ry * 1.9) * 0.35 +
    Math.sin(rx * 5.3 - ry * 3.1 + 1.4) * 0.25 +
    Math.cos(rx * 1.4 + ry * 4.2 + 2.7) * 0.40;
  const field = 0.5 + 0.5 * n;
  if (field <= threshold) return 0;
  return Math.min(1, ((field - threshold) / 0.18) * wetness);
}
