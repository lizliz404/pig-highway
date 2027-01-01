import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_WEIGHT_KG,
  ROAD_HALF_PLAYABLE_X,
  START_WEIGHT_KG,
  canClearObstacle,
  canFitThroughGap,
  evaluateWeightPhysics,
  getJumpTier,
  getLeanness,
  getWeatherPhysicsModifiers,
  samplePuddleFactor,
  stepContinuousLateral,
} from './weightEngine.ts';

test('leanness bounds and clamping', () => {
  assert.equal(getLeanness(START_WEIGHT_KG), 0);
  assert.equal(getLeanness(MIN_WEIGHT_KG), 1);
  assert.equal(getLeanness(999), 0);
  assert.equal(getLeanness(-10), 1);
  assert.ok(Math.abs(getLeanness(96) - 0.5) < 1e-6);
});

test('monotonic continuous agility, grip, speed, and shrinking width from 140 kg -> 52 kg', () => {
  const samples = [140, 125, 110, 100, 88, 75, 64, 52].map((kg) => evaluateWeightPhysics(kg, 0));
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const cur = samples[i];
    assert.ok(cur.lateralAccel > prev.lateralAccel, `lateralAccel must rise at ${cur.weightKg}kg`);
    assert.ok(cur.lateralGrip > prev.lateralGrip, `wet grip must rise at ${cur.weightKg}kg`);
    assert.ok(cur.lateralMaxSpeed > prev.lateralMaxSpeed, `maxSpeed must rise at ${cur.weightKg}kg`);
    assert.ok(cur.leanMaxRad < prev.leanMaxRad, `body roll must tighten at ${cur.weightKg}kg`);
    assert.ok(cur.jumpVelocity > prev.jumpVelocity, `jump vel must rise at ${cur.weightKg}kg`);
    assert.ok(cur.standHalfW < prev.standHalfW, `hitbox width must shrink at ${cur.weightKg}kg`);
    assert.ok(cur.slideHeight < prev.slideHeight, `slide height must shrink at ${cur.weightKg}kg`);
    assert.ok(cur.baseForwardSpeed > prev.baseForwardSpeed, `speed must rise at ${cur.weightKg}kg`);
  }
});

test('lateral acceleration curve is strictly convex / exponential', () => {
  const heavy = evaluateWeightPhysics(140);
  const mid = evaluateWeightPhysics(96);
  const lean = evaluateWeightPhysics(52);
  assert.ok(
    lean.lateralAccel - mid.lateralAccel > (mid.lateralAccel - heavy.lateralAccel) * 2.0,
    'Expected exponential convexity in continuous lateralAccel',
  );
});

test('heavy pig drifts farther after releasing steer than lean pig', () => {
  const fat = evaluateWeightPhysics(140);
  const lean = evaluateWeightPhysics(52);
  let xF = 0, vF = 6.0, xL = 0, vL = 6.0;
  for (let i = 0; i < 40; i++) {
    ({ x: xF, vel: vF } = stepContinuousLateral(xF, vF, 0, null, fat, 0.01));
    ({ x: xL, vel: vL } = stepContinuousLateral(xL, vL, 0, null, lean, 0.01));
  }
  assert.ok(xF > xL + 0.65, `140 kg boar must drift noticeably farther on wet asphalt (${xF.toFixed(2)}m vs ${xL.toFixed(2)}m)`);
});

test('52 kg pig threads a 0.75m tight truck gap that blocks a 140 kg boar', () => {
  assert.equal(canFitThroughGap(evaluateWeightPhysics(140), 0.75), false);
  assert.equal(canFitThroughGap(evaluateWeightPhysics(52), 0.75), true);
});

test('three discrete jump clearance tiers match cones (0.72m), barrier (1.32m), sedan (1.48m)', () => {
  assert.equal(getJumpTier(140).tier, 1);
  assert.equal(getJumpTier(105).tier, 2);
  assert.equal(getJumpTier(75).tier, 3);
  const p140 = evaluateWeightPhysics(140);
  const p100 = evaluateWeightPhysics(100);
  const p52 = evaluateWeightPhysics(52);
  assert.ok(canClearObstacle(p140.estimatedPeakY, 0.72));
  assert.ok(!canClearObstacle(p140.estimatedPeakY, 1.48, 0.05));
  assert.ok(canClearObstacle(p100.estimatedPeakY, 1.32));
  assert.ok(canClearObstacle(p52.estimatedPeakY, 1.48));
});

test('real weather physics modifiers: storm puddle drag, sunny 1.35x burn, fog 1.5x close bonus', () => {
  const storm = getWeatherPhysicsModifiers('storm');
  const sunny = getWeatherPhysicsModifiers('sunny');
  const fog = getWeatherPhysicsModifiers('fog');
  assert.ok(storm.puddleDragFactor > 0.12, 'storm puddles drag speed');
  assert.equal(sunny.puddleDragFactor, 0, 'dry sunny road has zero puddle drag');
  assert.equal(sunny.burnRateMult, 1.35, 'sunny heat gives 1.35x burn buff');
  assert.equal(fog.closeCallBonusMult, 1.5, 'fog low visibility gives 1.5x close-call bonus');
  assert.equal(samplePuddleFactor(0, 100, sunny.wetness, sunny.puddleThreshold), 0);
});

test('zero far-left/right safe-zone corridor: outer-lane traffic always sweeps playable edges', () => {
  const outerLaneCenter = 4.8;
  const worstCaseInwardJitter = 0.17; // matches spawnWave jitter() half-span
  const vehicleHalfWidths = { sedan: 0.88, van: 0.98, semi: 1.25 };
  for (const kg of [140, 105, 75, 52]) {
    const prof = evaluateWeightPhysics(kg, 0);
    const maxEdgeX = ROAD_HALF_PLAYABLE_X - prof.standHalfW * 0.6;
    const dx = Math.abs(maxEdgeX - (outerLaneCenter - worstCaseInwardJitter));
    for (const [kind, halfW] of Object.entries(vehicleHalfWidths)) {
      const hitThreshold = halfW + prof.standHalfW - 0.12;
      assert.ok(
        dx < hitThreshold,
        `Safe-zone leak at ${kg}kg vs ${kind}: edge=${maxEdgeX.toFixed(2)}m dx=${dx.toFixed(2)}m >= hit=${hitThreshold.toFixed(2)}m`,
      );
    }
  }
});
