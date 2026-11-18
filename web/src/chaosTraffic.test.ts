import assert from 'node:assert/strict';
import test from 'node:test';
import { computeChaoticPoses } from './chaosTraffic.ts';
import type { Entity, XY } from './types.ts';

const ORIGIN: XY = [100, 200];

test('motorcycles on the same lane center spread across 3-4 abreast tracks without stacking', () => {
  const bikes: Entity[] = Array.from({ length: 16 }, (_, i) => ({
    id: `motorcycle_${i}`,
    type: 'motorcycle',
    x: 100,
    y: 200 + (i % 4) * 1.1,
    angle: 0,
    length: 1.6,
    width: 0.56,
    speed: 6.5,
  }));

  const poses = computeChaoticPoses(bikes, ORIGIN, 1.0);
  const xs = bikes.map((b) => poses.get(b.id)!.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  assert.ok(maxX - minX > 1.5, `Expected wide 3-4 abreast lateral spread, got ${(maxX - minX).toFixed(2)}m`);

  // Check nearby bikes are separated and not stacked on top of one another
  let overlaps = 0;
  for (let i = 0; i < bikes.length; i++) {
    for (let j = i + 1; j < bikes.length; j++) {
      const a = poses.get(bikes[i].id)!;
      const b = poses.get(bikes[j].id)!;
      if (Math.hypot(a.x - b.x, a.z - b.z) < 0.42) overlaps++;
    }
  }
  assert.equal(overlaps, 0, 'Expected zero collapsed overlaps among staggered motorcycles');
});

test('motorcycles passing or queuing beside a car swerve onto left or right car flank cleanly', () => {
  const car: Entity = {
    id: 'car_0001',
    type: 'car',
    x: 100,
    y: 200,
    angle: 0,
    length: 3.8,
    width: 1.52,
    speed: 5.0,
  };
  const bikes: Entity[] = Array.from({ length: 6 }, (_, i) => ({
    id: `motorcycle_pass_${i}`,
    type: 'motorcycle',
    x: 100,
    y: 200,
    angle: 0,
    length: 1.6,
    width: 0.56,
    speed: 9.0,
  }));

  const poses = computeChaoticPoses([car, ...bikes], ORIGIN, 2.0);
  const carPose = poses.get(car.id)!;
  for (const bike of bikes) {
    const bikePose = poses.get(bike.id)!;
    // Direction is angle=0 (north -> -Z), so lateral offset is X
    const lateralGap = Math.abs(bikePose.x - carPose.x);
    assert.ok(
      lateralGap >= 1.04,
      `Motorcycle ${bike.id} overlapped car flank (lateral gap=${lateralGap.toFixed(2)}m < 1.04m)`,
    );
  }
});

test('moving motorcycles dynamically weave laterally and surge forward/overtake over time', () => {
  const motoFast: Entity = {
    id: 'motorcycle_overtake_fast',
    type: 'motorcycle',
    x: 100,
    y: 200,
    angle: 90, // Eastbound (+X in world)
    length: 1.6,
    width: 0.56,
    speed: 10.0,
  };
  const motoSecond: Entity = {
    id: 'motorcycle_overtake_2',
    type: 'motorcycle',
    x: 100,
    y: 200,
    angle: 90,
    length: 1.6,
    width: 0.56,
    speed: 8.5,
  };

  const p0 = computeChaoticPoses([motoFast, motoSecond], ORIGIN, 0.0);
  const p1 = computeChaoticPoses([motoFast, motoSecond], ORIGIN, 2.5);

  const a0 = p0.get(motoFast.id)!;
  const a1 = p1.get(motoFast.id)!;
  const distMoved = Math.hypot(a1.x - a0.x, a1.z - a0.z);
  assert.ok(distMoved > 0.15, `Expected dynamic weave/overtake motion over time, got ${distMoved.toFixed(3)}m`);
  assert.notEqual(a1.yaw, -Math.PI / 2, 'Expected dynamic steering yaw angle during weaving');
});
