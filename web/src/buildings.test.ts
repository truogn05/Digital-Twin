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

test('D-cluster buildings render red railings, D3 protruding porch, and D3-5 hollow 1st-floor parking', () => {
  const dCluster: Footprint[] = [
    {
      id: 'hust-d3',
      name: 'D3',
      isHust: true,
      levels: 5,
      height: 18,
      archetype: 'hust_lecture_hall',
      polygons: [
        [
          [368, 569],
          [412, 569],
          [412, 583],
          [368, 583],
          [368, 569],
        ],
      ],
    },
    {
      id: 'hust-d35',
      name: 'D3-5',
      isHust: true,
      levels: 5,
      height: 18,
      archetype: 'hust_lecture_hall',
      polygons: [
        [
          [413, 530],
          [429, 530],
          [429, 568],
          [413, 568],
          [413, 530],
        ],
      ],
    },
    {
      id: 'hust-d5',
      name: 'D5',
      isHust: true,
      levels: 5,
      height: 18,
      archetype: 'hust_lecture_hall',
      polygons: [
        [
          [356, 523],
          [416, 523],
          [416, 540],
          [356, 540],
          [356, 523],
        ],
      ],
    },
  ];

  const layer = buildBuildingsLayer(dCluster, [400, 550]);
  // Check crimson red railing mesh & bright translucent glass are present among merged visual meshes
  const hasRedRailing = layer.visualGroup.children.some((child) => {
    if (!(child instanceof THREE.Mesh)) return false;
    const mat = child.material as THREE.MeshStandardMaterial;
    return mat.color.getHex() === 0xb92b2b;
  });
  assert.ok(hasRedRailing, 'Expected crimson-red railings (0xb92b2b) on D-cluster buildings');

  const hasTranslucentGlass = layer.visualGroup.children.some((child) => {
    if (!(child instanceof THREE.Mesh)) return false;
    const mat = child.material as THREE.MeshStandardMaterial;
    return mat.transparent === true && mat.opacity < 0.9 && mat.color.getHex() === 0xdaf0fc;
  });
  assert.ok(hasTranslucentGlass, 'Expected bright translucent glass windows on D-cluster buildings');

  // D3 protruding porch canopy at North center: map (390, 586) -> world (-10, -36) is 3m north of wall y=583
  const rayNorthPorch = new THREE.Raycaster(new THREE.Vector3(-10, 30, -36), new THREE.Vector3(0, -1, 0));
  const hitNorthPorch = layer.pickBuilding(rayNorthPorch);
  assert.ok(hitNorthPorch && hitNorthPorch.building.name === 'D3');
  assert.ok(hitNorthPorch.point.y > 3.8, `Expected overhead canopy on D3 North side, got y=${hitNorthPorch.point.y}`);

  // D3 South back landing: map (390, 567.8) -> world (-10, -17.8) has elevated deck/steps WITHOUT overhead canopy!
  const raySouthBack = new THREE.Raycaster(new THREE.Vector3(-10, 30, -17.8), new THREE.Vector3(0, -1, 0));
  const hitSouthBack = layer.pickBuilding(raySouthBack);
  assert.ok(hitSouthBack && hitSouthBack.building.name === 'D3');
  assert.ok(hitSouthBack.point.y < 2.0, `Expected NO overhead canopy on D3 South side, got y=${hitSouthBack.point.y}`);

  // D3 center ground floor is genuinely HOLLOW straight through from North to South (at y=2.5m above elevated deck)
  const rayD3Through = new THREE.Raycaster(new THREE.Vector3(-10, 2.5, -45), new THREE.Vector3(0, 0, 1));
  const hitD3Through = layer.pickBuilding(rayD3Through);
  assert.ok(
    !hitD3Through || hitD3Through.building.name !== 'D3',
    `Expected D3 center ground floor to be hollow straight through, hit ${hitD3Through?.building.name}`,
  );

  // D3-5 hollow 1st floor: horizontal ray through center AND North/South stair ends at y=2.5m passes straight through
  const rayHollowCenter = new THREE.Raycaster(new THREE.Vector3(5, 2.5, 1), new THREE.Vector3(1, 0, 0));
  assert.equal(layer.pickBuilding(rayHollowCenter), null, 'Expected D3-5 center ground floor to be hollow');
  const rayHollowNorthEnd = new THREE.Raycaster(new THREE.Vector3(5, 2.5, -15), new THREE.Vector3(1, 0, 0));
  assert.equal(layer.pickBuilding(rayHollowNorthEnd), null, 'Expected D3-5 North stair end to be open, not closed wall');

  // Same horizontal ray at 3rd floor (y=9.0m) MUST hit solid upper floors of D3-5
  const rayUpper = new THREE.Raycaster(new THREE.Vector3(5, 9.0, 1), new THREE.Vector3(1, 0, 0));
  const hitUpper = layer.pickBuilding(rayUpper);
  assert.ok(hitUpper && hitUpper.building.name === 'D3-5', 'Expected D3-5 upper floors (2-5) to be solid');

  layer.dispose();
});
