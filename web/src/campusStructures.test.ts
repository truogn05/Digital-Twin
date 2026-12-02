import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildRoadMarkingsMesh } from './markings.ts';
import { buildFencesMesh, buildGatesGroup } from './campusStructures.ts';
import type { FenceSpec, GateSpec, RoadMarkingsData } from './types.ts';

test('buildRoadMarkingsMesh builds yellow and white meshes for lines and directional arrows', () => {
  const markings: RoadMarkingsData = {
    lines: [
      { kind: 'yellow_double', shape: [[0, 0], [20, 0]], width: 0.13 },
      { kind: 'yellow_dashed', shape: [[20, 0], [40, 0]], width: 0.14 },
      { kind: 'white_dashed', shape: [[0, 3.2], [30, 3.2]], width: 0.13 },
      { kind: 'stop_line', shape: [[28, 0.2], [28, 6.2]], width: 0.4 },
    ],
    arrows: [
      { x: 22, y: 1.6, angle: 0, kind: 'straight' },
      { x: 22, y: 4.8, angle: 0, kind: 'straight_left' },
    ],
  };
  const group = buildRoadMarkingsMesh(markings, [0, 0]);
  assert.ok(group instanceof THREE.Group);
  assert.equal(group.children.length, 2);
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

test('buildFencesMesh merges HUST, HUCE, and median railing segments cleanly', () => {
  const fences: FenceSpec[] = [
    { id: 'f1', style: 'hust_iron', shape: [[0, 0], [15, 0]] },
    { id: 'f2', style: 'huce_wall', shape: [[0, 10], [12, 10]] },
    { id: 'f3', style: 'median_railing', shape: [[5, 5], [20, 5]] },
  ];
  const group = buildFencesMesh(fences, [0, 0]);
  assert.ok(group instanceof THREE.Group);
  assert.ok(group.children.length >= 4);
  for (const child of group.children) {
    assert.ok(child instanceof THREE.Mesh);
    const pos = child.geometry.getAttribute('position');
    assert.ok(pos.count > 0);
  }
});

test('buildGatesGroup constructs Parabol, HUST portal, KTX, and HUCE gates with finite transforms', () => {
  const gates: GateSpec[] = [
    {
      id: 'gate-parabol',
      name: 'Cổng Parabol',
      university: 'hust',
      style: 'parabol',
      x: 40,
      y: 607,
      angle: 0,
      span: 21.5,
      signText: 'ĐẠI HỌC BÁCH KHOA HÀ NỘI',
    },
    {
      id: 'gate-tdn',
      name: 'Cổng Trần Đại Nghĩa',
      university: 'hust',
      style: 'hust_portal',
      x: 444.7,
      y: 606.1,
      angle: Math.PI,
      span: 18.2,
      hasMedianBooth: true,
      hasBarrier: true,
      signText: 'ĐẠI HỌC BÁCH KHOA HÀ NỘI',
    },
    {
      id: 'gate-huce',
      name: 'Cổng ĐH Xây dựng',
      university: 'huce',
      style: 'huce_main',
      x: 36.8,
      y: 444.1,
      angle: 0,
      span: 12.6,
      hasBarrier: true,
      signText: 'TRƯỜNG ĐẠI HỌC XÂY DỰNG HÀ NỘI',
    },
    {
      id: 'gate-hust-d3-parking',
      name: 'Cổng Nhà xe D3–D5',
      university: 'hust',
      style: 'parking_canopy',
      x: 438.2,
      y: 593.2,
      angle: -Math.PI / 2,
      span: 6.2,
      signText: 'NHÀ XE D3–D5',
    },
  ];
  const group = buildGatesGroup(gates, [477, 492]);
  assert.ok(group instanceof THREE.Group);
  assert.equal(group.children.length, 4);
  for (const child of group.children) {
    assert.ok(Number.isFinite(child.position.x));
    assert.ok(Number.isFinite(child.position.y));
    assert.ok(Number.isFinite(child.position.z));
    assert.ok(child.children.length > 0);
  }
  // Verify D3-D5 parking canopy includes pavilion + corrugated roof bays + merged steel/bikes
  const d3Parking = group.children[3];
  assert.ok(d3Parking.children.length >= 20, `Expected detailed D3-D5 parking pavilion & canopies, got ${d3Parking.children.length}`);
});
