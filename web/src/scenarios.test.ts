import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SCENARIO,
  DEFAULT_SIM_SPEED,
  formatTransitionText,
  SCENARIO_ORDER,
  SCENARIOS,
  SIM_SPEEDS,
} from './scenarios.ts';

test('default scenario, order, and simulation speeds match specification', () => {
  assert.equal(DEFAULT_SCENARIO, 'normal');
  assert.equal(DEFAULT_SIM_SPEED, 1);
  assert.deepEqual(SCENARIO_ORDER, ['normal', 'morning', 'noon', 'afternoon']);
  assert.deepEqual(SIM_SPEEDS, [1, 2, 4]);
});

test('all four scenarios define non-empty labels, time ranges, summaries, and positive demands', () => {
  for (const id of SCENARIO_ORDER) {
    const scenario = SCENARIOS[id];
    assert.ok(scenario, `missing scenario ${id}`);
    assert.equal(scenario.id, id);
    assert.ok(scenario.label.trim().length > 0);
    assert.ok(scenario.timeRange.trim().length > 0);
    assert.ok(scenario.summary.trim().length > 0);
    assert.ok(scenario.demand.motorcycle > 0);
    assert.ok(scenario.demand.car > 0);
    assert.ok(scenario.demand.pedestrian > 0);
  }
});

test('scenario demand values match expected profiles', () => {
  assert.deepEqual(SCENARIOS.normal.demand, { motorcycle: 1100, car: 360, pedestrian: 700 });
  assert.deepEqual(SCENARIOS.morning.demand, { motorcycle: 3400, car: 660, pedestrian: 2600 });
  assert.deepEqual(SCENARIOS.noon.demand, { motorcycle: 2600, car: 480, pedestrian: 2400 });
  assert.deepEqual(SCENARIOS.afternoon.demand, { motorcycle: 3800, car: 780, pedestrian: 2500 });
});

test('formatTransitionText handles active, clamped, and inactive transitions', () => {
  assert.equal(formatTransitionText(null), '');
  assert.equal(formatTransitionText(undefined), '');
  assert.equal(
    formatTransitionText({ from: 'morning', to: 'noon', progress: 0.45 }),
    'Đang chuyển tiếp mượt: Sáng → Trưa (45%)',
  );
  assert.equal(
    formatTransitionText({ from: 'normal', to: 'afternoon', progress: 1.2 }),
    'Đang chuyển tiếp mượt: Bình thường → Chiều (100%)',
  );
  assert.equal(
    formatTransitionText({ from: 'afternoon', to: 'normal', progress: -0.1 }),
    'Đang chuyển tiếp mượt: Chiều → Bình thường (0%)',
  );
});
