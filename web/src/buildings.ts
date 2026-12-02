import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingPart, Footprint, XY } from './types.ts';

const BASE_Y = 0.34;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
UNIT_BOX.deleteAttribute('uv');

const TMP_MAT = new THREE.Matrix4();
const TMP_POS = new THREE.Vector3();
const TMP_QUAT = new THREE.Quaternion();
const TMP_SCALE = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function normalizeGeometry(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (g !== geom) geom.dispose();
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  return g;
}

function makeBox(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  tx = 1,
  tz = 0,
): THREE.BufferGeometry {
  const angle = -Math.atan2(tz, tx);
  TMP_POS.set(cx, cy, cz);
  TMP_QUAT.setFromAxisAngle(Y_AXIS, angle);
  TMP_SCALE.set(w, h, d);
  TMP_MAT.compose(TMP_POS, TMP_QUAT, TMP_SCALE);
  const geom = UNIT_BOX.clone();
  geom.applyMatrix4(TMP_MAT);
  return geom;
}

export function polygonShape(rings: XY[][], origin: XY): THREE.Shape | null {
  if (!rings.length || rings[0].length < 3) return null;
  const points = (ring: XY[]) => ring.map(([x, y]) => new THREE.Vector2(x - origin[0], y - origin[1]));
  const shape = new THREE.Shape(points(rings[0]));
  rings
    .slice(1)
    .filter((ring) => ring.length >= 3)
    .forEach((ring) => shape.holes.push(new THREE.Path(points(ring))));
  return shape;
}

function extrudeShape(shape: THREE.Shape, yBottom: number, height: number): THREE.BufferGeometry {
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, height),
    bevelEnabled: false,
    curveSegments: 1,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, yBottom, 0);
  return normalizeGeometry(geom);
}

/**
 * Returns outer ring points in 3D ground plane (wx, wz) = (x - origin[0], -(y - origin[1]))
 * oriented so that signed area > 0, where outward normal of edge P_i -> P_{i+1} is (tz, -tx).
 */
function getWorldOuterRing(rings: XY[][], origin: XY): [number, number][] {
  if (!rings.length || rings[0].length < 3) return [];
  const raw: [number, number][] = rings[0].map(([x, y]) => [x - origin[0], -(y - origin[1])]);
  while (
    raw.length > 2 &&
    Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]) < 1e-3
  ) {
    raw.pop();
  }
  const pts: [number, number][] = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) >= 0.4) {
      pts.push(p);
    }
  }
  if (pts.length < 3) return [];
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    area2 += x1 * z2 - x2 * z1;
  }
  if (area2 < 0) pts.reverse();
  return pts;
}

interface GeometryBuckets {
  genericMass: THREE.BufferGeometry[];
  hustWhiteMass: THREE.BufferGeometry[];
  hustFloorSlice: THREE.BufferGeometry[];
  hustSubtleCap: THREE.BufferGeometry[];
}

/**
 * Adds symbolic horizontal floor/window slice bands along the exterior walls of a polygon block.
 */
function addSymbolicFloorSlices(
  worldRing: [number, number][],
  levels: number,
  totalHeight: number,
  sliceBucket: THREE.BufferGeometry[],
  minEdgeLen = 6.5,
) {
  const floors = Math.max(1, levels);
  const floorH = totalHeight / floors;
  const bandH = Math.min(1.35, floorH * 0.38);

  for (let i = 0; i < worldRing.length; i++) {
    const [x1, z1] = worldRing[i];
    const [x2, z2] = worldRing[(i + 1) % worldRing.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < minEdgeLen) continue;

    const tx = dx / len;
    const tz = dz / len;
    // Outward normal in (wx, wz) when area > 0 is (tz, -tx)
    const nx = tz;
    const nz = -tx;

    const midX = (x1 + x2) * 0.5 + nx * 0.04;
    const midZ = (z1 + z2) * 0.5 + nz * 0.04;
    const bandW = Math.max(2.0, len - 1.8);

    for (let f = 0; f < floors; f++) {
      // Leave a clean ground base below the first band
      const bandCenterY = BASE_Y + (f + 0.58) * floorH;
      if (bandCenterY + bandH * 0.5 > BASE_Y + totalHeight - 0.35) continue;
      sliceBucket.push(makeBox(midX, bandCenterY, midZ, bandW, bandH, 0.08, tx, tz));
    }
  }
}

/**
 * Builds the minimalist white stepped 3D architectural model for Tạ Quang Bửu Library
 * matching the reference screenshot:
 * - Central 10-story white tower with 9 horizontal gray slice bands
 * - West & East 4-story side wings with 3 horizontal gray slice bands
 * - South entrance canopy, columns & steps
 * - Rooftop elevator box (tum mái)
 * Returns the exact solid blocks of the library for tight 3D selection & raycasting.
 */
function buildSymbolicLibrary(
  building: Footprint,
  origin: XY,
  buckets: GeometryBuckets,
): THREE.BufferGeometry[] {
  const worldRing = getWorldOuterRing(building.polygons, origin);
  if (worldRing.length < 3) return [];

  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const [wx, wz] of worldRing) {
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  const towerW = spanX * 0.48; // ~40m
  const towerD = spanZ * 0.9; // ~46.8m
  const towerH = building.height || 36; // 10 floors

  const wingW = (spanX - towerW) * 0.5; // ~21.6m each side
  const wingD = spanZ * 0.82; // ~42.6m
  const wingH = towerH * 0.44; // ~16m (4 floors)

  const solidBlocks: THREE.BufferGeometry[] = [];

  // 1. Central 10-story tower block
  const towerBlock = makeBox(cx, BASE_Y + towerH * 0.5, cz, towerW, towerH, towerD);
  buckets.hustWhiteMass.push(towerBlock.clone());
  solidBlocks.push(towerBlock);

  // 9 symbolic horizontal floor slices on the central tower (front & back faces)
  const towerBandW = towerW - 3.6;
  const towerFloorH = towerH / 10;
  for (let fl = 1; fl <= 9; fl++) {
    const bandY = BASE_Y + fl * towerFloorH + 0.2;
    for (const dir of [-1, 1]) {
      buckets.hustFloorSlice.push(
        makeBox(cx, bandY, cz + dir * (towerD * 0.5 + 0.04), towerBandW, 1.45, 0.08),
      );
    }
  }

  // 2. West & East 4-story wings
  for (const side of [-1, 1]) {
    const wingX = cx + side * (towerW * 0.5 + wingW * 0.5);
    const wingBlock = makeBox(wingX, BASE_Y + wingH * 0.5, cz, wingW, wingH, wingD);
    buckets.hustWhiteMass.push(wingBlock.clone());
    solidBlocks.push(wingBlock);

    // 3 horizontal floor slices on each wing (front, back, and outer side face)
    const wingFloorH = wingH / 4;
    for (let fl = 1; fl <= 3; fl++) {
      const bandY = BASE_Y + fl * wingFloorH + 0.15;
      for (const zDir of [-1, 1]) {
        buckets.hustFloorSlice.push(
          makeBox(wingX, bandY, cz + zDir * (wingD * 0.5 + 0.04), wingW - 2.2, 1.3, 0.08),
        );
      }
      buckets.hustFloorSlice.push(
        makeBox(
          wingX + side * (wingW * 0.5 + 0.04),
          bandY,
          cz,
          wingD - 3.0,
          1.3,
          0.08,
          0,
          1,
        ),
      );
    }
  }

  // 3. Rooftop elevator/skylight box (tum mái)
  const tumW = towerW * 0.4;
  const tumD = towerD * 0.38;
  const tumH = 2.8;
  const tumBlock = makeBox(cx, BASE_Y + towerH + tumH * 0.5, cz, tumW, tumH, tumD);
  buckets.hustSubtleCap.push(tumBlock.clone());
  solidBlocks.push(tumBlock);

  // 4. South entrance canopy & steps facing Đài phun nước Bách Khoa (+wz direction)
  const frontZ = cz + towerD * 0.5;
  const canopyW = towerW * 0.65;
  const canopyD = 3.8;
  const canopyY = BASE_Y + 5.8;
  const canopyBlock = makeBox(cx, canopyY, frontZ + canopyD * 0.5, canopyW, 0.55, canopyD);
  buckets.hustWhiteMass.push(canopyBlock.clone());
  solidBlocks.push(canopyBlock);

  for (const colOffset of [-0.34, -0.11, 0.11, 0.34]) {
    buckets.hustWhiteMass.push(
      makeBox(cx + canopyW * colOffset, BASE_Y + 2.9, frontZ + canopyD - 0.5, 0.7, 5.8, 0.7),
    );
  }
  buckets.hustSubtleCap.push(
    makeBox(cx, BASE_Y + 0.45, frontZ + canopyD * 0.55, canopyW + 2.4, 0.9, canopyD + 1.4),
  );

  return solidBlocks;
}

function createBuildingBadge(text: string, x: number, y: number, z: number): THREE.Sprite {
  if (typeof document === 'undefined') {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
    sprite.position.set(x, y, z);
    return sprite;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(16, 12, 352, 64, 14);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 32px "Segoe UI", sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 192, 45, 330);
  }
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
  );
  sprite.position.set(x, y, z);
  sprite.scale.set(28, 6.4, 1);
  sprite.renderOrder = 8;
  return sprite;
}

const BADGE_NAMES = new Set([
  'D3',
  'D5',
  'D3-5',
  'D7',
  'D4',
  'D6',
  'D8',
  'D9',
  'D2A',
  'D2B',
  'Thư viện Tạ Quang Bửu',
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C7',
  'C9',
  'C10',
  'Nhà B1',
  'Nhà TC',
  'Nhà thi đấu Bách Khoa',
]);

export interface BuildingsLayerResult {
  visualGroup: THREE.Group;
  badgeGroup: THREE.Group;
  pickBuilding(
    raycaster: THREE.Raycaster,
  ): { building: Footprint; index: number; point: THREE.Vector3 } | null;
  createSelectionFrame(building: Footprint): THREE.Group;
  dispose(): void;
}

export function buildBuildingsLayer(buildings: Footprint[], origin: XY): BuildingsLayerResult {
  const visualGroup = new THREE.Group();
  const badgeGroup = new THREE.Group();

  const buckets: GeometryBuckets = {
    genericMass: [],
    hustWhiteMass: [],
    hustFloorSlice: [],
    hustSubtleCap: [],
  };

  const pickingGeometries: THREE.BufferGeometry[] = [];
  const triangleCounts: { count: number; buildingIndex: number }[] = [];
  // Store exact 3D solid blocks per building so selection frame hugs the exact building mass
  const buildingBlocksMap = new Map<Footprint, THREE.BufferGeometry[]>();

  buildings.forEach((building, index) => {
    const shape = polygonShape(building.polygons, origin);
    if (!shape) return;
    const height = building.height || 9;
    const solidBlocks: THREE.BufferGeometry[] = [];

    if (!building.isHust) {
      const blockGeom = extrudeShape(shape, BASE_Y, height);
      buckets.genericMass.push(blockGeom.clone());
      solidBlocks.push(blockGeom);
    } else if (building.archetype === 'hust_library') {
      const libBlocks = buildSymbolicLibrary(building, origin, buckets);
      solidBlocks.push(...libBlocks);
    } else if (building.parts?.length) {
      // Multi-part HUST buildings (C7, Nhà B1, C1, KTX B7): render exact stepped part blocks + horizontal slices
      const baseH = building.archetype === 'hust_c1_admin' ? 3.6 : 3.6;
      const baseGeom = extrudeShape(shape, BASE_Y, baseH);
      buckets.hustWhiteMass.push(baseGeom.clone());
      solidBlocks.push(baseGeom);

      building.parts.forEach((part: BuildingPart) => {
        const partShape = polygonShape(part.polygons, origin);
        const partRing = getWorldOuterRing(part.polygons, origin);
        if (!partShape || partRing.length < 3) return;
        const partGeom = extrudeShape(partShape, BASE_Y, part.height);
        buckets.hustWhiteMass.push(partGeom.clone());
        solidBlocks.push(partGeom);
        if (part.levels >= 2) {
          addSymbolicFloorSlices(partRing, part.levels, part.height, buckets.hustFloorSlice, 5.5);
        }
      });
    } else {
      // HUST Lecture halls (D3, D5, D3-5, D7, D4, D6, D8, D9, C2-C10, Dorms, etc.):
      // Clean white block + symbolic horizontal floor slices along facades
      const levels = building.levels || Math.max(1, Math.round(height / 3.6));
      const blockGeom = extrudeShape(shape, BASE_Y, height);
      buckets.hustWhiteMass.push(blockGeom.clone());
      solidBlocks.push(blockGeom);

      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length >= 3 && levels >= 2) {
        addSymbolicFloorSlices(worldRing, levels, height, buckets.hustFloorSlice, 6.0);
      }
    }

    buildingBlocksMap.set(building, solidBlocks);
    for (const blk of solidBlocks) {
      const pickClone = blk.clone();
      const triCount = pickClone.getAttribute('position').count / 3;
      pickingGeometries.push(pickClone);
      triangleCounts.push({ count: triCount, buildingIndex: index });
    }

    // Add rooftop badge for key HUST buildings
    if (building.name && BADGE_NAMES.has(building.name)) {
      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length) {
        let cx = 0,
          cz = 0;
        for (const [wx, wz] of worldRing) {
          cx += wx;
          cz += wz;
        }
        cx /= worldRing.length;
        cz /= worldRing.length;
        badgeGroup.add(createBuildingBadge(building.name, cx, BASE_Y + height + 4.5, cz));
      }
    }
  });

  const materialConfigs: {
    key: keyof GeometryBuckets;
    params: THREE.MeshStandardMaterialParameters;
  }[] = [
    { key: 'genericMass', params: { color: 0xd8dfe6, roughness: 0.88 } },
    { key: 'hustWhiteMass', params: { color: 0xf8fafc, roughness: 0.48, metalness: 0.04 } },
    { key: 'hustFloorSlice', params: { color: 0xcbd5e1, roughness: 0.42, metalness: 0.08 } },
    { key: 'hustSubtleCap', params: { color: 0xe2e8f0, roughness: 0.55 } },
  ];

  for (const { key, params } of materialConfigs) {
    const list = buckets[key];
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    if (merged) {
      visualGroup.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial(params)));
    }
    list.forEach((g) => g.dispose());
  }

  let pickingMesh: THREE.Mesh | null = null;
  const totalTriangles = triangleCounts.reduce((acc, item) => acc + item.count, 0);
  const faceToBuilding = new Int32Array(totalTriangles);
  let offset = 0;
  for (const item of triangleCounts) {
    faceToBuilding.fill(item.buildingIndex, offset, offset + item.count);
    offset += item.count;
  }
  if (pickingGeometries.length) {
    const mergedPick = mergeGeometries(pickingGeometries, false);
    if (mergedPick) {
      pickingMesh = new THREE.Mesh(
        mergedPick,
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      );
      pickingMesh.updateMatrixWorld(true);
    }
    pickingGeometries.forEach((g) => g.dispose());
  }

  return {
    visualGroup,
    badgeGroup,
    pickBuilding(raycaster: THREE.Raycaster) {
      if (!pickingMesh || !visualGroup.visible) return null;
      const hits: THREE.Intersection[] = [];
      pickingMesh.raycast(raycaster, hits);
      if (!hits.length) return null;
      hits.sort((a, b) => a.distance - b.distance);
      const hit = hits[0];
      const faceIdx = hit.faceIndex ?? -1;
      if (faceIdx < 0 || faceIdx >= faceToBuilding.length) return null;
      const bIndex = faceToBuilding[faceIdx];
      return { building: buildings[bIndex], index: bIndex, point: hit.point };
    },
    createSelectionFrame(building: Footprint) {
      const blocks = buildingBlocksMap.get(building);
      return createBuildingSelectionFrame(building, origin, blocks);
    },
    dispose() {
      if (pickingMesh) {
        pickingMesh.geometry.dispose();
        (pickingMesh.material as THREE.Material).dispose();
      }
      buildingBlocksMap.forEach((blocks) => blocks.forEach((b) => b.dispose()));
      buildingBlocksMap.clear();
    },
  };
}

/**
 * Wraps ONLY the exact 3D blocks of the selected building — no outer bounding box
 * and no empty air around stepped or L/U-shaped buildings.
 */
export function createBuildingSelectionFrame(
  building: Footprint,
  origin: XY,
  exactBlocks?: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();
  let blocks = exactBlocks ? exactBlocks.map((b) => b.clone()) : [];

  if (!blocks.length) {
    const shape = polygonShape(building.polygons, origin);
    if (!shape) return group;
    blocks = [extrudeShape(shape, BASE_Y, building.height || 9)];
  }

  const shellMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x0284c7,
  });

  for (const blockGeom of blocks) {
    const edgesGeom = new THREE.EdgesGeometry(blockGeom, 24);
    group.add(new THREE.LineSegments(edgesGeom, edgeMat.clone()));
    group.add(new THREE.Mesh(blockGeom, shellMat.clone()));
  }

  shellMat.dispose();
  edgeMat.dispose();
  return group;
}
