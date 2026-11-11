import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildBuildingsLayer, createBuildingSelectionFrame } from './buildings.ts';
import type { Footprint, XY } from './types.ts';

const origin: XY = [100, 100];

const sampleBuildings: Footprint[] = [
  {
    id: 'hust-d3',
    name: 'D3',
    isHust: true,
    levels: 5,
    height: 18,
    archetype: 'hust_lecture_hall',
    polygons: [
      [
        [90, 90],
        [130, 90],
        [130, 104],
        [90, 104],
        [90, 90],
      ],
    ],
  },
  {
    id: 'hust-lib',
    name: 'Thư viện Tạ Quang Bửu',
    isHust: true,
    levels: 10,
    height: 36,
    archetype: 'hust_library',
    polygons: [
      [
        [140, 80],
        [220, 80],
        [220, 130],
        [140, 130],
        [140, 80],
      ],
    ],
  },
  {
    id: 'outside-generic',
    isHust: false,
    height: 9,
    polygons: [
      [
        [40, 40],
        [52, 40],
        [52, 52],
        [40, 52],
        [40, 40],
      ],
    ],
  },
];

test('buildBuildingsLayer creates symbolic sliced blocks and raycasts exact building volumes', () => {
  const layer = buildBuildingsLayer(sampleBuildings, origin);
  assert.ok(layer.visualGroup.children.length >= 3, 'Expected symbolic white mass and floor slice layers');
  assert.equal(layer.badgeGroup.children.length, 2, 'Expected rooftop badges for D3 and Thư viện Tạ Quang Bửu');

  // Raycast straight down onto D3 at map (110, 97) -> world (x = 10, z = 3)
  const rayD3 = new THREE.Raycaster(new THREE.Vector3(10, 50, 3), new THREE.Vector3(0, -1, 0));
  const hitD3 = layer.pickBuilding(rayD3);
  assert.ok(hitD3);
  assert.equal(hitD3.building.name, 'D3');
  assert.equal(hitD3.index, 0);

  // Raycast straight down onto Thư viện Tạ Quang Bửu central tower at map (180, 105) -> world (x = 80, z = -5)
  const rayLib = new THREE.Raycaster(new THREE.Vector3(80, 60, -5), new THREE.Vector3(0, -1, 0));
  const hitLib = layer.pickBuilding(rayLib);
  assert.ok(hitLib);
  assert.equal(hitLib.building.name, 'Thư viện Tạ Quang Bửu');
  assert.equal(hitLib.index, 1);

  // Raycast into empty space
  const rayEmpty = new THREE.Raycaster(new THREE.Vector3(500, 50, 500), new THREE.Vector3(0, -1, 0));
  assert.equal(layer.pickBuilding(rayEmpty), null);

  // Selection frame hugs exact blocks without outer bounding box padding
  const libFrame = layer.createSelectionFrame(sampleBuildings[1]);
  assert.ok(libFrame.children.length >= 8, 'Expected exact block outlines and tight shells for stepped library blocks');

  const d3Frame = createBuildingSelectionFrame(sampleBuildings[0], origin);
  assert.equal(d3Frame.children.length, 2, 'Expected 1 exact edge wireframe and 1 tight shell for single-block D3');

  layer.dispose();
});
