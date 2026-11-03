import assert from 'node:assert/strict';
import test from 'node:test';
import { bodyPosition, interpolateEntity } from './spatial.ts';
import type { Entity } from './types.ts';

const car: Entity = { id: 'a', type: 'car', x: 100, y: 100, angle: 0, length: 4, width: 2, speed: 4 };
const close = (actual: number[], expected: number[]) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-9));

test('front bumper converts to body centre in all four compass directions', () => {
  for (const [angle, position] of [[0, [0, 2]], [90, [-2, 0]], [180, [0, -2]], [270, [2, 0]]] as const) {
    close(bodyPosition({ ...car, angle }, [100, 100]), [...position]);
  }
  close(bodyPosition({ ...car, type: 'pedestrian' }, [100, 100]), [0, 0]);
});

test('interpolation uses shortest heading arc and never extrapolates', () => {
  const old = { ...car, angle: 350 };
  const next = { ...car, x: 120, angle: 10 };
  assert.equal(interpolateEntity(old, next, 0.5).angle, 360);
  assert.equal(interpolateEntity(old, next, 0.5).x, 110);
  assert.equal(interpolateEntity(old, next, 2).x, 120);
  assert.equal(interpolateEntity(old, next, -1).x, 100);
});
