import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_WEIGHT_KG,
  START_WEIGHT_KG,
  canClearObstacle,
  evaluateWeightPhysics,
  getJumpTier,
  getLeanness,
  stepLateralSpring,
} from './weightEngine.ts';

test('leanness bounds and clamping', () => {
  assert.equal(getLeanness(START_WEIGHT_KG), 0);
  assert.equal(getLeanness(MIN_WEIGHT_KG), 1);
  assert.equal(getLeanness(999), 0);
  assert.equal(getLeanness(-10), 1);
  assert.ok(Math.abs(getLeanness(96) - 0.5) < 1e-6);
});

test('monotonic agility, speed, and shrinking hitbox from 140 kg -> 52 kg', () => {
  const samples = [140, 125, 110, 100, 88, 75, 64, 52].map((kg) => evaluateWeightPhysics(kg, 0));
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const cur = samples[i];
    assert.ok(cur.steeringStiffness > prev.steeringStiffness, `stiffness must increase at ${cur.weightKg}kg`);
    assert.ok(cur.steeringDamping > prev.steeringDamping, `damping must increase at ${cur.weightKg}kg`);
    assert.ok(cur.turnInLagSec < prev.turnInLagSec, `turn lag must shrink at ${cur.weightKg}kg`);
    assert.ok(cur.leanMaxRad < prev.leanMaxRad, `body roll must tighten at ${cur.weightKg}kg`);
    assert.ok(cur.jumpVelocity > prev.jumpVelocity, `jump vel must increase at ${cur.weightKg}kg`);
    assert.ok(cur.estimatedPeakY > prev.estimatedPeakY, `apex height must rise at ${cur.weightKg}kg`);
    assert.ok(cur.standHalfW < prev.standHalfW, `hitbox width must shrink at ${cur.weightKg}kg`);
    assert.ok(cur.slideHeight < prev.slideHeight, `slide height must shrink at ${cur.weightKg}kg`);
    assert.ok(cur.baseForwardSpeed > prev.baseForwardSpeed, `speed must increase at ${cur.weightKg}kg`);
    assert.ok(cur.trafficIntensity > prev.trafficIntensity, `intensity must rise at ${cur.weightKg}kg`);
  }
});

test('steering stiffness curve is strictly convex / exponential (faster gains when leaner)', () => {
  const heavy = evaluateWeightPhysics(140);
  const mid = evaluateWeightPhysics(96);   // L = 0.5
  const lean = evaluateWeightPhysics(52);  // L = 1.0
  const firstHalfGain = mid.steeringStiffness - heavy.steeringStiffness;
  const secondHalfGain = lean.steeringStiffness - mid.steeringStiffness;
  assert.ok(
    secondHalfGain > firstHalfGain * 2.0,
    `Expected exponential convexity: firstHalf=${firstHalfGain.toFixed(1)}, secondHalf=${secondHalfGain.toFixed(1)}`,
  );
});

test('three discrete jump clearance tiers unlock at <= 105 kg and <= 75 kg', () => {
  assert.equal(getJumpTier(140).tier, 1);
  assert.equal(getJumpTier(106).tier, 1);
  assert.equal(getJumpTier(105).tier, 2);
  assert.equal(getJumpTier(76).tier, 2);
  assert.equal(getJumpTier(75).tier, 3);
  assert.equal(getJumpTier(52).tier, 3);

  const t1 = evaluateWeightPhysics(140);
  const t2 = evaluateWeightPhysics(104);
  const t3 = evaluateWeightPhysics(74);
  assert.ok(t1.estimatedPeakY > 1.2 && t1.estimatedPeakY < 1.65, `Tier 1 clears cones: ${t1.estimatedPeakY}`);
  assert.ok(t2.estimatedPeakY > 1.75, `Tier 2 clears low barriers: ${t2.estimatedPeakY}`);
  assert.ok(t3.estimatedPeakY > 2.35, `Tier 3 high vault: ${t3.estimatedPeakY}`);
});

test('heavy pig drifts slower into lane change than lean pig over 0.20s', () => {
  const fat = evaluateWeightPhysics(140);
  const lean = evaluateWeightPhysics(52);
  let xF = 0, vF = 0, xL = 0, vL = 0;
  const dt = 0.01;
  for (let i = 0; i < 20; i++) {
    ({ x: xF, vel: vF } = stepLateralSpring(xF, vF, 3.2, fat, dt));
    ({ x: xL, vel: vL } = stepLateralSpring(xL, vL, 3.2, lean, dt));
  }
  assert.ok(xL > xF + 0.8, `Lean pig (${xL.toFixed(2)}m) should snap way faster than fat (${xF.toFixed(2)}m)`);
});

test('real 3-tier jump clearances match cones (0.72m), barrier (1.32m), and sedan (1.48m)', () => {
  const p140 = evaluateWeightPhysics(140);
  const p100 = evaluateWeightPhysics(100);
  const p52 = evaluateWeightPhysics(52);

  // 140 kg clears cones (0.72m) easily, CANNOT reliably vault sedan (1.48m)
  assert.ok(canClearObstacle(p140.estimatedPeakY, 0.72), '140kg clears cones');
  assert.ok(!canClearObstacle(p140.estimatedPeakY, 1.48, 0.05), '140kg cannot vault sedan');

  // 100 kg clears Tier-2 barrier (1.32m) with comfortable margin
  assert.ok(canClearObstacle(p100.estimatedPeakY, 1.32), '100kg clears hurdle barrier');

  // 52 kg vaults straight over sedan roof (1.48m) with huge margin!
  assert.ok(canClearObstacle(p52.estimatedPeakY, 1.48), '52kg vaults cleanly over sedan');
});
