import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { AgentRenderer, type AgentPose } from './agentModels.ts';

test('AgentRenderer builds seamless pedestrian, seated pedestrian, motorcycle rider, and car without gaps or NaN', () => {
  const renderer = new AgentRenderer();
  const poses: AgentPose[] = [
    {
      entity: { id: 'ped_walk', type: 'pedestrian', x: 0, y: 0, angle: 0, length: 0.44, width: 0.44, speed: 1.4 },
      x: 0,
      z: 0,
      yaw: 0,
    },
    {
      entity: { id: 'ped_sit', type: 'pedestrian', x: 2, y: 0, angle: 180, length: 0.44, width: 0.44, speed: 0, pose: 'sit' },
      x: 2,
      z: 0,
      yaw: -Math.PI,
    },
    {
      entity: { id: 'moto_1', type: 'motorcycle', x: 5, y: 0, angle: 0, length: 1.6, width: 0.56, speed: 7.0 },
      x: 5,
      z: 0,
      yaw: 0,
    },
    {
      entity: { id: 'car_1', type: 'car', x: 9, y: 0, angle: 0, length: 3.8, width: 1.52, speed: 8.0 },
      x: 9,
      z: 0,
      yaw: 0,
    },
  ];

  renderer.update(poses, 0.1);
  assert.ok(renderer.group.children.length >= 6, 'Expected instanced meshes for all agent parts');

  for (const child of renderer.group.children) {
    const mesh = child as THREE.InstancedMesh;
    const pos = mesh.geometry.attributes.position;
    const norm = mesh.geometry.attributes.normal;
    const col = mesh.geometry.attributes.color;
    assert.ok(pos && pos.count > 0, 'Geometry must have positions');
    assert.ok(norm && norm.count === pos.count, 'Geometry must have normals');
    assert.ok(col && col.count === pos.count, 'Geometry must have vertex colors');
    for (let i = 0; i < pos.array.length; i++) {
      assert.ok(Number.isFinite(pos.array[i]), 'Vertex position must be finite');
    }
  }

  // Inspect pedestrian torso+head mesh continuity from pelvis (~0.71m) through neck to head (~1.695m)
  // Order in renderer.group after update: car (2), motorcycle (2), pedestrian (4: body, leg, seatedLeg, arm)
  const pedBodyMesh = renderer.group.children[4] as THREE.InstancedMesh;
  pedBodyMesh.geometry.computeBoundingBox();
  const bb = pedBodyMesh.geometry.boundingBox!;
  assert.ok(bb.min.y <= 0.72 && bb.max.y >= 1.68, `Unexpected torso+head height span [${bb.min.y.toFixed(2)}, ${bb.max.y.toFixed(2)}]`);
  // Shoulders must extend beyond arm pivot (±0.165) so arms seat cleanly inside shoulders with zero gap
  assert.ok(bb.max.x >= 0.22 && bb.min.x <= -0.22, `Expected seamless shoulder width >= 0.44m, got [${bb.min.x.toFixed(2)}, ${bb.max.x.toFixed(2)}]`);

  // Motorcycle seated rider must remain lower than a standing student (~1.64m)
  const motoChassisMesh = renderer.group.children[2] as THREE.InstancedMesh;
  motoChassisMesh.geometry.computeBoundingBox();
  const mbb = motoChassisMesh.geometry.boundingBox!;
  assert.ok(mbb.max.y < 1.66, `Expected motorcycle+rider height < 1.66m, got ${mbb.max.y.toFixed(2)}`);

  renderer.dispose();
});
