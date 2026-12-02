import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  buildRaisedMediansGroup,
  buildSidewalkDetailsGroup,
  createSidewalkMaterials,
  pointInIndexedPolygons,
} from './streetscape.ts';
import type { GateSpec, MapData, XY } from './types.ts';

test('createSidewalkMaterials returns valid top and curb materials in headless environment', () => {
  const { topMat, curbMat } = createSidewalkMaterials();
  assert.ok(topMat instanceof THREE.MeshStandardMaterial);
  assert.ok(curbMat instanceof THREE.MeshStandardMaterial);
  topMat.dispose();
  curbMat.dispose();
});

test('buildRaisedMediansGroup builds curb, lawn, shade trees, and ornamental shrubs along median', () => {
  const median = {
    polygons: [
      [
        [360, 603],
        [440, 603],
        [440, 609],
        [360, 609],
      ] as XY[],
    ],
  };
  const group = buildRaisedMediansGroup([median], [400, 606]);
  assert.ok(group instanceof THREE.Group);
  // Extruded body + grass + merged coping/soil/trunks/crowns/shrubs/flowers
  assert.ok(group.children.length >= 8, `Expected rich median meshes, got ${group.children.length}`);
  for (const child of group.children) {
    assert.ok(child instanceof THREE.Mesh);
    const pos = child.geometry.getAttribute('position');
    assert.ok(pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)));
      assert.ok(Number.isFinite(pos.getY(i)));
      assert.ok(Number.isFinite(pos.getZ(i)));
    }
  }
});

test('buildSidewalkDetailsGroup places tree pits, street lamps, and bins on sidewalk polygons', () => {
  const surfaces: MapData['surfaces'] = [
    {
      kind: 'sidewalk',
      polygons: [
        [
          [0, 0],
          [80, 0],
          [80, 4],
          [0, 4],
        ],
      ],
    },
  ];
  const trees: XY[] = [
    [12, 2],
    [32, 2],
    [12, 20], // outside sidewalk
  ];
  const gates: GateSpec[] = [
    {
      id: 'g1',
      name: 'Test Gate',
      university: 'hust',
      style: 'hust_main',
      x: 50,
      y: 2,
      angle: 0,
      span: 10,
      signText: 'TEST',
    },
  ];

  const result = buildSidewalkDetailsGroup(surfaces, trees, gates, [40, 2]);
  assert.equal(result.treePitCount, 2);
  assert.ok(result.lampCount >= 2, `Expected >= 2 street lamps, got ${result.lampCount}`);
  assert.ok(result.binCount >= 1, `Expected >= 1 civic bin, got ${result.binCount}`);
  assert.ok(pointInIndexedPolygons(12, 2, result.sidewalkPolys));
  assert.ok(!pointInIndexedPolygons(12, 20, result.sidewalkPolys));
  assert.ok(result.group.children.length >= 4);
});
