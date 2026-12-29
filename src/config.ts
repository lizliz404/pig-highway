/**
 * Central tuning constants for HIGHWAY PIG (`src/config.ts`).
 * Single source of truth for lanes, weight-loss physics, intro choreography, and palettes.
 */

export const LANE_WIDTH = 3.2;
export const LANE_COUNT = 4;
export const LANE_CENTERS: readonly number[] = [-4.8, -1.6, 1.6, 4.8];
export const ROAD_CARRIAGE_WIDTH = LANE_WIDTH * LANE_COUNT; // 12.8 m
export const ROAD_SHOULDER_WIDTH = 2.4;
export const ROAD_TOTAL_WIDTH = ROAD_CARRIAGE_WIDTH + ROAD_SHOULDER_WIDTH * 2; // 17.6 m
export const GUARDRAIL_X = 9.0;

export const START_WEIGHT_KG = 140;
export const MIN_WEIGHT_KG = 55;
export const WEIGHT_BURN_PER_METER = 0.068; // ~1.3 kg/s at start -> visible morph within 15s!
export const WEIGHT_BURN_CLOSE_CALL = 2.6;
export const WEIGHT_BURN_UNDER_SEMI = 4.2;
export const CLOSE_CALL_POINTS = 5;
export const UNDER_SEMI_POINTS = 10;

// Pig physics scaling: fatness = 1.0 (140 kg) -> 0.0 (55 kg)
export function getFatness(weightKg: number): number {
  return Math.max(0, Math.min(1, (weightKg - MIN_WEIGHT_KG) / (START_WEIGHT_KG - MIN_WEIGHT_KG)));
}

export function getWeightTierLabel(weightKg: number): string {
  if (weightKg >= 122) return 'HEAVY BOAR';
  if (weightKg >= 100) return 'CHONK MODE';
  if (weightKg >= 78) return 'TRIMMING DOWN';
  if (weightKg >= 62) return 'LEAN SPRINTER';
  return 'TURBO HOG';
}

export function getForwardSpeed(weightKg: number, meters: number): number {
  const f = getFatness(weightKg);
  const leanBonus = (1 - f) * 12.5; // 18.5 m/s fat -> 31.0 m/s lean
  const enduranceRamp = Math.min(8.5, meters * 0.0028);
  return 18.5 + leanBonus + enduranceRamp;
}

export function getLateralSpring(weightKg: number): { stiffness: number; damping: number; leanMax: number } {
  const f = getFatness(weightKg);
  return {
    // Heavy pig: sluggish waddle with comedic overshoot & body roll
    stiffness: 195 - f * 118, // 77 fat -> 195 lean
    damping: 20.5 - f * 9.8,  // 10.7 fat -> 20.5 lean
    leanMax: 0.14 + f * 0.19, // 0.33 rad fat tilt -> 0.14 lean carve
  };
}

export function getJumpParams(weightKg: number): { velocity: number; gravity: number } {
  const f = getFatness(weightKg);
  return {
    velocity: 11.4 - f * 2.1, // 9.3 fat -> 11.4 lean
    gravity: 29.5 - f * 1.5,  // 28 fat -> 29.5 lean
  };
}

export function getSlideDuration(weightKg: number): number {
  const f = getFatness(weightKg);
  return 0.92 - f * 0.12; // quick crisp hold & auto-recover
}

// Intro truck-drop animation timeline (seconds in simulation time)
export const INTRO_BUMP_TIME = 0.38;      // pothole bump + latch snap + sparks
export const INTRO_DROP_END = 1.18;       // tumbling arc ends, belly-flops onto wet asphalt
export const INTRO_SLIDE_END = 1.72;      // belly slide & scramble to trotters
export const INTRO_TOTAL_DURATION = 2.25; // camera whip complete -> full player control

// Highway environment scroll loop lengths
export const STREETLIGHT_SPACING = 28;
export const STREETLIGHT_COUNT = 12;
export const GANTRY_SPACING = 96;
export const BILLBOARD_SPACING = 72;

// Billboard comedic copy (pure replaceable skin!)
export const BILLBOARD_MESSAGES: ReadonlyArray<{ line1: string; line2: string; accent: string; bg: string }> = [
  { line1: 'PORK CHOPS', line2: 'NEXT EXIT →', accent: '#ffb742', bg: '#16202c' },
  { line1: 'FREE BACON', line2: '2 KM AHEAD', accent: '#ff6f61', bg: '#221519' },
  { line1: 'WATCH FOR', line2: 'LIVESTOCK', accent: '#ffe14d', bg: '#181c18' },
  { line1: 'CARDIO PLAN:', line2: 'DON’T GET CAUGHT', accent: '#6ef2b4', bg: '#10221c' },
  { line1: '140 KG → 55 KG', line2: 'JUST KEEP RUNNING', accent: '#ff8fb4', bg: '#231524' },
  { line1: 'NO REFUNDS ON', line2: 'OPEN TAILGATES', accent: '#ffa94d', bg: '#1d1c16' },
];

export const STORAGE_KEY = 'highway_pig_best_v1';
