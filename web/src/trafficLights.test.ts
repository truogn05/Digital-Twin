import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  pairCornerVehiclePoles,
  pedHeadYaw,
  resolvePedAspect,
  resolveVehicleAspect,
  selectPrimaryVehicleHeads,
  TrafficLightLayer,
  vehicleHeadYaw,
} from './trafficLights.ts';
import type { SignalAssembly, XY } from './types.ts';

const Y_AXIS = new THREE.Vector3(0, 1, 0);

const approxVec = (actual: THREE.Vector3, expected: [number, number, number], eps = 1e-6) => {
  assert.ok(
    Math.abs(actual.x - expected[0]) <= eps &&
      Math.abs(actual.y - expected[1]) <= eps &&
      Math.abs(actual.z - expected[2]) <= eps,
    `Expected (${actual.x}, ${actual.y}, ${actual.z}) ≈ (${expected[0]}, ${expected[1]}, ${expected[2]})`,
  );
};

test('resolveVehicleAspect maps G/g/Y/y/R/r, multi-link priority, and edge cases', () => {
  assert.equal(resolveVehicleAspect('Gyr', [0]), 'green');
  assert.equal(resolveVehicleAspect('gyr', [0]), 'green');
  assert.equal(resolveVehicleAspect('Gyr', [1]), 'yellow');
  assert.equal(resolveVehicleAspect('GYr', [1]), 'yellow');
  assert.equal(resolveVehicleAspect('Gyr', [2]), 'red');
  assert.equal(resolveVehicleAspect('GyR', [2]), 'red');

  // Multi-link priority: green > yellow > red > off
  assert.equal(resolveVehicleAspect('rryg', [0, 1, 2, 3]), 'green');
  assert.equal(resolveVehicleAspect('rryG', [0, 2, 3]), 'green');
  assert.equal(resolveVehicleAspect('rryr', [0, 1, 2]), 'yellow');
  assert.equal(resolveVehicleAspect('rrRr', [0, 2, 3]), 'red');

  // Out-of-bounds, negative, empty, or unknown characters
  assert.equal(resolveVehicleAspect('', [0]), 'off');
  assert.equal(resolveVehicleAspect('GGG', []), 'off');
  assert.equal(resolveVehicleAspect('GGG', [-1, 3, 99]), 'off');
  assert.equal(resolveVehicleAspect('oOu', [0, 1, 2]), 'off');
  assert.equal(resolveVehicleAspect('rG', [-1, 1, 10]), 'green');
});

test('resolvePedAspect maps G/g/R/r and out-of-bounds safely', () => {
  assert.equal(resolvePedAspect('GgrRyo', 0), 'green');
  assert.equal(resolvePedAspect('GgrRyo', 1), 'green');
  assert.equal(resolvePedAspect('GgrRyo', 2), 'red');
  assert.equal(resolvePedAspect('GgrRyo', 3), 'red');
  assert.equal(resolvePedAspect('GgrRyo', 4), 'off');
  assert.equal(resolvePedAspect('GgrRyo', 5), 'off');
  assert.equal(resolvePedAspect('GgrRyo', -1), 'off');
  assert.equal(resolvePedAspect('GgrRyo', 6), 'off');
  assert.equal(resolvePedAspect('', 0), 'off');
});

test('vehicleHeadYaw faces approaching drivers (+Z -> -dir) and extends cantilever left (-X -> left)', () => {
  // Directions in SUMO XY: [dx, dy] -> Three.js world travel is (dx, 0, -dy).
  // Approaching driver sees -travel = (-dx, 0, +dy).
  // Left of travel in Three.js world is (-dy, 0, -dx).
  const cases: { name: string; dir: XY }[] = [
    { name: 'Northbound', dir: [0, 1] },
    { name: 'Southbound', dir: [0, -1] },
    { name: 'Eastbound', dir: [1, 0] },
    { name: 'Westbound', dir: [-1, 0] },
    { name: 'Northeast', dir: [Math.SQRT1_2, Math.SQRT1_2] },
  ];

  for (const { dir } of cases) {
    const [dx, dy] = dir;
    const yaw = vehicleHeadYaw(dir);
    const quat = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, yaw);

    const lampFace = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    approxVec(lampFace, [-dx, 0, dy]);

    const cantileverArm = new THREE.Vector3(-1, 0, 0).applyQuaternion(quat);
    approxVec(cantileverArm, [-dy, 0, -dx]);
  }
});

test('pedHeadYaw faces pedestrians directly across the crosswalk (+Z -> +dir)', () => {
  const cases: XY[] = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [-Math.SQRT1_2, Math.SQRT1_2],
  ];

  for (const dir of cases) {
    const [dx, dy] = dir;
    const yaw = pedHeadYaw(dir);
    const quat = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, yaw);

    const lampFace = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
    approxVec(lampFace, [dx, 0, -dy]);
  }
});

test('pairCornerVehiclePoles pairs 4 approaches onto 2 opposite L-shaped corner poles', () => {
  const fourWay = [
    { x: 462.86, y: 595.31, dir: [0.058, 0.9983] as XY, roadWidth: 3.2, cantilever: true, linkIndices: [8, 9, 10] },
    { x: 454.92, y: 616.77, dir: [0.0, -1.0] as XY, roadWidth: 3.2, cantilever: true, linkIndices: [17, 18, 19] },
    { x: 469.73, y: 611.1, dir: [-1.0, 0.0066] as XY, roadWidth: 3.2, cantilever: true, linkIndices: [1, 3, 4, 5] },
    { x: 450.3, y: 599.15, dir: [0.943, 0.3328] as XY, roadWidth: 3.2, cantilever: true, linkIndices: [12, 13, 14, 15] },
  ];
  const poles = pairCornerVehiclePoles(fourWay);
  assert.equal(poles.length, 2);
  // SE pole: northbound primary + eastbound secondary (arm 2 faces West)
  assert.deepEqual(poles[0].primary.linkIndices, [8, 9, 10]);
  assert.deepEqual(poles[0].secondary?.linkIndices, [12, 13, 14, 15]);
  // NW pole: southbound primary + westbound secondary (arm 2 faces East)
  assert.deepEqual(poles[1].primary.linkIndices, [17, 18, 19]);
  assert.deepEqual(poles[1].secondary?.linkIndices, [1, 3, 4, 5]);

  assert.equal(selectPrimaryVehicleHeads(fourWay).length, 2);
  assert.equal(pairCornerVehiclePoles(fourWay.slice(0, 1)).length, 1);
  assert.equal(pairCornerVehiclePoles(fourWay.slice(0, 2)).length, 2);
});

test('TrafficLightLayer batches 2 L-shaped corner poles (2 perpendicular horizontal heads each) + 8 ped poles', () => {
  const assemblies: SignalAssembly[] = [
    {
      id: 'tls_main',
      nodeId: 'n_main',
      x: 100,
      y: 200,
      vehicleHeads: [
        {
          x: 105,
          y: 190,
          dir: [0, 1],
          roadWidth: 3.2,
          cantilever: true,
          linkIndices: [0, 1],
        },
        {
          x: 95,
          y: 210,
          dir: [0, -1],
          roadWidth: 3.2,
          cantilever: true,
          linkIndices: [2],
        },
        {
          x: 110,
          y: 204,
          dir: [-1, 0],
          roadWidth: 3.2,
          cantilever: true,
          linkIndices: [3],
        },
        {
          x: 90,
          y: 196,
          dir: [1, 0],
          roadWidth: 3.2,
          cantilever: true,
          linkIndices: [4],
        },
      ],
      pedHeads: Array.from({ length: 8 }, (_, i) => ({
        x: 100 + (i % 2 === 0 ? 5 : -5),
        y: 196 + i,
        dir: (i % 2 === 0 ? [-1, 0] : [1, 0]) as XY,
        linkIndex: 5 + Math.floor(i / 2),
        crossingId: `cw_${Math.floor(i / 2)}`,
      })),
    },
  ];

  const layer = new TrafficLightLayer(assemblies, [100, 200]);
  // 1 merged pole mesh + 1 merged housing mesh + 1 instanced lens mesh
  assert.equal(layer.group.children.length, 3);
  const lensMesh = layer.group.children[2] as THREE.InstancedMesh;
  // 2 corner L-poles x 2 perpendicular arms x 3 lenses = 12 vehicle lenses
  // + 8 ped posts x 2 vertical lenses = 16 ped lenses => 28 lenses total
  assert.equal(lensMesh.count, 28);

  const getPos = (idx: number) => {
    const m = new THREE.Matrix4();
    lensMesh.getMatrixAt(idx, m);
    return new THREE.Vector3().setFromMatrixPosition(m);
  };
  // Pole 0 Arm 1 (lenses 0..2): horizontal along X (Red -> Green)
  const p0 = getPos(0);
  const p1 = getPos(1);
  const p2 = getPos(2);
  // Pole 0 Arm 2 (lenses 3..5): 90° perpendicular, horizontal along Z
  const p3 = getPos(3);
  const p4 = getPos(4);
  const p5 = getPos(5);
  assert.ok(Math.abs(p0.y - p1.y) < 1e-6 && Math.abs(p1.y - p2.y) < 1e-6);
  assert.ok(Math.abs(p0.y - p3.y) < 1e-6 && Math.abs(p3.y - p5.y) < 1e-6);
  const arm1Axis = p2.clone().sub(p0).normalize();
  const arm2Axis = p5.clone().sub(p3).normalize();
  // Arm 1 and Arm 2 horizontal light axes must be perpendicular (dot product ≈ 0)
  assert.ok(Math.abs(arm1Axis.dot(arm2Axis)) < 1e-5, `Expected perpendicular heads, dot=${arm1Axis.dot(arm2Axis)}`);

  // Vertical layout check for pedestrian head 0 (lenses 12 = red top, 13 = green bottom)
  const pedRedPos = getPos(12);
  const pedGreenPos = getPos(13);
  assert.ok(pedRedPos.y > pedGreenPos.y + 0.25);

  // State string indices:
  // [0..1] pole 0 arm 1 ('rG'->green), [2] pole 1 arm 1 ('y'->yellow),
  // [3] pole 1 arm 2 westbound ('r'->red), [4] pole 0 arm 2 eastbound ('G'->green),
  // [5..8] ped ('GrGr')
  layer.update([{ id: 'tls_main', state: 'rGyrGGrGr' }]);

  const c = new THREE.Color();
  // Pole 0 Arm 1 (lenses 0..2, links [0,1] -> green)
  lensMesh.getColorAt(0, c);
  assert.equal(c.getHex(), 0x3b1515); // dim red
  lensMesh.getColorAt(2, c);
  assert.equal(c.getHex(), 0x18e865); // lit green

  // Pole 0 Arm 2 (lenses 3..5, link [4] -> green)
  lensMesh.getColorAt(3, c);
  assert.equal(c.getHex(), 0x3b1515); // dim red
  lensMesh.getColorAt(5, c);
  assert.equal(c.getHex(), 0x18e865); // lit green

  // Pole 1 Arm 1 (lenses 6..8, link [2] -> yellow)
  lensMesh.getColorAt(7, c);
  assert.equal(c.getHex(), 0xffc414); // lit yellow

  // Pole 1 Arm 2 (lenses 9..11, link [3] -> red)
  lensMesh.getColorAt(9, c);
  assert.equal(c.getHex(), 0xff2a2a); // lit red
  lensMesh.getColorAt(11, c);
  assert.equal(c.getHex(), 0x10331e); // dim green

  // Pedestrian head 0 (linkIndex 5 -> 'G' -> green): lenses 12 (red), 13 (green)
  lensMesh.getColorAt(12, c);
  assert.equal(c.getHex(), 0x3b1515); // dim red
  lensMesh.getColorAt(13, c);
  assert.equal(c.getHex(), 0x18e865); // lit green

  // Pedestrian head 2 (linkIndex 6 -> 'r' -> red): lenses 16 (red), 17 (green)
  lensMesh.getColorAt(16, c);
  assert.equal(c.getHex(), 0xff2a2a); // lit red
  lensMesh.getColorAt(17, c);
  assert.equal(c.getHex(), 0x10331e); // dim green

  // Switch to all-red vehicles & all-green pedestrians
  layer.update([{ id: 'tls_main', state: 'rrrrrGGGG' }]);
  for (const redIdx of [0, 3, 6, 9]) {
    lensMesh.getColorAt(redIdx, c);
    assert.equal(c.getHex(), 0xff2a2a);
  }
  lensMesh.getColorAt(16, c);
  assert.equal(c.getHex(), 0x3b1515); // ped 2 dim red
  lensMesh.getColorAt(17, c);
  assert.equal(c.getHex(), 0x18e865); // ped 2 lit green

  layer.dispose();
  assert.equal(layer.group.parent, null);
});
