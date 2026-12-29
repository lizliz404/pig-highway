/**
 * Pure Non-Linear / Exponential Weight-Physics Engine (`src/sim/weightEngine.ts`).
 * ZERO DOM, ZERO Three.js, ZERO localStorage dependencies.
 *
 * Normalized leanness L = clamp((START_WEIGHT_KG - kg) / (START_WEIGHT_KG - MIN_WEIGHT_KG), 0, 1).
 * Drives power-law steering inertia, 3 discrete jump clearance tiers,
 * shrinking collision/belly-slide envelopes, forward highway tempo, and traffic pressure.
 */

export const START_WEIGHT_KG = 140;
export const MIN_WEIGHT_KG = 52;
export const WEIGHT_SPAN_KG = START_WEIGHT_KG - MIN_WEIGHT_KG; // 88 kg

export const JUMP_TIER_2_KG = 105; // unlocks clearing low highway bumpers/barriers
export const JUMP_TIER_3_KG = 75;  // unlocks high athletic vault over tall hazards

export type JumpTier = 1 | 2 | 3;

export interface WeightPhysicsProfile {
  weightKg: number;
  leanness: number;        // 0.0 (140 kg heavy boar) -> 1.0 (52 kg shredded turbo-hog)
  fatness: number;         // 1.0 -> 0.0 (inverse of leanness for morph rigs)

  // Non-linear steering & drift inertia
  steeringStiffness: number; // spring k (62 drifting barge -> 230 razor-sharp sprinter)
  steeringDamping: number;   // damping c (9.2 overshoot wobble -> 24.8 locked-in snap)
  turnInLagSec: number;      // effective response time constant
  leanMaxRad: number;        // comedic heavy body roll -> tight race-car bank

  // Jump clearance tiers (exponentially lighter takeoff!)
  jumpTier: JumpTier;
  jumpTierLabel: string;
  jumpVelocity: number;      // m/s upward impulse
  gravity: number;           // m/s^2 downward pull
  estimatedPeakY: number;    // v^2 / (2g) exact apex clearance height (m)

  // Hitbox & belly-slide envelope (non-linear squeeze!)
  standHalfW: number;        // 0.54 m chubby -> 0.26 m sleek
  standHeight: number;       // 1.12 m tall -> 0.90 m crouched athletic
  slideHeight: number;       // 0.60 m fat belly -> 0.36 m pancake slide
  slideDurationSec: number;
  slideTransitionRate: number;

  // Tempo & traffic escalation (agility fuels high-skill flow!)
  baseForwardSpeed: number;  // 18.0 m/s -> 33.5 m/s before distance ramp
  forwardSpeed: number;      // includes gentle endurance ramp
  trafficIntensity: number;  // 1.0x -> 1.85x spawn tempo multiplier
  trotCadence: number;       // 1.0x lumbering waddle -> 2.1x frantic gallop
}

export function clampWeightKg(weightKg: number): number {
  if (!Number.isFinite(weightKg)) return START_WEIGHT_KG;
  return Math.max(MIN_WEIGHT_KG, Math.min(START_WEIGHT_KG, weightKg));
}

export function getLeanness(weightKg: number): number {
  const kg = clampWeightKg(weightKg);
  return (START_WEIGHT_KG - kg) / WEIGHT_SPAN_KG;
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

/**
 * Evaluate the complete non-linear physical state for a pig at `weightKg` and `meters`.
 */
export function evaluateWeightPhysics(weightKg: number, meters = 0): WeightPhysicsProfile {
  const kg = clampWeightKg(weightKg);
  const L = getLeanness(kg);
  const F = 1 - L;
  const safeMeters = Math.max(0, Number.isFinite(meters) ? meters : 0);

  // Power-law steering: feels heavy/wobbly early, snaps exponentially tighter past 90 kg!
  const steeringStiffness = 62 + Math.pow(L, 1.8) * 168;   // 62 -> 230
  const steeringDamping = 9.2 + Math.pow(L, 1.45) * 15.6;  // 9.2 -> 24.8
  const turnInLagSec = 0.24 * Math.pow(1 - L * 0.78, 1.5); // ~0.24s -> ~0.025s
  const leanMaxRad = 0.36 - Math.pow(L, 1.15) * 0.23;      // 0.36 rad fat roll -> 0.13 rad carve

  // Jump clearance tiers: exponential boost with crisp tier step bonuses!
  const jt = getJumpTier(kg);
  const tierBonusVel = jt.tier === 3 ? 0.85 : jt.tier === 2 ? 0.42 : 0;
  const jumpVelocity = 8.8 + Math.pow(L, 1.2) * 3.15 + tierBonusVel; // ~8.8 -> ~12.8 m/s
  const gravity = 28.0 + Math.pow(L, 1.1) * 1.4; // slight snappier gravity at light weight
  const estimatedPeakY = (jumpVelocity * jumpVelocity) / (2 * gravity);

  // Non-linear collision & belly-slide envelope (noticeably easier squeeze as kg drops!)
  const standHalfW = 0.54 - Math.pow(L, 1.25) * 0.28;   // 0.54 -> 0.26
  const standHeight = 1.12 - Math.pow(L, 1.2) * 0.22;   // 1.12 -> 0.90
  const slideHeight = 0.60 - Math.pow(L, 1.35) * 0.24;  // 0.60 -> 0.36
  const slideDurationSec = 0.78 + Math.pow(L, 0.9) * 0.18;
  const slideTransitionRate = 10.5 + Math.pow(L, 1.4) * 17.5; // 10.5 -> 28.0

  // Escalating highway tempo synced to agility growth
  const baseForwardSpeed = 18.0 + Math.pow(L, 1.35) * 15.5; // 18.0 -> 33.5 m/s
  const enduranceRamp = Math.min(8.5, Math.pow(safeMeters / 400, 0.85) * 2.1);
  const forwardSpeed = baseForwardSpeed + enduranceRamp;
  const trafficIntensity = 1.0 + Math.pow(L, 1.25) * 0.55 + Math.min(0.35, safeMeters / 2200);
  const trotCadence = 1.0 + L * 1.1; // 1.0x -> 2.1x

  const t1 = { tier: 1 as JumpTier, label: 'HOP' };
  void t1;
  return {
    weightKg: kg,
    leanness: L,
    fatness: F,
    steeringStiffness,
    steeringDamping,
    turnInLagSec,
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

/** Check whether a pig at `pigY` clears a jumpable obstacle of height `obstacleTopY` (generous 0.10m foot margin). */
export function canClearObstacle(pigY: number, obstacleTopY: number, footMargin = 0.10): boolean {
  return pigY + footMargin >= obstacleTopY;
}

/** Smoothly step lateral spring dynamics with weight-dependent inertia. */
export function stepLateralSpring(
  x: number,
  vel: number,
  targetX: number,
  profile: WeightPhysicsProfile,
  dt: number,
): { x: number; vel: number } {
  const force = (targetX - x) * profile.steeringStiffness - vel * profile.steeringDamping;
  const nextVel = vel + force * dt;
  const nextX = x + nextVel * dt;
  return { x: nextX, vel: nextVel };
}
