import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  computeChaoticPoses,
  RoadSurfaceMask,
  type ChaosAgentState,
} from './chaosTraffic.ts';
import type { Entity, MapData, XY } from './types.ts';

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
    angle: 90,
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

test('decelerating motorcycles never snap sideways and stopped motorcycles remain completely stationary', () => {
  const state = new Map<string, ChaosAgentState>();
  const dt = 0.05;
  let y = 180;
  let speed = 7.0;
  let prevLat = Number.NaN;

  // Decelerate smoothly across the old 0.8 m/s threshold all the way to 0 m/s
  for (let step = 0; step < 60; step++) {
    speed = Math.max(0, 7.0 - step * 0.18);
    y += speed * dt;
    const bike: Entity = {
      id: 'motorcycle_braking_1',
      type: 'motorcycle',
      x: 100,
      y,
      angle: 0, // Northbound: world lateral axis is X
      length: 1.6,
      width: 0.56,
      speed,
    };
    const pose = computeChaoticPoses([bike], ORIGIN, step * dt, { dtSec: dt, state }).get(bike.id)!;
    if (Number.isFinite(prevLat)) {
      const latDelta = Math.abs(pose.x - prevLat);
      assert.ok(
        latDelta <= 0.22,
        `Unexpected lateral snap of ${latDelta.toFixed(3)}m in ${dt}s at speed=${speed.toFixed(2)}m/s`,
      );
    }
    prevLat = pose.x;
  }

  // Once stopped (speed = 0), even if another fast motorcycle or car approaches right beside/behind it,
  // the stopped motorcycle must NOT shift sideways or longitudinally at all.
  const stoppedBike: Entity = {
    id: 'motorcycle_braking_1',
    type: 'motorcycle',
    x: 100,
    y,
    angle: 0,
    length: 1.6,
    width: 0.56,
    speed: 0,
  };
  const stoppedRef = computeChaoticPoses([stoppedBike], ORIGIN, 4.0, { dtSec: dt, state }).get(stoppedBike.id)!;

  for (let k = 0; k < 15; k++) {
    const passer: Entity = {
      id: 'motorcycle_passer',
      type: 'motorcycle',
      x: 100,
      y: y - 1.2 + k * 0.18,
      angle: 0,
      length: 1.6,
      width: 0.56,
      speed: 5.5,
    };
    const cur = computeChaoticPoses([stoppedBike, passer], ORIGIN, 4.1 + k * dt, { dtSec: dt, state }).get(
      stoppedBike.id,
    )!;
    assert.ok(Math.abs(cur.x - stoppedRef.x) < 1e-6, 'Stopped motorcycle shifted laterally');
    assert.ok(Math.abs(cur.z - stoppedRef.z) < 1e-6, 'Stopped motorcycle shifted longitudinally');
    assert.ok(Math.abs(cur.yaw - stoppedRef.yaw) < 1e-6, 'Stopped motorcycle twitched yaw');
  }
});

test('RoadSurfaceMask keeps motorcycles off adjacent sidewalks on narrow corridors', () => {
  // Narrow 2.2m northbound asphalt strip x in [98.9, 101.1], flanked by sidewalks on [96.5, 98.9] and [101.1, 103.5]
  const mockMap: MapData = {
    networkId: 'test',
    bounds: [90, 180, 110, 220],
    origin: ORIGIN,
    surfaces: [
      {
        kind: 'road',
        polygons: [[[98.9, 185], [101.1, 185], [101.1, 215], [98.9, 215], [98.9, 185]]],
      },
      {
        kind: 'sidewalk',
        polygons: [[[96.5, 185], [98.9, 185], [98.9, 215], [96.5, 215], [96.5, 185]]],
      },
      {
        kind: 'sidewalk',
        polygons: [[[101.1, 185], [103.5, 185], [103.5, 215], [101.1, 215], [101.1, 185]]],
      },
    ],
    roads: [],
    junctions: [],
    buildings: [],
    water: [],
    land: [],
    labels: [],
    signals: [],
  };
  const roadMask = new RoadSurfaceMask(mockMap);
  const state = new Map<string, ChaosAgentState>();

  const bikes: Entity[] = Array.from({ length: 20 }, (_, i) => ({
    id: `narrow_moto_${i}`,
    type: 'motorcycle',
    x: 100.0,
    y: 195 + (i % 5) * 1.4,
    angle: 0,
    length: 1.6,
    width: 0.56,
    speed: 6.0,
  }));

  const poses = computeChaoticPoses(bikes, ORIGIN, 1.5, { dtSec: 0.05, state, roadMask });
  for (const b of bikes) {
    const p = poses.get(b.id)!;
    const worldHalfRoad = 1.1; // road spans world X in [-1.1, +1.1]
    assert.ok(
      Math.abs(p.x) <= worldHalfRoad - 0.15,
      `Motorcycle ${b.id} jumped onto sidewalk at worldX=${p.x.toFixed(2)}m (curb at ±1.10m)`,
    );
  }
});

test('RoadSurfaceMask loads real map.json and separates Tran Dai Nghia asphalt from sidewalks', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const mapPath = path.resolve(here, '../public/map.json');
  const mapData = JSON.parse(fs.readFileSync(mapPath, 'utf-8')) as MapData;
  const mask = new RoadSurfaceMask(mapData);
  const [ox, oy] = mapData.origin;

  // Tran Dai Nghia southbound lane 1231582014#2_1 at (457.62, 616.0) is asphalt; sidewalk 1231582014#2_0 at (455.02, 616.0) is sidewalk
  assert.equal(mask.isDrivableWorld(457.62 - ox, -(616.0 - oy)), true, 'Expected TDN carriageway to be drivable');
  assert.equal(mask.isDrivableWorld(455.02 - ox, -(616.0 - oy)), false, 'Expected TDN sidewalk to be non-drivable');
  assert.equal(mask.isWalkableWorld(455.02 - ox, -(616.0 - oy)), true, 'Expected TDN sidewalk to be walkable');
});

test('approaching motorcycle proactively steers into open lateral gap beside a stopped car ahead', () => {
  const carAhead: Entity = {
    id: 'car_stopped_ahead',
    type: 'car',
    x: 100.0,
    y: 204.0,
    angle: 0,
    length: 3.8,
    width: 1.52,
    speed: 0.0,
  };
  const bikeBehind: Entity = {
    id: 'motorcycle_gap_seeker',
    type: 'motorcycle',
    x: 100.0,
    y: 200.0,
    angle: 0,
    length: 1.6,
    width: 0.56,
    speed: 4.5,
  };

  const poses = computeChaoticPoses([carAhead, bikeBehind], ORIGIN, 0.5);
  const carPose = poses.get(carAhead.id)!;
  const bikePose = poses.get(bikeBehind.id)!;
  assert.ok(
    Math.abs(bikePose.x - carPose.x) > 0.65,
    `Expected approaching motorcycle to shift into open gap beside stopped car, got dx=${Math.abs(bikePose.x - carPose.x).toFixed(2)}m`,
  );
});

test('walking pedestrians spread and dodge oncoming walkers while sitting bench pedestrians stay anchored', () => {
  const walkerNorth: Entity = {
    id: 'ped_walk_n',
    type: 'pedestrian',
    x: 100.0,
    y: 200.0,
    angle: 0,
    length: 0.42,
    width: 0.42,
    speed: 1.35,
  };
  const walkerSouth: Entity = {
    id: 'ped_walk_s',
    type: 'pedestrian',
    x: 100.0,
    y: 201.5,
    angle: 180,
    length: 0.42,
    width: 0.42,
    speed: 1.35,
  };
  const sitter: Entity = {
    id: 'dwell_001',
    type: 'pedestrian',
    x: 105.0,
    y: 205.0,
    angle: 180,
    length: 0.42,
    width: 0.42,
    speed: 0.0,
    pose: 'sit',
  };

  const poses = computeChaoticPoses([walkerNorth, walkerSouth, sitter], ORIGIN, 1.0);
  const pN = poses.get(walkerNorth.id)!;
  const pS = poses.get(walkerSouth.id)!;
  assert.ok(
    Math.abs(pN.x - pS.x) > 0.25,
    `Expected oncoming pedestrians to step laterally into open space, got dx=${Math.abs(pN.x - pS.x).toFixed(2)}m`,
  );

  const pSit = poses.get(sitter.id)!;
  assert.equal(pSit.x, 5.0);
  assert.equal(pSit.z, -5.0);
  assert.ok(Math.abs(pSit.yaw - (-Math.PI)) < 1e-6);
});

test('stopped queue of cars and motorcycles with RoadSurfaceMask has zero body overlaps and stays off sidewalks', () => {
  // 3.2m northbound carriageway x in [98.4, 101.6], flanked by sidewalks
  const mockMap: MapData = {
    networkId: 'test',
    bounds: [90, 180, 110, 220],
    origin: ORIGIN,
    surfaces: [
      {
        kind: 'road',
        polygons: [[[98.4, 185], [101.6, 185], [101.6, 215], [98.4, 215], [98.4, 185]]],
      },
      {
        kind: 'sidewalk',
        polygons: [[[96.0, 185], [98.4, 185], [98.4, 215], [96.0, 215], [96.0, 185]]],
      },
      {
        kind: 'sidewalk',
        polygons: [[[101.6, 185], [104.0, 185], [104.0, 215], [101.6, 215], [101.6, 185]]],
      },
    ],
    roads: [],
    junctions: [],
    buildings: [],
    water: [],
    land: [],
    labels: [],
    signals: [],
  };
  const roadMask = new RoadSurfaceMask(mockMap);
  const state = new Map<string, ChaosAgentState>();

  // Simulate tight stopped red-light queue mirroring user screenshot (2 cars + 4 bikes right around car flanks/bumper)
  const entities: Entity[] = [
    { id: 'car_q1', type: 'car', x: 100.0, y: 208.0, angle: 0, length: 3.8, width: 1.52, speed: 0 },
    { id: 'car_q2', type: 'car', x: 100.0, y: 203.2, angle: 0, length: 3.8, width: 1.52, speed: 0 },
    { id: 'moto_q1', type: 'motorcycle', x: 100.4, y: 207.2, angle: 0, length: 1.6, width: 0.56, speed: 0 },
    { id: 'moto_q2', type: 'motorcycle', x: 99.6, y: 206.8, angle: 0, length: 1.6, width: 0.56, speed: 0 },
    { id: 'moto_q3', type: 'motorcycle', x: 100.0, y: 205.3, angle: 0, length: 1.6, width: 0.56, speed: 0 },
    { id: 'moto_q4', type: 'motorcycle', x: 100.1, y: 202.0, angle: 0, length: 1.6, width: 0.56, speed: 0 },
  ];

  const poses = computeChaoticPoses(entities, ORIGIN, 2.0, { dtSec: 0.05, state, roadMask });

  // Verify zero car-motorcycle body overlap
  const cars = entities.filter((e) => e.type === 'car');
  const motos = entities.filter((e) => e.type === 'motorcycle');
  for (const car of cars) {
    const cp = poses.get(car.id)!;
    for (const moto of motos) {
      const mp = poses.get(moto.id)!;
      const dx = Math.abs(mp.x - cp.x);
      const dz = Math.abs(mp.z - cp.z);
      const overlaps = dx < (1.52 + 0.56) * 0.5 + 0.05 && dz < (3.8 + 1.6) * 0.5 + 0.05;
      assert.equal(
        overlaps,
        false,
        `Motorcycle ${moto.id} overlapped car ${car.id} (dx=${dx.toFixed(2)}m, dz=${dz.toFixed(2)}m)`,
      );
      assert.ok(
        roadMask.fitsVehicle(mp.x, mp.z, 1, 0, 0.28),
        `Motorcycle ${moto.id} left drivable road at worldX=${mp.x.toFixed(2)}m`,
      );
    }
  }

  // Verify zero motorcycle-motorcycle body overlap
  for (let i = 0; i < motos.length; i++) {
    for (let j = i + 1; j < motos.length; j++) {
      const a = poses.get(motos[i].id)!;
      const b = poses.get(motos[j].id)!;
      const dx = Math.abs(a.x - b.x);
      const dz = Math.abs(a.z - b.z);
      const overlaps = dx < 0.58 && dz < 1.6;
      assert.equal(
        overlaps,
        false,
        `Motorcycles ${motos[i].id} and ${motos[j].id} overlapped (dx=${dx.toFixed(2)}m, dz=${dz.toFixed(2)}m)`,
      );
    }
  }
});

