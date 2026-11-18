import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  pedHeadYaw,
  resolvePedAspect,
  resolveVehicleAspect,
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

test('TrafficLightLayer batches poles, housings, and updates instanced lens colors from SUMO state', () => {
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
          roadWidth: 8,
          cantilever: true,
          linkIndices: [0, 1],
        },
        {
          x: 96,
          y: 206,
          dir: [1, 0],
          roadWidth: 3.5,
          cantilever: false,
          linkIndices: [2],
        },
      ],
      pedHeads: [
        {
          x: 105,
          y: 194,
          dir: [-1, 0],
          linkIndex: 3,
          crossingId: 'cw_1',
        },
      ],
    },
  ];

  const layer = new TrafficLightLayer(assemblies, [100, 200]);
  // 1 merged pole mesh + 1 merged housing mesh + 1 instanced lens mesh
  assert.equal(layer.group.children.length, 3);
  const lensMesh = layer.group.children[2] as THREE.InstancedMesh;
  // 2 horizontal cantilever heads x 3 lenses = 6 lenses (no standalone ped posts or secondary mast boxes)
  assert.equal(lensMesh.count, 6);

  // Horizontal layout check: all 3 lenses of head 0 share identical world Y and distinct horizontal positions
  const m0 = new THREE.Matrix4();
  const m1 = new THREE.Matrix4();
  const m2 = new THREE.Matrix4();
  lensMesh.getMatrixAt(0, m0);
  lensMesh.getMatrixAt(1, m1);
  lensMesh.getMatrixAt(2, m2);
  const p0 = new THREE.Vector3().setFromMatrixPosition(m0);
  const p1 = new THREE.Vector3().setFromMatrixPosition(m1);
  const p2 = new THREE.Vector3().setFromMatrixPosition(m2);
  assert.ok(Math.abs(p0.y - p1.y) < 1e-6 && Math.abs(p1.y - p2.y) < 1e-6);
  assert.ok(p0.distanceTo(p2) > 0.65);

  layer.update([{ id: 'tls_main', state: 'rGyG' }]);

  const c = new THREE.Color();
  // Vehicle head 0 (indices [0,1] -> 'rG' -> green): lenses 0..2
  lensMesh.getColorAt(0, c);
  assert.equal(c.getHex(), 0x3b1515); // dim red
  lensMesh.getColorAt(2, c);
  assert.equal(c.getHex(), 0x18e865); // lit green

  // Vehicle head 1 (index [2] -> 'y' -> yellow): lenses 3..5
  lensMesh.getColorAt(4, c);
  assert.equal(c.getHex(), 0xffc414); // lit yellow

  // Switch to all-red vehicles
  layer.update([{ id: 'tls_main', state: 'rrrr' }]);
  lensMesh.getColorAt(0, c);
  assert.equal(c.getHex(), 0xff2a2a); // head 0 lit red
  lensMesh.getColorAt(2, c);
  assert.equal(c.getHex(), 0x10331e); // head 0 dim green
  lensMesh.getColorAt(3, c);
  assert.equal(c.getHex(), 0xff2a2a); // head 1 lit red

  layer.dispose();
  assert.equal(layer.group.parent, null);
});
