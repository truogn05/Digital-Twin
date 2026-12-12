import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

  // Verify D3-5 has NO red railings on its East (parking-lot) facade (x ≈ 29 in local world),
  // while having red railings on its West (courtyard) facade (x ≈ 13)
  const d35Only = buildBuildingsLayer([dCluster[1]], [400, 550]);
  const d35RedMesh = d35Only.visualGroup.children.find(
    (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === 0xb92b2b,
  );
  assert.ok(d35RedMesh, 'Expected red railings on D3-5 West/courtyard side');
  const posAttr = d35RedMesh.geometry.getAttribute('position');
  let maxRedX = -Infinity;
  let minRedX = Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    if (vx > maxRedX) maxRedX = vx;
    if (vx < minRedX) minRedX = vx;
  }
  // D3-5 spans world x in [13, 29]; East face is at x=29 -> maxRedX must stay well west of East face!
  assert.ok(minRedX < 14.0, `Expected West courtyard red railings near x=13, got minRedX=${minRedX}`);
  assert.ok(maxRedX < 27.5, `Expected NO red railings on D3-5 East parking side (x=29), got maxRedX=${maxRedX}`);
  d35Only.dispose();

  // Verify D5 has red railings ONLY on its North courtyard corridor (map y=540 -> world z=+10),
  // and ZERO red railings on its South classroom-window-only wall (map y=523 -> world z=+27)
  const d5Only = buildBuildingsLayer([dCluster[2]], [400, 550]);
  const d5RedMesh = d5Only.visualGroup.children.find(
    (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === 0xb92b2b,
  );
  assert.ok(d5RedMesh, 'Expected red railings on D5 North corridor');
  const d5Pos = d5RedMesh.geometry.getAttribute('position');
  let maxRedZ = -Infinity;
  let minRedZ = Infinity;
  for (let i = 0; i < d5Pos.count; i++) {
    const vz = d5Pos.getZ(i);
    if (vz > maxRedZ) maxRedZ = vz;
    if (vz < minRedZ) minRedZ = vz;
  }
  assert.ok(minRedZ < 12.0, `Expected North corridor red railings near z=10, got minRedZ=${minRedZ}`);
  assert.ok(maxRedZ < 14.0, `Expected NO red railings on D5 South wall (z=27), got maxRedZ=${maxRedZ}`);
  d5Only.dispose();

  layer.dispose();
});

test('C7 renders multi-part modern complex with South tunnel, entrance canopy, warm brick plinth, and 3D bronze lettering', () => {
  const c7Footprint: Footprint = {
    id: 'hust-c7',
    name: 'C7',
    isHust: true,
    levels: 9,
    height: 32.4,
    archetype: 'hust_modern_complex',
    polygons: [
      [
        [365.7, 621.9],
        [425.4, 622.1],
        [425.4, 714.2],
        [366.0, 714.2],
        [365.7, 621.9],
      ],
    ],
    parts: [
      {
        levels: 8,
        height: 28.8,
        polygons: [
          [
            [365.7, 621.9],
            [425.4, 622.1],
            [425.4, 642.2],
            [365.7, 642.2],
            [365.7, 621.9],
          ],
        ],
      },
      {
        levels: 9,
        height: 32.4,
        polygons: [
          [
            [402.1, 632.9],
            [425.3, 632.9],
            [425.3, 659.1],
            [402.1, 659.1],
            [402.1, 632.9],
          ],
        ],
      },
    ],
  };

  const c7Layer = buildBuildingsLayer([c7Footprint], [400, 620]);
  assert.equal(c7Layer.badgeGroup.children.length, 1, 'Expected C7 rooftop badge');
  assert.ok(c7Layer.navData.wallSegments.length >= 8, 'Expected wall colliders for C7 parts');

  const hasColorMesh = (hex: number) =>
    c7Layer.visualGroup.children.some(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === hex,
    );

  assert.ok(hasColorMesh(0x414b59), 'Expected dark charcoal frame/canopy/tunnel mesh on C7');
  assert.ok(hasColorMesh(0xd4aa6a), 'Expected warm ochre brick plinth mesh on C7');
  assert.ok(hasColorMesh(0xc29b57), 'Expected bronze-gold 3D C7 lettering mesh');

  // Verify finite vertices across all merged visual meshes
  for (const child of c7Layer.visualGroup.children) {
    if (!(child instanceof THREE.Mesh)) continue;
    const pos = child.geometry.getAttribute('position');
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }

  // Raycast onto South wing (map (390, 630) -> world (x=-10, z=-10))
  const raySouthWing = new THREE.Raycaster(new THREE.Vector3(-10, 60, -10), new THREE.Vector3(0, -1, 0));
  const hitSouthWing = c7Layer.pickBuilding(raySouthWing);
  assert.ok(hitSouthWing && hitSouthWing.building.name === 'C7');

  c7Layer.dispose();
});

test('C7 5-part E-shaped complex has hollow walkable basement ramp, 2 recessed West courtyards, and yellow shrub planters', () => {
  const c7EComplex: Footprint = {
    id: 'hust-c7-e',
    name: 'C7',
    isHust: true,
    levels: 9,
    height: 32.4,
    archetype: 'hust_modern_complex',
    polygons: [
      [
        [365.7, 621.9],
        [425.4, 621.9],
        [425.4, 714.2],
        [365.7, 714.2],
        [365.7, 621.9],
      ],
    ],
    parts: [
      {
        levels: 8,
        height: 28.8,
        polygons: [
          [
            [365.7, 621.9],
            [425.4, 621.9],
            [425.4, 642.2],
            [365.7, 642.2],
            [365.7, 621.9],
          ],
        ],
      },
      {
        levels: 9,
        height: 32.4,
        polygons: [
          [
            [402.1, 642.2],
            [425.4, 642.2],
            [425.4, 658.9],
            [402.1, 658.9],
            [402.1, 642.2],
          ],
        ],
      },
      {
        levels: 8,
        height: 28.8,
        polygons: [
          [
            [366.6, 658.9],
            [425.4, 658.9],
            [425.4, 678.0],
            [366.6, 678.0],
            [366.6, 658.9],
          ],
        ],
      },
      {
        levels: 9,
        height: 32.4,
        polygons: [
          [
            [402.2, 678.0],
            [425.4, 678.0],
            [425.4, 693.7],
            [402.2, 693.7],
            [402.2, 678.0],
          ],
        ],
      },
      {
        levels: 8,
        height: 28.8,
        polygons: [
          [
            [366.4, 693.7],
            [425.4, 693.7],
            [425.4, 714.2],
            [366.4, 714.2],
            [366.4, 693.7],
          ],
        ],
      },
    ],
  };

  const c7Layer = buildBuildingsLayer([c7EComplex], [400, 620]);
  const hasColorMesh = (hex: number) =>
    c7Layer.visualGroup.children.some(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === hex,
    );

  assert.ok(hasColorMesh(0x2f6e31), 'Expected low green shrub foliage (0x2f6e31) in C7 planters');
  assert.ok(hasColorMesh(0x4b8f3e), 'Expected bright green shrub tufts & palms (0x4b8f3e) in C7 planters');
  assert.ok(hasColorMesh(0xfefce8), 'Expected glowing ceiling lights (0xfefce8) inside C7 basement');
  assert.ok(hasColorMesh(0xd4aa6a), 'Expected golden-yellow masonry planter walls (0xd4aa6a)');

  // Basement cutout & underground walkable chamber
  assert.equal(c7Layer.navData.basementCutouts.length, 1, 'Expected 1 basement ground cutout polygon for C7');
  const basementPoly = c7Layer.navData.walkablePolys.find((p) => p.buildingName === 'C7' && p.floorNum === -1);
  assert.ok(basementPoly && basementPoly.surfaceY < -2.5, 'Expected underground basement walkable floor (y < -2.5)');
  const basementRamp = c7Layer.navData.stairRamps.find((r) => r.buildingName === 'C7' && r.floorNum === -1);
  assert.ok(basementRamp && basementRamp.yLow < -2.5 && basementRamp.yHigh >= 0, 'Expected descending C7 basement ramp');

  // Both recessed West courtyards produce walkable courtyard ramps & elevated plazas
  const courtyardRamps = c7Layer.navData.stairRamps.filter((r) => r.label === 'Sân trong C7');
  assert.equal(courtyardRamps.length, 2, 'Expected 2 recessed West courtyard ramps on E-shaped C7');

  // Hollow basement portal check: at y = 10m (Floors 2..8), ray hits flush South facade (z ~ -1.9);
  // at y = 2.0m into the tunnel opening (x = -22.35), ray enters past z = -1.9 without hitting Ground Floor facade!
  const tunnelX = -22.35;
  const hitUpper = c7Layer.pickBuilding(new THREE.Raycaster(new THREE.Vector3(tunnelX, 10.0, 4.0), new THREE.Vector3(0, 0, -1)));
  assert.ok(hitUpper && hitUpper.point.z > -2.5, `Expected solid Floors 2..8 at South facade, got z=${hitUpper?.point.z}`);

  const hitPortal = c7Layer.pickBuilding(new THREE.Raycaster(new THREE.Vector3(tunnelX, 2.0, 4.0), new THREE.Vector3(0, 0, -1)));
  assert.ok(!hitPortal || hitPortal.point.z < -6.0, `Expected hollow tunnel portal at y=2m, got z=${hitPortal?.point.z}`);

  // Verify all mesh vertices remain finite
  for (const child of c7Layer.visualGroup.children) {
    if (!(child instanceof THREE.Mesh)) continue;
    const pos = child.geometry.getAttribute('position');
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }

  c7Layer.dispose();
});

test('Thư viện Tạ Quang Bửu renders North clock portico, blue cornice, dark plinth, 8-floor wings, and red HUST monument', () => {
  const tqbFootprint: Footprint = {
    id: 'hust-tqb-real',
    name: 'Thư viện Tạ Quang Bửu',
    isHust: true,
    levels: 10,
    height: 36,
    archetype: 'hust_library',
    polygons: [
      [
        [260.5, 514.1],
        [343.7, 514.1],
        [343.7, 566.1],
        [260.5, 566.1],
        [260.5, 514.1],
      ],
    ],
  };

  // origin [300, 540] -> center roughly at (2, 0), North facade near z = -25, portico further North around z = -29.5
  const tqbLayer = buildBuildingsLayer([tqbFootprint], [300, 540]);
  assert.ok(tqbLayer.navData.wallSegments.length >= 8, 'Expected wall colliders for TQB library and clock portico');

  const hasColorMesh = (hex: number) =>
    tqbLayer.visualGroup.children.some(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === hex,
    );

  assert.ok(hasColorMesh(0x244c8f), 'Expected signature royal-blue trim mesh on TQB library');
  assert.ok(hasColorMesh(0x2a3038), 'Expected dark granite plinth and steps mesh on TQB library');
  assert.ok(hasColorMesh(0xb92b2b), 'Expected red 3D HUST monument sign on TQB front plaza');

  for (const child of tqbLayer.visualGroup.children) {
    if (!(child instanceof THREE.Mesh)) continue;
    const pos = child.geometry.getAttribute('position');
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }

  // Verify the royal-blue clock bezel / facade sits on the NORTH side (z < -20), not reversed South (+Z)
  const blueMesh = tqbLayer.visualGroup.children.find(
    (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === 0x244c8f,
  );
  assert.ok(blueMesh);
  const bluePos = blueMesh.geometry.getAttribute('position');
  let maxBlueZ = -Infinity;
  for (let i = 0; i < bluePos.count; i++) {
    if (bluePos.getZ(i) > maxBlueZ) maxBlueZ = bluePos.getZ(i);
  }
  assert.ok(maxBlueZ < -20, `Expected clock & blue facade facing North (-Z), got maxBlueZ=${maxBlueZ}`);

  // Raycast onto protruding North clock portico around world (2, -27)
  const rayPortico = new THREE.Raycaster(new THREE.Vector3(2, 20, -27), new THREE.Vector3(0, -1, 0));
  const hitPortico = tqbLayer.pickBuilding(rayPortico);
  assert.ok(hitPortico && hitPortico.building.name === 'Thư viện Tạ Quang Bửu');
  assert.ok(hitPortico.point.y > 11, `Expected raycast to hit projecting clock portico roof (~12.9m), got y=${hitPortico.point.y}`);

  tqbLayer.dispose();
});

test('C-cluster near C1 (C3, C5, C10) renders D3/D5-style crimson railings and glass, and Floor 1 canteen/gate stays below Floor 2', () => {
  const cClusterSample: Footprint[] = [
    {
      id: 'hust-c3',
      name: 'C3',
      isHust: true,
      levels: 3,
      height: 10.8,
      archetype: 'hust_lecture_hall',
      polygons: [
        [
          [239.5, 768.1],
          [331.8, 768.6],
          [331.8, 783.0],
          [239.5, 782.6],
          [239.5, 768.1],
        ],
      ],
    },
    {
      id: 'hust-c5',
      name: 'C5',
      isHust: true,
      levels: 3,
      height: 10.8,
      archetype: 'hust_lecture_hall',
      polygons: [
        [
          [238.3, 680.6],
          [343.8, 680.7],
          [343.8, 695.0],
          [238.3, 694.8],
          [238.3, 680.6],
        ],
      ],
    },
    {
      id: 'hust-c10',
      name: 'C10',
      isHust: true,
      levels: 4,
      height: 14.4,
      archetype: 'hust_lecture_hall',
      polygons: [
        [
          [253.1, 643.3],
          [335.0, 643.3],
          [335.1, 658.5],
          [253.2, 666.3],
          [253.1, 643.3],
        ],
      ],
    },
  ];

  const cLayer = buildBuildingsLayer(cClusterSample, [290, 700]);
  const hasRedRailing = cLayer.visualGroup.children.some(
    (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === 0xb92b2b,
  );
  const hasGlass = cLayer.visualGroup.children.some(
    (c): c is THREE.Mesh =>
      c instanceof THREE.Mesh &&
      (c.material as THREE.MeshStandardMaterial).transparent === true &&
      (c.material as THREE.MeshStandardMaterial).color.getHex() === 0xdaf0fc,
  );
  assert.ok(hasRedRailing, 'Expected D3/D5-style crimson-red corridor railings on C3, C5, C10');
  assert.ok(hasGlass, 'Expected bright translucent classroom glass windows on C3, C5, C10');
  assert.ok(
    cLayer.navData.walkablePolys.some((p) => p.buildingName === 'C3' && p.floorNum === 2),
    'Expected walkable multi-floor corridor polygons on C3',
  );
  for (const child of cLayer.visualGroup.children) {
    if (!(child instanceof THREE.Mesh)) continue;
    const pos = child.geometry.getAttribute('position');
    assert.ok(pos && pos.count > 0);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
    }
  }
  cLayer.dispose();

  // Verify Floor 1 canteen & overhead gate in a real-sized D3 stairwell stay strictly below Floor 2 slab (y <= 3.82m)
  const realD3Like: Footprint = {
    id: 'hust-d3-real-check',
    name: 'D3',
    isHust: true,
    levels: 5,
    height: 18,
    archetype: 'hust_lecture_hall',
    polygons: [
      [
        [356.8, 567.1],
        [429.0, 568.5],
        [429.1, 582.6],
        [425.6, 586.4],
        [412.2, 586.5],
        [368.2, 585.4],
        [356.9, 588.0],
        [356.8, 567.1],
      ],
    ],
  };
  const d3Layer = buildBuildingsLayer([realD3Like], [400, 575]);
  const darkFrameMesh = d3Layer.visualGroup.children.find(
    (c): c is THREE.Mesh => c instanceof THREE.Mesh && (c.material as THREE.MeshStandardMaterial).color.getHex() === 0x414b59,
  );
  assert.ok(darkFrameMesh, 'Expected Floor 1 canteen/gate dark-frame mesh on D3 stairwell');
  const dfPos = darkFrameMesh.geometry.getAttribute('position');
  let maxDarkFrameY = -Infinity;
  for (let i = 0; i < dfPos.count; i++) {
    if (dfPos.getY(i) > maxDarkFrameY) maxDarkFrameY = dfPos.getY(i);
  }
  // Floor 2 slab starts at BASE_Y + 3.6 - 0.14 = 3.80m; no Floor 1 dark frame/gate vertex may protrude above 3.85m!
  assert.ok(
    maxDarkFrameY <= 3.85,
    `Expected Floor 1 canteen/gate dark-frame to stay strictly below Floor 2 slab (<= 3.85m), got maxY=${maxDarkFrameY}`,
  );
  d3Layer.dispose();

  // Verify defensive exclusion of non-existent building 2c20e477-af2f-4cb7-81df-3fedda733699-0
  const excludedLayer = buildBuildingsLayer(
    [
      {
        id: '2c20e477-af2f-4cb7-81df-3fedda733699-0',
        isHust: true,
        levels: 3,
        height: 10.8,
        polygons: [
          [
            [360.1, 544.0],
            [371.6, 544.0],
            [371.6, 548.3],
            [360.1, 548.3],
            [360.1, 544.0],
          ],
        ],
      },
    ],
    [365, 546],
  );
  assert.equal(excludedLayer.pickBuilding(new THREE.Raycaster(new THREE.Vector3(0, 30, 0), new THREE.Vector3(0, -1, 0))), null);
  excludedLayer.dispose();
});

test('C1 administrative building & Quảng trường C1 fountain, crest, arches and steps build and dispose cleanly', () => {
  const c1Building: Footprint = {
    id: '7f41b2fc-58c3-4b94-be91-f5a3bd2b0c1b-0',
    name: 'C1',
    isHust: true,
    levels: 4,
    height: 14.4,
    archetype: 'hust_c1_admin',
    polygons: [
      [
        [116.06, 815.14],
        [282.23, 815.07],
        [282.19, 832.45],
        [116.09, 832.36],
        [116.06, 815.14],
      ],
    ],
    parts: [
      {
        id: 'part-1206532592',
        height: 3.6,
        levels: 1,
        polygons: [
          [
            [183.06, 832.53],
            [205.56, 832.55],
            [205.56, 844.05],
            [183.06, 844.04],
            [183.06, 832.53],
          ],
        ],
      },
      {
        id: 'part-1206532593',
        height: 14.4,
        levels: 4,
        polygons: [
          [
            [116.06, 815.14],
            [282.23, 815.07],
            [282.19, 832.45],
            [116.09, 832.36],
            [116.06, 815.14],
          ],
        ],
      },
    ],
  };

  const c1Layer = buildBuildingsLayer([c1Building], [200, 780]);
  const c1Ramp = c1Layer.navData.stairRamps.find((r) => r.buildingName === 'C1');
  assert.ok(c1Ramp, 'Expected C1 front entrance stair ramp');
  const fountainCol = c1Layer.navData.cylinders.find((c) => c.radius >= 7.5);
  assert.ok(fountainCol, 'Expected Quảng trường C1 circular fountain cylinder collider');
  assert.ok(c1Layer.navData.stepSeats.length >= 6, 'Expected C1 front granite step seats');
  assert.ok(c1Layer.visualGroup.children.length >= 10, 'Expected C1 wings, crest, lattice, arches, flag & fountain');
  c1Layer.dispose();
});

test('D7 SW entrance canopy, 5-floor switchback stairs & D7-D9 open multi-story connector pavilion render with Floor 2-5 continuity', () => {
  const mapPath = path.resolve(import.meta.dirname, '..', 'public', 'map.json');
  const mapData = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
  const d7d9 = mapData.buildings.filter((b: Footprint) => b.name === 'D7' || b.name === 'D9');
  const layer = buildBuildingsLayer(d7d9, mapData.origin);

  const d7SwRamps = layer.navData.stairRamps.filter((r) => r.label === 'Cầu thang D7 SW');
  assert.equal(d7SwRamps.length, 8, 'Expected 4 floors x 2 flights = 8 switchback ramps inside D7 SW stairwell');
  const d7EntryRamp = layer.navData.stairRamps.find((r) => r.label === 'Bậc cửa D7');
  assert.ok(d7EntryRamp, 'Expected D7 canopy front step ramp');

  const d7FloorsWithHoles = layer.navData.walkablePolys.filter((p) => p.buildingName === 'D7' && (p.holes?.length ?? 0) > 0);
  assert.ok(d7FloorsWithHoles.length >= 4, 'Expected D7 Floors 2-5 slabs punched with SW stairwell hole');

  const connectorPolys = layer.navData.walkablePolys.filter((p) => p.buildingName === 'D7-D9');
  assert.equal(connectorPolys.length, 4, 'Expected D7-D9 connector pavilion to have open walkable slabs for Floors 2-5 only (open pilotis at Floor 1)');
  layer.dispose();
});
