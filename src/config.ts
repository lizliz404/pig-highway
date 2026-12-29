/**
 * Central tuning constants for HIGHWAY PIG (`src/config.ts`).
 * Delegates all non-linear weight physics to pure `src/sim/weightEngine.ts`.
 */
export {
  START_WEIGHT_KG,
  MIN_WEIGHT_KG,
  JUMP_TIER_2_KG,
  JUMP_TIER_3_KG,
  getFatness,
  getLeanness,
  getJumpTier,
  getWeightTierLabel,
  evaluateWeightPhysics,
} from './sim/weightEngine';

export const LANE_WIDTH = 3.2;
export const LANE_COUNT = 4;
export const LANE_CENTERS: readonly number[] = [-4.8, -1.6, 1.6, 4.8];
export const ROAD_CARRIAGE_WIDTH = LANE_WIDTH * LANE_COUNT; // 12.8 m
export const ROAD_SHOULDER_WIDTH = 2.4;
export const ROAD_TOTAL_WIDTH = ROAD_CARRIAGE_WIDTH + ROAD_SHOULDER_WIDTH * 2; // 17.6 m
export const GUARDRAIL_X = 9.0;

export const WEIGHT_BURN_PER_METER = 0.068;
export const WEIGHT_BURN_CLOSE_CALL = 2.8;
export const WEIGHT_BURN_UNDER_SEMI = 4.6;
export const CLOSE_CALL_POINTS = 5;
export const UNDER_SEMI_POINTS = 10;

// Exact 180° Orbit Intro Choreography (seconds in simulation time)
// Title: Truck cruising toward +Z, camera behind rear bumper (-Z) looking toward +Z
// Start -> Bump -> Tailgate snap -> Backwards tumble toward -Z -> Splash/skid -> 180° orbit whip to +Z behind pig facing -Z oncoming traffic!
export const INTRO_BUMP_TIME = 0.34;      // pothole jolt + latch snap + sparks
export const INTRO_DROP_END = 1.08;       // slow-mo comedic tumbling arc onto highway
export const INTRO_SLIDE_END = 1.48;      // puddle splash / dusty skid & scramble
export const INTRO_ORBIT_END = 2.48;      // full 180° sweep completed -> live control facing -Z traffic!
export const INTRO_TOTAL_DURATION = 2.52;

// Highway environment scroll loop lengths
export const STREETLIGHT_SPACING = 28;
export const STREETLIGHT_COUNT = 12;
export const GANTRY_SPACING = 96;
export const BILLBOARD_SPACING = 72;

// Replaceable billboard skin copy
export const BILLBOARD_MESSAGES: ReadonlyArray<{ line1: string; line2: string; accent: string; bg: string }> = [
  { line1: 'PORK CHOPS', line2: 'NEXT EXIT →', accent: '#ffb742', bg: '#16202c' },
  { line1: 'FREE BACON', line2: '2 KM AHEAD', accent: '#ff6f61', bg: '#221519' },
  { line1: 'WATCH FOR', line2: 'LIVESTOCK', accent: '#ffe14d', bg: '#181c18' },
  { line1: 'CARDIO PLAN:', line2: 'DON’T GET CAUGHT', accent: '#6ef2b4', bg: '#10221c' },
  { line1: '140 KG → 52 KG', line2: 'JUST KEEP RUNNING', accent: '#ff8fb4', bg: '#231524' },
  { line1: 'NO REFUNDS ON', line2: 'OPEN TAILGATES', accent: '#ffa94d', bg: '#1d1c16' },
];

export const STORAGE_KEY = 'highway_pig_best_v2';
