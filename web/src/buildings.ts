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

function makeSlopedBeam(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  thicknessY: number,
  thicknessSide: number,
): THREE.BufferGeometry {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return makeBox(x0, y0, z0, thicknessSide, thicknessY, thicknessSide);
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  const horizLen = Math.hypot(dx, dz);
  const sx = horizLen > 1e-5 ? -dz / horizLen : 1;
  const sy = 0;
  const sz = horizLen > 1e-5 ? dx / horizLen : 0;
  // v = s x u ensures right-handed basis [u, v, s] with det > 0
  const vx = sy * uz - sz * uy;
  const vy = sz * ux - sx * uz;
  const vz = sx * uy - sy * ux;
  TMP_MAT.set(
    ux * len, vx * thicknessY, sx * thicknessSide, (x0 + x1) * 0.5,
    uy * len, vy * thicknessY, sy * thicknessSide, (y0 + y1) * 0.5,
    uz * len, vz * thicknessY, sz * thicknessSide, (z0 + z1) * 0.5,
    0, 0, 0, 1,
  );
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

function makeCylinder(
  cx: number,
  cy: number,
  cz: number,
  rTop: number,
  rBottom: number,
  height: number,
  radialSegments = 12,
): THREE.BufferGeometry {
  const raw = new THREE.CylinderGeometry(rTop, rBottom, height, radialSegments);
  const geom = normalizeGeometry(raw);
  geom.translate(cx, cy, cz);
  return geom;
}

export interface WalkablePoly {
  ring: [number, number][]; // world (wx, wz)
  holes?: [number, number][][]; // cut-out openings (e.g., stairwell shafts) in world (wx, wz)
  surfaceY: number;
  ceilingY: number;
  floorNum: number;
  buildingName?: string;
}

export interface StairRamp {
  cx: number;
  cz: number;
  fx: number; // unit uphill vector X in world space
  fz: number; // unit uphill vector Z in world space
  halfL: number;
  halfW: number;
  yLow: number;
  yHigh: number;
  floorNum: number;
  buildingName?: string;
  label?: string;
}

export interface WallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  yMin: number;
  yMax: number;
  kind: 'wall' | 'railing' | 'fence';
}

export interface CylinderCollider {
  x: number;
  z: number;
  radius: number;
  yMin: number;
  yMax: number;
}

export interface SeatSpot {
  x: number;
  z: number;
  seatY: number;
  facingYaw: number; // Three.js rotation.y where local -Z is forward (0 = -Z North, PI = +Z South)
  kind: 'bench' | 'step';
  label: string;
}

export interface BuildingNavData {
  walkablePolys: WalkablePoly[];
  stairRamps: StairRamp[];
  wallSegments: WallSegment[];
  cylinders: CylinderCollider[];
  stepSeats: SeatSpot[];
  basementCutouts: [number, number][][];
}

function pushRingWalls(
  ring: [number, number][],
  yMin: number,
  yMax: number,
  nav: BuildingNavData,
  kind: 'wall' | 'railing' = 'wall',
) {
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i];
    const [x2, z2] = ring[(i + 1) % ring.length];
    if (Math.hypot(x2 - x1, z2 - z1) < 0.25) continue;
    nav.wallSegments.push({ x1, z1, x2, z2, yMin, yMax, kind });
  }
}

function rectRing(cx: number, cz: number, halfW: number, halfD: number): [number, number][] {
  return [
    [cx - halfW, cz - halfD],
    [cx + halfW, cz - halfD],
    [cx + halfW, cz + halfD],
    [cx - halfW, cz + halfD],
  ];
}

function orientedRectRing(
  cx: number,
  cz: number,
  tx: number,
  tz: number,
  nx: number,
  nz: number,
  halfT: number,
  halfN: number,
): [number, number][] {
  return [
    [cx - tx * halfT - nx * halfN, cz - tz * halfT - nz * halfN],
    [cx + tx * halfT - nx * halfN, cz + tz * halfT - nz * halfN],
    [cx + tx * halfT + nx * halfN, cz + tz * halfT + nz * halfN],
    [cx - tx * halfT + nx * halfN, cz - tz * halfT + nz * halfN],
  ];
}

const D_CLUSTER_NAMES = new Set(['D3', 'D5', 'D3-5', 'D35', 'D7', 'D9']);
const C_CORRIDOR_NAMES = new Set(['C3', 'C4', 'C4b', 'C5', 'C10', 'C10b']);

function isCClusterSpineConnector(building: Footprint): boolean {
  if (!building.isHust) return false;
  if ((building.name || '').trim()) return false;
  const ring = building.polygons?.[0];
  if (!ring || ring.length < 4) return false;
  const { minX, maxX, minY, maxY } = getMapBBox(ring);
  return minX >= 251 && maxX <= 266 && minY >= 664 && maxY <= 816 && maxY - minY > maxX - minX;
}

interface GeometryBuckets {
  genericMass: THREE.BufferGeometry[];
  hustWhiteMass: THREE.BufferGeometry[];
  hustFloorSlice: THREE.BufferGeometry[];
  hustSubtleCap: THREE.BufferGeometry[];
  hustRedRailing: THREE.BufferGeometry[];
  hustCorridorShadow: THREE.BufferGeometry[];
  hustWindowGlass: THREE.BufferGeometry[];
  hustParkingFloor: THREE.BufferGeometry[];
  hustDarkFrame: THREE.BufferGeometry[];
  hustWarmBrick: THREE.BufferGeometry[];
  hustBronzeGold: THREE.BufferGeometry[];
  hustLibraryBlue: THREE.BufferGeometry[];
  hustDarkPlinth: THREE.BufferGeometry[];
  hustPlanterFoliage: THREE.BufferGeometry[];
  hustPlanterFoliageLight: THREE.BufferGeometry[];
  hustBasementLight: THREE.BufferGeometry[];
  hustHazardYellow: THREE.BufferGeometry[];
}

interface PorchAnchor {
  cx: number;
  cz: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  halfW: number;
}

/**
 * Remove duplicate closing vertex, orient CCW in map XY, and merge collinear consecutive edges
 * so short split OSM segments (e.g. 10.2m + 3.2m on D3 NE) become clean continuous walls.
 */
function simplifyCollinearXY(rawRing: XY[]): XY[] {
  let ring: XY[] = rawRing.map(([x, y]) => [x, y]);
  while (
    ring.length > 2 &&
    Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 1e-3
  ) {
    ring.pop();
  }
  if (ring.length < 3) return [];
  let area2 = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area2 += x1 * y2 - x2 * y1;
  }
  if (area2 < 0) ring.reverse();

  let changed = true;
  while (changed && ring.length > 3) {
    changed = false;
    const next: XY[] = [];
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const p0 = ring[(i - 1 + n) % n];
      const p1 = ring[i];
      const p2 = ring[(i + 1) % n];
      const v1x = p1[0] - p0[0];
      const v1y = p1[1] - p0[1];
      const v2x = p2[0] - p1[0];
      const v2y = p2[1] - p1[1];
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 < 0.25) {
        changed = true;
        continue;
      }
      if (l2 < 0.25) {
        next.push(p1);
        continue;
      }
      const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);
      if (dot > 1 - 1e-3) {
        changed = true;
        continue;
      }
      next.push(p1);
    }
    ring = next;
  }
  return ring;
}

type DEdgeRole = 'corridor' | 'stair' | 'wall';

interface MapBBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function getMapBBox(ring: XY[]): MapBBox {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/**
 * Classifies each exterior edge of D3, D3-5, D5, D7, D9 into:
 * - 'corridor': walkable 1.85m recessed open-air corridor with white columns & crimson-red railings (red in user plan)
 * - 'stair': recessed multi-floor switchback staircase tower (yellow in user plan)
 * - 'wall': flush classroom facade with ONLY bright white-framed glass windows (no corridor, no red railing)
 */
function classifyDEdgeRole(
  nameKey: string,
  mx: number,
  my: number,
  onx: number,
  ony: number,
  len: number,
  bbox: MapBBox,
): DEdgeRole {
  const { minX, maxX, minY, maxY } = bbox;

  if (nameKey === 'D3') {
    // NE and mirror NW projecting bays are stairwell towers (handled by addEnclosedSwitchbackStairwell)
    if (
      maxX - minX > 55 &&
      my > maxY - 6.0 &&
      ((mx > maxX - 17.5 && mx < maxX - 2.9) || mx < minX + 13.8)
    ) {
      return 'stair';
    }
    // North corridor + NW corner terrace returns
    if (ony > 0.5) return 'corridor';
    if (Math.abs(onx) > 0.5 && my > minY + 15.5 && len < 6.0) {
      return 'corridor';
    }
    return 'wall';
  }

  if (nameKey === 'D3-5' || nameKey === 'D35') {
    // West courtyard-facing side is the open corridor connecting D3 <-> D5;
    // East & SE stepped sides are flush classroom walls (NO stairwell here, NO red railings on East).
    if (onx < -0.5 && my > minY + 6.5) {
      return 'corridor';
    }
    return 'wall';
  }

  if (nameKey === 'D5') {
    // NW jut-out block is enclosed stairwell tower (skip open railing on all 3 outer sides of the tower)
    if (maxY - minY > 15.5 && maxX - minX > 45 && mx < minX + 14.2 && my > maxY - 5.9) {
      return 'stair';
    }
    // North courtyard-facing side is open corridor
    if (ony > 0.5) return 'corridor';
    return 'wall';
  }

  if (nameKey === 'D7') {
    // NW courtyard-facing diagonal, West-North return, and NE vestibule front edge have open corridor/railings
    if ((ony > 0.4 && onx < -0.2) || (ony > 0.7 && mx < minX + 12.0) || (ony > 0.6 && mx > 399.5 && my > 520.2)) {
      return 'corridor';
    }
    return 'wall';
  }

  if (nameKey === 'D9') {
    // NW stair tower bay & SE stair tower bay are enclosed stairwells
    if (maxX - minX > 60) {
      if (mx < minX + 14.5 && my > maxY - 8.8) return 'stair';
      if (mx > maxX - 14.5 && my < minY + 8.8) return 'stair';
    }
    // North corridor + NE returns
    if (ony > 0.5) return 'corridor';
    if (Math.abs(onx) > 0.5 && my > minY + 15.0 && len < 9.0) {
      return 'corridor';
    }
    return 'wall';
  }

  if (C_CORRIDOR_NAMES.has(nameKey)) {
    if (nameKey === 'C10') {
      return ony < -0.5 && len > 12.0 ? 'corridor' : 'wall';
    }
    if (nameKey === 'C10b') {
      return onx > 0.5 && len > 14.0 ? 'corridor' : 'wall';
    }
    return ony < -0.5 && my < minY + 4.5 ? 'corridor' : 'wall';
  }

  // Unnamed C1..C10 vertical N-S spine connectors routed to buildDCorridorBuilding
  if (!nameKey) {
    return onx < -0.5 && len > 10.0 ? 'corridor' : 'wall';
  }

  return 'wall';
}

/**
 * Selective per-edge inward polygon offset in CCW map XY:
 * - 'corridor' edges inset by 1.85m (genuine walkable open-air corridor)
 * - 'stair' edges inset by 2.60m (genuine recessed multi-floor stairwell shaft)
 * - 'wall' edges stay flush (inset = 0.0m, classroom windows directly on outer facade)
 */
function insetPolygonSelectiveXY(ccwRing: XY[], dists: number[]): XY[] {
  const n = ccwRing.length;
  if (n < 3) return [];
  const lines: { ox: number; oy: number; dx: number; dy: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = ccwRing[i];
    const p1 = ccwRing[(i + 1) % n];
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const inx = -dy / len;
    const iny = dx / len;
    const d = dists[i] ?? 0;
    lines.push({ ox: p0[0] + inx * d, oy: p0[1] + iny * d, dx: dx / len, dy: dy / len });
  }
  const out: XY[] = [];
  for (let i = 0; i < n; i++) {
    const a = lines[(i - 1 + n) % n];
    const b = lines[i];
    const det = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(det) < 1e-4) {
      out.push([b.ox, b.oy]);
    } else {
      const rx = b.ox - a.ox;
      const ry = b.oy - a.oy;
      const t = (rx * b.dy - ry * b.dx) / det;
      out.push([a.ox + t * a.dx, a.oy + t * a.dy]);
    }
  }
  return out;
}

function xyRingToWorldRing(ring: XY[], origin: XY): [number, number][] {
  const pts: [number, number][] = ring.map(([x, y]) => [x - origin[0], -(y - origin[1])]);
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    area2 += x1 * z2 - x2 * z1;
  }
  if (area2 < 0) pts.reverse();
  return pts;
}

function findD3NorthPorchAnchor(worldRing: [number, number][]): PorchAnchor | null {
  let minProj = Infinity;
  let maxProj = -Infinity;
  let sumZ = 0;
  let totalLen = 0;
  let sumTx = 0;
  let sumTz = 0;
  let sumNx = 0;
  let sumNz = 0;

  for (let i = 0; i < worldRing.length; i++) {
    const [x1, z1] = worldRing[i];
    const [x2, z2] = worldRing[(i + 1) % worldRing.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 22.0) continue;
    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    // North-facing facade in Three.js world coordinates has nz < -0.7
    if (nz < -0.7) {
      minProj = Math.min(minProj, x1, x2);
      maxProj = Math.max(maxProj, x1, x2);
      sumZ += (z1 + z2) * 0.5 * len;
      sumTx += tx * len;
      sumTz += tz * len;
      sumNx += nx * len;
      sumNz += nz * len;
      totalLen += len;
    }
  }
  if (totalLen < 12.0) return null;
  const tLen = Math.hypot(sumTx, sumTz) || 1;
  const nLen = Math.hypot(sumNx, sumNz) || 1;
  return {
    cx: (minProj + maxProj) * 0.5,
    cz: sumZ / totalLen,
    tx: sumTx / tLen,
    tz: sumTz / tLen,
    nx: sumNx / nLen,
    nz: sumNz / nLen,
    halfW: 4.7,
  };
}

/**
 * Find the recessed NE corner pocket on D3 (where a short East-facing wall meets a short
 * North-facing wall near maxX, minZ) so we can place the Floor 1 corner entrance steps.
 */
function findD3NECornerPocket(
  worldRing: [number, number][],
): { vx: number; vz: number; widthX: number; depthZ: number } | null {
  let maxX = -Infinity;
  let minZ = Infinity;
  for (const [wx, wz] of worldRing) {
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
  }
  const n = worldRing.length;
  for (let i = 0; i < n; i++) {
    const prev = worldRing[(i - 1 + n) % n];
    const curr = worldRing[i];
    const next = worldRing[(i + 1) % n];
    // Concave corner near NE quadrant (inside maxX and below minZ)
    if (maxX - curr[0] > 1.8 && maxX - curr[0] < 7.5 && curr[1] - minZ > 1.8 && curr[1] - minZ < 7.5) {
      const l1 = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
      const l2 = Math.hypot(next[0] - curr[0], next[1] - curr[1]);
      if (l1 >= 2.0 && l1 <= 7.5 && l2 >= 2.0 && l2 <= 7.5) {
        return {
          vx: curr[0],
          vz: curr[1],
          widthX: Math.min(3.5, maxX - curr[0]),
          depthZ: Math.min(3.6, curr[1] - minZ),
        };
      }
    }
  }
  return null;
}

function clipRingByX(ring: XY[], cutX: number, keepLeft: boolean): XY[] {
  const pts = ring.slice();
  while (
    pts.length > 2 &&
    Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-4
  ) {
    pts.pop();
  }
  if (pts.length < 3) return [];
  const inside = (p: XY) => (keepLeft ? p[0] <= cutX : p[0] >= cutX);
  const out: XY[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const aIn = inside(a);
    const bIn = inside(b);
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const denom = b[0] - a[0];
      const t = Math.abs(denom) > 1e-6 ? (cutX - a[0]) / denom : 0;
      out.push([cutX, a[1] + t * (b[1] - a[1])]);
    } else if (!aIn && bIn) {
      const denom = b[0] - a[0];
      const t = Math.abs(denom) > 1e-6 ? (cutX - a[0]) / denom : 0;
      out.push([cutX, a[1] + t * (b[1] - a[1])]);
      out.push(b);
    }
  }
  return out.length >= 3 ? out : [];
}

/**
 * Adds white-framed translucent glass classroom windows & doors onto a building's inner classroom core walls.
 */
function addClassroomCoreWindows(
  coreWorldRing: [number, number][],
  levels: number,
  totalHeight: number,
  buckets: GeometryBuckets,
  options: { skipGroundFloor?: boolean; hollowCenterX?: { cx: number; halfW: number } | null } = {},
) {
  const floors = Math.max(1, levels);
  const floorH = totalHeight / floors;
  const startFloor = options.skipGroundFloor ? 1 : 0;
  const hollowX = options.hollowCenterX ?? null;

  for (let i = 0; i < coreWorldRing.length; i++) {
    const [x1, z1] = coreWorldRing[i];
    const [x2, z2] = coreWorldRing[(i + 1) % coreWorldRing.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 2.0) continue;

    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    const bayCount = Math.max(1, Math.round(len / 4.2));
    const bayLen = len / bayCount;
    const winW = Math.max(1.0, bayLen - 0.85);

    for (let f = startFloor; f < floors; f++) {
      const floorY = BASE_Y + (f === 0 ? 0.85 : f * floorH);
      const clearH = f === 0 ? Math.max(2.1, floorH - 0.85) : floorH;
      const winH = Math.min(1.65, clearH * 0.56);
      const winY = floorY + clearH * 0.52;

      for (let b = 0; b < bayCount; b++) {
        const sMid = (b + 0.5) * bayLen;
        const bx = x1 + tx * sMid;
        const bz = z1 + tz * sMid;
        if (f === 0 && hollowX && Math.abs(bx - hollowX.cx) < hollowX.halfW + 0.3) {
          continue;
        }
        // Bright translucent glass pane
        buckets.hustWindowGlass.push(
          makeBox(bx + nx * 0.04, winY, bz + nz * 0.04, winW, winH, 0.045, tx, tz),
        );
        // Crisp white aluminum frame & vertical/horizontal mullions
        buckets.hustWhiteMass.push(
          makeBox(bx + nx * 0.06, winY + winH * 0.5, bz + nz * 0.06, winW + 0.10, 0.09, 0.07, tx, tz),
          makeBox(bx + nx * 0.06, winY - winH * 0.5, bz + nz * 0.06, winW + 0.10, 0.09, 0.07, tx, tz),
          makeBox(bx + nx * 0.06, winY + winH * 0.18, bz + nz * 0.06, winW, 0.055, 0.06, tx, tz),
        );
        const mullions = winW > 2.2 ? [-0.5, -0.17, 0.17, 0.5] : [-0.5, 0, 0.5];
        for (const mFrac of mullions) {
          const ms = mFrac * winW;
          buckets.hustWhiteMass.push(
            makeBox(
              bx + tx * ms + nx * 0.06,
              winY,
              bz + tz * ms + nz * 0.06,
              0.075,
              winH + 0.06,
              0.07,
              tx,
              tz,
            ),
          );
        }
      }
    }
  }
}

interface StairwellSpec {
  // Center & orientation in MAP XY coordinates
  cx: number;
  cy: number;
  // Unit flight axis along stairs in MAP XY (lower flight climbs +t, upper return climbs -t)
  tx: number;
  ty: number;
  // Unit outward normal in MAP XY (pointing from corridor outward toward exterior stairwell wall)
  nx: number;
  ny: number;
  shaftW: number;
  shaftD: number;
  startAtGround?: boolean;
  corridorSideWall?: boolean; // solid opaque white wall on corridor side instead of red railing
  flipFlights?: boolean;      // swap lower/upper flight lanes so lower flight ascends on the right-hand side
  openEntryEnd?: boolean;     // leave the -t entry/exit face open (3-wall stairwell instead of 4-wall room)
  keepOuterWallFull?: boolean; // keep +n outer wall full shaftW even when openEntryEnd is true
  openMidGable?: boolean;     // leave West/SW half of +t mid-landing gable open (e.g. D5 NE -> D7 diagonal stair)
  buildingName: string;
}

const UNIFORM_STAIR_SHAFT_W = 10.6;
const UNIFORM_STAIR_SHAFT_D = 5.7;

const D5_TO_D7_LINK = {
  p0X: 415.80,
  p0Y: 523.40,
  p1X: 407.60,
  p1Y: 519.20,
  stairWidth: 4.50,
  stepStartS: 1.00,
  stepEndS: 5.80,
};

function expandDClusterStairBays(nameKey: string, outerXY: XY[]): XY[] {
  if (outerXY.length <= 4) return outerXY;
  const bbox = getMapBBox(outerXY);
  const spanX = bbox.maxX - bbox.minX;

  if (nameKey === 'D3' && spanX > 55) {
    return outerXY.map(([x, y]) => {
      let nx = x;
      let ny = y;
      if (x < 357.5) nx = 354.80;
      if (y > 587.0) ny = 588.50;
      if (y > 585.5 && x > 410.0) ny = 588.50;
      if (x > 424.5 && x < 426.5 && y > 582.0) nx = 426.15;
      return [nx, ny] as XY;
    });
  }

  if (nameKey === 'D5' && spanX > 45) {
    return outerXY.map(([x, y]) => {
      let nx = x;
      let ny = y;
      if (x < 357.0) nx = 354.50;
      if (x > 416.0) nx = 419.20;
      if (y > 539.5) ny = 542.60;
      return [nx, ny] as XY;
    });
  }

  if (nameKey === 'D9' && spanX > 60) {
    const d9Cx = 302.81;
    const d9Cy = 472.59;
    const ux = 0.9986;
    const uy = -0.0525;
    const vx = 0.0525;
    const vy = 0.9986;
    return outerXY.map(([x, y]) => {
      const dx = x - d9Cx;
      const dy = y - d9Cy;
      const u = dx * ux + dy * uy;
      let v = dx * vx + dy * vy;
      if (u < -32.0 && v > 5.0) v = Math.max(v, 10.20);
      if (u > 18.0 && v < -11.5) v = Math.min(v, -13.60);
      return [d9Cx + ux * u + vx * v, d9Cy + uy * u + vy * v] as XY;
    });
  }

  return outerXY;
}

function clipRingByHalfPlane(ring: XY[], ax: number, ay: number, px: number, py: number, keepLeq: boolean): XY[] {
  const pts = ring.slice();
  if (pts.length < 3) return [];
  const val = (p: XY) => (p[0] - px) * ax + (p[1] - py) * ay;
  const inside = (p: XY) => (keepLeq ? val(p) <= 0 : val(p) >= 0);
  const out: XY[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const va = val(a);
    const vb = val(b);
    const aIn = keepLeq ? va <= 0 : va >= 0;
    const bIn = keepLeq ? vb <= 0 : vb >= 0;
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const denom = vb - va;
      const t = Math.abs(denom) > 1e-6 ? -va / denom : 0;
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    } else if (!aIn && bIn) {
      const denom = vb - va;
      const t = Math.abs(denom) > 1e-6 ? -va / denom : 0;
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      out.push(b);
    }
    void inside;
  }
  return out.length >= 3 ? out : [];
}

interface DClusterPlan {
  classroomCoresXY: XY[][];
  stairwells: StairwellSpec[];
}

function rectXY(minX: number, minY: number, maxX: number, maxY: number): XY[] {
  return [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ];
}

function orientedRectXY(
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  vx: number,
  vy: number,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
): XY[] {
  const pt = (u: number, v: number): XY => [cx + ux * u + vx * v, cy + uy * u + vy * v];
  return [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)];
}

/**
 * Builds a THREE.Shape from outerXY with rectangular stairwell cut-out holes punched cleanly
 * through intermediate floor slabs (opposite CW winding enforced for holes).
 */
function polygonShapeWithHoles(outerXY: XY[], holeRingsXY: XY[][], origin: XY): THREE.Shape | null {
  const shape = polygonShape([outerXY], origin);
  if (!shape) return null;
  for (const hole of holeRingsXY) {
    if (hole.length < 3) continue;
    let area2 = 0;
    for (let i = 0; i < hole.length; i++) {
      const [x1, y1] = hole[i];
      const [x2, y2] = hole[(i + 1) % hole.length];
      area2 += x1 * y2 - x2 * y1;
    }
    // Outer ring is CCW (area2 > 0); punch holes with CW winding (area2 < 0)
    const cw = area2 > 0 ? [...hole].reverse() : hole;
    shape.holes.push(new THREE.Path(cw.map(([x, y]) => new THREE.Vector2(x - origin[0], y - origin[1]))));
  }
  return shape;
}

/**
 * Computes clean rectangular classroom cores + enclosed stairwell placements for D3, D3-5, D5, D7, D9
 * so corridors stay 100% straight, wide, and unobstructed with ZERO protruding classroom lumps.
 */
function computeDClusterPlan(nameKey: string, outerXY: XY[], bbox: MapBBox): DClusterPlan | null {
  const { minX, maxX, minY, maxY } = bbox;
  const spanX = maxX - minX;
  const spanY = maxY - minY;

  if (nameKey === 'D3') {
    if (spanX > 55 && outerXY.length > 4) {
      // Real OSM D3: straight rectangular classrooms separated by wide 3.1m North corridor,
      // East N-S connector corridor at X in [413.4, 417.0] linking D3 -> D3-5,
      // and West N-S through-corridor at X in [364.35, 368.25] running straight from North front to South courtyard.
      const farWestCore = rectXY(minX + 0.25, 567.25, 364.35, 579.70);
      const midCore = rectXY(368.25, 568.92, 413.40, 579.70);
      const eastCore = rectXY(417.00, 568.92, maxX - 0.25, 579.70);
      const neStair: StairwellSpec = {
        cx: 420.80,
        cy: 585.65,
        tx: 1,
        ty: 0,
        nx: 0,
        ny: 1,
        shaftW: UNIFORM_STAIR_SHAFT_W,
        shaftD: UNIFORM_STAIR_SHAFT_D,
        corridorSideWall: true, // solid white wall enclosing stairwell on corridor side
        openEntryEnd: true,     // open West entry/exit mouth (3-wall stairwell)
        buildingName: 'D3',
      };
      const nwStair: StairwellSpec = {
        cx: 360.15,
        cy: 585.65,
        tx: -1, // lower flight climbs West (-X) on right-hand (North) side, upper return comes East (+X) on South side
        ty: 0,
        nx: 0,
        ny: 1,
        shaftW: UNIFORM_STAIR_SHAFT_W,
        shaftD: UNIFORM_STAIR_SHAFT_D,
        corridorSideWall: true, // solid white corridor wall along flights
        openEntryEnd: true,     // open East (-t) entry mouth facing West N-S through-corridor
        buildingName: 'D3',
      };
      return { classroomCoresXY: [farWestCore, midCore, eastCore], stairwells: [neStair, nwStair] };
    }
    // Simple synthetic rectangular D3 (e.g., unit test)
    return {
      classroomCoresXY: [rectXY(minX + 0.1, minY + 0.1, maxX - 0.1, maxY - 2.1)],
      stairwells: [],
    };
  }

  if (nameKey === 'D3-5' || nameKey === 'D35') {
    if (spanY > 24 && outerXY.length > 4) {
      // Real OSM D3-5: Floors 2..5 have crisp rectangular classroom blocks (widened West corridor X in [413.45, 419.30]
      // aligned directly inline with D3 East connector corridor & shifted D5 N-S NE stairwell), plus compact WC block at SE.
      const mainCore = rectXY(419.30, 540.45, maxX - 0.18, maxY - 0.12);
      const wcCore: XY[] = [
        [419.30, 530.05],
        [422.15, 530.05],
        [422.15, 532.95],
        [424.20, 532.95],
        [424.20, 536.92],
        [426.42, 536.92],
        [426.42, 540.45],
        [419.30, 540.45],
      ];
      return { classroomCoresXY: [mainCore, wcCore], stairwells: [] };
    }
    return {
      classroomCoresXY: [rectXY(minX + 2.2, minY + 0.15, maxX - 0.15, maxY - 0.15)],
      stairwells: [],
    };
  }

  if (nameKey === 'D5') {
    if (spanX > 45 && outerXY.length > 4) {
      // Real OSM D5: crisp rectangular classroom blocks up to X=413.35, widened 3.2m straight North corridor,
      // NW open-entry stairwell on West end, and N-S NE stairwell aligned straight ahead of D3->D3-5 sightline & linking to D7.
      const mainCore = rectXY(minX + 0.2, 523.60, 413.35, 533.70);
      const nwStair: StairwellSpec = {
        cx: 359.85,
        cy: 539.75,
        tx: -1, // lower flight climbs West (-X) on right-hand (North) side
        ty: 0,
        nx: 0,
        ny: 1,
        shaftW: UNIFORM_STAIR_SHAFT_W,
        shaftD: UNIFORM_STAIR_SHAFT_D,
        corridorSideWall: true,
        openEntryEnd: true,
        buildingName: 'D5',
      };
      const neCornerStair: StairwellSpec = {
        cx: 416.30,
        cy: 528.90,
        tx: 0,
        ty: -1, // walk straight South from D3-5 corridor straight onto/up D5 NE stairs (right-hand = West X in [413.69, 416.20])
        nx: 1,
        ny: 0,
        shaftW: UNIFORM_STAIR_SHAFT_W,
        shaftD: UNIFORM_STAIR_SHAFT_D,
        corridorSideWall: true,
        openEntryEnd: true,
        keepOuterWallFull: true,
        openMidGable: true,
        buildingName: 'D5',
      };
      return { classroomCoresXY: [mainCore], stairwells: [nwStair, neCornerStair] };
    }
    return {
      classroomCoresXY: [rectXY(minX + 0.1, minY + 0.1, maxX - 0.1, maxY - 2.1)],
      stairwells: [],
    };
  }

  if (nameKey === 'D7' && spanX > 45 && outerXY.length > 4) {
    // Inset classroom core along corridors, then clip back NE end (u <= 2.2) for D5->D7 diagonal stair
    // AND clip back SW end (X >= 363.2) so D7 SW bay stays hollow on all floors for D7 main stairs & D7<->D9 bridge!
    const d7Ux = 0.7645;
    const d7Uy = 0.6447;
    const insetCore = insetPolygonSelectiveXY(outerXY, computeSelectiveInsets('D7', outerXY, bbox));
    const cutPtX = 398.0 + d7Ux * 2.2;
    const cutPtY = 521.8 + d7Uy * 2.2;
    const neClipped = clipRingByHalfPlane(insetCore, d7Ux, d7Uy, cutPtX, cutPtY, true);
    const swClipped = neClipped.length >= 3 ? clipRingByX(neClipped, 363.2, false) : neClipped;
    const finalCore = swClipped.length >= 3 ? swClipped : neClipped;
    return {
      classroomCoresXY: finalCore.length >= 3 ? [finalCore] : insetCore.length >= 3 ? [insetCore] : [],
      stairwells: [],
    };
  }

  if (nameKey === 'D9' && spanX > 60 && outerXY.length > 4) {
    // Real OSM D9: clean oriented rectangular classroom blocks aligned to D9's true axis (~ -3 deg),
    // unobstructed straight North corridor + East hallway return, and BOTH uniform x1.5 NW & SE stairwells!
    const d9Cx = 302.81;
    const d9Cy = 472.59;
    const ux = 0.9986;
    const uy = -0.0525;
    const vx = 0.0525;
    const vy = 0.9986;
    const mainCore = orientedRectXY(d9Cx, d9Cy, ux, uy, vx, vy, -44.8, 32.6, -10.0, 0.70);
    const eastCore = orientedRectXY(d9Cx, d9Cy, ux, uy, vx, vy, 32.6, 40.9, -7.4, 4.20);
    const toMap = (u: number, v: number): [number, number] => [d9Cx + ux * u + vx * v, d9Cy + uy * u + vy * v];
    const [nwCx, nwCy] = toMap(-39.4, 7.05);
    const [seCx, seCy] = toMap(38.2, -10.65);
    const nwStair: StairwellSpec = {
      cx: nwCx,
      cy: nwCy,
      tx: -ux,
      ty: -uy,
      nx: vx,
      ny: vy, // outer wall North (+v); open doorway South (-v) directly onto North corridor
      shaftW: UNIFORM_STAIR_SHAFT_W,
      shaftD: UNIFORM_STAIR_SHAFT_D,
      buildingName: 'D9',
    };
    const seStair: StairwellSpec = {
      cx: seCx,
      cy: seCy,
      tx: -ux,
      ty: -uy,
      nx: -vx,
      ny: -vy, // outer wall South (-v); open doorway North (+v) onto East hallway return
      shaftW: UNIFORM_STAIR_SHAFT_W,
      shaftD: UNIFORM_STAIR_SHAFT_D,
      buildingName: 'D9',
    };
    return { classroomCoresXY: [mainCore, eastCore], stairwells: [nwStair, seStair] };
  }

  if (nameKey === 'C10' && spanX > 60 && outerXY.length > 4) {
    const mainCore = rectXY(262.45, 647.55, 334.90, 658.45);
    const westWing = rectXY(253.25, 643.50, 261.60, 666.15);
    const seBlock = rectXY(321.70, 638.20, 326.60, 647.60);
    return { classroomCoresXY: [mainCore, westWing, seBlock], stairwells: [] };
  }

  if (nameKey === 'C10b' && outerXY.length > 4) {
    const core = rectXY(335.10, 636.70, 342.85, 658.30);
    const swWing = rectXY(327.80, 636.70, 335.10, 642.85);
    return { classroomCoresXY: [core, swWing], stairwells: [] };
  }

  return null;
}

function createCanteenSignMesh(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  tx: number,
  tz: number,
): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(w, h);
  let mat: THREE.MeshStandardMaterial;
  if (typeof document === 'undefined') {
    mat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.45 });
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#1e40af';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 72px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CĂNG TIN', canvas.width * 0.5, canvas.height * 0.52);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texture,
      roughness: 0.42,
      emissive: 0x0f172a,
      emissiveIntensity: 0.12,
    });
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(cx, cy, cz);
  // Face outward along (-tx, -tz) toward stairwell entry landing
  mesh.rotation.y = Math.atan2(-tx, -tz);
  return mesh;
}

/**
 * Builds a properly ENCLOSED 3D multi-floor switchback stairwell tower:
 * - Solid crisp white masonry exterior walls on outer, left & right sides (with vertical/banded translucent glass stairwell windows)
 * - Solid interior corridor-side shield wall alongside the cut-out floor opening + wide 2.1m open doorway at the stair landing on every floor
 * - Concrete switchback stair flights (lower flight + mid-landing + upper return flight) + interior crimson-red handrail + rooftop penthouse
 * - Returns the exact rectangular stairwell cut-out hole (both map XY & world XZ) to punch cleanly through Floors 2..N slabs!
 */
function addEnclosedSwitchbackStairwell(
  spec: StairwellSpec,
  origin: XY,
  levels: number,
  totalHeight: number,
  buckets: GeometryBuckets,
  nav?: BuildingNavData,
  visualGroup?: THREE.Group,
): { holeMapXY: XY[]; holeWorldXZ: [number, number][] } {
  const [ox, oy] = origin;
  const floors = Math.max(2, levels);
  const floorH = totalHeight / floors;
  const halfW = spec.shaftW * 0.5;
  const halfD = spec.shaftD * 0.5;
  const wallT = 0.24;

  // Convert center and orthonormal axes from MAP XY -> Three.js World XZ (wx = x - ox, wz = -(y - oy))
  const shaftCx = spec.cx - ox;
  const shaftCz = -(spec.cy - oy);
  const tx = spec.tx;
  const tz = -spec.ty;
  const nx = spec.nx;
  const nz = -spec.ny;

  // Layout along flight axis t:
  //   [-halfW + wallT .. entryEnd] : solid floor entry landing + open 2.1m corridor doorway
  //   [entryEnd .. midStart]       : lower flight (+t, outer lane +n) & upper return flight (-t, inner lane -n)
  //   [midStart .. halfW - wallT]  : mid-floor landing at midY
  const entryLen = Math.min(2.35, Math.max(1.95, spec.shaftW * 0.22));
  const midLen = Math.min(1.90, Math.max(1.45, spec.shaftW * 0.18));
  const entryStart = -halfW + wallT;
  const entryEnd = entryStart + entryLen;
  const midEnd = halfW - wallT;
  const midStart = midEnd - midLen;
  const flightSpan = Math.max(2.0, midStart - entryEnd);
  const stepsPerFlight = Math.max(7, Math.round(flightSpan / 0.56));

  // 1. Cut-out hole strictly over the stair flights + mid-landing (leaves entry landing solid on every floor!)
  const holeHalfL = (midEnd - entryEnd) * 0.5;
  const holeCenterAlong = (entryEnd + midEnd) * 0.5;
  const holeHalfD = halfD - wallT - 0.04;
  const holeMapCenterX = spec.cx + spec.tx * holeCenterAlong;
  const holeMapCenterY = spec.cy + spec.ty * holeCenterAlong;
  const holeMapXY = orientedRectXY(
    holeMapCenterX,
    holeMapCenterY,
    spec.tx,
    spec.ty,
    spec.nx,
    spec.ny,
    -holeHalfL,
    holeHalfL,
    -holeHalfD,
    holeHalfD,
  );
  const holeWorldXZ = xyRingToWorldRing(holeMapXY, origin);

  // 2. SOLID OPAQUE ENCLOSING EXTERIOR WALLS (Outer +n, Right +t, optional Left -t — NO see-through glass!)
  const corrWallOffset = -(halfD - wallT * 0.5);
  const shieldStart = entryEnd;
  const shieldLen = Math.max(0.5, midEnd - shieldStart);
  const shieldMidAlong = (shieldStart + midEnd) * 0.5;
  const doorMidAlong = (entryStart + entryEnd) * 0.5;
  const shortenOuter = Boolean(spec.openEntryEnd && !spec.keepOuterWallFull);
  const outerAlong = shortenOuter ? shieldMidAlong : 0;
  const outerWidth = shortenOuter ? shieldLen + wallT : spec.shaftW;

  const outerWallCx = shaftCx + tx * outerAlong + nx * (halfD - wallT * 0.5);
  const outerWallCz = shaftCz + tz * outerAlong + nz * (halfD - wallT * 0.5);
  buckets.hustWhiteMass.push(
    makeBox(outerWallCx, BASE_Y + totalHeight * 0.5, outerWallCz, outerWidth, totalHeight, wallT, tx, tz),
  );
  // Subtle horizontal floor stringcourse bands on solid outer stairwell wall for architectural relief
  for (let f = 1; f < floors; f++) {
    buckets.hustSubtleCap.push(
      makeBox(
        outerWallCx + nx * 0.05,
        BASE_Y + f * floorH,
        outerWallCz + nz * 0.05,
        outerWidth + 0.08,
        0.16,
        0.10,
        tx,
        tz,
      ),
    );
  }
  // Compute exact mid-landing slab elevations (chiếu nghỉ) so gable parapets sit flush on every mid-landing
  const midYs: number[] = [];
  for (let f = 0; f < floors - 1; f++) {
    const fBase = BASE_Y + (f === 0 ? (spec.startAtGround ? 0.08 : 0.85) : f * floorH + 0.16);
    const fTop = BASE_Y + (f + 1) * floorH + 0.16;
    midYs.push((fBase + fTop) * 0.5);
  }

  // End gable walls (+t, and -t when closed):
  // - +t (mid-landing gable end): base masonry wall up to Mid-Landing 1 underside + barred window,
  //   then for EVERY mid-landing a solid white cement/brick parapet anchored FLUSH on the mid-landing slab (mY - 0.18 .. mY + 1.04)
  //   with a thin red top coping rail, leaving upper stairwell bay open!
  // - -t (entry-landing gable end when closed): solid Floor 1 wall + floor-flush cement parapets on Floors 2..N
  for (const side of spec.openEntryEnd ? [1] : [-1, 1]) {
    const endAlong = side * (halfW - wallT * 0.5);
    const endCx = shaftCx + tx * endAlong;
    const endCz = shaftCz + tz * endAlong;
    // Left & right corner piers framing the gable opening
    for (const nSide of [-1, 1]) {
      const nOff = nSide * (halfD - 0.16);
      buckets.hustWhiteMass.push(
        makeBox(endCx + nx * nOff, BASE_Y + totalHeight * 0.5, endCz + nz * nOff, 0.30, totalHeight, 0.30, tx, tz),
      );
    }
    const clearD = Math.max(0.8, spec.shaftD - 0.42);
    const winW = Math.min(1.45, clearD * 0.52);
    const winH = 0.52;
    const addBarredWindow = (winY: number) => {
      const winX = endCx + tx * (side * (wallT * 0.5 + 0.02));
      const winZ = endCz + tz * (side * (wallT * 0.5 + 0.02));
      buckets.hustWindowGlass.push(makeBox(winX, winY, winZ, 0.04, winH - 0.08, winW - 0.08, tx, tz));
      buckets.hustDarkFrame.push(
        makeBox(winX, winY + winH * 0.5, winZ, 0.08, 0.06, winW, tx, tz),
        makeBox(winX, winY - winH * 0.5, winZ, 0.08, 0.06, winW, tx, tz),
        makeBox(winX, winY, winZ, 0.08, winH, 0.06, tx, tz),
      );
      for (const bFrac of [-0.46, -0.23, 0.23, 0.46]) {
        buckets.hustDarkFrame.push(
          makeBox(winX + nx * (bFrac * winW), winY, winZ + nz * (bFrac * winW), 0.07, winH, 0.045, tx, tz),
        );
      }
    };

    if (side === 1 && midYs.length > 0) {
      if (spec.openMidGable) {
        // Leave the ENTIRE +t (South) mid-landing gable wide open toward the D5 -> D7 diagonal stair
        // (NO East cement parapet, NO red coping bars, NO horizontal header beam across the stairs!).
      } else {
        // Base wall up to Mid-Landing 1 underside (no gap under first mid-landing!)
        const firstSlabBot = midYs[0] - 0.18;
        const baseWallH = Math.max(0.6, firstSlabBot - BASE_Y);
        buckets.hustWhiteMass.push(
          makeBox(endCx, BASE_Y + baseWallH * 0.5, endCz, wallT, baseWallH, clearD, tx, tz),
        );
        addBarredWindow(BASE_Y + baseWallH * 0.56);

        // Flush cement/brick parapet from mid-landing slab underside up to the adjacent floor beam top (no mid-height slit!)
        for (let mIdx = 0; mIdx < midYs.length; mIdx++) {
          const mY = midYs[mIdx];
          const paraBot = mY - 0.18;
          const paraTop = BASE_Y + (mIdx + 1) * floorH + 0.16;
          const paraH = Math.max(0.4, paraTop - paraBot);
          buckets.hustWhiteMass.push(
            makeBox(endCx, (paraBot + paraTop) * 0.5, endCz, 0.22, paraH, clearD, tx, tz),
          );
          buckets.hustRedRailing.push(
            makeBox(endCx, paraTop + 0.032, endCz, 0.10, 0.065, clearD, tx, tz),
          );
        }
        // Top roof header beam
        buckets.hustWhiteMass.push(
          makeBox(endCx, BASE_Y + totalHeight - 0.18, endCz, wallT, 0.36, clearD, tx, tz),
        );
      }
    } else {
      // -t entry-landing gable end (when closed, e.g. D9): Floor 1 solid wall + floor-flush cement parapets on Floors 2..N
      const f1WallH = Math.max(1.0, floorH - 0.14);
      buckets.hustWhiteMass.push(
        makeBox(endCx, BASE_Y + f1WallH * 0.5, endCz, wallT, f1WallH, clearD, tx, tz),
      );
      addBarredWindow(BASE_Y + 1.95);
      for (let f = 1; f < floors; f++) {
        const fY = BASE_Y + f * floorH + 0.16;
        const fTop = BASE_Y + (f + 1) * floorH;
        const paraBot = fY - 0.30;
        const paraTop = fY + 1.04;
        buckets.hustWhiteMass.push(
          makeBox(endCx, fTop - 0.18, endCz, wallT, 0.36, clearD, tx, tz),
          makeBox(endCx, (paraBot + paraTop) * 0.5, endCz, 0.22, paraTop - paraBot, clearD, tx, tz),
        );
        buckets.hustRedRailing.push(
          makeBox(endCx, paraTop + 0.032, endCz, 0.10, 0.065, clearD, tx, tz),
        );
      }
    }
  }

  // 3. Corridor-facing side (-n): either solid opaque white wall (D3) or crimson-red safety railing + WIDE OPEN DOORWAY at entry landing!
  if (spec.corridorSideWall) {
    // Solid opaque white wall shielding the stairwell flights along the corridor
    buckets.hustWhiteMass.push(
      makeBox(
        shaftCx + tx * shieldMidAlong + nx * corrWallOffset,
        BASE_Y + totalHeight * 0.5,
        shaftCz + tz * shieldMidAlong + nz * corrWallOffset,
        shieldLen + wallT,
        totalHeight,
        wallT,
        tx,
        tz,
      ),
    );
    // Clean doorway header beams on each floor over the open entry opening [entryStart .. entryEnd]
    if (!spec.openEntryEnd) {
      for (let f = 0; f < floors; f++) {
        const fTop = BASE_Y + (f + 1) * floorH;
        buckets.hustWhiteMass.push(
          makeBox(
            shaftCx + tx * doorMidAlong + nx * corrWallOffset,
            fTop - 0.36,
            shaftCz + tz * doorMidAlong + nz * corrWallOffset,
            entryLen + 0.1,
            0.72,
            wallT,
            tx,
            tz,
          ),
        );
      }
    }
  } else {
    for (let f = 0; f < floors; f++) {
      const floorY = BASE_Y + (f === 0 ? (spec.startAtGround ? 0.08 : 0.85) : f * floorH + 0.16);
      const fTop = BASE_Y + (f + 1) * floorH;
      // Structural white pier separating open doorway from red-railing stairwell opening
      buckets.hustWhiteMass.push(
        makeBox(
          shaftCx + tx * shieldStart + nx * corrWallOffset,
          BASE_Y + f * floorH + floorH * 0.5,
          shaftCz + tz * shieldStart + nz * corrWallOffset,
          0.24,
          floorH,
          0.24,
          tx,
          tz,
        ),
      );
      // Clean overhead beam spanning corridor-facing side
      buckets.hustWhiteMass.push(
        makeBox(
          shaftCx + tx * 0 + nx * corrWallOffset,
          fTop - 0.18,
          shaftCz + tz * 0 + nz * corrWallOffset,
          spec.shaftW,
          0.36,
          wallT,
          tx,
          tz,
        ),
      );
      // Crimson-red safety railing guarding the corridor edge along the cut-out stairwell shaft [shieldStart .. midEnd]
      const rx = shaftCx + tx * shieldMidAlong + nx * corrWallOffset;
      const rz = shaftCz + tz * shieldMidAlong + nz * corrWallOffset;
      buckets.hustRedRailing.push(
        makeBox(rx, floorY + 1.04, rz, shieldLen, 0.08, 0.08, tx, tz),
        makeBox(rx, floorY + 0.72, rz, shieldLen, 0.04, 0.045, tx, tz),
        makeBox(rx, floorY + 0.42, rz, shieldLen, 0.04, 0.045, tx, tz),
        makeBox(rx, floorY + 0.16, rz, shieldLen, 0.055, 0.055, tx, tz),
      );
      const postCount = Math.max(2, Math.round(shieldLen / 1.4));
      for (let p = 0; p <= postCount; p++) {
        const pa = shieldStart + (shieldLen * p) / postCount;
        buckets.hustRedRailing.push(
          makeBox(
            shaftCx + tx * pa + nx * corrWallOffset,
            floorY + 0.58,
            shaftCz + tz * pa + nz * corrWallOffset,
            0.045,
            0.92,
            0.045,
            tx,
            tz,
          ),
        );
      }
    }
  }

  // Register solid wall colliders for the 3 opaque exterior walls + corridor-side shield/railing collider
  // (leaving the 2.1m entry doorway completely open on every floor!)
  if (nav) {
    const cPt = (a: number, d: number): [number, number] => [
      shaftCx + tx * a + nx * d,
      shaftCz + tz * a + nz * d,
    ];
    const [olX, olZ] = cPt(shortenOuter ? shieldStart : -halfW, halfD - wallT * 0.5);
    const [orX, orZ] = cPt(halfW, halfD - wallT * 0.5);
    const [ilX, ilZ] = cPt(-halfW, -halfD + wallT * 0.5);
    const [irX, irZ] = cPt(halfW, -halfD + wallT * 0.5);
    const [shX, shZ] = cPt(shieldStart, -halfD + wallT * 0.5);
    // Center-spine stairwell handrail endpoints (prevents walking through handrail / falling between flights!)
    const [spStartX, spStartZ] = cPt(entryEnd, 0);
    const [spEndX, spEndZ] = cPt(midStart, 0);
    nav.wallSegments.push(
      { x1: olX, z1: olZ, x2: orX, z2: orZ, yMin: BASE_Y, yMax: BASE_Y + totalHeight, kind: 'wall' },
      {
        x1: shX,
        z1: shZ,
        x2: irX,
        z2: irZ,
        yMin: BASE_Y,
        yMax: BASE_Y + totalHeight,
        kind: spec.corridorSideWall ? 'wall' : 'railing',
      },
      { x1: spStartX, z1: spStartZ, x2: spEndX, z2: spEndZ, yMin: BASE_Y, yMax: BASE_Y + totalHeight, kind: 'railing' },
    );
    if (!spec.openMidGable) {
      nav.wallSegments.push({ x1: irX, z1: irZ, x2: orX, z2: orZ, yMin: BASE_Y, yMax: BASE_Y + totalHeight, kind: 'wall' });
    }
    if (!spec.openEntryEnd) {
      nav.wallSegments.push({ x1: olX, z1: olZ, x2: ilX, z2: ilZ, yMin: BASE_Y, yMax: BASE_Y + totalHeight, kind: 'wall' });
    }
  }

  // 4. Unified right-hand ascent across ALL HUST stairwells (Photo 4):
  // Facing uphill +t = (tx, tz), the right-hand unit vector in Three.js XZ is (-tz, tx).
  // Place lower ascending flight on the right-hand lane (+right) and upper return on the left-hand lane (-right).
  const rightDot = nx * -tz + nz * tx;
  const laneSign = rightDot >= 0 ? 1 : -1;
  const innerD = spec.shaftD - 2 * wallT;
  const laneDepth = Math.max(1.05, innerD * 0.45);
  const outerLaneOff = laneSign * innerD * 0.24;
  const innerLaneOff = -laneSign * innerD * 0.24;

  // 4a. Floor 1 left-side under-stair OPEN empty canteen room + overhead "CĂNG TIN" signboard (no door/furniture)
  // Clamp ALL Floor 1 canteen & gate geometry strictly below Floor 2 slab underside (f1CeilingY) so nothing protrudes onto Floor 2!
  const f1FloorY = BASE_Y + (spec.startAtGround ? 0.08 : 0.85);
  const f1CeilingY = BASE_Y + floorH - 0.14;
  const leftSign = -laneSign;
  const canteenSpanD = Math.max(0.85, innerD * 0.48);
  const canteenCenterD = leftSign * (innerD * 0.26);
  const partCx = shaftCx + tx * entryEnd;
  const partCz = shaftCz + tz * entryEnd;
  const cantWallH = Math.max(2.05, f1CeilingY - f1FloorY);

  // Clean overhead fascia beam across full left alcove opening + "CĂNG TIN" signboard above
  const openH = Math.min(2.15, cantWallH - 0.34);
  const headerH = Math.max(0.26, cantWallH - openH);
  const headerY = f1FloorY + openH + headerH * 0.5;
  buckets.hustWhiteMass.push(
    makeBox(partCx + nx * canteenCenterD, headerY, partCz + nz * canteenCenterD, 0.14, headerH, canteenSpanD, tx, tz),
  );
  const signW = Math.min(1.55, canteenSpanD * 0.72);
  const signH = Math.max(0.24, Math.min(0.42, headerH * 0.78));
  const signCx = partCx - tx * 0.085 + nx * canteenCenterD;
  const signCz = partCz - tz * 0.085 + nz * canteenCenterD;
  buckets.hustLibraryBlue.push(
    makeBox(signCx + tx * 0.005, headerY, signCz + tz * 0.005, 0.02, signH, signW, tx, tz),
  );
  if (visualGroup) {
    visualGroup.add(createCanteenSignMesh(signCx, headerY, signCz, signW, signH, tx, tz));
  }
  // Warm soffit light inside the empty under-stair canteen alcove
  buckets.hustBasementLight.push(
    makeBox(
      shaftCx + tx * (entryEnd + 0.85) + nx * canteenCenterD,
      Math.min(f1FloorY + 2.02, f1CeilingY - 0.10),
      shaftCz + tz * (entryEnd + 0.85) + nz * canteenCenterD,
      0.55,
      0.04,
      0.16,
      tx,
      tz,
    ),
  );

  // Subtle dark-grey metal lattice gate header above Floor 1 right-hand ascending stair opening (flush with f1CeilingY)
  const gateBotY = f1FloorY + 2.12;
  const gateTopY = f1CeilingY;
  if (gateTopY > gateBotY + 0.14) {
    const gateSpanD = Math.max(0.8, innerD * 0.48);
    const gateCenterD = laneSign * (innerD * 0.25);
    const gateX = partCx + nx * gateCenterD;
    const gateZ = partCz + nz * gateCenterD;
    const gateH = gateTopY - gateBotY;
    buckets.hustDarkFrame.push(
      makeBox(gateX, gateBotY + 0.025, gateZ, 0.05, 0.05, gateSpanD, tx, tz),
      makeBox(gateX, gateTopY - 0.025, gateZ, 0.05, 0.05, gateSpanD, tx, tz),
    );
    for (let g = 0; g <= 4; g++) {
      const gOff = gateCenterD + (-0.5 + g / 4) * gateSpanD;
      buckets.hustDarkFrame.push(
        makeBox(partCx + nx * gOff, gateBotY + gateH * 0.5, partCz + nz * gOff, 0.04, gateH, 0.035, tx, tz),
      );
    }
    for (const hFrac of [0.33, 0.67]) {
      buckets.hustDarkFrame.push(
        makeBox(gateX, gateBotY + gateH * hFrac, gateZ, 0.04, 0.03, gateSpanD, tx, tz),
      );
    }
  }

  if (nav) {
    const cMinD = leftSign * 0.06;
    const cMaxD = leftSign * (innerD * 0.5);
    // Allow player to step inside the open empty canteen alcove, while stopping clipping under low upper stair soffit
    nav.wallSegments.push({
      x1: shaftCx + tx * (entryEnd + 1.55) + nx * cMinD,
      z1: shaftCz + tz * (entryEnd + 1.55) + nz * cMinD,
      x2: shaftCx + tx * (entryEnd + 1.55) + nx * cMaxD,
      z2: shaftCz + tz * (entryEnd + 1.55) + nz * cMaxD,
      yMin: f1FloorY,
      yMax: f1CeilingY - 0.05,
      kind: 'wall',
    });
  }

  // Ensure Floor 1 entry landing is explicitly walkable (especially for D3-5 where Floor 1 starts at BASE_Y + 0.08)
  if (nav) {
    const landCenterAlong = spec.openEntryEnd ? (-halfW + entryEnd) * 0.5 : doorMidAlong;
    const landHalfLen = spec.openEntryEnd ? (entryEnd + halfW) * 0.5 + 0.18 : entryLen * 0.5 + 0.18;
    for (let f = 0; f < floors; f++) {
      const landY = BASE_Y + (f === 0 ? (spec.startAtGround ? 0.08 : 0.85) : f * floorH + 0.16);
      nav.walkablePolys.push({
        ring: orientedRectRing(
          shaftCx + tx * landCenterAlong,
          shaftCz + tz * landCenterAlong,
          tx,
          tz,
          nx,
          nz,
          landHalfLen,
          halfD - wallT * 0.5,
        ),
        surfaceY: landY,
        ceilingY: BASE_Y + (f + 1) * floorH - 0.14,
        floorNum: f + 1,
        buildingName: spec.buildingName,
      });
    }
  }

  for (let f = 0; f < floors - 1; f++) {
    const baseY = BASE_Y + (f === 0 ? (spec.startAtGround ? 0.08 : 0.85) : f * floorH + 0.16);
    const topY = BASE_Y + (f + 1) * floorH + 0.16;
    const riseTotal = topY - baseY;
    const midY = baseY + riseTotal * 0.5;
    const stepH = (riseTotal * 0.5) / stepsPerFlight;
    const stepRun = flightSpan / stepsPerFlight;

    // Mid-floor landing slab at +t end of shaft
    const landAlong = (midStart + midEnd) * 0.5;
    const landCx = shaftCx + tx * landAlong;
    const landCz = shaftCz + tz * landAlong;
    buckets.hustSubtleCap.push(
      makeBox(landCx, midY - 0.09, landCz, midLen + 0.08, 0.18, spec.shaftD - 2 * wallT, tx, tz),
    );

    if (nav) {
      nav.walkablePolys.push({
        ring: orientedRectRing(landCx, landCz, tx, tz, nx, nz, midLen * 0.5 + 0.25, halfD - wallT * 0.5),
        surfaceY: midY,
        ceilingY: midY + 3.4,
        floorNum: f + 1,
        buildingName: spec.buildingName,
      });
      const flightMidAlong = (entryEnd + midStart) * 0.5;
      // Lower flight ramp: climbs +t on right-hand lane from baseY -> midY
      nav.stairRamps.push({
        cx: shaftCx + tx * flightMidAlong + nx * outerLaneOff,
        cz: shaftCz + tz * flightMidAlong + nz * outerLaneOff,
        fx: tx,
        fz: tz,
        halfL: flightSpan * 0.5 + 0.35,
        halfW: Math.max(0.75, laneDepth * 0.55),
        yLow: baseY,
        yHigh: midY,
        floorNum: f + 1,
        buildingName: spec.buildingName,
        label: `Cầu thang ${spec.buildingName}`,
      });
      // Upper return flight ramp: climbs -t on left-hand lane from midY -> topY
      nav.stairRamps.push({
        cx: shaftCx + tx * flightMidAlong + nx * innerLaneOff,
        cz: shaftCz + tz * flightMidAlong + nz * innerLaneOff,
        fx: -tx,
        fz: -tz,
        halfL: flightSpan * 0.5 + 0.35,
        halfW: Math.max(0.75, laneDepth * 0.55),
        yLow: midY,
        yHigh: topY,
        floorNum: f + 2,
        buildingName: spec.buildingName,
        label: `Cầu thang ${spec.buildingName}`,
      });
    }

    // Lower & upper switchback concrete step flights
    for (let s = 0; s < stepsPerFlight; s++) {
      const syLow = baseY + (s + 0.5) * stepH;
      const alongLow = entryEnd + (s + 0.5) * stepRun;
      buckets.hustSubtleCap.push(
        makeBox(
          shaftCx + tx * alongLow + nx * outerLaneOff,
          syLow,
          shaftCz + tz * alongLow + nz * outerLaneOff,
          stepRun + 0.06,
          stepH + 0.08,
          laneDepth,
          tx,
          tz,
        ),
      );
      if (s % 2 === 1) {
        buckets.hustRedRailing.push(
          makeBox(
            shaftCx + tx * alongLow + nx * (laneSign * 0.06),
            syLow + 0.48,
            shaftCz + tz * alongLow + nz * (laneSign * 0.06),
            0.045,
            0.96,
            0.045,
            tx,
            tz,
          ),
        );
      }

      const syUp = midY + (s + 0.5) * stepH;
      const alongUp = midStart - (s + 0.5) * stepRun;
      buckets.hustSubtleCap.push(
        makeBox(
          shaftCx + tx * alongUp + nx * innerLaneOff,
          syUp,
          shaftCz + tz * alongUp + nz * innerLaneOff,
          stepRun + 0.06,
          stepH + 0.08,
          laneDepth,
          tx,
          tz,
        ),
      );
      if (s % 2 === 1) {
        buckets.hustRedRailing.push(
          makeBox(
            shaftCx + tx * alongUp - nx * (laneSign * 0.06),
            syUp + 0.48,
            shaftCz + tz * alongUp - nz * (laneSign * 0.06),
            0.045,
            0.96,
            0.045,
            tx,
            tz,
          ),
        );
      }
    }

    // Continuous sloped handrails + parallel safety bars + end posts for both flights, joined at mid-landing
    const flightRails: [number, number, number, number, number][] = [
      [entryEnd, baseY, midStart, midY, laneSign * 0.06],
      [midStart, midY, entryEnd, topY, -laneSign * 0.06],
    ];
    for (const [a0, y0, a1, y1, railD] of flightRails) {
      const x0 = shaftCx + tx * a0 + nx * railD;
      const z0 = shaftCz + tz * a0 + nz * railD;
      const x1 = shaftCx + tx * a1 + nx * railD;
      const z1 = shaftCz + tz * a1 + nz * railD;
      buckets.hustRedRailing.push(
        makeSlopedBeam(x0, y0 + 0.96, z0, x1, y1 + 0.96, z1, 0.075, 0.065),
        makeBox(x0, y0 + 0.48, z0, 0.045, 0.96, 0.045, tx, tz),
        makeBox(x1, y1 + 0.48, z1, 0.045, 0.96, 0.045, tx, tz),
      );
      for (const hOff of [0.32, 0.62]) {
        buckets.hustRedRailing.push(
          makeSlopedBeam(x0, y0 + hOff, z0, x1, y1 + hOff, z1, 0.04, 0.045),
        );
      }
    }
    const midJoinX = shaftCx + tx * midStart;
    const midJoinZ = shaftCz + tz * midStart;
    buckets.hustRedRailing.push(makeBox(midJoinX, midY + 0.96, midJoinZ, 0.065, 0.075, 0.185, tx, tz));
    for (const hOff of [0.32, 0.62]) {
      buckets.hustRedRailing.push(makeBox(midJoinX, midY + hOff, midJoinZ, 0.045, 0.04, 0.185, tx, tz));
    }
  }

  // 4b. Top-floor (e.g. Floor 5) transverse crimson-red safety railing across the unguarded ascending-side drop-off
  const topFloorY = BASE_Y + (floors - 1) * floorH + 0.16;
  const guardSpan = Math.max(0.6, halfD - wallT);
  const guardMidD = laneSign * guardSpan * 0.5;
  const gx = shaftCx + tx * entryEnd + nx * guardMidD;
  const gz = shaftCz + tz * entryEnd + nz * guardMidD;
  buckets.hustRedRailing.push(
    makeBox(gx, topFloorY + 1.04, gz, 0.08, 0.08, guardSpan, tx, tz),
    makeBox(gx, topFloorY + 0.72, gz, 0.045, 0.04, guardSpan, tx, tz),
    makeBox(gx, topFloorY + 0.42, gz, 0.045, 0.04, guardSpan, tx, tz),
    makeBox(gx, topFloorY + 0.16, gz, 0.055, 0.055, guardSpan, tx, tz),
  );
  for (const frac of [0, 0.5, 1]) {
    const pd = laneSign * guardSpan * frac;
    buckets.hustRedRailing.push(
      makeBox(
        shaftCx + tx * entryEnd + nx * pd,
        topFloorY + 0.58,
        shaftCz + tz * entryEnd + nz * pd,
        0.045,
        0.92,
        0.045,
        tx,
        tz,
      ),
    );
  }
  if (nav) {
    const g0x = shaftCx + tx * entryEnd;
    const g0z = shaftCz + tz * entryEnd;
    const g1x = shaftCx + tx * entryEnd + nx * (laneSign * guardSpan);
    const g1z = shaftCz + tz * entryEnd + nz * (laneSign * guardSpan);
    nav.wallSegments.push({
      x1: g0x,
      z1: g0z,
      x2: g1x,
      z2: g1z,
      yMin: topFloorY,
      yMax: topFloorY + 1.15,
      kind: 'railing',
    });
  }

  // 5. Crisp white rooftop stair penthouse (tum cầu thang) sealing the stairwell shaft above the roofline
  const tumH = 2.05;
  buckets.hustWhiteMass.push(
    makeBox(
      shaftCx + tx * outerAlong,
      BASE_Y + totalHeight + tumH * 0.5 + 0.14,
      shaftCz + tz * outerAlong,
      outerWidth + 0.25,
      tumH,
      spec.shaftD + 0.25,
      tx,
      tz,
    ),
  );
  buckets.hustSubtleCap.push(
    makeBox(
      shaftCx + tx * outerAlong,
      BASE_Y + totalHeight + tumH + 0.22,
      shaftCz + tz * outerAlong,
      outerWidth + 0.55,
      0.16,
      spec.shaftD + 0.55,
      tx,
      tz,
    ),
  );

  return { holeMapXY, holeWorldXZ };
}

/**
 * Adds exterior corridor columns/railings (for 'corridor' edges), 3D switchback stairwells (for 'stair' edges),
 * or flush white structural pilasters/floor bands without railings (for classroom-only 'wall' edges).
 */
function addOuterFacadeByRole(
  nameKey: string,
  outerWorldRing: [number, number][],
  origin: XY,
  bbox: MapBBox,
  levels: number,
  totalHeight: number,
  buckets: GeometryBuckets,
  options: {
    skipGroundFloor?: boolean;
    hollowCenterX?: { cx: number; halfW: number } | null;
    cornerOpening?: { vx: number; vz: number; radius: number } | null;
    nav?: BuildingNavData;
  } = {},
) {
  const floors = Math.max(1, levels);
  const floorH = totalHeight / floors;
  const startFloor = options.skipGroundFloor ? 1 : 0;
  const hollowX = options.hollowCenterX ?? null;
  const cornerOpen = options.cornerOpening ?? null;
  const nav = options.nav;
  const [ox, oy] = origin;

  for (let i = 0; i < outerWorldRing.length; i++) {
    const [x1, z1] = outerWorldRing[i];
    const [x2, z2] = outerWorldRing[(i + 1) % outerWorldRing.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1.6) continue;

    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;

    const midMapX = midX + ox;
    const midMapY = oy - midZ;
    const role = classifyDEdgeRole(nameKey, midMapX, midMapY, nx, -nz, len, bbox);

    // Rooftop white parapet rim along every exterior edge (skip D5<->D3-5 junction, D3-5 SW seam, D5 East/South NE stair mouth, D7 NE/West mouth, and D9 East connector opening)
    const skipD5SouthSeam = nameKey === 'D5' && nx > 0.5 && midMapX > 418.0;
    const skipD35SwSeam = (nameKey === 'D3-5' || nameKey === 'D35') && nx < -0.5 && midMapY < 537.0;
    const skipD7NeMouth = nameKey === 'D7' && midMapX > 408.8 && midMapY > 518.5;
    const skipD7WestSeam = nameKey === 'D7' && nx < -0.5 && midMapX < 354.5;
    if (
      !(nameKey === 'D5' && role === 'corridor' && -nz > 0.5 && midMapX > 413.42) &&
      !skipD5SouthSeam &&
      !skipD35SwSeam &&
      !skipD7NeMouth &&
      !skipD7WestSeam
    ) {
      let paraX1 = x1;
      let paraZ1 = z1;
      let paraX2 = x2;
      let paraZ2 = z2;
      if (nameKey === 'D5' && nz > 0.5) {
        const clipX = 413.40 - ox;
        if (paraX1 < clipX && paraX2 >= clipX) {
          const t = (clipX - paraX1) / (paraX2 - paraX1);
          paraZ2 = paraZ1 + t * (paraZ2 - paraZ1);
          paraX2 = clipX;
        } else if (paraX2 < clipX && paraX1 >= clipX) {
          const t = (clipX - paraX1) / (paraX2 - paraX1);
          paraZ1 = paraZ1 + t * (paraZ2 - paraZ1);
          paraX1 = clipX;
        }
      } else if (nameKey === 'D7' && -nz > 0.85 && midMapY > 522.8) {
        const clipX = 409.60 - ox;
        if (paraX1 < clipX && paraX2 >= clipX) {
          const t = (clipX - paraX1) / (paraX2 - paraX1);
          paraZ2 = paraZ1 + t * (paraZ2 - paraZ1);
          paraX2 = clipX;
        } else if (paraX2 < clipX && paraX1 >= clipX) {
          const t = (clipX - paraX1) / (paraX2 - paraX1);
          paraZ1 = paraZ1 + t * (paraZ2 - paraZ1);
          paraX1 = clipX;
        }
      } else if (nameKey === 'D9' && nx > 0.5 && midMapX > 344.0) {
        // Leave D9 NE East mouth (Y >= 474.6) open to meet D7<->D9 open connector pavilion
        const clipMaxY = 474.60;
        const y1Map = oy - paraZ1;
        const y2Map = oy - paraZ2;
        if (y1Map > clipMaxY && y2Map > clipMaxY) {
          paraX2 = paraX1;
          paraZ2 = paraZ1;
        } else if (y1Map > clipMaxY || y2Map > clipMaxY) {
          const denom = y2Map - y1Map;
          const t = Math.abs(denom) > 1e-6 ? (clipMaxY - y1Map) / denom : 0.5;
          const cxClip = paraX1 + t * (paraX2 - paraX1);
          const czClip = paraZ1 + t * (paraZ2 - paraZ1);
          if (y1Map > clipMaxY) {
            paraX1 = cxClip;
            paraZ1 = czClip;
          } else {
            paraX2 = cxClip;
            paraZ2 = czClip;
          }
        }
      }
      const paraLen = Math.hypot(paraX2 - paraX1, paraZ2 - paraZ1);
      const paraMidX = (paraX1 + paraX2) * 0.5;
      const paraMidZ = (paraZ1 + paraZ2) * 0.5;
      if (paraLen >= 0.4) {
        const parapetIn = role === 'wall' ? 0.0 : -0.16;
        buckets.hustWhiteMass.push(
          makeBox(
            paraMidX + nx * parapetIn,
            BASE_Y + totalHeight + 0.26,
            paraMidZ + nz * parapetIn,
            paraLen + 0.12,
            0.52,
            0.30,
            tx,
            tz,
          ),
        );
        buckets.hustSubtleCap.push(
          makeBox(
            paraMidX + nx * parapetIn,
            BASE_Y + totalHeight + 0.54,
            paraMidZ + nz * parapetIn,
            paraLen + 0.16,
            0.08,
            0.34,
            tx,
            tz,
          ),
        );
      }
    }

    if (role === 'stair') {
      // Enclosed stairwell towers are built explicitly by addEnclosedSwitchbackStairwell
      // with solid exterior walls + glass stairwell windows + floor-slab cut-out openings.
      continue;
    }

    const bayCount = Math.max(1, Math.round(len / 4.3));
    const bayLen = len / bayCount;

    if (role === 'wall') {
      if (skipD5SouthSeam || skipD35SwSeam || skipD7NeMouth || skipD7WestSeam) continue;
      // Non-corridor classroom exterior: NO corridor, NO red railings — only clean white floor bands & pilasters
      // On D3/D5 West edge, clip horizontal floor bands before the open stairwell gable zone so they don't cut across stairwell bays!
      // On D5 South edge, clip bands/pilasters before X=413.40 so ZERO horizontal beam spans across D5 NE -> D7 stairs!
      let bandX1 = x1;
      let bandZ1 = z1;
      let bandX2 = x2;
      let bandZ2 = z2;
      const westClipMaxY =
        nameKey === 'D3' && nx < -0.5
          ? 579.75
          : nameKey === 'D5' && nx < -0.5
            ? 533.75
            : nameKey === 'D9' && nx > 0.5 && midMapX > 344.0
              ? 474.60
              : null;
      let bandVisible = true;
      if (westClipMaxY !== null) {
        const y1Map = oy - bandZ1;
        const y2Map = oy - bandZ2;
        if (y1Map > westClipMaxY && y2Map > westClipMaxY) {
          bandVisible = false;
        } else if (y1Map > westClipMaxY || y2Map > westClipMaxY) {
          const denom = y2Map - y1Map;
          const t = Math.abs(denom) > 1e-6 ? (westClipMaxY - y1Map) / denom : 0.5;
          const cxClip = bandX1 + t * (bandX2 - bandX1);
          const czClip = bandZ1 + t * (bandZ2 - bandZ1);
          if (y1Map > westClipMaxY) {
            bandX1 = cxClip;
            bandZ1 = czClip;
          } else {
            bandX2 = cxClip;
            bandZ2 = czClip;
          }
        }
      }
      if (nameKey === 'D5' && nz > 0.5) {
        const clipMaxX = 413.40 - ox;
        if (bandX1 > clipMaxX && bandX2 > clipMaxX) {
          bandVisible = false;
        } else if (bandX1 > clipMaxX || bandX2 > clipMaxX) {
          const denom = bandX2 - bandX1;
          const t = Math.abs(denom) > 1e-6 ? (clipMaxX - bandX1) / denom : 0.5;
          const czClip = bandZ1 + t * (bandZ2 - bandZ1);
          if (bandX1 > clipMaxX) {
            bandX1 = clipMaxX;
            bandZ1 = czClip;
          } else {
            bandX2 = clipMaxX;
            bandZ2 = czClip;
          }
        }
      }
      const bandLen = Math.hypot(bandX2 - bandX1, bandZ2 - bandZ1);
      const bandMidX = (bandX1 + bandX2) * 0.5;
      const bandMidZ = (bandZ1 + bandZ2) * 0.5;

      for (let f = startFloor; f < floors; f++) {
        const colBottomY = BASE_Y + f * floorH;
        if (bandVisible && bandLen > 0.5) {
          buckets.hustWhiteMass.push(
            makeBox(bandMidX + nx * 0.04, colBottomY + floorH - 0.14, bandMidZ + nz * 0.04, bandLen + 0.08, 0.28, 0.10, tx, tz),
          );
        }
        for (let b = 0; b <= bayCount; b++) {
          const s = b * bayLen;
          const cxCol = x1 + tx * s;
          const czCol = z1 + tz * s;
          if (f === 0 && hollowX && Math.abs(cxCol - hollowX.cx) < hollowX.halfW - 0.1) {
            continue;
          }
          // Keep D3 -> D3-5 connector corridor opening (X in [413.2, 417.2]) and West through-corridor (X in [364.2, 368.4]) clear
          if (nameKey === 'D3' && nz > 0.5 && ((cxCol + ox > 413.2 && cxCol + ox < 417.2) || (cxCol + ox > 364.2 && cxCol + ox < 368.4))) {
            continue;
          }
          // Keep D5 South edge East of 413.30 clear of pilasters (open D5 NE -> D7 diagonal stair!)
          if (nameKey === 'D5' && nz > 0.5 && cxCol + ox > 413.30) {
            continue;
          }
          // Keep D3 / D5 open West stairwell & corridor gable zones clear of extra wall pilasters
          if (nameKey === 'D3' && nx < -0.5 && oy - czCol > 579.9 && oy - czCol < 588.6) {
            continue;
          }
          if (nameKey === 'D5' && nx < -0.5 && oy - czCol > 533.9 && oy - czCol < 542.7) {
            continue;
          }
          // Keep D9 East connector junction (Y >= 474.6) free of wall pilasters
          if (nameKey === 'D9' && nx > 0.5 && midMapX > 344.0 && oy - czCol > 474.5) {
            continue;
          }
          buckets.hustWhiteMass.push(
            makeBox(cxCol + nx * 0.04, colBottomY + floorH * 0.5, czCol + nz * 0.04, 0.28, floorH, 0.12, tx, tz),
          );
        }
      }
      continue;
    }

    // role === 'corridor' (RED walkable open-air corridor!): freestanding white columns + crimson-red railings
    let corrX1 = x1;
    let corrZ1 = z1;
    let corrX2 = x2;
    let corrZ2 = z2;
    if (nameKey === 'D5' && -nz > 0.5) {
      // Trim D5 North corridor columns/railings at X = 413.42 so D3-5 <-> D5 NE stairwell junction stays open
      const maxCorrWorldX = 413.42 - ox;
      if (corrX1 >= maxCorrWorldX && corrX2 >= maxCorrWorldX) continue;
      if (corrX1 > maxCorrWorldX) {
        const t = (maxCorrWorldX - corrX1) / (corrX2 - corrX1);
        corrZ1 = corrZ1 + t * (corrZ2 - corrZ1);
        corrX1 = maxCorrWorldX;
      } else if (corrX2 > maxCorrWorldX) {
        const t = (maxCorrWorldX - corrX1) / (corrX2 - corrX1);
        corrZ2 = corrZ1 + t * (corrZ2 - corrZ1);
        corrX2 = maxCorrWorldX;
      }
    }
    if (nameKey === 'D7' && midMapX > 408.8 && midMapY > 518.5) {
      // Keep D7's NE corner opening clear for the wide diagonal staircase linking from D5 NE!
      continue;
    }
    if (nameKey === 'D7' && -nz > 0.85 && midMapY > 522.8) {
      // Clip D7 North vestibule railing cleanly at X = 409.60 where the clipped u<=9.0 slab ends!
      const maxD7NorthX = 409.60 - ox;
      if (corrX1 >= maxD7NorthX && corrX2 >= maxD7NorthX) continue;
      if (corrX1 > maxD7NorthX) {
        const t = (maxD7NorthX - corrX1) / (corrX2 - corrX1);
        corrZ1 = corrZ1 + t * (corrZ2 - corrZ1);
        corrX1 = maxD7NorthX;
      } else if (corrX2 > maxD7NorthX) {
        const t = (maxD7NorthX - corrX1) / (corrX2 - corrX1);
        corrZ2 = corrZ1 + t * (corrZ2 - corrZ1);
        corrX2 = maxD7NorthX;
      }
    }
    const corrLen = Math.hypot(corrX2 - corrX1, corrZ2 - corrZ1);
    if (corrLen < 0.4) continue;
    const corrBayCount = Math.max(1, Math.round(corrLen / 4.3));
    const corrBayLen = corrLen / corrBayCount;

    const inset = -0.18;
    for (let f = startFloor; f < floors; f++) {
      const floorY = BASE_Y + (f === 0 ? 0.85 : f * floorH + 0.16);
      const colBottomY = BASE_Y + f * floorH;

      // Freestanding vertical white structural columns along outer edge of corridor slab
      for (let b = 0; b <= corrBayCount; b++) {
        const s = b * corrBayLen;
        const cxCol = corrX1 + tx * s;
        const czCol = corrZ1 + tz * s;
        if (f === 0 && hollowX && Math.abs(cxCol - hollowX.cx) < hollowX.halfW - 0.1) {
          continue;
        }
        // Keep D7 SW Ground-Floor canopy entrance mouth (X in [353.0..362.0], North face) clear of center column
        if (nameKey === 'D7' && f === 0 && -nz > 0.6 && cxCol + ox > 353.0 && cxCol + ox < 362.0 && oy - czCol > 490.0) {
          continue;
        }
        buckets.hustWhiteMass.push(
          makeBox(
            cxCol + nx * inset,
            colBottomY + floorH * 0.5,
            czCol + nz * inset,
            0.34,
            floorH,
            0.34,
            tx,
            tz,
          ),
        );
      }

      // Crimson-red horizontal railings spanning between outer columns
      const bayInnerW = Math.max(0.8, corrBayLen - 0.36);
      const railOffset = inset + 0.06;
      for (let b = 0; b < corrBayCount; b++) {
        const sMid = (b + 0.5) * corrBayLen;
        const bx = corrX1 + tx * sMid;
        const bz = corrZ1 + tz * sMid;

        if (f === 0 && hollowX && Math.abs(bx - hollowX.cx) < hollowX.halfW + 0.4) {
          continue;
        }
        if (f === 0 && cornerOpen && Math.hypot(bx - cornerOpen.vx, bz - cornerOpen.vz) < cornerOpen.radius) {
          continue;
        }

        // Leave Floor 1 NW front corner opening [368.2..370.35] open for D3's NW entry steps (Photo 1)
        const isD3NwStepBay =
          nameKey === 'D3' && -nz > 0.5 && f === 0 && bx + ox > 368.2 && bx + ox < 372.6;
        // Leave Floor 1 D7 SW entrance canopy mouth (X in [353.0..362.0], North face) open on Ground Floor (Photos 1 & 2)
        if (nameKey === 'D7' && f === 0 && -nz > 0.6 && bx + ox > 352.6 && bx + ox < 362.2 && oy - bz > 490.0) {
          continue;
        }
        const segW = isD3NwStepBay ? Math.max(0.8, bayInnerW * 0.5) : bayInnerW;
        const rx = bx + nx * railOffset + (isD3NwStepBay ? tx * (bayInnerW * 0.25) : 0);
        const rz = bz + nz * railOffset + (isD3NwStepBay ? tz * (bayInnerW * 0.25) : 0);

        // D9 left/right short outer corridor ends use solid white cement parapets instead of red bar railings
        if (nameKey === 'D9' && Math.abs(nx) > 0.5 && len < 9.0) {
          if (nav) {
            const halfSeg = segW * 0.5;
            nav.wallSegments.push({
              x1: rx - tx * halfSeg,
              z1: rz - tz * halfSeg,
              x2: rx + tx * halfSeg,
              z2: rz + tz * halfSeg,
              yMin: floorY,
              yMax: floorY + 1.08,
              kind: 'wall',
            });
          }
          buckets.hustWhiteMass.push(makeBox(rx, floorY + 0.52, rz, segW, 1.04, 0.20, tx, tz));
          buckets.hustSubtleCap.push(makeBox(rx, floorY + 1.07, rz, segW + 0.04, 0.06, 0.24, tx, tz));
          continue;
        }

        if (nav) {
          const halfBay = segW * 0.5;
          nav.wallSegments.push({
            x1: rx - tx * halfBay,
            z1: rz - tz * halfBay,
            x2: rx + tx * halfBay,
            z2: rz + tz * halfBay,
            yMin: floorY,
            yMax: floorY + 1.08,
            kind: 'railing',
          });
        }
        buckets.hustRedRailing.push(
          makeBox(rx, floorY + 1.06, rz, segW, 0.085, 0.085, tx, tz),
          makeBox(rx, floorY + 0.18, rz, segW, 0.055, 0.06, tx, tz),
        );
        for (const barY of [0.48, 0.78]) {
          buckets.hustRedRailing.push(
            makeBox(rx, floorY + barY, rz, segW, 0.036, 0.045, tx, tz),
          );
        }
        const stanchions = segW > 2.2 ? [-0.46, 0, 0.46] : [-0.44, 0.44];
        for (const postFrac of stanchions) {
          const ps = postFrac * segW;
          buckets.hustRedRailing.push(
            makeBox(
              rx + tx * ps,
              floorY + 0.62,
              rz + tz * ps,
              0.045,
              0.94,
              0.055,
              tx,
              tz,
            ),
          );
        }
      }
    }
  }
}

/**
 * Helper to find the South back wall Z opposite a North porch center X on D3.
 */
function findOppositeSouthWallZ(worldRing: [number, number][], centerX: number, northZ: number): number {
  let bestZ = northZ + 14.0;
  let bestDist = Infinity;
  for (let i = 0; i < worldRing.length; i++) {
    const [x1, z1] = worldRing[i];
    const [x2, z2] = worldRing[(i + 1) % worldRing.length];
    if ((x1 <= centerX && x2 >= centerX) || (x2 <= centerX && x1 >= centerX)) {
      const denom = x2 - x1;
      const t = Math.abs(denom) > 1e-6 ? (centerX - x1) / denom : 0.5;
      const zHit = z1 + t * (z2 - z1);
      if (zHit > northZ + 4.0 && zHit - northZ < bestDist) {
        bestDist = zHit - northZ;
        bestZ = zHit;
      }
    }
  }
  return bestZ;
}

/**
 * Builds authentic 3-sided wrap-around stepped porch tiers (steps descend outward on FRONT, LEFT & RIGHT!).
 */
function addWrapAround3SideSteps(
  cx: number,
  wallZ: number,
  outDirZ: number, // -1 for North, +1 for South
  topW: number,
  topDepth: number,
  deckH: number,
  stepCount: number,
  buckets: GeometryBuckets,
  nav?: BuildingNavData,
  label = 'bậc thềm D3',
) {
  const stepTread = 0.34;
  const stepRise = deckH / stepCount;
  // Overlap back edge 0.70m into D3's main ground-floor podium so there is ZERO seam/gap at angled edges
  const backOverlap = 0.70;
  const anchorZ = wallZ - outDirZ * backOverlap;
  const fullTopDepth = topDepth + backOverlap;

  for (let s = 0; s < stepCount; s++) {
    const sh = deckH - s * stepRise;
    const tierW = topW + 2 * s * stepTread;
    const tierD = fullTopDepth + s * stepTread;
    const centerZ = anchorZ + outDirZ * (tierD * 0.5);
    buckets.hustSubtleCap.push(makeBox(cx, BASE_Y + sh * 0.5, centerZ, tierW, sh, tierD));
  }

  if (nav) {
    const topY = BASE_Y + deckH;
    const stairRun = stepCount * stepTread;
    // Flat top deck walkable polygon fused seamlessly into D3's Floor 1 podium
    nav.walkablePolys.push({
      ring: rectRing(cx, anchorZ + outDirZ * (fullTopDepth * 0.5), topW * 0.5 + 0.15, fullTopDepth * 0.5 + 0.15),
      surfaceY: topY,
      ceilingY: Infinity,
      floorNum: 1,
      buildingName: 'D3',
    });
    // Front/back ramp climbing inward (-outDirZ) from ground to topY
    nav.stairRamps.push({
      cx,
      cz: wallZ + outDirZ * (topDepth + stairRun * 0.5),
      fx: 0,
      fz: -outDirZ,
      halfL: stairRun * 0.5 + 0.30,
      halfW: topW * 0.5 + stairRun,
      yLow: BASE_Y,
      yHigh: topY,
      floorNum: 1,
      label,
    });
    // Left (-X) and Right (+X) side ramps climbing inward toward cx (extending all the way back to wallZ!)
    for (const side of [-1, 1]) {
      nav.stairRamps.push({
        cx: cx + side * (topW * 0.5 + stairRun * 0.5),
        cz: anchorZ + outDirZ * ((fullTopDepth + stairRun) * 0.5),
        fx: -side,
        fz: 0,
        halfL: stairRun * 0.5 + 0.30,
        halfW: (fullTopDepth + stairRun) * 0.5 + 0.25,
        yLow: BASE_Y,
        yHigh: topY,
        floorNum: 1,
        label,
      });
    }
    // Comfortable sit-able step seats along the front/back mid-step (tier 2, ~0.51m above ground)
    const seatZ = wallZ + outDirZ * (topDepth + 1.5 * stepTread);
    const seatY = BASE_Y + deckH * 0.6;
    const facingYaw = outDirZ < 0 ? 0 : Math.PI; // facing outward (North = 0, South = PI)
    const seatOffsets = topW >= 6.0 ? [-2.2, 0, 2.2] : [-1.2, 1.2];
    for (const dx of seatOffsets) {
      nav.stepSeats.push({
        x: cx + dx,
        z: seatZ,
        seatY,
        facingYaw,
        kind: 'step',
        label,
      });
    }
  }
}

/**
 * Computes selective inward inset distances per edge of a CCW map-XY ring from classifyDEdgeRole.
 */
function computeSelectiveInsets(nameKey: string, outerXY: XY[], bbox: MapBBox): number[] {
  const n = outerXY.length;
  const dists: number[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = outerXY[i];
    const p1 = outerXY[(i + 1) % n];
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const onx = dy / len;
    const ony = -dx / len;
    const mx = (p0[0] + p1[0]) * 0.5;
    const my = (p0[1] + p1[1]) * 0.5;
    const role = classifyDEdgeRole(nameKey, mx, my, onx, ony, len, bbox);
    const corrInset = nameKey === 'D7' ? 2.8 : 1.85;
    dists.push(role === 'corridor' ? corrInset : role === 'stair' ? 2.6 : 0.0);
  }
  return dists;
}

/**
 * Builds the wide, open multi-floor diagonal connecting staircase + wedge landing deck + single outer SE crimson-red railing
 * bridging D5's open NE stairwell mid-landing directly into D7's open NE vestibule/corridor (no inner railing, no columns).
 */
function addD5ToD7DiagonalStairLink(
  origin: XY,
  levels: number,
  totalHeight: number,
  buckets: GeometryBuckets,
  nav: BuildingNavData,
): void {
  const [ox, oy] = origin;
  const floors = Math.max(2, levels);
  const floorH = totalHeight / floors;

  const x0 = D5_TO_D7_LINK.p0X - ox;
  const z0 = -(D5_TO_D7_LINK.p0Y - oy);
  const x1 = D5_TO_D7_LINK.p1X - ox;
  const z1 = -(D5_TO_D7_LINK.p1Y - oy);
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;
  const nx = tz;
  const nz = -tx;

  // Map XY unit tangent & outward normal
  const mtx = (D5_TO_D7_LINK.p1X - D5_TO_D7_LINK.p0X) / len;
  const mty = (D5_TO_D7_LINK.p1Y - D5_TO_D7_LINK.p0Y) / len;
  const mnx = -mty;
  const mny = mtx;

  const stepStartS = D5_TO_D7_LINK.stepStartS;
  const stepEndS = D5_TO_D7_LINK.stepEndS;
  const flightRun = stepEndS - stepStartS;
  const stairW = D5_TO_D7_LINK.stairWidth;
  const halfW = stairW * 0.5;
  const steps = 7;
  const stepRun = flightRun / steps;

  // Wedge mid-landing joining D5 NE South gable (X in [413.70, 418.95], Y=523.80) flush to stepStartS
  // Note: for map vector (mtx, mty) = (-0.890, -0.456) pointing SW, (mnx, mny) = (-mty, mtx) = (+0.456, -0.890) points SE (outer side).
  const stepStartMapX = D5_TO_D7_LINK.p0X + mtx * stepStartS;
  const stepStartMapY = D5_TO_D7_LINK.p0Y + mty * stepStartS;
  const stepStartSeMapX = stepStartMapX + mnx * halfW;
  const stepStartSeMapY = stepStartMapY + mny * halfW;
  const stepStartNwMapX = stepStartMapX - mnx * halfW;
  const stepStartNwMapY = stepStartMapY - mny * halfW;

  const stepEndMapX = D5_TO_D7_LINK.p0X + mtx * stepEndS;
  const stepEndMapY = D5_TO_D7_LINK.p0Y + mty * stepEndS;
  const stepEndSeMapX = stepEndMapX + mnx * halfW;
  const stepEndSeMapY = stepEndMapY + mny * halfW;

  const sePierX = 418.95 - ox;
  const sePierZ = -(523.80 - oy);
  const wedgeSeX = stepStartSeMapX - ox;
  const wedgeSeZ = -(stepStartSeMapY - oy);
  const endSeX = stepEndSeMapX - ox;
  const endSeZ = -(stepEndSeMapY - oy);

  const wedgeXY: XY[] = [
    [418.95, 523.80],
    [stepStartNwMapX, stepStartNwMapY],
    [413.70, 523.80],
    [stepStartSeMapX, stepStartSeMapY],
  ];
  const wedgeShape = polygonShape([wedgeXY], origin);
  const wedgeWorld = xyRingToWorldRing(wedgeXY, origin);

  for (let f = 0; f < floors - 1; f++) {
    const fBase = BASE_Y + (f === 0 ? 0.85 : f * floorH + 0.16);
    const topY = BASE_Y + (f + 1) * floorH + 0.16;
    const midY = (fBase + topY) * 0.5;
    const rise = topY - midY;
    const stepH = rise / steps;

    // 0. Flush horizontal wedge slab connecting full-width D5 NE mid-landing -> stepStartS at midY
    if (wedgeShape) {
      buckets.hustSubtleCap.push(extrudeShape(wedgeShape, midY - 0.18, 0.18));
    }

    // 1. Wide concrete steps climbing diagonally from stepStartS (midY) -> stepEndS (D7 Floor f+2, topY)
    for (let s = 0; s < steps; s++) {
      const sc = stepStartS + (s + 0.5) * stepRun;
      const sy = midY + (s + 0.5) * stepH;
      buckets.hustSubtleCap.push(
        makeBox(
          x0 + tx * sc,
          sy - 0.04,
          z0 + tz * sc,
          stepRun + 0.06,
          stepH + 0.08,
          stairW,
          tx,
          tz,
        ),
      );
    }

    // Flush arrival threshold bridge apron & underside sloped waist slab meeting D7 clipped slab (u <= 9.0) cleanly
    const apronLen = 1.65;
    const apronMidS = stepEndS + apronLen * 0.5 - 0.10;
    buckets.hustWhiteMass.push(
      makeBox(
        x0 + tx * apronMidS,
        topY - 0.14,
        z0 + tz * apronMidS,
        apronLen,
        0.28,
        stairW + 0.06,
        tx,
        tz,
      ),
      makeSlopedBeam(
        x0 + tx * stepStartS,
        midY - 0.12,
        z0 + tz * stepStartS,
        x0 + tx * (stepEndS + 0.10),
        topY - 0.12,
        z0 + tz * (stepEndS + 0.10),
        0.18,
        stairW + 0.04,
      ),
    );

    // 2. SINGLE outer South-East crimson-red handrail (NO inner railing obstructing the D5 NE <-> D7 mouth!)
    // Segment A: level outer rail from D5 NE SE pier -> stepStart SE corner at midY
    const segALen = Math.hypot(wedgeSeX - sePierX, wedgeSeZ - sePierZ);
    const segAMx = (sePierX + wedgeSeX) * 0.5;
    const segAMz = (sePierZ + wedgeSeZ) * 0.5;
    const segATx = (wedgeSeX - sePierX) / (segALen || 1);
    const segATz = (wedgeSeZ - sePierZ) / (segALen || 1);
    buckets.hustRedRailing.push(
      makeBox(segAMx, midY + 0.98, segAMz, segALen, 0.075, 0.065, segATx, segATz),
      makeBox(segAMx, midY + 0.66, segAMz, segALen, 0.04, 0.045, segATx, segATz),
      makeBox(segAMx, midY + 0.36, segAMz, segALen, 0.04, 0.045, segATx, segATz),
      makeBox(sePierX, midY + 0.49, sePierZ, 0.055, 0.98, 0.055),
    );
    // Segment B: continuous sloped outer rail from stepStart SE corner (midY) -> stepEnd SE corner (topY)
    buckets.hustRedRailing.push(
      makeSlopedBeam(wedgeSeX, midY + 0.98, wedgeSeZ, endSeX, topY + 0.98, endSeZ, 0.075, 0.065),
      makeSlopedBeam(wedgeSeX, midY + 0.66, wedgeSeZ, endSeX, topY + 0.66, endSeZ, 0.04, 0.045),
      makeSlopedBeam(wedgeSeX, midY + 0.36, wedgeSeZ, endSeX, topY + 0.36, endSeZ, 0.04, 0.045),
      makeBox(wedgeSeX, midY + 0.49, wedgeSeZ, 0.055, 0.98, 0.055, tx, tz),
      makeBox((wedgeSeX + endSeX) * 0.5, (midY + topY) * 0.5 + 0.49, (wedgeSeZ + endSeZ) * 0.5, 0.05, 0.98, 0.05, tx, tz),
      makeBox(endSeX, topY + 0.49, endSeZ, 0.055, 0.98, 0.055, tx, tz),
    );
    nav.wallSegments.push(
      { x1: sePierX, z1: sePierZ, x2: wedgeSeX, z2: wedgeSeZ, yMin: midY - 0.2, yMax: midY + 1.15, kind: 'railing' },
      { x1: wedgeSeX, z1: wedgeSeZ, x2: endSeX, z2: endSeZ, yMin: midY - 0.2, yMax: topY + 1.15, kind: 'railing' },
    );

    // 3. Wide nav decks + diagonal ramp connecting D5 NE mid-landing -> D7 Floor f+2 vestibule seamlessly
    if (wedgeWorld.length >= 3) {
      nav.walkablePolys.push({
        ring: wedgeWorld,
        surfaceY: midY,
        ceilingY: midY + 3.4,
        floorNum: f + 1,
        buildingName: 'D5',
      });
    }
    nav.walkablePolys.push({
      ring: orientedRectRing(
        x0 + tx * apronMidS,
        z0 + tz * apronMidS,
        tx,
        tz,
        nx,
        nz,
        apronLen * 0.5 + 0.25,
        halfW + 0.15,
      ),
      surfaceY: topY,
      ceilingY: topY + 3.4,
      floorNum: f + 2,
      buildingName: 'D7',
    });
    nav.stairRamps.push({
      cx: x0 + tx * ((stepStartS + stepEndS) * 0.5),
      cz: z0 + tz * ((stepStartS + stepEndS) * 0.5),
      fx: tx,
      fz: tz,
      halfL: flightRun * 0.5 + 0.42,
      halfW: halfW + 0.20,
      yLow: midY,
      yHigh: topY,
      floorNum: f + 2,
      buildingName: 'D7',
      label: 'Cầu thang chéo D5–D7',
    });
  }
}

/**
 * Notches out D5's SE NE-stairwell bay [413.45..419.20, 523.40..531.70] from D5's upper floor slabs
 * so Floors 2..N stay completely clear of D5 NE stairwell & the D5->D7 diagonal stair mouth.
 */
function notchD5UpperSlab(outerXY: XY[]): XY[] {
  const out: XY[] = [];
  let inserted = false;
  for (const [x, y] of outerXY) {
    if (x > 413.5 && y < 535.0) {
      if (!inserted) {
        out.push([413.45, 523.42], [413.45, 531.70], [419.20, 531.70]);
        inserted = true;
      }
      continue;
    }
    out.push([x, y]);
  }
  return out;
}

function addHustHorizontalRedRailing(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  floorY: number,
  buckets: GeometryBuckets,
  nav?: BuildingNavData,
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const tx = dx / len;
  const tz = dz / len;
  const mx = (x1 + x2) * 0.5;
  const mz = (z1 + z2) * 0.5;

  buckets.hustRedRailing.push(
    makeBox(mx, floorY + 1.06, mz, len, 0.085, 0.085, tx, tz),
    makeBox(mx, floorY + 0.18, mz, len, 0.055, 0.06, tx, tz),
    makeBox(mx, floorY + 0.48, mz, len, 0.036, 0.045, tx, tz),
    makeBox(mx, floorY + 0.78, mz, len, 0.036, 0.045, tx, tz),
  );
  const postCount = Math.max(2, Math.round(len / 1.55));
  for (let p = 0; p <= postCount; p++) {
    const s = -len * 0.5 + (len * p) / postCount;
    buckets.hustRedRailing.push(
      makeBox(mx + tx * s, floorY + 0.62, mz + tz * s, 0.048, 0.94, 0.055, tx, tz),
    );
  }
  if (nav) {
    nav.wallSegments.push({ x1, z1, x2, z2, yMin: floorY - 0.1, yMax: floorY + 1.12, kind: 'railing' });
  }
}

function addD7CanopySign(cx: number, cy: number, cz: number, buckets: GeometryBuckets) {
  // Viewer stands North (-Z) looking South (+Z): left-to-right is ex = -1 (East -> West)
  const ex = -1;
  const ez = 0;
  const h = 0.68;
  const st = 0.13;
  const d = 0.14;
  // "D" on viewer's left (cx - 0.44 * ex)
  const dx = cx + ex * -0.44;
  buckets.hustBronzeGold.push(
    makeBox(dx - ex * 0.22, cy, cz, st, h, d, ex, ez),
    makeBox(dx - ex * 0.02, cy + h * 0.5 - st * 0.5, cz, 0.40, st, d, ex, ez),
    makeBox(dx - ex * 0.02, cy - h * 0.5 + st * 0.5, cz, 0.40, st, d, ex, ez),
    makeBox(dx + ex * 0.22, cy, cz, st, h * 0.78, d, ex, ez),
  );
  // "7" on viewer's right (cx + 0.42 * ex)
  const sx = cx + ex * 0.42;
  buckets.hustBronzeGold.push(
    makeBox(sx, cy + h * 0.5 - st * 0.5, cz, 0.48, st, d, ex, ez),
    makeSlopedBeam(sx + ex * 0.18, cy + h * 0.5 - st * 0.5, cz, sx - ex * 0.14, cy - h * 0.5 + st * 0.5, cz, st, d),
  );
}

/**
 * Builds D7's SW main entrance canopy ("D7"), ground mechanical wall with louver vents,
 * tall rear breeze-block stair screen, and wide 5-floor switchback staircase (Photos 1 & 2).
 */
function addD7SwEntranceAndStair(
  origin: XY,
  levels: number,
  totalHeight: number,
  buckets: GeometryBuckets,
  nav: BuildingNavData,
  visualGroup?: THREE.Group,
): { holeMapXY: XY[]; holeWorldXZ: [number, number][] } {
  const [ox, oy] = origin;
  const toW = (mx: number, my: number): [number, number] => [mx - ox, -(my - oy)];
  const floors = Math.max(2, levels);
  const floorH = totalHeight / floors;
  const roofY = BASE_Y + totalHeight;

  // Stair shaft cutout [X 354.1..360.7, Y 481.6..488.3] leaving open 3.55m North lobby Y 488.3..491.85
  const sMinX = 354.1;
  const sMaxX = 360.7;
  const sMinY = 481.6;
  const sMaxY = 488.3;
  const holeMapXY: XY[] = [
    [sMinX, sMinY],
    [sMaxX, sMinY],
    [sMaxX, sMaxY],
    [sMinX, sMaxY],
  ];
  const holeWorldXZ = holeMapXY.map(([mx, my]) => toW(mx, my));

  const [wxMin, wzNorth] = toW(sMinX, sMaxY);
  const [wxMax, wzSouth] = toW(sMaxX, sMinY);
  const wCx = (wxMin + wxMax) * 0.5;
  const shaftW = wxMax - wxMin;
  const shaftD = wzSouth - wzNorth;
  const wCz = (wzNorth + wzSouth) * 0.5;

  // 1. Entrance portico canopy + gold "D7" sign + 4 front steps on North face (Photo 1 & 2)
  const [canMinX, canFrontZ] = toW(353.1, 494.2);
  const [canMaxX, canBackZ] = toW(361.9, 491.55);
  const canCx = (canMinX + canMaxX) * 0.5;
  const canW = canMaxX - canMinX;
  const canCz = (canFrontZ + canBackZ) * 0.5;
  const canD = canBackZ - canFrontZ;
  const canBotY = BASE_Y + 3.16;
  const canTopY = BASE_Y + 3.76;

  buckets.hustWhiteMass.push(makeBox(canCx, (canBotY + canTopY) * 0.5, canCz, canW, canTopY - canBotY, canD));
  buckets.hustDarkPlinth.push(makeBox(canCx, canBotY + 0.04, canCz, canW - 0.16, 0.08, canD - 0.16));
  addD7CanopySign(canCx, (canBotY + canTopY) * 0.5 + 0.04, canFrontZ - 0.06, buckets);

  for (const pierMX of [353.35, 361.65]) {
    const [px, pz] = toW(pierMX, 492.7);
    buckets.hustWhiteMass.push(makeBox(px, (0.08 + canBotY) * 0.5, pz, 0.44, canBotY - 0.08, 0.44));
    nav.cylinders.push({ x: px, z: pz, radius: 0.28, yMin: 0.08, yMax: canBotY });
  }

  // Ground-floor mechanical louvered wall East of canopy entrance [X 361.8..366.0] (Photo 1)
  const [ventCx, ventZ] = toW(363.9, 491.7);
  buckets.hustWhiteMass.push(makeBox(ventCx, BASE_Y + 1.8, ventZ, 4.1, 3.6, 0.34));
  for (const vxOff of [-1.05, 1.05]) {
    buckets.hustDarkFrame.push(makeBox(ventCx + vxOff, BASE_Y + 2.15, ventZ - 0.18, 1.25, 1.20, 0.08));
    for (let sl = -2; sl <= 2; sl++) {
      buckets.hustDarkPlinth.push(makeBox(ventCx + vxOff, BASE_Y + 2.15 + sl * 0.21, ventZ - 0.22, 1.15, 0.05, 0.06));
    }
  }
  nav.wallSegments.push({ x1: ventCx - 2.05, z1: ventZ, x2: ventCx + 2.05, z2: ventZ, yMin: BASE_Y, yMax: BASE_Y + 3.6, kind: 'wall' });

  // 4 wide granite entrance steps climbing South (+Z) from courtyard ground (0.08) up to Floor 1 (BASE_Y + 0.85)
  const entryTopY = BASE_Y + 0.85;
  const stepN = 4;
  const stepRunEntry = 0.46;
  const [, lobbyNorthZ] = toW(357.4, 491.9);
  for (let s = 0; s < stepN; s++) {
    const syTop = 0.08 + ((s + 1) * (entryTopY - 0.08)) / stepN;
    const dStep = (stepN - s) * stepRunEntry;
    const szCenter = lobbyNorthZ - dStep * 0.5;
    buckets.hustDarkPlinth.push(makeBox(canCx, (0.08 + syTop) * 0.5, szCenter, 6.8, syTop - 0.08, dStep));
    if (s === 0 || s === 2) {
      const seatZ = lobbyNorthZ - dStep + stepRunEntry * 0.45;
      for (const sxOff of [-2.0, 0, 2.0]) {
        nav.stepSeats.push({ x: canCx + sxOff, z: seatZ, seatY: syTop, facingYaw: 0, kind: 'step', label: 'Bậc thềm D7' });
      }
    }
  }
  nav.stairRamps.push({
    cx: canCx,
    cz: lobbyNorthZ - stepN * stepRunEntry * 0.5,
    fx: 0,
    fz: 1, // uphill South (+Z) into D7 lobby
    halfL: stepN * stepRunEntry * 0.5 + 0.25,
    halfW: 3.3,
    yLow: 0.08,
    yHigh: entryTopY,
    floorNum: 0,
    buildingName: 'D7',
    label: 'Bậc cửa D7',
  });

  // 2. Side stair shaft cheek walls + rear South wall pierced by vertical breeze-block lattice screen
  const wallH = totalHeight - 0.85;
  const wallCy = BASE_Y + 0.85 + wallH * 0.5;
  buckets.hustWhiteMass.push(
    makeBox(wxMin - 0.14, wallCy, wCz, 0.28, wallH, shaftD + 0.4),
    makeBox(wxMax + 0.14, wallCy, wCz, 0.28, wallH, shaftD + 0.4),
  );
  // Rear South wall split around central breeze-block screen
  const screenW = 2.75;
  const sideRearW = (shaftW - screenW) * 0.5;
  buckets.hustWhiteMass.push(
    makeBox(wxMin + sideRearW * 0.5, wallCy, wzSouth + 0.14, sideRearW + 0.2, wallH, 0.28),
    makeBox(wxMax - sideRearW * 0.5, wallCy, wzSouth + 0.14, sideRearW + 0.2, wallH, 0.28),
    makeBox(wCx, BASE_Y + 1.45, wzSouth + 0.14, screenW, 2.9, 0.26),
  );
  const latticeH = Math.max(2.0, totalHeight - 3.3);
  const latticeMesh = createC1BreezeLatticeMesh(wCx, BASE_Y + 2.9 + latticeH * 0.5, wzSouth + 0.02, screenW, latticeH);
  latticeMesh.rotation.y = Math.PI; // face North (-Z) through the staircase
  visualGroup?.add(latticeMesh);

  nav.wallSegments.push(
    { x1: wxMin - 0.14, z1: wzNorth, x2: wxMin - 0.14, z2: wzSouth + 0.14, yMin: BASE_Y, yMax: roofY, kind: 'wall' },
    { x1: wxMax + 0.14, z1: wzNorth, x2: wxMax + 0.14, z2: wzSouth + 0.14, yMin: BASE_Y, yMax: roofY, kind: 'wall' },
    { x1: wxMin - 0.14, z1: wzSouth + 0.14, x2: wxMax + 0.14, z2: wzSouth + 0.14, yMin: BASE_Y, yMax: roofY, kind: 'wall' },
  );

  // 3. Multi-floor switchback flights: West flight ascends South (+Z, right-hand when entering from courtyard), East flight ascends North (-Z)
  const landingD = 1.95;
  const landingZ = wzSouth - landingD * 0.5;
  const flightZ0 = wzNorth + 0.20;
  const flightZ1 = wzSouth - landingD;
  const flightRun = flightZ1 - flightZ0;
  const flightMidZ = (flightZ0 + flightZ1) * 0.5;
  const laneW = (shaftW - 0.34) * 0.5;
  const westLaneX = wxMin + laneW * 0.5 + 0.04;
  const eastLaneX = wxMax - laneW * 0.5 - 0.04;
  const stepsPerFlight = 10;

  for (let f = 0; f < floors - 1; f++) {
    const fY = BASE_Y + (f === 0 ? 0.85 : f * floorH + 0.16);
    const nextY = BASE_Y + (f + 1) * floorH + 0.16;
    const midY = (fY + nextY) * 0.5;

    // Mid-landing slab
    buckets.hustWhiteMass.push(makeBox(wCx, midY - 0.11, landingZ, shaftW, 0.22, landingD));
    nav.walkablePolys.push({
      ring: rectRing(wCx, landingZ, shaftW * 0.5 - 0.06, landingD * 0.5 + 0.15),
      surfaceY: midY,
      ceilingY: midY + floorH - 0.3,
      floorNum: f + 1,
      buildingName: 'D7',
    });

    // Lower flight (West side, ascending South +Z) & Upper flight (East side, ascending North -Z)
    for (const [fxCenter, dirZ, yStart, yEnd] of [
      [westLaneX, 1, fY, midY],
      [eastLaneX, -1, midY, nextY],
    ] as [number, number, number, number][]) {
      const zFrom = dirZ > 0 ? flightZ0 : flightZ1;
      const zTo = dirZ > 0 ? flightZ1 : flightZ0;
      const treadRun = flightRun / stepsPerFlight;
      const stepRise = (yEnd - yStart) / stepsPerFlight;
      for (let s = 0; s < stepsPerFlight; s++) {
        const sy = yStart + (s + 0.5) * stepRise;
        const sz = zFrom + dirZ * (s + 0.5) * treadRun;
        buckets.hustSubtleCap.push(makeBox(fxCenter, sy - 0.03, sz, laneW - 0.04, stepRise + 0.06, treadRun + 0.04));
      }
      buckets.hustWhiteMass.push(makeSlopedBeam(fxCenter, yStart - 0.10, zFrom, fxCenter, yEnd - 0.10, zTo, 0.16, laneW));

      // Center stair-well red handrail & balustrade
      const railX = fxCenter + (dirZ > 0 ? laneW * 0.5 : -laneW * 0.5);
      buckets.hustRedRailing.push(
        makeSlopedBeam(railX, yStart + 0.92, zFrom, railX, yEnd + 0.92, zTo, 0.06, 0.05),
        makeSlopedBeam(railX, yStart + 0.52, zFrom, railX, yEnd + 0.52, zTo, 0.036, 0.04),
        makeBox(railX, yStart + 0.46, zFrom, 0.05, 0.92, 0.05),
        makeBox(railX, yEnd + 0.46, zTo, 0.05, 0.92, 0.05),
      );

      nav.stairRamps.push({
        cx: fxCenter,
        cz: flightMidZ,
        fx: 0,
        fz: dirZ,
        halfL: flightRun * 0.5 + 0.25,
        halfW: laneW * 0.5 - 0.05,
        yLow: yStart,
        yHigh: yEnd,
        floorNum: dirZ > 0 ? f + 1 : f + 2,
        buildingName: 'D7',
        label: 'Cầu thang D7 SW',
      });
    }

    // Center divider collider between flights
    nav.wallSegments.push({ x1: wCx, z1: flightZ0, x2: wCx, z2: flightZ1, yMin: fY - 0.2, yMax: nextY + 1.1, kind: 'railing' });
    // Guard railing across top Floor 5 stairwell opening on West side (lower floors enter the West upward flight there)
    if (f === floors - 2) {
      addHustHorizontalRedRailing(wxMin + 0.06, wzNorth - 0.04, wCx - 0.12, wzNorth - 0.04, nextY, buckets, nav);
    }
  }

  return { holeMapXY, holeWorldXZ };
}

/**
 * Builds the open multi-story D7<->D9 Connector Pavilion bridging the exact courtyard gap
 * (Floors 2..5 slabs + cantilevered overhanging concrete eaves + open ground pilotis + red outer railings).
 */
function addD7ToD9OpenConnector(
  origin: XY,
  levels: number,
  totalHeight: number,
  buckets: GeometryBuckets,
  nav: BuildingNavData,
) {
  const [ox, oy] = origin;
  const toW = (mx: number, my: number): [number, number] => [mx - ox, -(my - oy)];
  const floors = Math.max(2, levels);
  const floorH = totalHeight / floors;
  const roofY = BASE_Y + totalHeight;

  // Map XY vertices bridging D9 East edge (X ~346.5..346.9, Y 474.8..485.0) <-> D7 SW edge (X ~352.0..352.6, Y 481.35..492.2)
  const quadMap: XY[] = [
    [346.45, 474.80], // SW (D9 East corridor return)
    [352.05, 481.35], // SE (D7 SW corner)
    [352.65, 492.20], // NE (D7 NW corner)
    [346.90, 485.00], // NW (D9 NE corner)
  ];
  const quadShape = polygonShape([quadMap], origin);
  if (!quadShape) return;
  const quadWorld = quadMap.map(([mx, my]) => toW(mx, my));
  const [pSw, pSe, pNe, pNw] = quadWorld;

  // Ground-level open-air breezeway concrete apron (0.08..0.14m, NO blocking walls/railings!)
  buckets.hustSubtleCap.push(extrudeShape(quadShape, 0.08, 0.06));

  // Full-height crisp white structural columns flanking the open breezeway span at D9 (West) & D7 (East) corners
  const colPts: [number, number][] = [pSw, pSe, pNw, pNe];
  for (const [cx, cz] of colPts) {
    buckets.hustWhiteMass.push(makeBox(cx, (0.08 + roofY + 0.55) * 0.5, cz, 0.46, roofY + 0.55 - 0.08, 0.46));
    nav.cylinders.push({ x: cx, z: cz, radius: 0.30, yMin: 0.08, yMax: roofY });
  }

  // Open North & South facades get cantilevered overhanging eaves + beams + red railings (East/West stay open!)
  const openEdges: { a: [number, number]; b: [number, number] }[] = [
    { a: pNw, b: pNe }, // North exterior facade (facing courtyard)
    { a: pSe, b: pSw }, // South exterior facade (facing rear plaza)
  ];

  // Floors 2..levels concrete slabs + roof slab
  for (let f = 1; f < floors; f++) {
    const slabBotY = BASE_Y + f * floorH - 0.14;
    const floorY = BASE_Y + f * floorH + 0.16;
    buckets.hustWhiteMass.push(extrudeShape(quadShape, slabBotY, 0.30));
    nav.walkablePolys.push({
      ring: quadWorld,
      surfaceY: floorY,
      ceilingY: BASE_Y + (f + 1) * floorH - 0.14,
      floorNum: f + 1,
      buildingName: 'D7-D9',
    });

    for (const { a, b } of openEdges) {
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const nx = tz;
      const nz = -tx;
      const mx = (a[0] + b[0]) * 0.5;
      const mz = (a[1] + b[1]) * 0.5;
      // Signature Photo 2 overhanging concrete slab eave + perimeter beam
      buckets.hustWhiteMass.push(
        makeBox(mx + nx * 0.28, slabBotY + 0.15, mz + nz * 0.28, len + 0.45, 0.22, 0.58, tx, tz),
        makeBox(mx, floorY - 0.42, mz, len, 0.32, 0.28, tx, tz),
      );
      addHustHorizontalRedRailing(a[0] + nx * 0.10, a[1] + nz * 0.10, b[0] + nx * 0.10, b[1] + nz * 0.10, floorY, buckets, nav);
    }
  }

  // Roof slab + cantilevered eaves + parapets
  buckets.hustWhiteMass.push(extrudeShape(quadShape, roofY - 0.18, 0.36));
  for (const { a, b } of openEdges) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    const mx = (a[0] + b[0]) * 0.5;
    const mz = (a[1] + b[1]) * 0.5;
    buckets.hustWhiteMass.push(
      makeBox(mx + nx * 0.28, roofY + 0.04, mz + nz * 0.28, len + 0.45, 0.26, 0.58, tx, tz),
      makeBox(mx + nx * 0.04, roofY + 0.36, mz + nz * 0.04, len + 0.12, 0.48, 0.28, tx, tz),
    );
    buckets.hustSubtleCap.push(makeBox(mx + nx * 0.04, roofY + 0.62, mz + nz * 0.04, len + 0.16, 0.08, 0.32, tx, tz));
  }
}

/**
 * Notches out D3-5's tiny SW corner [416.87..419.20, 529.91..531.70] from Floors 2..N slabs
 * so it aligns flush with D5 NE's stairwell cut-out hole without overlapping it.
 */
function notchD35UpperSlab(outerXY: XY[]): XY[] {
  const out: XY[] = [];
  let inserted = false;
  for (const [x, y] of outerXY) {
    if (x < 419.15 && y < 531.70) {
      if (!inserted) {
        out.push([416.90, 531.70], [419.20, 531.70], [419.20, 529.91]);
        inserted = true;
      }
      continue;
    }
    out.push([x, y]);
  }
  return out;
}

/**
 * Builds D3, D5, D7, D9 strictly matching the user's top-down floorplan diagrams:
 * - RED sides: genuine 1.85m-deep walkable open-air corridor (cantilevered floor slabs, freestanding
 *   outer white columns + crimson-red railings, recessed classroom windows inside)
 * - YELLOW zones: recessed 3D multi-floor switchback staircases + red handrails + rooftop penthouse
 * - ALL OTHER sides: flush white classroom facade with ONLY bright white-framed glass windows (NO corridor, NO red railings)
 */
function buildDCorridorBuilding(
  building: Footprint,
  origin: XY,
  buckets: GeometryBuckets,
  nav: BuildingNavData,
  visualGroup?: THREE.Group,
): THREE.BufferGeometry[] {
  const nameKey = (building.name || '').trim();
  const isD3 = nameKey === 'D3';
  const isD5 = nameKey === 'D5';
  const isD7 = nameKey === 'D7';
  const height = building.height || 18;
  const levels = building.levels || Math.max(2, Math.round(height / 3.6));
  const floorH = height / levels;
  const solidBlocks: THREE.BufferGeometry[] = [];

  const rawOuterXY = simplifyCollinearXY(building.polygons[0] || []);
  const outerXY = expandDClusterStairBays(nameKey, rawOuterXY);
  const outerShape = outerXY.length >= 3 ? polygonShape([outerXY], origin) : polygonShape(building.polygons, origin);
  if (!outerShape) return solidBlocks;

  const bbox = getMapBBox(outerXY.length >= 3 ? outerXY : building.polygons[0] || []);
  const outerWorldRing = outerXY.length >= 3 ? xyRingToWorldRing(outerXY, origin) : getWorldOuterRing(building.polygons, origin);

  // Prefer clean rectangular classroom cores + enclosed stairwells (D3, D5, D9);
  // fall back to selective inset for diagonal D7.
  const plan = outerXY.length >= 3 ? computeDClusterPlan(nameKey, outerXY, bbox) : null;
  const classroomCoresXY: XY[][] = plan
    ? plan.classroomCoresXY
    : (() => {
        const edgeDists = outerXY.length >= 3 ? computeSelectiveInsets(nameKey, outerXY, bbox) : [];
        const inner = outerXY.length >= 3 ? insetPolygonSelectiveXY(outerXY, edgeDists) : [];
        return inner.length >= 3 ? [inner] : [];
      })();

  const anchor = isD3 && outerWorldRing.length >= 3 ? findD3NorthPorchAnchor(outerWorldRing) : null;
  const halfOpen = 4.8;
  const neCorner = isD3 && outerWorldRing.length >= 3 ? findD3NECornerPocket(outerWorldRing) : null;
  // D5 North-central protruding porch (courtyard side, matching D3 front porch WITHOUT hollow rear pass-through!)
  const d5Porch =
    isD5 && outerWorldRing.length >= 3 && bbox.maxX - bbox.minX > 45 && outerXY.length > 4
      ? { cx: 388.5 - origin[0], cz: -(536.85 - origin[1]), halfW: 4.5 }
      : null;

  // 0. Build enclosed 3D switchback stairwell towers first & collect floor-slab cut-out holes!
  //    On real D5 & D7, notch upper slabs cleanly around the open D5 NE -> D7 diagonal stair junction
  //    so ZERO horizontal floor beams cut across the stairs.
  const isRealD5Pre = isD5 && outerXY.length > 4 && bbox.maxX - bbox.minX > 45;
  const isRealD7 = isD7 && outerXY.length > 4 && bbox.maxX - bbox.minX > 45;
  const holeMapRings: XY[][] = [];
  const holeWorldRings: [number, number][][] = [];
  if (plan) {
    for (let sIdx = 0; sIdx < plan.stairwells.length; sIdx++) {
      const st = plan.stairwells[sIdx];
      const { holeMapXY, holeWorldXZ } = addEnclosedSwitchbackStairwell(st, origin, levels, height, buckets, nav, visualGroup);
      // Skip punching D5 NE hole inside D5's L-notched slab (the notch already opens the SE corner cleanly!)
      if (!(isRealD5Pre && st.openMidGable)) {
        holeMapRings.push(holeMapXY);
        holeWorldRings.push(holeWorldXZ);
      }
    }
  }
  if (isRealD7) {
    const d7SwHole = addD7SwEntranceAndStair(origin, levels, height, buckets, nav, visualGroup);
    holeMapRings.push(d7SwHole.holeMapXY);
    holeWorldRings.push(d7SwHole.holeWorldXZ);
    addD5ToD7DiagonalStairLink(origin, levels, height, buckets, nav);
    addD7ToD9OpenConnector(origin, levels, height, buckets, nav);
  }
  const upperBaseXY = isRealD5Pre
    ? notchD5UpperSlab(outerXY)
    : isRealD7
      ? clipRingByHalfPlane(outerXY, 0.7645, 0.6447, 398.0 + 0.7645 * 9.0, 521.8 + 0.6447 * 9.0, true)
      : outerXY;
  const upperBaseWorld =
    upperBaseXY !== outerXY && upperBaseXY.length >= 3 ? xyRingToWorldRing(upperBaseXY, origin) : outerWorldRing;
  const upperBaseShape =
    upperBaseXY !== outerXY && upperBaseXY.length >= 3 ? polygonShape([upperBaseXY], origin) ?? outerShape : outerShape;
  const upperSlabShape =
    holeMapRings.length > 0 && upperBaseXY.length >= 3
      ? polygonShapeWithHoles(upperBaseXY, holeMapRings, origin) ?? upperBaseShape
      : upperBaseShape;

  // 1. Elevated ground corridor podium (0.85m) + cantilevered floor slabs WITH stairwell cut-outs (Floors 2..N) + solid roof slab
  buckets.hustSubtleCap.push(extrudeShape(outerShape, BASE_Y, 0.85));
  if (outerWorldRing.length >= 3) {
    nav.walkablePolys.push({
      ring: outerWorldRing,
      surfaceY: BASE_Y + 0.85,
      ceilingY: BASE_Y + floorH - 0.14,
      floorNum: 1,
      buildingName: nameKey,
    });
  }
  for (let f = 1; f < levels; f++) {
    buckets.hustWhiteMass.push(extrudeShape(upperSlabShape, BASE_Y + f * floorH - 0.14, 0.30));
    if (upperBaseWorld.length >= 3) {
      nav.walkablePolys.push({
        ring: upperBaseWorld,
        holes: holeWorldRings.length > 0 ? holeWorldRings : undefined,
        surfaceY: BASE_Y + f * floorH + 0.16,
        ceilingY: BASE_Y + (f + 1) * floorH - 0.14,
        floorNum: f + 1,
        buildingName: nameKey,
      });
    }
  }
  buckets.hustWhiteMass.push(extrudeShape(upperBaseShape, BASE_Y + height - 0.18, 0.36));

  // 2. Clean rectangular classroom core(s) — zero protruding room lumps blocking corridors!
  if (classroomCoresXY.length > 0) {
    if (isD3 && anchor) {
      const cutMapX = anchor.cx + origin[0];
      for (const coreXY of classroomCoresXY) {
        const coreShape = polygonShape([coreXY], origin);
        const coreWorld = xyRingToWorldRing(coreXY, origin);
        if (!coreShape || coreWorld.length < 3) continue;

        // Check if this classroom rectangle straddles D3's hollow central lobby
        let cMinX = Infinity,
          cMaxX = -Infinity;
        for (const [x] of coreXY) {
          if (x < cMinX) cMinX = x;
          if (x > cMaxX) cMaxX = x;
        }
        const straddlesLobby = cMinX < cutMapX - halfOpen && cMaxX > cutMapX + halfOpen;

        if (straddlesLobby) {
          buckets.hustWhiteMass.push(extrudeShape(coreShape, BASE_Y + floorH, Math.max(3.0, height - floorH)));
          pushRingWalls(coreWorld, BASE_Y + floorH, BASE_Y + height, nav, 'wall');
          const westInner = clipRingByX(coreXY, cutMapX - halfOpen, true);
          const eastInner = clipRingByX(coreXY, cutMapX + halfOpen, false);
          for (const wingRing of [westInner, eastInner]) {
            if (wingRing.length < 3) continue;
            const wingShape = polygonShape([wingRing], origin);
            if (wingShape) {
              buckets.hustWhiteMass.push(extrudeShape(wingShape, BASE_Y + 0.85, floorH - 0.85));
            }
            pushRingWalls(xyRingToWorldRing(wingRing, origin), BASE_Y, BASE_Y + floorH, nav, 'wall');
          }
          addClassroomCoreWindows(coreWorld, levels, height, buckets, {
            hollowCenterX: { cx: anchor.cx, halfW: halfOpen },
          });
        } else {
          buckets.hustWhiteMass.push(extrudeShape(coreShape, BASE_Y + 0.85, Math.max(3.0, height - 0.85)));
          pushRingWalls(coreWorld, BASE_Y, BASE_Y + height, nav, 'wall');
          addClassroomCoreWindows(coreWorld, levels, height, buckets);
        }
      }

      // Picking/selection blocks for D3 preserve hollow ground center
      solidBlocks.push(extrudeShape(outerShape, BASE_Y + floorH, Math.max(3.0, height - floorH)));
      const westOuter = clipRingByX(outerXY, cutMapX - halfOpen, true);
      const eastOuter = clipRingByX(outerXY, cutMapX + halfOpen, false);
      for (const wingRing of [westOuter, eastOuter]) {
        if (wingRing.length < 3) continue;
        const wingShape = polygonShape([wingRing], origin);
        if (wingShape) solidBlocks.push(extrudeShape(wingShape, BASE_Y, floorH));
      }
    } else {
      for (const coreXY of classroomCoresXY) {
        const coreShape = polygonShape([coreXY], origin);
        const coreWorld = xyRingToWorldRing(coreXY, origin);
        if (!coreShape || coreWorld.length < 3) continue;
        buckets.hustWhiteMass.push(extrudeShape(coreShape, BASE_Y + 0.85, Math.max(3.0, height - 0.85)));
        pushRingWalls(coreWorld, BASE_Y, BASE_Y + height, nav, 'wall');
        addClassroomCoreWindows(coreWorld, levels, height, buckets);
      }
      solidBlocks.push(extrudeShape(outerShape, BASE_Y, height));
    }
  } else {
    const fallback = extrudeShape(outerShape, BASE_Y, height);
    buckets.hustWhiteMass.push(fallback.clone());
    solidBlocks.push(fallback);
    if (outerWorldRing.length >= 3) pushRingWalls(outerWorldRing, BASE_Y, BASE_Y + height, nav, 'wall');
  }

  // 3. Role-driven exterior facade: corridors get columns + red railings, other sides stay window-only!
  addOuterFacadeByRole(nameKey, outerWorldRing, origin, bbox, levels, height, buckets, {
    hollowCenterX: anchor ? { cx: anchor.cx, halfW: halfOpen } : d5Porch ? { cx: d5Porch.cx, halfW: d5Porch.halfW } : null,
    cornerOpening: neCorner ? { vx: neCorner.vx, vz: neCorner.vz, radius: 4.1 } : null,
    nav,
  });

  // 3b. Explicit NE/NW open balcony railings, white cement gable parapets, D3 West corridor South exit & NW steps (Photos 1, 3, 6)
  //     plus D7 NE open-vestibule SE safety railing
  const isRealD3 = isD3 && outerXY.length > 4 && bbox.maxX - bbox.minX > 55;
  const isRealD5 = nameKey === 'D5' && outerXY.length > 4 && bbox.maxX - bbox.minX > 45;
  if (isRealD3 || isRealD5 || isRealD7) {
    const [ox, oy] = origin;
    const addMultiFloorRailingSpan = (
      mx1: number,
      my1: number,
      mx2: number,
      my2: number,
      withEndColAtStart = false,
      startFloor = 0,
    ) => {
      const x1 = mx1 - ox;
      const z1 = -(my1 - oy);
      const x2 = mx2 - ox;
      const z2 = -(my2 - oy);
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.4) return;
      const tx = dx / len;
      const tz = dz / len;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      if (withEndColAtStart) {
        buckets.hustWhiteMass.push(makeBox(x1, BASE_Y + height * 0.5, z1, 0.34, height, 0.34, tx, tz));
      }
      for (let f = startFloor; f < levels; f++) {
        const floorY = BASE_Y + (f === 0 ? 0.85 : f * floorH + 0.16);
        buckets.hustRedRailing.push(
          makeBox(mx, floorY + 1.06, mz, len, 0.085, 0.085, tx, tz),
          makeBox(mx, floorY + 0.78, mz, len, 0.036, 0.045, tx, tz),
          makeBox(mx, floorY + 0.48, mz, len, 0.036, 0.045, tx, tz),
          makeBox(mx, floorY + 0.18, mz, len, 0.055, 0.06, tx, tz),
        );
        const posts = Math.max(2, Math.round(len / 1.35));
        for (let p = 0; p <= posts; p++) {
          const s = (len * p) / posts;
          buckets.hustRedRailing.push(
            makeBox(x1 + tx * s, floorY + 0.62, z1 + tz * s, 0.045, 0.94, 0.055, tx, tz),
          );
        }
        nav.wallSegments.push({ x1, z1, x2, z2, yMin: floorY, yMax: floorY + 1.08, kind: 'railing' });
      }
    };

    const addMultiFloorCementParapetSpan = (
      mx1: number,
      my1: number,
      mx2: number,
      my2: number,
      withEndColAtStart = false,
      startFloor = 0,
    ) => {
      const x1 = mx1 - ox;
      const z1 = -(my1 - oy);
      const x2 = mx2 - ox;
      const z2 = -(my2 - oy);
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.4) return;
      const tx = dx / len;
      const tz = dz / len;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      if (withEndColAtStart) {
        buckets.hustWhiteMass.push(makeBox(x1, BASE_Y + height * 0.5, z1, 0.34, height, 0.34, tx, tz));
      }
      for (let f = startFloor; f < levels; f++) {
        const floorY = BASE_Y + (f === 0 ? 0.85 : f * floorH + 0.16);
        buckets.hustWhiteMass.push(makeBox(mx, floorY + 0.52, mz, len, 1.04, 0.20, tx, tz));
        buckets.hustSubtleCap.push(makeBox(mx, floorY + 1.07, mz, len + 0.04, 0.06, 0.24, tx, tz));
        nav.wallSegments.push({ x1, z1, x2, z2, yMin: floorY, yMax: floorY + 1.08, kind: 'wall' });
      }
    };

    if (isRealD3) {
      // NE open balcony: North front edge + West return edge on all 5 floors (looking straight down D3-5 corridor!)
      addMultiFloorRailingSpan(412.35, 588.35, 417.85, 588.35, true);
      addMultiFloorRailingSpan(412.35, 582.80, 412.35, 588.35, false);

      // Short East-end corridor parapet across all 5 floors (cement parapet instead of red bars, Photo 6)
      addMultiFloorCementParapetSpan(428.95, 582.48, 428.95, 579.70, true);

      // Mirror NW open balcony + white cement West-end corridor parapet matching Photo 6
      addMultiFloorRailingSpan(362.90, 588.35, 368.20, 588.35, false);
      addMultiFloorRailingSpan(368.20, 588.35, 368.20, 583.10, true);
      addMultiFloorCementParapetSpan(354.95, 579.70, 354.95, 582.85, false);

      // West N-S through-corridor South courtyard opening: open on Floor 1, crimson-red railings on Floors 2..5
      // plus East step-back return railing on all 5 floors (Photo 3 & Screenshot 4)
      addMultiFloorRailingSpan(364.35, 567.15, 368.75, 567.15, false, 1);
      addMultiFloorRailingSpan(368.75, 567.15, 368.75, 568.95, true, 0);

      // Floor 1 South exit steps of West through-corridor (descending South into D3-D5 courtyard, Photo 3)
      const sCx = 366.30 - ox;
      const sWallZ = -(567.02 - oy);
      const sDeckH = 0.85;
      const sStepCount = 5;
      const sTread = 0.34;
      const sRise = sDeckH / sStepCount;
      const sWidth = 3.75;
      for (let s = 0; s < sStepCount; s++) {
        const sh = sDeckH - s * sRise;
        const stepD = 0.55 + s * sTread;
        buckets.hustSubtleCap.push(
          makeBox(sCx, BASE_Y + sh * 0.5, sWallZ - 0.25 + stepD * 0.5, sWidth, sh, stepD),
        );
      }
      const sRun = sStepCount * sTread;
      nav.walkablePolys.push({
        ring: rectRing(sCx, sWallZ, sWidth * 0.5, 0.45),
        surfaceY: BASE_Y + sDeckH,
        ceilingY: Infinity,
        floorNum: 1,
        buildingName: 'D3',
      });
      nav.stairRamps.push({
        cx: sCx,
        cz: sWallZ + 0.3 + sRun * 0.5,
        fx: 0,
        fz: -1, // climbs North (-Z) into D3 Floor 1 through-corridor
        halfL: sRun * 0.5 + 0.35,
        halfW: sWidth * 0.5,
        yLow: BASE_Y,
        yHigh: BASE_Y + sDeckH,
        floorNum: 1,
        buildingName: 'D3',
        label: 'bậc thềm sau hành lang Tây D3',
      });

      // Floor 1 NW front corner entry steps (widened proportionally with D3 corridors/stairwells)
      const nwCx = 369.35 - ox;
      const nwWallZ = -(583.10 - oy);
      const nwW = 2.20;
      for (let s = 0; s < sStepCount; s++) {
        const sh = sDeckH - s * sRise;
        const stepD = 0.45 + s * sTread;
        buckets.hustSubtleCap.push(
          makeBox(nwCx, BASE_Y + sh * 0.5, nwWallZ + 0.2 - stepD * 0.5, nwW, sh, stepD),
        );
      }
      for (const side of [-1, 1]) {
        const hx = nwCx + side * (nwW * 0.5 - 0.04);
        buckets.hustRedRailing.push(
          makeSlopedBeam(hx, BASE_Y + 0.92, nwWallZ - sRun - 0.15, hx, BASE_Y + sDeckH + 0.92, nwWallZ + 0.1, 0.055, 0.055),
          makeBox(hx, BASE_Y + 0.46, nwWallZ - sRun - 0.15, 0.045, 0.92, 0.045),
        );
      }
      nav.stairRamps.push({
        cx: nwCx,
        cz: nwWallZ - 0.2 - sRun * 0.5,
        fx: 0,
        fz: 1, // climbs South (+Z) onto D3 Floor 1 corridor
        halfL: sRun * 0.5 + 0.35,
        halfW: nwW * 0.5 + 0.15,
        yLow: BASE_Y,
        yHigh: BASE_Y + sDeckH,
        floorNum: 1,
        buildingName: 'D3',
        label: 'bậc thềm trước Tây D3',
      });

      // 3D bronze-gold 'D3' lettering on solid white NW stairwell North wall (Photo 1)
      const d3Lx = 359.0 - ox;
      const d3Ly = BASE_Y + 11.8;
      const d3Lz = -(588.45 - oy) - 0.14;
      const lh = 1.32;
      const lw = 0.92;
      const st = 0.21;
      const dep = 0.18;
      // Viewer looking South (+Z): 'D' is on viewer's left (+X), '3' is on viewer's right (-X)
      const dCx = d3Lx + 0.62;
      buckets.hustBronzeGold.push(
        makeBox(dCx + (lw * 0.5 - st * 0.5), d3Ly, d3Lz, st, lh, dep),
        makeBox(dCx + 0.06, d3Ly + lh * 0.5 - st * 0.5, d3Lz, lw * 0.86, st, dep),
        makeBox(dCx + 0.06, d3Ly - lh * 0.5 + st * 0.5, d3Lz, lw * 0.86, st, dep),
        makeBox(dCx - (lw * 0.5 - st * 0.5), d3Ly, d3Lz, st, lh - st * 1.1, dep),
      );
      const tCx = d3Lx - 0.62;
      buckets.hustBronzeGold.push(
        makeBox(tCx - (lw * 0.5 - st * 0.5), d3Ly, d3Lz, st, lh, dep),
        makeBox(tCx, d3Ly + lh * 0.5 - st * 0.5, d3Lz, lw, st, dep),
        makeBox(tCx, d3Ly, d3Lz, lw * 0.88, st * 0.9, dep),
        makeBox(tCx, d3Ly - lh * 0.5 + st * 0.5, d3Lz, lw, st, dep),
      );
    }

    if (isRealD5) {
      // D5 NW open balcony + white cement West-end corridor parapet (D5 NE stairwell connects diagonally to D7!)
      addMultiFloorRailingSpan(362.56, 542.45, 368.38, 542.45, false);
      addMultiFloorRailingSpan(368.38, 542.45, 368.38, 536.96, true);
      addMultiFloorCementParapetSpan(354.65, 533.70, 354.65, 536.96, false);
    }

    if (isRealD7) {
      // Guard the SE outer edge of D7's open NE vestibule seamlessly meeting the diagonal stair's SE outer railing
      addMultiFloorRailingSpan(406.85, 514.80, 411.55, 518.70, true, 0);
    }
  }

  // 4. D5 central North protruding porch (scaled proportionally to match widened corridor & stairwells)
  if (d5Porch) {
    const deckH = 0.85;
    const topDeckW = 8.0;
    const protrude = 4.6;
    addWrapAround3SideSteps(d5Porch.cx, d5Porch.cz, -1, topDeckW, protrude, deckH, 5, buckets, nav, 'bậc thềm trước D5');
    solidBlocks.push(makeBox(d5Porch.cx, BASE_Y + deckH * 0.5, d5Porch.cz - protrude * 0.5, topDeckW, deckH, protrude));

    const canopyW = 10.6;
    const canopyD = protrude + 0.95;
    const canopyThick = 0.60;
    const canopyY = BASE_Y + floorH + 0.22;
    const canopyGeom = makeBox(d5Porch.cx, canopyY, d5Porch.cz - canopyD * 0.5, canopyW, canopyThick, canopyD);
    buckets.hustWhiteMass.push(canopyGeom.clone());
    solidBlocks.push(canopyGeom);

    const colH = canopyY - canopyThick * 0.5 - (BASE_Y + deckH);
    const colCenterY = BASE_Y + deckH + colH * 0.5;
    for (const side of [-1, 1]) {
      const colX = d5Porch.cx + side * 3.55;
      const colZ = d5Porch.cz - (protrude - 0.35);
      buckets.hustWhiteMass.push(makeCylinder(colX, colCenterY, colZ, 0.38, 0.43, colH, 14));
      nav.cylinders.push({ x: colX, z: colZ, radius: 0.44, yMin: BASE_Y + deckH, yMax: canopyY });
    }
  }

  // 5. D3 special entrance features (scaled proportionally: hollow center lobby, 3-sided wrap-around steps North & South, NE corner steps)
  if (isD3 && anchor) {
    const { cx, cz: zNorth } = anchor;
    const zSouth = findOppositeSouthWallZ(outerWorldRing, cx, zNorth);
    const bldgDepth = Math.max(8.0, zSouth - zNorth);
    const deckH = 0.85;
    const topDeckW = 8.0;
    const northProtrude = 5.0;
    const southProtrude = 2.0;

    // 5a. North front 3-sided wrap-around steps + protruding flat white canopy on 2 round columns
    addWrapAround3SideSteps(cx, zNorth, -1, topDeckW, northProtrude, deckH, 5, buckets, nav, 'bậc thềm trước D3');
    solidBlocks.push(makeBox(cx, BASE_Y + deckH * 0.5, zNorth - northProtrude * 0.5, topDeckW, deckH, northProtrude));

    const canopyW = 10.8;
    const canopyD = northProtrude + 0.95;
    const canopyThick = 0.64;
    const canopyY = BASE_Y + floorH + 0.24;
    const canopyGeom = makeBox(cx, canopyY, zNorth - canopyD * 0.5, canopyW, canopyThick, canopyD);
    buckets.hustWhiteMass.push(canopyGeom.clone());
    solidBlocks.push(canopyGeom);

    const colH = canopyY - canopyThick * 0.5 - (BASE_Y + deckH);
    const colCenterY = BASE_Y + deckH + colH * 0.5;
    for (const side of [-1, 1]) {
      const colX = cx + side * 3.55;
      const colZ = zNorth - (northProtrude - 0.35);
      buckets.hustWhiteMass.push(
        makeCylinder(colX, colCenterY, colZ, 0.38, 0.43, colH, 14),
      );
      nav.cylinders.push({ x: colX, z: colZ, radius: 0.44, yMin: BASE_Y + deckH, yMax: canopyY });
    }

    // 5b. South rear (courtyard side): 3-sided wrap-around steps WITHOUT overhead concrete canopy
    addWrapAround3SideSteps(cx, zSouth, 1, topDeckW, southProtrude, deckH, 5, buckets, nav, 'bậc thềm sau D3');
    solidBlocks.push(makeBox(cx, BASE_Y + deckH * 0.5, zSouth + southProtrude * 0.5, topDeckW, deckH, southProtrude));

    // 5c. Interior white columns, overhead beams & glass lobby doors lining the hollow central through-lobby
    const innerColH = floorH - deckH;
    const innerColY = BASE_Y + deckH + innerColH * 0.5;
    for (const zFrac of [0.16, 0.5, 0.84]) {
      const colZ = zNorth + bldgDepth * zFrac;
      for (const side of [-1, 1]) {
        buckets.hustWhiteMass.push(
          makeBox(cx + side * (halfOpen - 0.32), innerColY, colZ, 0.40, innerColH, 0.40),
        );
      }
      buckets.hustWhiteMass.push(
        makeBox(cx, BASE_Y + floorH - 0.22, colZ, halfOpen * 2, 0.44, 0.38),
      );
    }
    for (const side of [-1, 1]) {
      const wallX = cx + side * (halfOpen - 0.04);
      const midTunnelZ = zNorth + bldgDepth * 0.5;
      const doorSpan = Math.min(7.2, Math.max(3.6, bldgDepth - 4.2));
      buckets.hustWindowGlass.push(
        makeBox(wallX, BASE_Y + deckH + 1.25, midTunnelZ, 0.08, 2.2, doorSpan),
      );
      buckets.hustWhiteMass.push(
        makeBox(wallX, BASE_Y + deckH + 2.38, midTunnelZ, 0.12, 0.10, doorSpan + 0.12),
      );
    }
  }

  // 5d. NE corner pocket ground-floor entrance steps (stepping into D3 NE corner hallway)
  if (isD3 && neCorner) {
    const deckH = 0.85;
    const stepCount = 5;
    const stepTread = 0.34;
    const stepRise = deckH / stepCount;
    const baseW = Math.min(2.4, neCorner.widthX - 0.35);
    const baseD = Math.min(2.4, neCorner.depthZ - 0.35);
    for (let s = 0; s < stepCount; s++) {
      const sh = deckH - s * stepRise;
      const sw = baseW + s * stepTread;
      const sd = baseD + s * stepTread;
      buckets.hustSubtleCap.push(
        makeBox(neCorner.vx + sw * 0.5, BASE_Y + sh * 0.5, neCorner.vz - sd * 0.5, sw, sh, sd),
      );
    }
    const maxW = baseW + (stepCount - 1) * stepTread;
    const maxD = baseD + (stepCount - 1) * stepTread;
    nav.walkablePolys.push({
      ring: rectRing(neCorner.vx + baseW * 0.5, neCorner.vz - baseD * 0.5, baseW * 0.5 + 0.1, baseD * 0.5 + 0.1),
      surfaceY: BASE_Y + deckH,
      ceilingY: Infinity,
      floorNum: 1,
      buildingName: 'D3',
    });
    nav.stairRamps.push(
      {
        cx: neCorner.vx + maxW * 0.5,
        cz: neCorner.vz - (baseD + (maxD - baseD) * 0.5),
        fx: 0,
        fz: 1, // climbs South into D3
        halfL: (maxD - baseD) * 0.5 + 0.35,
        halfW: maxW * 0.5 + 0.2,
        yLow: BASE_Y,
        yHigh: BASE_Y + deckH,
        floorNum: 1,
        label: 'bậc thềm góc D3',
      },
      {
        cx: neCorner.vx + (baseW + (maxW - baseW) * 0.5),
        cz: neCorner.vz - maxD * 0.5,
        fx: -1, // climbs West into D3
        fz: 0,
        halfL: (maxW - baseW) * 0.5 + 0.35,
        halfW: maxD * 0.5 + 0.2,
        yLow: BASE_Y,
        yHigh: BASE_Y + deckH,
        floorNum: 1,
        label: 'bậc thềm góc D3',
      },
    );
    nav.stepSeats.push({
      x: neCorner.vx + baseW * 0.5,
      z: neCorner.vz - baseD - stepTread,
      seatY: BASE_Y + deckH * 0.6,
      facingYaw: 0,
      kind: 'step',
      label: 'bậc thềm góc D3',
    });
  }

  return solidBlocks;
}

/**
 * Builds building D3-5 matching Diagram 1:
 * - Ground floor: HOLLOW open-air pilotis shelter (no bikes) with open 5-step staircases at North (D3) & South (D5)
 * - Floors 2..N: genuine 1.85m-deep walkable open-air corridor ONLY on the West courtyard side (connecting D3 <-> D5)
 * - SE stepped corner: yellow multi-floor 3D switchback staircase + rooftop stair penthouse
 * - East parking-lot side: flush classroom windows ONLY (NO corridor, NO red railings)
 */
function buildD35HollowGroundBuilding(
  building: Footprint,
  shape: THREE.Shape,
  origin: XY,
  buckets: GeometryBuckets,
  nav: BuildingNavData,
  visualGroup?: THREE.Group,
): THREE.BufferGeometry[] {
  const outerXY = simplifyCollinearXY(building.polygons[0] || []);
  const outerShape = (outerXY.length >= 3 ? polygonShape([outerXY], origin) : null) ?? shape;
  const worldRing = outerXY.length >= 3 ? xyRingToWorldRing(outerXY, origin) : getWorldOuterRing(building.polygons, origin);
  const bbox = getMapBBox(outerXY.length >= 3 ? outerXY : building.polygons[0] || []);
  const height = building.height || 18;
  const levels = building.levels || Math.max(2, Math.round(height / 3.6));
  const floorH = height / levels;
  const solidBlocks: THREE.BufferGeometry[] = [];

  // 1. Upper floors (Floors 2..N): crisp rectangular classroom core + unobstructed straight West corridor + enclosed SE stairwell
  const plan = outerXY.length >= 3 ? computeDClusterPlan('D3-5', outerXY, bbox) : null;
  const classroomCoresXY: XY[][] = plan
    ? plan.classroomCoresXY
    : (() => {
        const edgeDists = outerXY.length >= 3 ? computeSelectiveInsets('D3-5', outerXY, bbox) : [];
        const inner = outerXY.length >= 3 ? insetPolygonSelectiveXY(outerXY, edgeDists) : [];
        return inner.length >= 3 ? [inner] : [];
      })();

  const holeMapRings: XY[][] = [];
  const holeWorldRings: [number, number][][] = [];
  if (plan) {
    for (const st of plan.stairwells) {
      const { holeMapXY, holeWorldXZ } = addEnclosedSwitchbackStairwell(st, origin, levels, height, buckets, nav, visualGroup);
      holeMapRings.push(holeMapXY);
      holeWorldRings.push(holeWorldXZ);
    }
  }
  const isRealD35 = bbox.maxY - bbox.minY > 24 && bbox.maxX - bbox.minX > 10 && outerXY.length > 4;
  const upperBaseXY = isRealD35 ? notchD35UpperSlab(outerXY) : outerXY;
  const upperBaseWorld =
    upperBaseXY !== outerXY && upperBaseXY.length >= 3 ? xyRingToWorldRing(upperBaseXY, origin) : worldRing;
  const upperBaseShape =
    upperBaseXY !== outerXY && upperBaseXY.length >= 3 ? polygonShape([upperBaseXY], origin) ?? outerShape : outerShape;
  const upperSlabShape =
    holeMapRings.length > 0 && upperBaseXY.length >= 3
      ? polygonShapeWithHoles(upperBaseXY, holeMapRings, origin) ?? upperBaseShape
      : upperBaseShape;

  // Picking/selection block covers upper floors (Floors 2..N) cleanly while keeping Floor 1 hollow
  solidBlocks.push(extrudeShape(outerShape, BASE_Y + floorH, Math.max(3.0, height - floorH)));

  // Cantilevered corridor floor slabs WITH stairwell cut-outs (Floors 2..N) + solid roof slab
  for (let f = 1; f < levels; f++) {
    buckets.hustWhiteMass.push(extrudeShape(upperSlabShape, BASE_Y + f * floorH - 0.14, 0.30));
    if (upperBaseWorld.length >= 3) {
      nav.walkablePolys.push({
        ring: upperBaseWorld,
        holes: holeWorldRings.length > 0 ? holeWorldRings : undefined,
        surfaceY: BASE_Y + f * floorH + 0.16,
        ceilingY: BASE_Y + (f + 1) * floorH - 0.14,
        floorNum: f + 1,
        buildingName: 'D3-5',
      });
    }
  }
  buckets.hustWhiteMass.push(extrudeShape(upperBaseShape, BASE_Y + height - 0.18, 0.36));

  if (classroomCoresXY.length > 0) {
    classroomCoresXY.forEach((coreXY, coreIdx) => {
      const coreShape = polygonShape([coreXY], origin);
      const coreWorld = xyRingToWorldRing(coreXY, origin);
      if (!coreShape || coreWorld.length < 3) return;
      buckets.hustWhiteMass.push(extrudeShape(coreShape, BASE_Y + floorH, Math.max(3.0, height - floorH)));
      pushRingWalls(coreWorld, BASE_Y + floorH, BASE_Y + height, nav, 'wall');
      if (coreIdx === 1 && classroomCoresXY.length >= 2) {
        // Stepped WC block sealing D3-5 SE corner: doorway + transom glass on West corridor, louver windows on stepped faces
        const [ox, oy] = origin;
        const doorX = 419.28 - ox;
        const doorZ = -(537.50 - oy);
        const louverWindows: [number, number, number, number, number, number][] = [
          [426.44 - ox, -(538.70 - oy), 0.08, 1.80, 0.12, 1.92],
          [424.22 - ox, -(534.90 - oy), 0.08, 2.00, 0.12, 2.12],
          [422.17 - ox, -(531.50 - oy), 0.08, 1.50, 0.12, 1.62],
          [419.60 - ox, -(530.03 - oy), 2.40, 0.08, 2.52, 0.12],
        ];
        for (let f = 1; f < levels; f++) {
          const floorY = BASE_Y + f * floorH + 0.16;
          buckets.hustWhiteMass.push(makeBox(doorX, floorY + 1.15, doorZ, 0.10, 2.30, 1.30));
          buckets.hustFloorSlice.push(makeBox(doorX - 0.03, floorY + 0.98, doorZ, 0.08, 1.96, 1.04));
          buckets.hustWindowGlass.push(makeBox(doorX - 0.03, floorY + 2.12, doorZ, 0.08, 0.28, 1.04));
          for (const [wx, wz, gw, gd, sw, sd] of louverWindows) {
            buckets.hustWindowGlass.push(makeBox(wx, floorY + 2.15, wz, gw, 0.65, gd));
            buckets.hustWhiteMass.push(makeBox(wx, floorY + 1.79, wz, sw, 0.08, sd));
          }
        }
      } else {
        addClassroomCoreWindows(coreWorld, levels, height, buckets, { skipGroundFloor: true });
      }
    });
  } else {
    buckets.hustWhiteMass.push(extrudeShape(outerShape, BASE_Y + floorH, Math.max(3.0, height - floorH)));
    if (worldRing.length >= 3) {
      pushRingWalls(worldRing, BASE_Y + floorH, BASE_Y + height, nav, 'wall');
      addClassroomCoreWindows(worldRing, levels, height, buckets, { skipGroundFloor: true });
    }
  }

  if (worldRing.length < 3) return solidBlocks;

  // West courtyard corridor gets freestanding columns + red railings; SE corner gets 3D switchback stairs;
  // East parking-lot back side stays flush classroom windows ONLY (no red railings)!
  addOuterFacadeByRole('D3-5', worldRing, origin, bbox, levels, height, buckets, {
    skipGroundFloor: true,
    nav,
  });

  // Compute world bounds (in Three.js: minZ = North/D3 side, maxZ = South/D5 side)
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
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const czMid = (minZ + maxZ) * 0.5;

  // 2. Ground floor of D3-5:
  // - Extended North & South stepped landings (both ends protrude further into the open hall)
  // - Enclosed Floor-1 service/office rooms flanking the East side of BOTH North (D3) and South (D5) landings
  // - Open columned shelter strictly in the central open bay (ZERO columns obstructing D5 or D3 steps!)
  const landingH = 0.85;
  const stepCount = 5;
  const stepTread = 0.36;
  const stepRise = landingH / stepCount;
  const runLen = stepCount * stepTread;

  const northLandingD = Math.min(7.0, spanZ * 0.185);
  const southLandingD = Math.min(10.8, spanZ * 0.29);
  const northTotalD = northLandingD + runLen;
  const southTotalD = southLandingD + runLen;

  buckets.hustParkingFloor.push(extrudeShape(outerShape, BASE_Y, 0.08));
  nav.walkablePolys.push({
    ring: rectRing(cx, czMid, spanX * 0.5, spanZ * 0.5),
    surfaceY: BASE_Y + 0.08,
    ceilingY: BASE_Y + floorH - 0.14,
    floorNum: 0,
    buildingName: 'D3-5',
  });

  // 2a. Enclosed Floor-1 East-side connecting rooms at BOTH North (D3) & South (D5) ends
  //     (guarded on outerXY.length > 4 so synthetic 4-vertex unit tests remain completely hollow)
  const hasEastGroundRoom = spanZ > 24 && spanX > 10 && outerXY.length > 4;
  const roomX0 = cx - 0.15;
  const roomX1 = maxX - 0.18;
  const southRoomZ0 = Math.max(czMid + 1.2, maxZ - southTotalD - 2.6);
  const southRoomZ1 = Math.min(maxZ - 0.20, -(540.50 - origin[1])); // flush with D3-5's main East wall (map Y >= 540.5)
  const northRoomZ0 = minZ + 0.18;
  const northRoomZ1 = Math.min(czMid - 3.0, minZ + northTotalD + 0.6);

  const addFloor1EastConnectingRoom = (z0: number, z1: number, hallFaceIsNorth: boolean) => {
    const rw = roomX1 - roomX0;
    const rd = Math.max(2.0, z1 - z0);
    const rcx = (roomX0 + roomX1) * 0.5;
    const rcz = (z0 + z1) * 0.5;
    buckets.hustWhiteMass.push(makeBox(rcx, BASE_Y + floorH * 0.5, rcz, rw, floorH, rd));
    const roomRing = rectRing(rcx, rcz, rw * 0.5, rd * 0.5);
    pushRingWalls(roomRing, BASE_Y, BASE_Y + floorH, nav, 'wall');

    const winH = Math.max(1.4, floorH - 1.55);
    const winY = BASE_Y + 1.05 + winH * 0.5;
    const westWinCount = Math.max(2, Math.round((rd - 2.0) / 3.4));
    const westBay = (rd - 1.2) / westWinCount;
    for (let i = 0; i < westWinCount; i++) {
      const wz = z0 + 0.6 + (i + 0.5) * westBay;
      const ww = Math.max(1.1, westBay - 0.55);
      buckets.hustWindowGlass.push(makeBox(roomX0 - 0.03, winY, wz, 0.07, winH, ww));
      buckets.hustWhiteMass.push(
        makeBox(roomX0 - 0.04, winY + winH * 0.5, wz, 0.09, 0.08, ww + 0.12),
        makeBox(roomX0 - 0.04, winY - winH * 0.5, wz, 0.09, 0.08, ww + 0.12),
        makeBox(roomX0 - 0.04, winY, wz, 0.09, winH, 0.07),
      );
    }
    // Translucent glass doorway + window facing the central open Floor-1 hall
    const hallZ = hallFaceIsNorth ? z0 - 0.03 : z1 + 0.03;
    const hallFrameZ = hallFaceIsNorth ? z0 - 0.04 : z1 + 0.04;
    const nwSpan = Math.max(1.8, rw - 1.8);
    buckets.hustWindowGlass.push(makeBox(rcx, BASE_Y + 1.25, hallZ, nwSpan, 2.25, 0.07));
    buckets.hustWhiteMass.push(
      makeBox(rcx, BASE_Y + 2.40, hallFrameZ, nwSpan + 0.16, 0.10, 0.09),
      makeBox(rcx, BASE_Y + 1.25, hallFrameZ, 0.08, 2.25, 0.09),
    );
  };

  if (hasEastGroundRoom) {
    // South-East Floor-1 room (D5 side) + flush stepped SE wing
    addFloor1EastConnectingRoom(southRoomZ0, southRoomZ1, true);
    const seRoomMapX0 = Math.max(419.30, Math.min(roomX0 + origin[0], 420.9));
    const seRoomXY: XY[] = [
      [seRoomMapX0, 530.05],
      [422.15, 530.05],
      [422.15, 532.95],
      [424.20, 532.95],
      [424.20, 536.92],
      [426.42, 536.92],
      [426.42, 540.50],
      [seRoomMapX0, 540.50],
    ];
    const seRoomShape = polygonShape([seRoomXY], origin);
    const seRoomWorld = xyRingToWorldRing(seRoomXY, origin);
    if (seRoomShape && seRoomWorld.length >= 3) {
      buckets.hustWhiteMass.push(extrudeShape(seRoomShape, BASE_Y, floorH));
      pushRingWalls(seRoomWorld, BASE_Y, BASE_Y + floorH, nav, 'wall');
    }
    // North-East Floor-1 room (D3 side) flanking the extended North stepped landing
    addFloor1EastConnectingRoom(northRoomZ0, northRoomZ1, false);
  }

  // 2b. North (D3) & South (D5) extended open stepped landings
  for (const endDir of [-1, 1] as const) {
    const isNorth = endDir === -1;
    const endZ = isNorth ? minZ + 0.05 : maxZ - 0.05;
    const inward = -endDir;
    const curLandingD = isNorth ? northLandingD : southLandingD;
    const curTotalD = isNorth ? northTotalD : southTotalD;
    const landingCenterZ = endZ + inward * (curLandingD * 0.5);

    // Align BOTH North and South landings flush against the Floor-1 East rooms (or wide when synthetic)
    const landX0 = minX + 0.12;
    const landX1 = hasEastGroundRoom
      ? Math.min(roomX0 - 0.08, minX + spanX * 0.54)
      : isNorth
        ? Math.min(maxX - 1.2, minX + spanX * 0.72)
        : Math.min(roomX0 - 0.08, minX + spanX * 0.54);
    const curStairW = Math.max(3.6, landX1 - landX0);
    const stairCx = (landX0 + landX1) * 0.5;

    // On real D3-5 South end, avoid overlapping D5 NE stairwell (X <= 416.9, Y <= 536.74) with the D3-5 landing skirt:
    // use D5 corridor edge Y=536.74 as the wide landing start, plus an East sub-deck [416.92..landX1, 529.94..536.74]
    const d5NeckZ = -(536.74 - origin[1]);
    const useSplitSouthNeck = !isNorth && hasEastGroundRoom && d5NeckZ < maxZ - 0.5;
    const mainEndZ = useSplitSouthNeck ? d5NeckZ : endZ;
    const mainLandD = useSplitSouthNeck ? Math.max(1.2, curLandingD - (endZ - d5NeckZ)) : curLandingD;
    const mainLandCz = mainEndZ + inward * (mainLandD * 0.5);

    buckets.hustSubtleCap.push(
      makeBox(stairCx, BASE_Y + landingH * 0.5, mainLandCz, curStairW, landingH, mainLandD),
    );
    nav.walkablePolys.push({
      ring: rectRing(stairCx, mainLandCz, curStairW * 0.5 + 0.12, mainLandD * 0.5 + 0.18),
      surfaceY: BASE_Y + landingH,
      ceilingY: BASE_Y + floorH - 0.14,
      floorNum: 1,
      buildingName: 'D3-5',
    });
    if (useSplitSouthNeck) {
      const neckX0 = Math.min(landX1 - 0.8, 419.20 - origin[0]);
      const neckW = Math.max(1.0, landX1 - neckX0);
      const neckCx = (neckX0 + landX1) * 0.5;
      const neckD = endZ - d5NeckZ;
      const neckCz = (d5NeckZ + endZ) * 0.5;
      buckets.hustSubtleCap.push(
        makeBox(neckCx, BASE_Y + landingH * 0.5, neckCz, neckW, landingH, neckD),
      );
      nav.walkablePolys.push({
        ring: rectRing(neckCx, neckCz, neckW * 0.5 + 0.12, neckD * 0.5 + 0.18),
        surfaceY: BASE_Y + landingH,
        ceilingY: BASE_Y + floorH - 0.14,
        floorNum: 1,
        buildingName: 'D3-5',
      });
    }
    // Vertical skirt colliders on the non-stepped East/West sides of the raised landing
    for (const side of [-1, 1]) {
      if (hasEastGroundRoom && side === 1) continue;
      const sx = stairCx + side * (curStairW * 0.5);
      nav.wallSegments.push({
        x1: sx,
        z1: mainEndZ,
        x2: sx,
        z2: endZ + inward * curLandingD,
        yMin: BASE_Y,
        yMax: BASE_Y + landingH,
        kind: 'wall',
      });
    }
    nav.stairRamps.push({
      cx: stairCx,
      cz: endZ + inward * (curLandingD + runLen * 0.5),
      fx: 0,
      fz: endDir, // climbs outward toward D3 (-1) or D5 (+1)
      halfL: runLen * 0.5 + 0.30,
      halfW: curStairW * 0.5,
      yLow: BASE_Y + 0.08,
      yHigh: BASE_Y + landingH,
      floorNum: 1,
      label: isNorth ? 'cầu thang lên D3' : 'cầu thang lên D5',
    });
    for (let s = 0; s < stepCount; s++) {
      const sh = landingH - s * stepRise;
      const sz = endZ + inward * (curLandingD + (s + 0.5) * stepTread);
      buckets.hustSubtleCap.push(
        makeBox(stairCx, BASE_Y + sh * 0.5, sz, curStairW, sh, stepTread + 0.04),
      );
    }
    // Continuous horizontal landing rail + sloped step rail on exposed West side (skip East rail where room wall sits)
    const zStepEdge = endZ + inward * curLandingD;
    const zBottom = endZ + inward * curTotalD;
    const railStartZ = mainEndZ;
    const railSpanD = Math.abs(zStepEdge - railStartZ);
    const landRailMidZ = (railStartZ + zStepEdge) * 0.5;
    for (const side of [-1, 1]) {
      if (hasEastGroundRoom && side === 1) continue;
      const rx = stairCx + side * (curStairW * 0.5 + 0.06);
      buckets.hustRedRailing.push(
        makeBox(rx, BASE_Y + landingH + 0.92, landRailMidZ, 0.07, 0.07, railSpanD),
        makeBox(rx, BASE_Y + landingH + 0.50, landRailMidZ, 0.05, 0.05, railSpanD),
        makeSlopedBeam(rx, BASE_Y + landingH + 0.92, zStepEdge, rx, BASE_Y + 0.92, zBottom, 0.07, 0.07),
        makeSlopedBeam(rx, BASE_Y + landingH + 0.50, zStepEdge, rx, BASE_Y + 0.50, zBottom, 0.05, 0.05),
        makeBox(rx, BASE_Y + landingH + 0.46, railStartZ, 0.055, 0.94, 0.055),
        makeBox(rx, BASE_Y + landingH + 0.46, zStepEdge, 0.055, 0.94, 0.055),
        makeBox(rx, BASE_Y + 0.46, zBottom, 0.055, 0.94, 0.055),
      );
    }
  }

  // 3. Central open pilotis column & ceiling beam grid:
  //    Keep >= 3.4m clear approach in front of BOTH D3 & D5 steps (removes column blocking D5 steps!)
  const openZ0 = minZ + northTotalD + 3.4;
  const openZ1 = maxZ - southTotalD - 3.4;
  const openLenZ = openZ1 - openZ0;
  if (openLenZ > 3.0 && spanX > 6.0) {
    const colXs = [minX + 0.45, cx, maxX - 1.1];
    const rowCount = 2;
    for (let r = 0; r < rowCount; r++) {
      const cz = openZ0 + (openLenZ * r) / (rowCount - 1);
      for (const colX of colXs) {
        // Skip interior East columns buried inside the North-East or South-East Floor-1 rooms
        if (hasEastGroundRoom && colX > roomX0 + 0.4 && (cz > southRoomZ0 + 0.4 || cz < northRoomZ1 - 0.4)) continue;
        const isEdgeCol = colX < minX + 0.7;
        buckets.hustWhiteMass.push(
          makeCylinder(colX, BASE_Y + floorH * 0.5, cz, isEdgeCol ? 0.34 : 0.42, isEdgeCol ? 0.36 : 0.44, floorH, 12),
        );
        nav.cylinders.push({ x: colX, z: cz, radius: isEdgeCol ? 0.36 : 0.44, yMin: BASE_Y, yMax: BASE_Y + floorH });
      }
      buckets.hustWhiteMass.push(
        makeBox(cx, BASE_Y + floorH - 0.24, cz, spanX - 0.4, 0.48, 0.46),
      );
    }
    for (const colX of colXs) {
      if (hasEastGroundRoom && colX > roomX0 + 0.4) {
        const beamZ0 = northRoomZ1;
        const beamLen = Math.max(1.0, southRoomZ0 - beamZ0);
        buckets.hustWhiteMass.push(
          makeBox(colX, BASE_Y + floorH - 0.24, (beamZ0 + southRoomZ0) * 0.5, 0.46, 0.48, beamLen),
        );
      } else {
        buckets.hustWhiteMass.push(
          makeBox(colX, BASE_Y + floorH - 0.24, czMid, 0.46, 0.48, spanZ - 1.2),
        );
      }
    }
  }

  return solidBlocks;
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
 * Creates a circular analog clock mesh facing North (-Z in Three.js world space)
 * matching Tạ Quang Bửu Library's iconic central facade clock.
 */
function createTqbClockMesh(cx: number, cy: number, cz: number, radius: number): THREE.Mesh {
  const geom = new THREE.CircleGeometry(radius, 36);
  let mat: THREE.MeshStandardMaterial;
  if (typeof document === 'undefined') {
    mat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  } else {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const mid = size * 0.5;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(mid, mid, mid - 6, 0, Math.PI * 2);
      ctx.fill();

      // Royal-blue outer bezel ring & minute track
      ctx.strokeStyle = '#244c8f';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(mid, mid, mid - 18, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#334155';
      for (let i = 0; i < 60; i++) {
        const ang = (i * Math.PI) / 30 - Math.PI * 0.5;
        const rIn = i % 5 === 0 ? mid - 58 : mid - 42;
        const rOut = mid - 30;
        ctx.lineWidth = i % 5 === 0 ? 7 : 3;
        ctx.beginPath();
        ctx.moveTo(mid + Math.cos(ang) * rIn, mid + Math.sin(ang) * rIn);
        ctx.lineTo(mid + Math.cos(ang) * rOut, mid + Math.sin(ang) * rOut);
        ctx.stroke();
      }

      // Bold 12, 3, 6, 9 numerals
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 58px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('12', mid, mid - 148);
      ctx.fillText('3', mid + 150, mid + 2);
      ctx.fillText('6', mid, mid + 152);
      ctx.fillText('9', mid - 150, mid + 2);

      // Subtle library inscription on dial
      ctx.fillStyle = '#334155';
      ctx.font = '600 18px "Segoe UI", sans-serif';
      ctx.fillText('ĐHBK HÀ NỘI', mid, mid + 66);

      // Hour & minute hands (~2:38 matching photo)
      ctx.strokeStyle = '#0f172a';
      ctx.lineCap = 'round';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(mid, mid);
      ctx.lineTo(mid + Math.cos(-0.2) * 112, mid + Math.sin(-0.2) * 112);
      ctx.stroke();

      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(mid, mid);
      ctx.lineTo(mid + Math.cos(2.35) * 165, mid + Math.sin(2.35) * 165);
      ctx.stroke();

      ctx.fillStyle = '#244c8f';
      ctx.beginPath();
      ctx.arc(mid, mid, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texture,
      roughness: 0.35,
      emissive: 0x1e293b,
      emissiveIntensity: 0.14,
    });
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(cx, cy, cz);
  mesh.rotation.y = Math.PI; // face North (-Z)
  return mesh;
}

/**
 * Creates crisp gold fascia signage ("THƯ VIỆN TẠ QUANG BỬU") facing North (-Z).
 */
function createTqbTitleSignMesh(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(w, h);
  let mat: THREE.MeshStandardMaterial;
  if (typeof document === 'undefined') {
    mat = new THREE.MeshStandardMaterial({ color: 0xc29b57, transparent: true, opacity: 0.95 });
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 144;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#b98f45';
      ctx.shadowColor = 'rgba(15, 23, 42, 0.35)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 32px "Segoe UI", sans-serif';
      ctx.fillText('THƯ VIỆN', 20, 42);
      ctx.font = '800 54px "Segoe UI", sans-serif';
      ctx.fillText('TẠ QUANG BỬU', 20, 102);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texture,
      transparent: true,
      alphaTest: 0.15,
      roughness: 0.36,
      metalness: 0.38,
    });
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(cx, cy, cz);
  mesh.rotation.y = Math.PI; // face North (-Z)
  return mesh;
}

/**
 * Adds the iconic bold red 3D "HUST" plaza monument sign on a dark granite plinth
 * in front-left (East side toward D3) of Tạ Quang Bửu Library.
 */
function addHustMonumentSign(cx: number, cz: number, buckets: GeometryBuckets) {
  // Viewer stands at North (-Z) looking South (+Z): left-to-right is ex = -1 (East -> West)
  const ex = -1;
  const ez = 0;
  const plinthH = 0.48;
  const plinthW = 6.8;
  const plinthD = 0.68;
  buckets.hustDarkPlinth.push(makeBox(cx, BASE_Y + plinthH * 0.5, cz, plinthW, plinthH, plinthD, ex, ez));

  const letterY = BASE_Y + plinthH;
  const lh = 1.48;
  const lw = 1.12;
  const st = 0.27;
  const ld = 0.28;
  const midY = letterY + lh * 0.5;

  const at = (offset: number) => cx + ex * offset;

  // 'H' (leftmost from North view)
  const hx = at(-2.22);
  buckets.hustRedRailing.push(makeBox(hx - ex * (lw * 0.5 - st * 0.5), midY, cz, st, lh, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(hx + ex * (lw * 0.5 - st * 0.5), midY, cz, st, lh, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(hx, midY, cz, lw, st, ld, ex, ez));

  // 'U'
  const ux = at(-0.74);
  buckets.hustRedRailing.push(makeBox(ux - ex * (lw * 0.5 - st * 0.5), midY + st * 0.15, cz, st, lh - st * 0.3, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(ux + ex * (lw * 0.5 - st * 0.5), midY + st * 0.15, cz, st, lh - st * 0.3, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(ux, letterY + st * 0.5, cz, lw, st, ld, ex, ez));

  // 'S'
  const sx = at(0.74);
  buckets.hustRedRailing.push(makeBox(sx, letterY + lh - st * 0.5, cz, lw, st, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(sx, midY, cz, lw, st, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(sx, letterY + st * 0.5, cz, lw, st, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(sx - ex * (lw * 0.5 - st * 0.5), midY + lh * 0.24, cz, st, lh * 0.5, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(sx + ex * (lw * 0.5 - st * 0.5), midY - lh * 0.24, cz, st, lh * 0.5, ld, ex, ez));

  // 'T'
  const txPos = at(2.22);
  buckets.hustRedRailing.push(makeBox(txPos, letterY + lh - st * 0.5, cz, lw + 0.12, st, ld, ex, ez));
  buckets.hustRedRailing.push(makeBox(txPos, midY - st * 0.25, cz, st, lh - st * 0.5, ld, ex, ez));
}

function addRibbonWindowStrip(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  mullions: number,
  ex: number,
  ez: number,
  nx: number,
  nz: number,
  buckets: GeometryBuckets,
) {
  const frameD = 0.11;
  const frameT = 0.09;
  const fx = cx + nx * 0.045;
  const fz = cz + nz * 0.045;
  buckets.hustWindowGlass.push(
    makeBox(cx + nx * 0.02, cy, cz + nz * 0.02, Math.max(0.4, w - 0.1), Math.max(0.4, h - 0.1), 0.06, ex, ez),
  );
  buckets.hustFloorSlice.push(makeBox(fx, cy + h * 0.5 - frameT * 0.5, fz, w, frameT, frameD, ex, ez));
  buckets.hustFloorSlice.push(makeBox(fx, cy - h * 0.5 + frameT * 0.5, fz, w, frameT, frameD, ex, ez));
  buckets.hustFloorSlice.push(makeBox(fx, cy - h * 0.16, fz, w, 0.06, frameD, ex, ez));
  for (let m = 0; m <= mullions; m++) {
    const off = -w * 0.5 + (w * m) / Math.max(1, mullions);
    buckets.hustFloorSlice.push(makeBox(fx + ex * off, cy, fz + ez * off, 0.08, h, frameD, ex, ez));
  }
}

/**
 * Builds the procedural 3D architectural model for Tạ Quang Bửu Library matching real photos:
 * - Main clock portico & 10-story colonnade loggia facing NORTH (-Z) toward Đường đôi Bách khoa.
 * - 8-story (~28.8m) East & West flanking wings with flat overhanging roof eaves.
 * - Red 3D "HUST" monument plaza sign, dark granite plinth, full-height stair curtain glazing,
 *   and rear South portico facing the motorcycle parking plaza.
 */
function buildSymbolicLibrary(
  building: Footprint,
  origin: XY,
  buckets: GeometryBuckets,
  visualGroup: THREE.Group,
  nav: BuildingNavData,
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

  // Proportions aligned to TQB footprint: 10-story central tower projecting North (-Z),
  // flanked by two 8-story wings stepped back ~11m from the North facade.
  const towerW = spanX * 0.62; // ~51.6m
  const towerD = spanZ * 0.96; // ~49.9m
  const towerH = building.height || 36; // 10 floors (3.6m/floor)
  const towerNorthZ = cz - towerD * 0.5;
  const towerSouthZ = cz + towerD * 0.5;

  const wingW = (spanX - towerW) * 0.5; // ~15.8m each wing
  const wingD = spanZ * 0.74; // ~38.5m, flush with South rear
  const wingH = Math.max(16, towerH * 0.8); // 8 floors (~28.8m)
  const wingCz = towerSouthZ - wingD * 0.5;
  const wingNorthZ = towerSouthZ - wingD;

  const solidBlocks: THREE.BufferGeometry[] = [];

  // 1. Central 10-story tower block
  const towerBlock = makeBox(cx, BASE_Y + towerH * 0.5, cz, towerW, towerH, towerD);
  buckets.hustWhiteMass.push(towerBlock.clone());
  solidBlocks.push(towerBlock);

  // Subtle top parapet & signature royal-blue crown cornice facing North
  buckets.hustWhiteMass.push(
    makeBox(cx, BASE_Y + towerH + 0.35, towerNorthZ + 0.2, towerW, 0.7, 0.4),
  );
  buckets.hustLibraryBlue.push(
    makeBox(cx, BASE_Y + towerH - 0.55, towerNorthZ - 0.14, towerW - 1.2, 0.52, 0.34),
  );
  // Dark granite base plinth wrapping central tower North exposed corners & sides
  buckets.hustDarkPlinth.push(
    makeBox(cx, BASE_Y + 0.62, cz, towerW + 0.24, 1.24, towerD + 0.24),
  );

  // 2. Protruding North Clock Portico (Floors 1-3, facing Đường đôi / -Z)
  const porticoW = towerW * 0.66;
  const porticoProj = Math.min(4.8, spanZ * 0.092);
  const porticoFrontZ = towerNorthZ - porticoProj;
  const porticoTopY = BASE_Y + 12.6;
  const porticoFloor2Bot = BASE_Y + 5.2;
  const porticoUpperH = porticoTopY - porticoFloor2Bot;

  // Solid projecting upper volume of clock portico (Floors 2-3)
  const porticoUpper = makeBox(
    cx,
    porticoFloor2Bot + porticoUpperH * 0.5,
    towerNorthZ - porticoProj * 0.5,
    porticoW,
    porticoUpperH,
    porticoProj,
  );
  buckets.hustWhiteMass.push(porticoUpper.clone());
  solidBlocks.push(porticoUpper);

  // Royal-blue stepped cornice & decorative center louver crest on top of portico
  const leftCrestW = porticoW * 0.42;
  buckets.hustLibraryBlue.push(
    makeBox(cx - porticoW * 0.5 + leftCrestW * 0.5, porticoTopY + 0.2, porticoFrontZ + 0.3, leftCrestW, 0.42, 0.72),
  );
  buckets.hustLibraryBlue.push(
    makeBox(cx + porticoW * 0.5 - leftCrestW * 0.5, porticoTopY + 0.2, porticoFrontZ + 0.3, leftCrestW, 0.42, 0.72),
  );
  for (let b = 0; b < 5; b++) {
    buckets.hustLibraryBlue.push(
      makeBox(cx, porticoTopY - 0.48 - b * 0.24, porticoFrontZ - 0.1, 4.2, 0.1, 0.22),
    );
  }
  buckets.hustDarkFrame.push(makeBox(cx, porticoTopY + 0.48, porticoFrontZ + 0.1, 0.22, 0.95, 0.22));
  buckets.hustDarkFrame.push(makeBox(cx, porticoTopY + 0.88, porticoFrontZ + 0.1, 1.4, 0.18, 0.22));

  // Two horizontal sun-shading louver arrays flanking the central clock (10 blades each)
  const louverW = porticoW * 0.39;
  const louverY0 = BASE_Y + 6.15;
  const louverY1 = BASE_Y + 10.45;
  const louverH = louverY1 - louverY0;
  for (const side of [-1, 1]) {
    const lx = cx + side * (porticoW * 0.5 - louverW * 0.5 - 0.9);
    buckets.hustWindowGlass.push(
      makeBox(lx, (louverY0 + louverY1) * 0.5, porticoFrontZ - 0.04, louverW, louverH, 0.08),
    );
    for (let m = 0; m <= 4; m++) {
      const mx = lx - louverW * 0.5 + (louverW * m) / 4;
      buckets.hustDarkFrame.push(
        makeBox(mx, (louverY0 + louverY1) * 0.5, porticoFrontZ - 0.1, 0.08, louverH, 0.16),
      );
    }
    const slats = 10;
    for (let s = 0; s < slats; s++) {
      const sy = louverY0 + 0.2 + ((louverH - 0.4) * s) / (slats - 1);
      buckets.hustFloorSlice.push(
        makeBox(lx, sy, porticoFrontZ - 0.28, louverW + 0.3, 0.09, 0.56),
      );
    }
  }

  // Iconic circular TQB Clock at center of portico
  const clockY = BASE_Y + 8.3;
  const clockR = Math.min(2.05, louverH * 0.48);
  const rawBezel = new THREE.CylinderGeometry(clockR + 0.16, clockR + 0.16, 0.28, 32);
  rawBezel.rotateX(Math.PI / 2);
  const bezelGeom = normalizeGeometry(rawBezel);
  bezelGeom.translate(cx, clockY, porticoFrontZ - 0.18);
  buckets.hustLibraryBlue.push(bezelGeom);
  visualGroup.add(createTqbClockMesh(cx, clockY, porticoFrontZ - 0.34, clockR));

  // Crisp gold sign "THƯ VIỆN TẠ QUANG BỬU" above the right-hand (West, -X) louver wing
  visualGroup.add(
    createTqbTitleSignMesh(
      cx - porticoW * 0.25,
      BASE_Y + 11.45,
      porticoFrontZ - 0.12,
      porticoW * 0.35,
      1.35,
    ),
  );

  // Floor 1 recessed entrance lobby beneath clock box: dark granite steps, glazed wall, 4 cylindrical silver columns
  for (let st = 0; st < 3; st++) {
    const sh = 0.3;
    const sd = porticoProj + 2.4 - st * 0.65;
    buckets.hustDarkPlinth.push(
      makeBox(cx, BASE_Y + sh * 0.5 + st * sh, towerNorthZ - sd * 0.5, porticoW + 4.4 - st * 0.8, sh, sd),
    );
  }
  const lobbyWallZ = towerNorthZ - 0.35;
  buckets.hustWindowGlass.push(
    makeBox(cx, BASE_Y + 2.75, lobbyWallZ, porticoW - 4.2, 4.1, 0.1),
  );
  buckets.hustDarkFrame.push(makeBox(cx, BASE_Y + 4.82, lobbyWallZ - 0.04, porticoW - 4.0, 0.18, 0.16));
  for (let m = -3; m <= 3; m++) {
    buckets.hustDarkFrame.push(
      makeBox(cx + m * ((porticoW - 4.2) / 6), BASE_Y + 2.75, lobbyWallZ - 0.04, 0.11, 4.1, 0.16),
    );
  }
  for (const colOffset of [-0.43, -0.19, 0.19, 0.43]) {
    buckets.hustFloorSlice.push(
      makeCylinder(cx + porticoW * colOffset, BASE_Y + 2.6, porticoFrontZ + 0.72, 0.56, 0.56, 5.2, 16),
    );
  }

  // Register wall colliders for projecting front portico
  pushRingWalls(
    rectRing(cx, towerNorthZ - porticoProj * 0.5, porticoW * 0.5, porticoProj * 0.5),
    porticoFloor2Bot,
    porticoTopY,
    nav,
    'wall',
  );

  // Red 3D "HUST" monument sign on front-left (+X) plaza toward D3
  addHustMonumentSign(cx + porticoW * 0.68, porticoFrontZ - 2.4, buckets);

  // 3. North Crown Colonnade (Floors 9-10 recessed 7-column loggia)
  const loggiaW = towerW * 0.68;
  const loggiaBot = BASE_Y + towerH - 6.8;
  const loggiaTop = BASE_Y + towerH - 1.55;
  const loggiaH = loggiaTop - loggiaBot;
  const loggiaY = (loggiaBot + loggiaTop) * 0.5;
  buckets.hustWindowGlass.push(makeBox(cx, loggiaY, towerNorthZ + 0.25, loggiaW, loggiaH, 0.12));
  buckets.hustDarkFrame.push(makeBox(cx, loggiaTop - 0.08, towerNorthZ + 0.18, loggiaW, 0.18, 0.3));
  buckets.hustDarkFrame.push(makeBox(cx, loggiaBot + 0.08, towerNorthZ + 0.18, loggiaW, 0.18, 0.3));
  for (let i = 0; i < 7; i++) {
    const colX = cx - loggiaW * 0.42 + (loggiaW * 0.84 * i) / 6;
    buckets.hustWhiteMass.push(makeCylinder(colX, loggiaY, towerNorthZ + 0.02, 0.33, 0.33, loggiaH, 14));
  }

  // 4. North Middle Body Ribbon Windows (Floors 4-8 = 5 floors + thin partial floor above portico)
  const floorH = towerH / 10;
  const bodyW = towerW * 0.72;
  const segW = bodyW * 0.145;
  for (let fl = 3; fl <= 7; fl++) {
    const wy = BASE_Y + fl * floorH + floorH * 0.54;
    for (let s = 0; s < 6; s++) {
      const sx = cx - bodyW * 0.44 + (bodyW * 0.88 * s) / 5;
      addRibbonWindowStrip(sx, wy, towerNorthZ, segW, 1.85, 2, 1, 0, 0, -1, buckets);
    }
  }
  const peekY = BASE_Y + 3 * floorH + 0.5;
  for (let s = 0; s < 6; s++) {
    const sx = cx - bodyW * 0.44 + (bodyW * 0.88 * s) / 5;
    addRibbonWindowStrip(sx, peekY, towerNorthZ, segW, 1.15, 2, 1, 0, 0, -1, buckets);
  }

  // 5. Tower Side Exposed Curtain Walls & North-Corner Vertical Window Columns (Photo 5)
  for (const side of [-1, 1]) {
    const sideX = cx + side * (towerW * 0.5);
    const stairZ = wingNorthZ - 2.3;
    const stairH = towerH - 2.4;
    addRibbonWindowStrip(sideX, BASE_Y + 1.2 + stairH * 0.5, stairZ, 3.2, stairH, 2, 0, side, side, 0, buckets);
    for (let fl = 1; fl < 10; fl++) {
      buckets.hustDarkFrame.push(
        makeBox(sideX + side * 0.05, BASE_Y + fl * floorH, stairZ, 3.35, 0.22, 0.14, 0, 1),
      );
    }
    const cornerZ = towerNorthZ + 3.1;
    for (let fl = 1; fl < 9; fl++) {
      addRibbonWindowStrip(
        sideX,
        BASE_Y + fl * floorH + floorH * 0.54,
        cornerZ,
        2.1,
        1.85,
        2,
        0,
        side,
        side,
        0,
        buckets,
      );
    }
  }

  // 6. Central Tower South Rear Facade (8 upper floor ribbons, Floors 3-10)
  for (let fl = 2; fl <= 9; fl++) {
    const wy = BASE_Y + fl * floorH + floorH * 0.54;
    for (let b = -1; b <= 1; b += 2) {
      addRibbonWindowStrip(cx + b * (towerW * 0.23), wy, towerSouthZ, towerW * 0.39, 1.9, 5, -1, 0, 0, 1, buckets);
    }
  }
  // Rear ground-floor portico facing motorcycle parking (Photo 6): 4 slender white columns + glazed doors
  buckets.hustDarkPlinth.push(
    makeBox(cx, BASE_Y + 0.55, towerSouthZ + 1.0, porticoW * 0.9, 1.1, 2.2),
  );
  buckets.hustWhiteMass.push(
    makeBox(cx, BASE_Y + 5.15, towerSouthZ + 0.9, porticoW * 0.9, 0.55, 2.0),
  );
  buckets.hustWindowGlass.push(
    makeBox(cx, BASE_Y + 2.85, towerSouthZ + 0.06, porticoW * 0.72, 3.8, 0.1),
  );
  for (const colOffset of [-0.36, -0.12, 0.12, 0.36]) {
    buckets.hustWhiteMass.push(
      makeCylinder(cx + porticoW * colOffset, BASE_Y + 2.95, towerSouthZ + 1.35, 0.33, 0.33, 4.3, 14),
    );
  }

  // 7. East & West 8-Story Wings (~28.8m) with flat overhanging eaves & column corners (Photos 1, 5, 6)
  for (const side of [-1, 1]) {
    const wingX = cx + side * (towerW * 0.5 + wingW * 0.5);
    const wingBlock = makeBox(wingX, BASE_Y + wingH * 0.5, wingCz, wingW, wingH, wingD);
    buckets.hustWhiteMass.push(wingBlock.clone());
    solidBlocks.push(wingBlock);

    // Overhanging flat roof eave (mái văng) on top of 8-story wing
    buckets.hustWhiteMass.push(
      makeBox(wingX + side * 0.9, BASE_Y + wingH - 0.25, wingCz, wingW + 1.8, 0.52, wingD + 3.4),
    );
    // Dark granite perimeter base plinth around wings
    buckets.hustDarkPlinth.push(
      makeBox(wingX + side * 0.1, BASE_Y + 0.62, wingCz, wingW + 0.2, 1.24, wingD + 0.24),
    );

    const wingFloorH = wingH / 8;
    for (let fl = 2; fl <= 7; fl++) {
      const bandY = BASE_Y + fl * wingFloorH + wingFloorH * 0.52;
      addRibbonWindowStrip(wingX, bandY, wingNorthZ, wingW - 2.2, 1.75, 3, 1, 0, 0, -1, buckets);
      addRibbonWindowStrip(wingX, bandY, towerSouthZ, wingW - 2.2, 1.75, 3, -1, 0, 0, 1, buckets);
    }

    const outerX = cx + side * (towerW * 0.5 + wingW);
    const baySpan = (wingD - 5.2) * 0.45;
    for (let fl = 2; fl <= 7; fl++) {
      const bandY = BASE_Y + fl * wingFloorH + wingFloorH * 0.52;
      addRibbonWindowStrip(outerX, bandY, wingCz - baySpan * 0.6, baySpan, 1.75, 3, 0, side, side, 0, buckets);
      addRibbonWindowStrip(outerX, bandY, wingCz + baySpan * 0.6, baySpan, 1.75, 3, 0, side, side, 0, buckets);
    }
    buckets.hustFloorSlice.push(
      makeCylinder(outerX + side * 0.22, BASE_Y + 3.55, wingCz - wingD * 0.12, 0.72, 0.72, 7.1, 16),
    );
    for (const flY of [BASE_Y + 2.3, BASE_Y + 4.9]) {
      for (let w = 0; w < 6; w++) {
        const wz = wingCz - wingD * 0.36 + (wingD * 0.2 * w) / 5;
        buckets.hustDarkFrame.push(makeBox(outerX + side * 0.04, flY, wz, 0.62, 1.28, 0.14, 0, 1));
        buckets.hustWindowGlass.push(makeBox(outerX + side * 0.02, flY, wz, 0.5, 1.15, 0.06, 0, 1));
      }
    }
  }

  // 8. Rooftop mechanical penthouse (tum mái) + East-North telecom masts
  const tumW = towerW * 0.36;
  const tumD = towerD * 0.32;
  const tumH = 2.6;
  const tumBlock = makeBox(cx, BASE_Y + towerH + tumH * 0.5, cz, tumW, tumH, tumD);
  buckets.hustSubtleCap.push(tumBlock.clone());
  solidBlocks.push(tumBlock);

  for (const offsetX of [0.34, 0.4, 0.45]) {
    buckets.hustFloorSlice.push(
      makeCylinder(cx + towerW * offsetX, BASE_Y + towerH + 1.6, towerNorthZ + 1.6, 0.09, 0.12, 3.2, 8),
    );
  }

  return solidBlocks;
}

function pointInWorldRing(px: number, pz: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function clipWorldRingHalfPlane(
  ring: [number, number][],
  ax: number,
  az: number,
  c: number,
): [number, number][] {
  if (ring.length < 3) return [];
  const out: [number, number][] = [];
  const inside = (p: [number, number]) => ax * p[0] + az * p[1] <= c + 1e-6;
  const intersect = (p1: [number, number], p2: [number, number]): [number, number] => {
    const d1 = ax * p1[0] + az * p1[1] - c;
    const d2 = ax * p2[0] + az * p2[1] - c;
    const denom = d1 - d2;
    const t = Math.abs(denom) > 1e-9 ? d1 / denom : 0.5;
    return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
  };
  for (let i = 0; i < ring.length; i++) {
    const cur = ring[i];
    const nxt = ring[(i + 1) % ring.length];
    const curIn = inside(cur);
    const nxtIn = inside(nxt);
    if (curIn && nxtIn) {
      out.push(nxt);
    } else if (curIn && !nxtIn) {
      out.push(intersect(cur, nxt));
    } else if (!curIn && nxtIn) {
      out.push(intersect(cur, nxt), nxt);
    }
  }
  const cleaned: [number, number][] = [];
  for (const p of out) {
    if (
      !cleaned.length ||
      Math.hypot(p[0] - cleaned[cleaned.length - 1][0], p[1] - cleaned[cleaned.length - 1][1]) > 1e-3
    ) {
      cleaned.push(p);
    }
  }
  if (
    cleaned.length > 2 &&
    Math.hypot(cleaned[0][0] - cleaned[cleaned.length - 1][0], cleaned[0][1] - cleaned[cleaned.length - 1][1]) < 1e-3
  ) {
    cleaned.pop();
  }
  return cleaned.length >= 3 ? cleaned : [];
}

function worldRingToShape(ring: [number, number][]): THREE.Shape | null {
  if (ring.length < 3) return null;
  const pts = ring.map(([wx, wz]) => new THREE.Vector2(wx, -wz));
  return new THREE.Shape(pts);
}

function createC7HazardStripeMesh(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  stripHeight: number,
  facingNx: number,
  facingNz: number,
): THREE.Mesh {
  const cx = (x0 + x1) * 0.5 + facingNx * 0.025;
  const cy = (y0 + y1) * 0.5;
  const cz = (z0 + z1) * 0.5 + facingNz * 0.025;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  const slopeAngle = Math.atan2(dy, Math.hypot(dx, dz));
  const geom = new THREE.PlaneGeometry(Math.max(0.2, len), stripHeight);

  let material: THREE.MeshStandardMaterial;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#111827';
      const pitch = 32;
      for (let sx = -64; sx < canvas.width + 64; sx += pitch) {
        ctx.beginPath();
        ctx.moveTo(sx, canvas.height);
        ctx.lineTo(sx + 16, canvas.height);
        ctx.lineTo(sx + 48, 0);
        ctx.lineTo(sx + 32, 0);
        ctx.closePath();
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(1, Math.round(len / 3.2)), 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    material = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
  } else {
    material = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
  }

  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set(cx, cy, cz);
  const yaw = Math.atan2(facingNx, facingNz);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.y = yaw;
  // Tilt along the descending/ascending slope in the wall's local XY plane
  const localRightX = Math.cos(yaw);
  const localRightZ = -Math.sin(yaw);
  const dirDot = dx * localRightX + dz * localRightZ;
  mesh.rotation.z = dirDot >= 0 ? slopeAngle : -slopeAngle;
  return mesh;
}

function createC7SignMesh(
  lines: string[],
  bgHex: string,
  borderHex: string,
  width: number,
  height: number,
  cx: number,
  cy: number,
  cz: number,
  yaw: number,
): THREE.Mesh {
  const geom = new THREE.BoxGeometry(width, height, 0.05);
  let material: THREE.MeshStandardMaterial;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 14;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const stepY = canvas.height / (lines.length + 1);
      lines.forEach((line, idx) => {
        const fontSize = idx === 0 && lines.length >= 2 ? 40 : 48;
        ctx.font = `700 ${fontSize}px "Segoe UI", sans-serif`;
        ctx.fillText(line, canvas.width * 0.5, stepY * (idx + 1), canvas.width - 48);
      });
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 });
  } else {
    material = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42 });
  }
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set(cx, cy, cz);
  mesh.rotation.y = yaw;
  return mesh;
}

function createC7ClearanceSignMesh(cx: number, cy: number, cz: number): THREE.Mesh {
  const geom = new THREE.CircleGeometry(0.18, 20);
  let material: THREE.MeshStandardMaterial;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(64, 64, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.font = '700 32px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2.2m', 64, 66);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
  } else {
    material = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  }
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set(cx, cy, cz);
  return mesh;
}

function addC7YellowPlanterBed(
  cx: number,
  cz: number,
  length: number,
  depth: number,
  ex: number,
  ez: number,
  nx: number,
  nz: number,
  yBottom: number,
  yTop: number,
  buckets: GeometryBuckets,
  nav: BuildingNavData,
  options: { withPalms?: boolean; addCollider?: boolean } = {},
) {
  if (length < 0.8 || depth < 0.45 || yTop <= yBottom + 0.15) return;
  const copH = 0.08;
  const wallH = Math.max(0.12, yTop - copH - yBottom);
  const wallCy = yBottom + wallH * 0.5;
  const midX = cx + nx * (depth * 0.5);
  const midZ = cz + nz * (depth * 0.5);

  // 1. Warm golden-yellow masonry planter box
  buckets.hustWarmBrick.push(makeBox(midX, wallCy, midZ, length, wallH, depth, ex, ez));

  // Subtle horizontal stone-course shadow grooves along outer face so masonry reads cleanly
  if (wallH >= 0.45) {
    const courseRows = wallH >= 0.9 ? 2 : 1;
    for (let r = 1; r <= courseRows; r++) {
      const gy = yBottom + (wallH * r) / (courseRows + 1);
      buckets.hustBronzeGold.push(
        makeBox(
          cx + nx * (depth + 0.015),
          gy,
          cz + nz * (depth + 0.015),
          Math.max(0.2, length - 0.08),
          0.03,
          0.03,
          ex,
          ez,
        ),
      );
    }
  }

  // 2. Grey granite top coping lip overhanging outer edges
  const copY = yTop - copH * 0.5;
  const overhang = 0.06;
  buckets.hustSubtleCap.push(
    makeBox(
      cx + nx * ((depth + overhang) * 0.5),
      copY,
      cz + nz * ((depth + overhang) * 0.5),
      length + overhang * 2,
      copH,
      depth + overhang,
      ex,
      ez,
    ),
  );

  // 3. Dark soil inset rim
  buckets.hustDarkPlinth.push(
    makeBox(midX, yTop - 0.02, midZ, Math.max(0.3, length - 0.28), 0.04, Math.max(0.2, depth - 0.28), ex, ez),
  );

  // 4. Dense continuous low green shrubs ("cây thấp")
  const hedgeW = Math.max(0.3, length - 0.24);
  const hedgeD = Math.max(0.22, depth - 0.24);
  const hedgeH = 0.30;
  buckets.hustPlanterFoliage.push(makeBox(midX, yTop + hedgeH * 0.5, midZ, hedgeW, hedgeH, hedgeD, ex, ez));

  // Undulating fresh-green shrub tufts along the planter top
  const alongCount = Math.max(1, Math.floor(length / 0.95));
  const acrossRows = depth >= 2.2 ? 2 : 1;
  for (let i = 0; i < alongCount; i++) {
    const u = alongCount === 1 ? 0 : -hedgeW * 0.44 + (hedgeW * 0.88 * i) / (alongCount - 1);
    for (let j = 0; j < acrossRows; j++) {
      const vFrac = acrossRows === 1 ? 0.5 : 0.3 + j * 0.4;
      const dOff = Math.max(0.18, depth * vFrac);
      const px = cx + ex * u + nx * dOff;
      const pz = cz + ez * u + nz * dOff;
      const phase = ((i * 37 + j * 17) % 7) / 6;
      const tuftW = Math.min(hedgeW * 0.85, 0.72 + phase * 0.28);
      const tuftD = Math.min(hedgeD * 0.85, acrossRows === 1 ? hedgeD * 0.78 : 0.75 + phase * 0.2);
      const tuftH = 0.22 + phase * 0.22;
      const targetBucket = (i + j) % 2 === 0 ? buckets.hustPlanterFoliageLight : buckets.hustPlanterFoliage;
      targetBucket.push(makeBox(px, yTop + hedgeH + tuftH * 0.4, pz, tuftW, tuftH, tuftD, ex, ez));
    }
  }

  // 5. Ornamental tropical palms on outer perimeter beds (Photo 2)
  if (options.withPalms && length >= 3.2 && depth >= 0.9) {
    const palmCount = Math.max(1, Math.floor(length / 6.2));
    for (let p = 0; p < palmCount; p++) {
      const u = palmCount === 1 ? 0 : -length * 0.34 + (length * 0.68 * p) / (palmCount - 1);
      const px = cx + ex * u + nx * Math.min(depth * 0.45, 0.55);
      const pz = cz + ez * u + nz * Math.min(depth * 0.45, 0.55);
      const palmH = 1.65 + (p % 2) * 0.35;
      // Twin slender palm stems
      for (const stemOff of [-0.14, 0.14]) {
        const sx = px + ex * stemOff;
        const sz = pz + ez * stemOff;
        buckets.hustPlanterFoliage.push(
          makeSlopedBeam(sx, yTop + 0.15, sz, sx + nx * 0.18, yTop + palmH, sz + nz * 0.18, 0.08, 0.08),
        );
      }
      // 5 arching tropical palm fronds
      const frondDirs: [number, number][] = [
        [ex, ez],
        [-ex, -ez],
        [nx, nz],
        [ex * 0.65 + nx * 0.75, ez * 0.65 + nz * 0.75],
        [-ex * 0.65 + nx * 0.75, -ez * 0.65 + nz * 0.75],
      ];
      frondDirs.forEach(([fx, fz], fIdx) => {
        const tipX = px + fx * 0.92;
        const tipZ = pz + fz * 0.92;
        const crownY = yTop + palmH;
        const target = fIdx % 2 === 0 ? buckets.hustPlanterFoliageLight : buckets.hustPlanterFoliage;
        target.push(makeSlopedBeam(px, crownY - 0.08, pz, tipX, crownY + 0.42, tipZ, 0.14, 0.34));
      });
    }
  }

  // 6. Street Mode planter collision (prevent walking through raised stone walls)
  if (options.addCollider) {
    const halfL = length * 0.5;
    const xL = cx - ex * halfL;
    const zL = cz - ez * halfL;
    const xR = cx + ex * halfL;
    const zR = cz + ez * halfL;
    const fxL = xL + nx * depth;
    const fzL = zL + nz * depth;
    const fxR = xR + nx * depth;
    const fzR = zR + nz * depth;
    const colMaxY = yTop + 0.35;
    nav.wallSegments.push(
      { x1: fxL, z1: fzL, x2: fxR, z2: fzR, yMin: yBottom, yMax: colMaxY, kind: 'wall' },
      { x1: xL, z1: zL, x2: fxL, z2: fzL, yMin: yBottom, yMax: colMaxY, kind: 'wall' },
      { x1: xR, z1: zR, x2: fxR, z2: fzR, yMin: yBottom, yMax: colMaxY, kind: 'wall' },
    );
  }
}

interface C7CourtyardInfo {
  backPartIdx: number;
  backX: number;
  backHeight: number;
  backLevels: number;
  northPartIdx: number;
  southPartIdx: number;
  northZ: number;
  southZ: number;
  frontX: number;
}

function addC7RecessedCourtyard(
  cyInfo: C7CourtyardInfo,
  buckets: GeometryBuckets,
  nav: BuildingNavData,
) {
  const { backX, backHeight, backLevels, northZ, southZ, frontX } = cyInfo;
  const spanZ = southZ - northZ;
  const depthX = backX - frontX;
  if (spanZ < 10 || depthX < 14) return;
  const midZ = (northZ + southZ) * 0.5;

  // 1. Stepped wide golden-yellow stone planters with lush low shrubs along BOTH wing walls (Photo 1)
  const outerLen = Math.min(depthX - 6.5, 16.5);
  const outerDepth = Math.min(3.9, spanZ * 0.245);
  const innerStart = frontX + outerLen;
  const innerEnd = backX - 5.2;
  const innerLen = Math.max(0, innerEnd - innerStart);
  const innerDepth = Math.min(3.1, spanZ * 0.195);

  const sideSpecs: { wallZ: number; nz: number; ex: number; ez: number }[] = [
    { wallZ: northZ, nz: 1, ex: 1, ez: 0 }, // North inner wall facing South (+Z)
    { wallZ: southZ, nz: -1, ex: -1, ez: 0 }, // South inner wall facing North (-Z)
  ];
  for (const side of sideSpecs) {
    addC7YellowPlanterBed(
      frontX + outerLen * 0.5,
      side.wallZ,
      outerLen,
      outerDepth,
      side.ex,
      side.ez,
      0,
      side.nz,
      0.04,
      1.32,
      buckets,
      nav,
      { withPalms: false, addCollider: true },
    );
    if (innerLen > 2.0) {
      addC7YellowPlanterBed(
        innerStart + innerLen * 0.5,
        side.wallZ,
        innerLen,
        innerDepth,
        side.ex,
        side.ez,
        0,
        side.nz,
        0.04,
        1.22,
        buckets,
        nav,
        { withPalms: false, addCollider: true },
      );
    }
  }

  // 2. Central grey stone sloped walkway + elevated courtyard plaza (Photo 1)
  const walkW = Math.max(4.5, spanZ - outerDepth * 2 - 0.15);
  const rampLen = Math.min(12.0, depthX * 0.42);
  const rampStartX = frontX;
  const rampEndX = frontX + rampLen;
  const plazaY = 0.50;

  // Outer grey stone threshold apron
  buckets.hustDarkFrame.push(makeBox(frontX - 0.55, 0.08, midZ, 1.3, 0.12, walkW + 0.4));
  // Sloped ribbed stone ramp climbing East (+X) into courtyard
  buckets.hustCorridorShadow.push(
    makeSlopedBeam(rampStartX, 0.08, midZ, rampEndX, plazaY - 0.04, midZ, 0.14, walkW),
  );
  // Transverse ribbed paving strips along ramp
  for (let r = 1; r <= 7; r++) {
    const t = r / 8;
    const rx = rampStartX + rampLen * t;
    const ry = 0.12 + (plazaY - 0.12) * t;
    buckets.hustDarkFrame.push(makeBox(rx, ry + 0.015, midZ, 0.08, 0.03, walkW - 0.25));
  }
  // Elevated stone plaza between inner planters and up to back lobby
  const midPlazaLen = Math.max(1.0, innerEnd - rampEndX);
  const innerWalkW = Math.max(4.5, spanZ - innerDepth * 2 - 0.15);
  buckets.hustSubtleCap.push(
    makeBox(rampEndX + midPlazaLen * 0.5, plazaY * 0.5, midZ, midPlazaLen, plazaY, innerWalkW),
  );
  const lobbyApronLen = backX - innerEnd;
  buckets.hustSubtleCap.push(
    makeBox(innerEnd + lobbyApronLen * 0.5, plazaY * 0.5, midZ, lobbyApronLen, plazaY, spanZ - 0.1),
  );

  // Register walkable courtyard ramp & plaza in Street Mode nav
  nav.stairRamps.push({
    cx: (rampStartX + rampEndX) * 0.5,
    cz: midZ,
    fx: 1,
    fz: 0,
    halfL: rampLen * 0.5 + 0.3,
    halfW: walkW * 0.5 - 0.1,
    yLow: 0.10,
    yHigh: plazaY,
    floorNum: 1,
    buildingName: 'C7',
    label: 'Sân trong C7',
  });
  nav.walkablePolys.push({
    ring: rectRing((rampEndX + backX) * 0.5, midZ, (backX - rampEndX) * 0.5 + 0.25, spanZ * 0.5),
    surfaceY: plazaY,
    ceilingY: Infinity,
    floorNum: 1,
    buildingName: 'C7',
  });

  // 3. Back Wall Facade (x = backX, facing West -X: ex = 0, ez = -1, nx = -1, nz = 0)
  const bEx = 0;
  const bEz = -1;
  const bNx = -1;
  const bNz = 0;
  const floorCount = Math.min(backLevels, Math.max(2, Math.floor(backHeight / 3.55)));
  const floorH = (backHeight - 7.2) / Math.max(1, floorCount - 2);

  // Horizontal white cornice belt
  buckets.hustWhiteMass.push(makeBox(backX + bNx * 0.11, BASE_Y + 7.12, midZ, spanZ, 0.24, 0.22, bEx, bEz));

  // Centered double-height glass lobby + dark canopy + glazed mezzanine
  const lobW = Math.min(9.2, spanZ * 0.56);
  const lobBot = plazaY;
  const lob1Top = BASE_Y + 3.88;
  const lob1H = lob1Top - lobBot;
  const lob1Y = (lobBot + lob1Top) * 0.5;
  buckets.hustWindowGlass.push(makeBox(backX + bNx * 0.03, lob1Y, midZ, lobW - 0.18, lob1H - 0.12, 0.06, bEx, bEz));
  buckets.hustDarkFrame.push(makeBox(backX + bNx * 0.06, lob1Top - 0.06, midZ, lobW, 0.12, 0.14, bEx, bEz));
  buckets.hustDarkFrame.push(makeBox(backX + bNx * 0.06, lobBot + 0.06, midZ, lobW, 0.12, 0.14, bEx, bEz));
  buckets.hustDarkFrame.push(makeBox(backX + bNx * 0.06, lobBot + lob1H * 0.66, midZ, lobW, 0.08, 0.14, bEx, bEz));
  for (let m = 0; m <= 4; m++) {
    const mzP = midZ - lobW * 0.5 + (lobW * m) / 4;
    buckets.hustDarkFrame.push(makeBox(backX + bNx * 0.06, lob1Y, mzP, 0.11, lob1H, 0.14, bEx, bEz));
  }
  // Thin protruding dark entrance canopy
  const canopyProj = 1.85;
  buckets.hustDarkFrame.push(
    makeBox(backX + bNx * (canopyProj * 0.5), BASE_Y + 4.08, midZ, lobW + 0.5, 0.2, canopyProj, bEx, bEz),
  );
  // Floor 2 glazed mezzanine above canopy
  const lob2Bot = BASE_Y + 4.28;
  const lob2Top = BASE_Y + 6.82;
  const lob2H = lob2Top - lob2Bot;
  const lob2Y = (lob2Bot + lob2Top) * 0.5;
  buckets.hustWindowGlass.push(makeBox(backX + bNx * 0.03, lob2Y, midZ, lobW - 0.18, lob2H - 0.12, 0.06, bEx, bEz));
  buckets.hustDarkFrame.push(makeBox(backX + bNx * 0.06, lob2Top - 0.06, midZ, lobW, 0.12, 0.14, bEx, bEz));
  buckets.hustDarkFrame.push(makeBox(backX + bNx * 0.06, lob2Bot + 0.06, midZ, lobW, 0.12, 0.14, bEx, bEz));
  for (let m = 0; m <= 4; m++) {
    const mzP = midZ - lobW * 0.5 + (lobW * m) / 4;
    buckets.hustDarkFrame.push(makeBox(backX + bNx * 0.06, lob2Y, mzP, 0.1, lob2H, 0.14, bEx, bEz));
  }

  // Flanking tall bays with lower louver grilles left & right of back lobby
  const flankOffset = lobW * 0.5 + 1.55;
  if (flankOffset + 1.1 < spanZ * 0.5) {
    for (const sgn of [-1, 1]) {
      addC7TallBaseBay(backX, midZ + sgn * flankOffset, plazaY, BASE_Y + 6.76, 1.85, bEx, bEz, bNx, bNz, buckets, true);
    }
  }

  // 5 columns x upper floors regular punched windows + Floor 9 clerestory row (Photo 1)
  const colCount = 5;
  const winSpan = Math.max(4, spanZ - 3.6);
  for (let fl = 2; fl < floorCount; fl++) {
    const isClerestory = floorCount >= 9 && fl === floorCount - 1;
    const wy = BASE_Y + 7.2 + (fl - 2 + 0.52) * floorH;
    const wh = isClerestory ? 1.18 : 1.88;
    for (let c = 0; c < colCount; c++) {
      const wz = midZ - winSpan * 0.5 + (winSpan * c) / (colCount - 1);
      addC7PunchedWindow(backX, wy, wz, 1.95, wh, bEx, bEz, bNx, bNz, buckets);
    }
  }

  // 4. Continuous Inner Wing Side Walls (North & South walls flanking the courtyard)
  const wingLevels = 8;
  const wingH = 28.8;
  const wingFloorH = (wingH - 7.2) / (wingLevels - 2);
  const baySpan = Math.max(4.0, depthX - 3.4);
  const bayCount = Math.max(4, Math.round(baySpan / 3.75) + 1);
  for (const side of sideSpecs) {
    // Continuous white cornice belt
    buckets.hustWhiteMass.push(
      makeBox(frontX + depthX * 0.5, BASE_Y + 7.12, side.wallZ + side.nz * 0.09, depthX, 0.22, 0.18, side.ex, side.ez),
    );
    for (let b = 0; b < bayCount; b++) {
      const bx = frontX + 1.7 + (baySpan * b) / Math.max(1, bayCount - 1);
      addC7TallBaseBay(
        bx,
        side.wallZ,
        1.28,
        BASE_Y + 6.76,
        2.05,
        side.ex,
        side.ez,
        0,
        side.nz,
        buckets,
        b === bayCount - 1,
      );
      for (let fl = 2; fl < wingLevels; fl++) {
        const wy = BASE_Y + 7.2 + (fl - 2 + 0.52) * wingFloorH;
        addC7PunchedWindow(bx, wy, side.wallZ, 1.98, 1.88, side.ex, side.ez, 0, side.nz, buckets);
      }
    }
  }
}

function addC7PunchedWindow(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  ex: number,
  ez: number,
  nx: number,
  nz: number,
  buckets: GeometryBuckets,
) {
  const frameT = 0.11;
  const frameD = 0.12;
  const outF = 0.05;
  const fx = cx + nx * outF;
  const fz = cz + nz * outF;
  // Dark charcoal perimeter frame
  buckets.hustFloorSlice.push(makeBox(fx, cy + h * 0.5 - frameT * 0.5, fz, w, frameT, frameD, ex, ez));
  buckets.hustFloorSlice.push(makeBox(fx, cy - h * 0.5 + frameT * 0.5, fz, w, frameT, frameD, ex, ez));
  buckets.hustFloorSlice.push(
    makeBox(fx - ex * (w * 0.5 - frameT * 0.5), cy, fz - ez * (w * 0.5 - frameT * 0.5), frameT, h, frameD, ex, ez),
  );
  buckets.hustFloorSlice.push(
    makeBox(fx + ex * (w * 0.5 - frameT * 0.5), cy, fz + ez * (w * 0.5 - frameT * 0.5), frameT, h, frameD, ex, ez),
  );
  // Subtle lower horizontal transom + center vertical mullion (matches C7 punched windows)
  buckets.hustFloorSlice.push(makeBox(fx, cy - h * 0.24, fz, w - frameT, 0.06, frameD, ex, ez));
  buckets.hustFloorSlice.push(makeBox(fx, cy, fz, 0.06, h - frameT, frameD, ex, ez));
  // Glass pane
  buckets.hustWindowGlass.push(
    makeBox(cx + nx * 0.025, cy, cz + nz * 0.025, Math.max(0.2, w - 0.14), Math.max(0.2, h - 0.14), 0.06, ex, ez),
  );
}

function addC7TallBaseBay(
  cx: number,
  cz: number,
  yBot: number,
  yTop: number,
  w: number,
  ex: number,
  ez: number,
  nx: number,
  nz: number,
  buckets: GeometryBuckets,
  lowerLouver = false,
) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  const frameT = 0.12;
  const frameD = 0.14;
  const outF = 0.06;
  const fx = cx + nx * outF;
  const fz = cz + nz * outF;
  const spandrelY = BASE_Y + 3.74;
  const spandrelH = 0.46;

  // Outer dark aluminum frame
  buckets.hustFloorSlice.push(makeBox(fx, yTop - frameT * 0.5, fz, w, frameT, frameD, ex, ez));
  buckets.hustFloorSlice.push(makeBox(fx, yBot + frameT * 0.5, fz, w, frameT, frameD, ex, ez));
  buckets.hustFloorSlice.push(
    makeBox(fx - ex * (w * 0.5 - frameT * 0.5), cy, fz - ez * (w * 0.5 - frameT * 0.5), frameT, h, frameD, ex, ez),
  );
  buckets.hustFloorSlice.push(
    makeBox(fx + ex * (w * 0.5 - frameT * 0.5), cy, fz + ez * (w * 0.5 - frameT * 0.5), frameT, h, frameD, ex, ez),
  );
  // Dark spandrel beam separating 1st & 2nd floor
  buckets.hustFloorSlice.push(makeBox(fx, spandrelY, fz, w, spandrelH, frameD + 0.04, ex, ez));
  // Center vertical mullion
  buckets.hustFloorSlice.push(makeBox(fx, cy, fz, 0.07, h - frameT, frameD, ex, ez));

  // Upper 2nd floor glass + transom bar
  const f2Bot = spandrelY + spandrelH * 0.5;
  const f2Top = yTop - frameT * 0.5;
  const f2H = Math.max(0.4, f2Top - f2Bot);
  const f2Y = (f2Bot + f2Top) * 0.5;
  buckets.hustFloorSlice.push(makeBox(fx, f2Y + 0.12, fz, w - frameT, 0.06, frameD, ex, ez));
  buckets.hustWindowGlass.push(
    makeBox(cx + nx * 0.03, f2Y, cz + nz * 0.03, Math.max(0.2, w - 0.16), f2H - 0.06, 0.06, ex, ez),
  );

  // Lower 1st floor: either tall glass curtain or dark horizontal mechanical louver grille
  const f1Bot = yBot + frameT * 0.5;
  const f1Top = spandrelY - spandrelH * 0.5;
  const f1H = Math.max(0.4, f1Top - f1Bot);
  const f1Y = (f1Bot + f1Top) * 0.5;
  if (lowerLouver) {
    const slatCount = 10;
    for (let s = 0; s < slatCount; s++) {
      const sy = f1Bot + 0.16 + ((f1H - 0.32) * s) / Math.max(1, slatCount - 1);
      buckets.hustFloorSlice.push(makeBox(fx, sy, fz, w - 0.16, 0.075, frameD, ex, ez));
    }
  } else {
    buckets.hustFloorSlice.push(makeBox(fx, f1Y + 0.18, fz, w - frameT, 0.06, frameD, ex, ez));
    buckets.hustWindowGlass.push(
      makeBox(cx + nx * 0.03, f1Y, cz + nz * 0.03, Math.max(0.2, w - 0.16), f1H - 0.06, 0.06, ex, ez),
    );
  }
}

function addC7Letters3D(
  cx: number,
  cy: number,
  cz: number,
  ex: number,
  ez: number,
  nx: number,
  nz: number,
  buckets: GeometryBuckets,
) {
  const lh = 1.48;
  const lw = 1.04;
  const st = 0.24;
  const depth = 0.22;
  const lx = cx + nx * 0.16;
  const lz = cz + nz * 0.16;

  // Letter 'C' on the left (-0.70m along ex, ez)
  const cOff = -0.7;
  const cCx = lx + ex * cOff;
  const cCz = lz + ez * cOff;
  // Left vertical bar
  buckets.hustBronzeGold.push(
    makeBox(cCx - ex * (lw * 0.5 - st * 0.5), cy, cCz - ez * (lw * 0.5 - st * 0.5), st, lh, depth, ex, ez),
  );
  // Top & bottom horizontal bars
  buckets.hustBronzeGold.push(makeBox(cCx, cy + lh * 0.5 - st * 0.5, cCz, lw, st, depth, ex, ez));
  buckets.hustBronzeGold.push(makeBox(cCx, cy - lh * 0.5 + st * 0.5, cCz, lw, st, depth, ex, ez));
  // Short right serif tips on 'C'
  buckets.hustBronzeGold.push(
    makeBox(cCx + ex * (lw * 0.5 - st * 0.5), cy + lh * 0.5 - st * 1.15, cCz + ez * (lw * 0.5 - st * 0.5), st, st * 0.9, depth, ex, ez),
  );
  buckets.hustBronzeGold.push(
    makeBox(cCx + ex * (lw * 0.5 - st * 0.5), cy - lh * 0.5 + st * 1.15, cCz + ez * (lw * 0.5 - st * 0.5), st, st * 0.9, depth, ex, ez),
  );

  // Numeral '7' on the right (+0.72m along ex, ez)
  const sOff = 0.72;
  const sCx = lx + ex * sOff;
  const sCz = lz + ez * sOff;
  // Top horizontal bar
  buckets.hustBronzeGold.push(makeBox(sCx, cy + lh * 0.5 - st * 0.5, sCz, lw, st, depth, ex, ez));
  // Diagonal stem from top-right down to bottom-left-center
  buckets.hustBronzeGold.push(
    makeSlopedBeam(
      sCx + ex * (lw * 0.42),
      cy + lh * 0.5 - st * 0.65,
      sCz + ez * (lw * 0.42),
      sCx - ex * (lw * 0.24),
      cy - lh * 0.5 + st * 0.45,
      sCz - ez * (lw * 0.24),
      st * 0.95,
      depth,
    ),
  );
}

/**
 * Building C7 (School of Electrical & Electronic Engineering / Modern Complex):
 * E-shaped white masonry complex with 8–9 floors, matching real-world photos taken from D3:
 * - South facade: warm ochre brick planter plinth, tall 2-story dark-framed glass bays,
 *   West basement motorcycle ramp tunnel + Floor 2 panoramic glass bay, central-East main entrance
 *   steps + dark canopy + glazed mezzanine + bold 3D bronze-gold "C7" lettering above, horizontal
 *   white cornice belt, and 6 upper floors of regular square dark-framed punched windows.
 */
function buildC7ModernBuilding(
  building: Footprint,
  shape: THREE.Shape,
  origin: XY,
  buckets: GeometryBuckets,
  visualGroup: THREE.Group,
  nav: BuildingNavData,
): THREE.BufferGeometry[] {
  const solidBlocks: THREE.BufferGeometry[] = [];
  interface C7PartInfo {
    ring: [number, number][];
    shape: THREE.Shape;
    height: number;
    levels: number;
  }

  const partInfos: C7PartInfo[] = [];
  if (building.parts?.length) {
    for (const part of building.parts) {
      const pShape = polygonShape(part.polygons, origin);
      const pRing = getWorldOuterRing(part.polygons, origin);
      if (!pShape || pRing.length < 3) continue;
      const pHeight = part.height || building.height || 28.8;
      const pLevels = part.levels || Math.max(2, Math.round(pHeight / 3.6));
      partInfos.push({ ring: pRing, shape: pShape, height: pHeight, levels: pLevels });
    }
  }
  if (!partInfos.length) {
    const fallbackRing = getWorldOuterRing(building.polygons, origin);
    const pHeight = building.height || 28.8;
    const pLevels = building.levels || Math.max(2, Math.round(pHeight / 3.6));
    if (fallbackRing.length >= 3) {
      partInfos.push({ ring: fallbackRing, shape, height: pHeight, levels: pLevels });
    }
  }

  const isCoveredByOtherPart = (ownerIdx: number, wx: number, wz: number, relY: number) => {
    for (let i = 0; i < partInfos.length; i++) {
      if (i === ownerIdx) continue;
      if (partInfos[i].height > relY && pointInWorldRing(wx, wz, partInfos[i].ring)) {
        return true;
      }
    }
    return false;
  };

  // Locate main South facade edge (facing D3 across Đường đôi Bách khoa) BEFORE extruding
  let mainPartIdx = -1;
  let mainZ = 0;
  let mainMinX = 0;
  let mainMaxX = 0;
  let bestScore = -Infinity;
  for (let pIdx = 0; pIdx < partInfos.length; pIdx++) {
    const ring = partInfos[pIdx].ring;
    const south: { x1: number; x2: number; z: number; len: number }[] = [];
    for (let eIdx = 0; eIdx < ring.length; eIdx++) {
      const [x1, z1] = ring[eIdx];
      const [x2, z2] = ring[(eIdx + 1) % ring.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.8) continue;
      if (-(x2 - x1) / len < 0.9) continue; // outward normal nz = -tx must face +Z (South)
      south.push({ x1: Math.min(x1, x2), x2: Math.max(x1, x2), z: (z1 + z2) * 0.5, len });
    }
    for (const seed of south) {
      const group = south.filter((e) => Math.abs(e.z - seed.z) < 0.7);
      const total = group.reduce((acc, e) => acc + e.len, 0);
      if (total < 25) continue;
      const score = seed.z * 100 + total;
      if (score > bestScore) {
        bestScore = score;
        mainPartIdx = pIdx;
        mainZ = group.reduce((acc, e) => acc + e.z * e.len, 0) / total;
        mainMinX = Math.min(...group.map((e) => e.x1));
        mainMaxX = Math.max(...group.map((e) => e.x2));
      }
    }
  }

  // Detect West-facing recessed courtyards (2 courtyards in real E-shaped C7, Photo 1)
  const courtyards: C7CourtyardInfo[] = [];
  for (let bIdx = 0; bIdx < partInfos.length; bIdx++) {
    const bRing = partInfos[bIdx].ring;
    const westEdges: { z1: number; z2: number; x: number; len: number }[] = [];
    for (let eIdx = 0; eIdx < bRing.length; eIdx++) {
      const [x1, z1] = bRing[eIdx];
      const [x2, z2] = bRing[(eIdx + 1) % bRing.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 1.0) continue;
      const nx = (z2 - z1) / len;
      if (nx > -0.9) continue; // must face West (-X)
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      if (isCoveredByOtherPart(bIdx, mx + nx * 0.55, mz, 1.5)) continue;
      westEdges.push({ z1: Math.min(z1, z2), z2: Math.max(z1, z2), x: mx, len });
    }
    if (!westEdges.length) continue;
    const used = new Set<number>();
    for (let i = 0; i < westEdges.length; i++) {
      if (used.has(i)) continue;
      const seed = westEdges[i];
      const group: typeof westEdges = [];
      westEdges.forEach((e, idx) => {
        if (Math.abs(e.x - seed.x) < 0.8) {
          used.add(idx);
          group.push(e);
        }
      });
      const zMin = Math.min(...group.map((g) => g.z1));
      const zMax = Math.max(...group.map((g) => g.z2));
      const totalZ = zMax - zMin;
      if (totalZ < 10) continue;
      const backX = group.reduce((acc, g) => acc + g.x * g.len, 0) / group.reduce((acc, g) => acc + g.len, 0);

      let northPartIdx = -1;
      let northZ = zMin;
      let northMinX = backX;
      let southPartIdx = -1;
      let southZ = zMax;
      let southMinX = backX;

      for (let wIdx = 0; wIdx < partInfos.length; wIdx++) {
        if (wIdx === bIdx) continue;
        const wRing = partInfos[wIdx].ring;
        for (let eIdx = 0; eIdx < wRing.length; eIdx++) {
          const [x1, z1] = wRing[eIdx];
          const [x2, z2] = wRing[(eIdx + 1) % wRing.length];
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 6) continue;
          const nz = -(x2 - x1) / len;
          const ez = (z1 + z2) * 0.5;
          const eMinX = Math.min(x1, x2);
          if (nz > 0.9 && Math.abs(ez - zMin) < 1.5 && eMinX < backX - 12) {
            northPartIdx = wIdx;
            northZ = ez;
            northMinX = Math.min(northMinX, eMinX);
          }
          if (nz < -0.9 && Math.abs(ez - zMax) < 1.5 && eMinX < backX - 12) {
            southPartIdx = wIdx;
            southZ = ez;
            southMinX = Math.min(southMinX, eMinX);
          }
        }
      }

      if (northPartIdx !== -1 && southPartIdx !== -1) {
        courtyards.push({
          backPartIdx: bIdx,
          backX,
          backHeight: partInfos[bIdx].height,
          backLevels: partInfos[bIdx].levels,
          northPartIdx,
          southPartIdx,
          northZ,
          southZ,
          frontX: Math.max(northMinX, southMinX),
        });
      }
    }
  }

  // Compute South basement ramp tunnel parameters when main South facade is present
  const hasTunnel = mainPartIdx !== -1;
  const mainLen = hasTunnel ? mainMaxX - mainMinX : 0;
  const tunnelStart = mainMinX + mainLen * 0.146;
  const tunnelEnd = mainMinX + mainLen * 0.286;
  const tunnelW = tunnelEnd - tunnelStart;
  const louverStart = tunnelEnd - tunnelW * 0.21;
  const openStart = tunnelStart;
  const openEnd = louverStart - 0.14;
  const openW = Math.max(1.5, openEnd - openStart);
  const portalCeilingY = BASE_Y + 4.05;

  // Extrude solid white volumes + register wall colliders (carving Ground Floor of mainPartIdx for hollow basement ramp)
  for (let pIdx = 0; pIdx < partInfos.length; pIdx++) {
    const part = partInfos[pIdx];
    if (hasTunnel && pIdx === mainPartIdx && part.height > portalCeilingY - BASE_Y + 1.0) {
      // Floors 2..N stay solid across full footprint
      const upperHeight = part.height - (portalCeilingY - BASE_Y);
      const upperGeom = extrudeShape(part.shape, portalCeilingY, upperHeight);
      buckets.hustWhiteMass.push(upperGeom.clone());
      solidBlocks.push(upperGeom);
      pushRingWalls(part.ring, portalCeilingY, BASE_Y + part.height, nav, 'wall');

      // Carve Ground Floor around [openStart, openEnd]
      let wingNorthZ = Infinity;
      for (const [, wz] of part.ring) {
        if (wz < wingNorthZ) wingNorthZ = wz;
      }
      const wingDepth = mainZ - wingNorthZ;
      const rampLen = Math.min(11.4, wingDepth * 0.56);
      const rampBottomZ = mainZ - rampLen;
      const chamberNorthZ = Math.max(wingNorthZ + 1.2, rampBottomZ - 7.4);
      const groundH = portalCeilingY - BASE_Y;

      const westRing = clipWorldRingHalfPlane(part.ring, 1, 0, openStart);
      const eastRing = clipWorldRingHalfPlane(part.ring, -1, 0, -openEnd);
      const midBand1 = clipWorldRingHalfPlane(part.ring, -1, 0, -openStart);
      const midBand2 = clipWorldRingHalfPlane(midBand1, 1, 0, openEnd);
      const northBackRing = clipWorldRingHalfPlane(midBand2, 0, 1, chamberNorthZ);

      for (const subRing of [westRing, eastRing, northBackRing]) {
        const subShape = worldRingToShape(subRing);
        if (!subShape) continue;
        const g = extrudeShape(subShape, BASE_Y, groundH);
        buckets.hustWhiteMass.push(g.clone());
        solidBlocks.push(g);
        pushRingWalls(subRing, BASE_Y, portalCeilingY, nav, 'wall');
      }
    } else {
      const geom = extrudeShape(part.shape, BASE_Y, part.height);
      buckets.hustWhiteMass.push(geom.clone());
      solidBlocks.push(geom);
      pushRingWalls(part.ring, BASE_Y, BASE_Y + part.height, nav, 'wall');
    }
  }

  let mainDone = false;

  // Render both West-facing recessed courtyards (Photo 1)
  for (const cyInfo of courtyards) {
    addC7RecessedCourtyard(cyInfo, buckets, nav);
  }

  const isCourtyardEdge = (
    pIdx: number,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    nx: number,
    nz: number,
    mx: number,
    mz: number,
  ) => {
    for (const c of courtyards) {
      if (
        pIdx === c.backPartIdx &&
        nx < -0.9 &&
        Math.abs(mx - c.backX) < 0.8 &&
        Math.min(z1, z2) >= c.northZ - 1.2 &&
        Math.max(z1, z2) <= c.southZ + 1.2
      ) {
        return true;
      }
      if (
        pIdx === c.northPartIdx &&
        nz > 0.9 &&
        Math.abs(mz - c.northZ) < 1.0 &&
        Math.max(x1, x2) <= c.backX + 1.5
      ) {
        return true;
      }
      if (
        pIdx === c.southPartIdx &&
        nz < -0.9 &&
        Math.abs(mz - c.southZ) < 1.0 &&
        Math.max(x1, x2) <= c.backX + 1.5
      ) {
        return true;
      }
    }
    return false;
  };

  // Render perimeter parapets + facades on all visible outer edges
  for (let pIdx = 0; pIdx < partInfos.length; pIdx++) {
    const part = partInfos[pIdx];
    const ring = part.ring;
    const roofY = BASE_Y + part.height;
    const floorCount = Math.min(part.levels, Math.max(2, Math.floor(part.height / 3.55)));
    const floorH = (part.height - 7.2) / Math.max(1, floorCount - 2);

    for (let eIdx = 0; eIdx < ring.length; eIdx++) {
      const [x1, z1] = ring[eIdx];
      const [x2, z2] = ring[(eIdx + 1) % ring.length];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 2.0) continue;

      const tx = dx / len;
      const tz = dz / len;
      const nx = tz;
      const nz = -tx;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;

      // Subtle rooftop parapet rim on exposed edges
      if (!isCoveredByOtherPart(pIdx, mx + nx * 0.55, mz + nz * 0.55, part.height - 0.1)) {
        buckets.hustWhiteMass.push(
          makeBox(mx - nx * 0.17, roofY + 0.3, mz - nz * 0.17, len, 0.62, 0.34, tx, tz),
        );
      }

      if (len < 6.0) continue;

      const isMainRunEdge =
        pIdx === mainPartIdx &&
        nz > 0.9 &&
        Math.abs(mz - mainZ) < 0.7 &&
        Math.min(x1, x2) >= mainMinX - 0.5 &&
        Math.max(x1, x2) <= mainMaxX + 0.5;

      if (isMainRunEdge) {
        if (mainDone) continue;
        mainDone = true;
        // Whole South facade as one West -> East run
        const len = mainLen;
        const nx = 0;
        const nz = 1;
        const ex = 1;
        const ez = 0;
        const sx = mainMinX;
        const sz = mainZ;
        const at = (s: number): [number, number] => [sx + ex * s, sz + ez * s];

        // Small rooftop mechanical penthouse near West end (visible top-left in Photo 1)
        const [phx, phz] = at(len * 0.085);
        buckets.hustWhiteMass.push(
          makeBox(phx - nx * 2.5, roofY + 0.85, phz - nz * 2.5, 4.4, 1.7, 3.2, ex, ez),
        );

        // Horizontal cornice belt separating 2-floor base podium from upper floor grid
        const [cbx, cbz] = at(len * 0.5);
        buckets.hustWhiteMass.push(
          makeBox(cbx + nx * 0.11, BASE_Y + 7.12, cbz + nz * 0.11, len, 0.24, 0.22, ex, ez),
        );

        // 1. Prominent golden-yellow stone planter beds with granite coping, low green shrubs & palms (Photo 2)
        const lobStart = len * 0.55;
        const lobEnd = len * 0.774;
        const lobW = lobEnd - lobStart;
        const lobMidS = (lobStart + lobEnd) * 0.5;
        const [lobX, lobZ] = at(lobMidS);

        const southPlanterZones: [number, number][] = [
          [sx + 0.5, openStart - 0.15],
          [openEnd + 0.15, sx + lobStart - 0.48],
          [sx + lobEnd + 0.48, mainMaxX - 0.5],
        ];
        for (const [xA, xB] of southPlanterZones) {
          const zW = xB - xA;
          if (zW < 1.2) continue;
          addC7YellowPlanterBed((xA + xB) * 0.5, sz, zW, 1.35, ex, ez, nx, nz, 0.04, BASE_Y + 0.72, buckets, nav, {
            withPalms: true,
            addCollider: true,
          });
        }

        // 2. Zone A: West corner tall 2-story glass bays (3 bays)
        for (let i = 0; i < 3; i++) {
          const sPos = len * (0.032 + i * 0.044);
          const [bx, bz] = at(sPos);
          addC7TallBaseBay(bx, bz, BASE_Y + 0.72, BASE_Y + 6.76, 1.82, ex, ez, nx, nz, buckets, false);
        }

        // 3. Hollow Walkable West Basement Motorcycle Ramp Tunnel & Underground Chamber (Photo 3)
        const txMid = (tunnelStart + tunnelEnd) * 0.5;
        // Floor 2 panoramic horizontal glass wall directly above tunnel + louver grille
        const f2Y = BASE_Y + 5.38;
        const f2H = 2.72;
        const f2Fx = txMid + nx * 0.06;
        const f2Fz = sz + nz * 0.06;
        buckets.hustDarkFrame.push(makeBox(f2Fx, f2Y + f2H * 0.5 - 0.06, f2Fz, tunnelW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(f2Fx, f2Y - f2H * 0.5 + 0.06, f2Fz, tunnelW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(f2Fx, f2Y - f2H * 0.22, f2Fz, tunnelW, 0.07, 0.14, ex, ez));
        for (let m = 0; m <= 4; m++) {
          const ms = tunnelStart + (tunnelW * m) / 4;
          buckets.hustDarkFrame.push(makeBox(ms + nx * 0.06, f2Y, sz + nz * 0.06, 0.09, f2H, 0.14, ex, ez));
        }
        buckets.hustWindowGlass.push(
          makeBox(txMid + nx * 0.03, f2Y, sz + nz * 0.03, tunnelW - 0.14, f2H - 0.14, 0.06, ex, ez),
        );

        // Side louver grille next to ramp (East 21% of tunnel bay)
        const louverW = tunnelEnd - louverStart;
        const lxG = (louverStart + tunnelEnd) * 0.5;
        const portalH = portalCeilingY - BASE_Y;
        buckets.hustDarkFrame.push(
          makeBox(lxG - ex * (louverW * 0.5 - 0.05) + nx * 0.06, BASE_Y + portalH * 0.5, sz + nz * 0.06, 0.1, portalH, 0.14, ex, ez),
        );
        buckets.hustDarkFrame.push(
          makeBox(lxG + ex * (louverW * 0.5 - 0.05) + nx * 0.06, BASE_Y + portalH * 0.5, sz + nz * 0.06, 0.1, portalH, 0.14, ex, ez),
        );
        for (let s = 0; s < 14; s++) {
          const sy = BASE_Y + 0.22 + ((portalH - 0.42) * s) / 13;
          buckets.hustDarkFrame.push(makeBox(lxG + nx * 0.06, sy, sz + nz * 0.06, louverW - 0.1, 0.08, 0.14, ex, ez));
        }

        // Hollow ramp + underground parking chamber geometry
        const ox = (openStart + openEnd) * 0.5;
        let wingNorthZ = Infinity;
        for (const [, wz] of part.ring) {
          if (wz < wingNorthZ) wingNorthZ = wz;
        }
        const wingDepth = sz - wingNorthZ;
        const rampLen = Math.min(11.4, wingDepth * 0.56);
        const rampBottomZ = sz - rampLen;
        const basementFloorY = -3.0;
        const mezzGlassZ = sz - Math.min(5.2, rampLen * 0.46);
        const mezzBackZ = sz - Math.min(8.0, rampLen * 0.7);
        const chamberNorthZ = Math.max(wingNorthZ + 1.2, rampBottomZ - 7.4);
        const chamberMinX = Math.max(mainMinX + 1.4, openStart - 3.2);
        const chamberMaxX = Math.min(mainMaxX - 1.4, openEnd + 4.6);
        const chamberCx = (chamberMinX + chamberMaxX) * 0.5;
        const chamberCz = (chamberNorthZ + rampBottomZ) * 0.5;
        const chamberW = chamberMaxX - chamberMinX;
        const chamberD = rampBottomZ - chamberNorthZ;

        // Approach asphalt apron + ribbed drainage trench grate at portal threshold (Photo 3)
        buckets.hustDarkFrame.push(makeBox(ox, 0.05, sz + 0.85, openW + 0.4, 0.06, 1.7));
        buckets.hustDarkPlinth.push(makeBox(ox, 0.085, sz + 0.08, openW, 0.05, 0.34));
        for (let g = 0; g < 14; g++) {
          const gx = openStart + 0.22 + ((openW - 0.44) * g) / 13;
          buckets.hustFloorSlice.push(makeBox(gx, 0.112, sz + 0.08, 0.08, 0.015, 0.3));
        }

        // Descending concrete ramp floor + subtle anti-slip ribs
        buckets.hustCorridorShadow.push(
          makeSlopedBeam(ox, 0.06, sz, ox, basementFloorY - 0.04, rampBottomZ, 0.22, openW),
        );
        for (let r = 1; r <= 12; r++) {
          const t = r / 13;
          const rz = sz - rampLen * t;
          const ry = 0.08 + (basementFloorY - 0.08) * t;
          buckets.hustDarkFrame.push(makeBox(ox, ry + 0.06, rz, openW - 0.25, 0.025, 0.06));
        }

        // Dark coffered ceiling & structural cross-beams over outer portal (z in [mezzGlassZ, sz])
        const outerPortalD = sz - mezzGlassZ;
        const outerPortalMidZ = (sz + mezzGlassZ) * 0.5;
        buckets.hustDarkPlinth.push(makeBox(ox, portalCeilingY - 0.09, outerPortalMidZ, openW, 0.18, outerPortalD));
        for (const bxOff of [-openW * 0.18, openW * 0.18]) {
          buckets.hustDarkFrame.push(makeBox(ox + bxOff, portalCeilingY - 0.24, outerPortalMidZ, 0.28, 0.16, outerPortalD));
        }
        for (const bzFrac of [0.33, 0.68]) {
          buckets.hustDarkFrame.push(
            makeBox(ox, portalCeilingY - 0.24, mezzGlassZ + outerPortalD * bzFrac, openW, 0.16, 0.28),
          );
        }

        // Smooth white ramp side walls + yellow-black chevron hazard bands + silver handrails (Photo 3)
        const rampMidZ = (sz + rampBottomZ) * 0.5;
        const wallH = portalCeilingY - basementFloorY + 0.2;
        const wallCy = (portalCeilingY + basementFloorY) * 0.5;
        buckets.hustWhiteMass.push(makeBox(openStart + 0.08, wallCy, rampMidZ, 0.16, wallH, rampLen));
        buckets.hustWhiteMass.push(makeBox(openEnd - 0.08, wallCy, rampMidZ, 0.16, wallH, rampLen));

        // Left & right sloped hazard stripes (0.22m..0.78m above ramp slope) and upper wall rails
        visualGroup.add(
          createC7HazardStripeMesh(
            openStart + 0.17,
            0.55,
            sz - 0.15,
            openStart + 0.17,
            basementFloorY + 0.55,
            rampBottomZ + 0.15,
            0.56,
            1,
            0,
          ),
        );
        visualGroup.add(
          createC7HazardStripeMesh(
            openEnd - 0.17,
            0.55,
            sz - 0.15,
            openEnd - 0.17,
            basementFloorY + 0.55,
            rampBottomZ + 0.15,
            0.56,
            -1,
            0,
          ),
        );
        buckets.hustFloorSlice.push(
          makeSlopedBeam(openStart + 0.18, 2.05, sz - 0.4, openStart + 0.18, basementFloorY + 2.05, rampBottomZ + 0.4, 0.07, 0.06),
        );
        buckets.hustFloorSlice.push(
          makeSlopedBeam(openEnd - 0.18, 2.05, sz - 0.4, openEnd - 0.18, basementFloorY + 2.05, rampBottomZ + 0.4, 0.07, 0.06),
        );

        // Overhanging Mezzanine Glazed Wall + White Concrete Fascia Beam (z = mezzGlassZ)
        const beamBotY = BASE_Y + 0.72;
        const beamTopY = BASE_Y + 1.24;
        const mezzSoffitD = mezzGlassZ - mezzBackZ;
        const mezzSoffitCz = (mezzGlassZ + mezzBackZ) * 0.5;
        // Concrete mezzanine deck slab & fascia beam
        buckets.hustWhiteMass.push(
          makeBox(ox, (beamBotY + beamTopY) * 0.5, mezzSoffitCz, openW, beamTopY - beamBotY, mezzSoffitD),
        );
        buckets.hustDarkPlinth.push(makeBox(ox, beamBotY + 0.04, mezzSoffitCz, openW - 0.1, 0.08, mezzSoffitD));
        visualGroup.add(createC7ClearanceSignMesh(ox, (beamBotY + beamTopY) * 0.5, mezzGlassZ + 0.02));

        // 4-pane dark-framed mezzanine glass wall
        const mgH = portalCeilingY - beamTopY;
        const mgY = (portalCeilingY + beamTopY) * 0.5;
        buckets.hustWindowGlass.push(makeBox(ox, mgY, mezzGlassZ, openW - 0.36, mgH - 0.14, 0.06));
        buckets.hustDarkFrame.push(makeBox(ox, portalCeilingY - 0.06, mezzGlassZ, openW - 0.2, 0.12, 0.14));
        buckets.hustDarkFrame.push(makeBox(ox, beamTopY + 0.06, mezzGlassZ, openW - 0.2, 0.12, 0.14));
        buckets.hustDarkFrame.push(makeBox(ox, mgY + 0.22, mezzGlassZ, openW - 0.2, 0.08, 0.14));
        for (let m = 0; m <= 4; m++) {
          const mxP = openStart + 0.16 + ((openW - 0.32) * m) / 4;
          buckets.hustDarkFrame.push(makeBox(mxP, mgY, mezzGlassZ, 0.1, mgH, 0.14));
        }
        // Softly lit interior mezzanine back wall + dark doorway accent behind glass (Photo 3)
        buckets.hustWhiteMass.push(makeBox(ox, mgY, mezzBackZ, openW - 0.2, mgH, 0.25));
        buckets.hustDarkPlinth.push(
          makeBox(openStart + openW * 0.22, beamTopY + 1.05, mezzBackZ + 0.16, 1.0, 2.05, 0.08),
        );

        // Seal ground-floor room above underground chamber behind mezzBackZ (y = 0.04 .. portalCeilingY)
        const backRoomD = mezzBackZ - chamberNorthZ;
        if (backRoomD > 0.3) {
          const backRoomCz = (mezzBackZ + chamberNorthZ) * 0.5;
          buckets.hustWhiteMass.push(
            makeBox(ox, (0.04 + portalCeilingY) * 0.5, backRoomCz, openW, portalCeilingY - 0.04, backRoomD),
          );
        }

        // Hollow Underground Parking Chamber (y = -3.0 .. +0.04)
        buckets.hustDarkFrame.push(makeBox(chamberCx, basementFloorY - 0.12, chamberCz, chamberW + 0.4, 0.24, chamberD + 0.6));
        buckets.hustDarkPlinth.push(makeBox(chamberCx, 0.19, chamberCz, chamberW + 0.4, 0.3, chamberD + 0.4));
        // Also cover the lower ramp transition ceiling (z in [rampBottomZ, mezzBackZ])
        if (mezzBackZ > rampBottomZ + 0.2) {
          buckets.hustDarkPlinth.push(
            makeBox(ox, 0.19, (rampBottomZ + mezzBackZ) * 0.5, openW + 0.4, 0.3, mezzBackZ - rampBottomZ),
          );
        }
        // Glowing basement ceiling fluorescent light strips
        for (const lxOff of [-chamberW * 0.24, chamberW * 0.24]) {
          for (const lzOff of [-chamberD * 0.25, chamberD * 0.22]) {
            buckets.hustBasementLight.push(makeBox(chamberCx + lxOff, 0.01, chamberCz + lzOff, 0.24, 0.06, 2.2));
          }
        }
        // Underground chamber perimeter walls (leaving ramp mouth [openStart, openEnd] at z = rampBottomZ open)
        const chWallH = 0.34 - basementFloorY;
        const chWallCy = (0.34 + basementFloorY) * 0.5;
        buckets.hustWhiteMass.push(makeBox(chamberCx, chWallCy, chamberNorthZ - 0.15, chamberW + 0.3, chWallH, 0.3));
        buckets.hustWhiteMass.push(makeBox(chamberMinX - 0.15, chWallCy, chamberCz, 0.3, chWallH, chamberD + 0.3));
        buckets.hustWhiteMass.push(makeBox(chamberMaxX + 0.15, chWallCy, chamberCz, 0.3, chWallH, chamberD + 0.3));
        if (openStart - chamberMinX > 0.3) {
          const sw = openStart - chamberMinX;
          buckets.hustWhiteMass.push(makeBox(chamberMinX + sw * 0.5, chWallCy, rampBottomZ + 0.15, sw, chWallH, 0.3));
        }
        if (chamberMaxX - openEnd > 0.3) {
          const sw = chamberMaxX - openEnd;
          buckets.hustWhiteMass.push(makeBox(openEnd + sw * 0.5, chWallCy, rampBottomZ + 0.15, sw, chWallH, 0.3));
        }

        // 2 underground concrete pillars with black/yellow hazard bands
        const pillarPositions: [number, number][] = [
          [openStart - 0.45, rampBottomZ - 2.4],
          [openEnd + 0.45, rampBottomZ - 2.4],
        ];
        for (const [px, pz] of pillarPositions) {
          buckets.hustWhiteMass.push(makeBox(px, chWallCy, pz, 0.56, chWallH, 0.56));
          buckets.hustHazardYellow.push(makeBox(px, basementFloorY + 0.65, pz, 0.58, 0.5, 0.58));
          buckets.hustDarkPlinth.push(makeBox(px, basementFloorY + 0.4, pz, 0.59, 0.14, 0.59));
          nav.cylinders.push({ x: px, z: pz, radius: 0.4, yMin: basementFloorY, yMax: 0.34 });
        }

        // Yellow parking bay lines & compact parked motorbikes along outer sides of chamber
        buckets.hustHazardYellow.push(makeBox(ox, basementFloorY + 0.015, chamberCz, 0.1, 0.02, chamberD - 1.2));
        for (const side of [-1, 1]) {
          const bikeX = side < 0 ? chamberMinX + 1.15 : chamberMaxX - 1.15;
          for (let b = 0; b < 2; b++) {
            const bikeZ = chamberNorthZ + 2.0 + b * 2.2;
            buckets.hustDarkPlinth.push(makeBox(bikeX, basementFloorY + 0.45, bikeZ, 1.35, 0.72, 0.45));
            buckets.hustFloorSlice.push(makeBox(bikeX, basementFloorY + 0.85, bikeZ, 0.55, 0.18, 0.42));
          }
        }

        // Blue Entrance Signage (Left wall sign + Right portable stand sign, Photo 3)
        visualGroup.add(
          createC7SignMesh(
            ['ĐẠI HỌC BÁCH KHOA HÀ NỘI', 'GỬI XE NHÀ C7'],
            '#0369a1',
            '#f8fafc',
            1.45,
            0.9,
            openStart - 0.95,
            BASE_Y + 0.92,
            sz + 1.44,
            0,
          ),
        );
        const standX = openEnd + 0.42;
        const standZ = sz + 1.55;
        visualGroup.add(
          createC7SignMesh(
            ['KHU VỰC', 'ĐỂ XE CÁN BỘ', '←'],
            '#0284c7',
            '#ffffff',
            0.98,
            0.68,
            standX,
            BASE_Y + 0.68,
            standZ,
            -0.36,
          ),
        );
        buckets.hustLibraryBlue.push(makeBox(standX, BASE_Y + 0.18, standZ, 0.06, 0.68, 0.06));
        buckets.hustLibraryBlue.push(makeBox(standX, 0.12, standZ, 0.55, 0.05, 0.45, Math.cos(-0.36), Math.sin(-0.36)));

        // Register cutout, descending ramp & walkable underground chamber in navData
        nav.basementCutouts.push([
          [openStart, sz - 0.12],
          [openStart, rampBottomZ],
          [chamberMinX, rampBottomZ],
          [chamberMinX, chamberNorthZ],
          [chamberMaxX, chamberNorthZ],
          [chamberMaxX, rampBottomZ],
          [openEnd, rampBottomZ],
          [openEnd, sz - 0.12],
        ]);
        nav.stairRamps.push({
          cx: ox,
          cz: (sz + rampBottomZ) * 0.5,
          fx: 0,
          fz: 1, // uphill toward South (+Z)
          halfL: rampLen * 0.5 + 0.3,
          halfW: openW * 0.5 - 0.16,
          yLow: basementFloorY,
          yHigh: 0.08,
          floorNum: -1,
          buildingName: 'C7',
          label: 'Đường xuống hầm C7',
        });
        nav.walkablePolys.push({
          ring: rectRing(chamberCx, chamberCz, chamberW * 0.5, chamberD * 0.5 + 0.3),
          surfaceY: basementFloorY,
          ceilingY: 0.04,
          floorNum: -1,
          buildingName: 'C7',
        });
        // Underground ramp & chamber wall colliders
        nav.wallSegments.push(
          { x1: openStart, z1: rampBottomZ, x2: openStart, z2: sz, yMin: basementFloorY, yMax: portalCeilingY, kind: 'wall' },
          { x1: openEnd, z1: rampBottomZ, x2: openEnd, z2: sz, yMin: basementFloorY, yMax: portalCeilingY, kind: 'wall' },
          { x1: openStart, z1: mezzGlassZ, x2: openEnd, z2: mezzGlassZ, yMin: beamBotY, yMax: portalCeilingY, kind: 'wall' },
          { x1: chamberMinX, z1: chamberNorthZ, x2: chamberMaxX, z2: chamberNorthZ, yMin: basementFloorY, yMax: 0.34, kind: 'wall' },
          { x1: chamberMinX, z1: chamberNorthZ, x2: chamberMinX, z2: rampBottomZ, yMin: basementFloorY, yMax: 0.34, kind: 'wall' },
          { x1: chamberMaxX, z1: chamberNorthZ, x2: chamberMaxX, z2: rampBottomZ, yMin: basementFloorY, yMax: 0.34, kind: 'wall' },
        );
        if (openStart > chamberMinX + 0.1) {
          nav.wallSegments.push({
            x1: chamberMinX,
            z1: rampBottomZ,
            x2: openStart,
            z2: rampBottomZ,
            yMin: basementFloorY,
            yMax: 0.34,
            kind: 'wall',
          });
        }
        if (chamberMaxX > openEnd + 0.1) {
          nav.wallSegments.push({
            x1: openEnd,
            z1: rampBottomZ,
            x2: chamberMaxX,
            z2: rampBottomZ,
            yMin: basementFloorY,
            yMax: 0.34,
            kind: 'wall',
          });
        }

        // 4. Zone B: Mid-West tall 2-story glass bays (4 bays + small window beside lobby)
        for (let i = 0; i < 4; i++) {
          const sPos = len * (0.318 + i * 0.054);
          const [bx, bz] = at(sPos);
          addC7TallBaseBay(bx, bz, BASE_Y + 0.72, BASE_Y + 6.76, 2.15, ex, ez, nx, nz, buckets, false);
        }
        const [smx, smz] = at(len * 0.522);
        addC7PunchedWindow(smx, BASE_Y + 5.55, smz, 1.9, 2.05, ex, ez, nx, nz, buckets);
        buckets.hustSubtleCap.push(makeBox(smx + nx * 0.04, BASE_Y + 1.7, smz + nz * 0.04, 1.35, 2.1, 0.08, ex, ez));

        // 5. Central-East Main Entrance Lobby (Sảnh chính C7)
        // Wide low entrance stone steps grounded cleanly at y = 0.08
        for (let st = 0; st < 3; st++) {
          const stepH = 0.13;
          const stepDepth = 1.9 - st * 0.52;
          const stepY = 0.08 + stepH * 0.5 + st * stepH;
          buckets.hustSubtleCap.push(
            makeBox(lobX + nx * (stepDepth * 0.5), stepY, lobZ + nz * (stepDepth * 0.5), lobW + 0.8, stepH, stepDepth, ex, ez),
          );
        }
        nav.stairRamps.push({
          cx: lobX,
          cz: lobZ + 0.95,
          fx: 0,
          fz: -1, // uphill North (-Z) into lobby
          halfL: 1.1,
          halfW: lobW * 0.5 + 0.3,
          yLow: 0.08,
          yHigh: 0.47,
          floorNum: 1,
          buildingName: 'C7',
          label: 'Bậc sảnh C7',
        });

        // Floor 1 Lobby glazed curtain wall + double doors
        const lob1Bot = BASE_Y + 0.45;
        const lob1Top = BASE_Y + 3.88;
        const lob1H = lob1Top - lob1Bot;
        const lob1Y = (lob1Bot + lob1Top) * 0.5;
        buckets.hustWindowGlass.push(
          makeBox(lobX + nx * 0.03, lob1Y, lobZ + nz * 0.03, lobW - 0.18, lob1H - 0.12, 0.06, ex, ez),
        );
        buckets.hustDarkFrame.push(makeBox(lobX + nx * 0.06, lob1Top - 0.06, lobZ + nz * 0.06, lobW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(lobX + nx * 0.06, lob1Bot + 0.06, lobZ + nz * 0.06, lobW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(lobX + nx * 0.06, lob1Bot + lob1H * 0.66, lobZ + nz * 0.06, lobW, 0.08, 0.14, ex, ez));
        for (let m = 0; m <= 5; m++) {
          const ms = lobStart + (lobW * m) / 5;
          const [mxP, mzP] = at(ms);
          buckets.hustDarkFrame.push(makeBox(mxP + nx * 0.06, lob1Y, mzP + nz * 0.06, 0.11, lob1H, 0.14, ex, ez));
        }

        // Sleek protruding dark entrance canopy (mái sảnh C7)
        const canopyProj = 2.4;
        buckets.hustDarkFrame.push(
          makeBox(lobX + nx * (canopyProj * 0.5), BASE_Y + 4.08, lobZ + nz * (canopyProj * 0.5), lobW + 0.6, 0.24, canopyProj, ex, ez),
        );
        buckets.hustWindowGlass.push(
          makeBox(lobX + nx * (canopyProj * 0.5), BASE_Y + 4.21, lobZ + nz * (canopyProj * 0.5), lobW - 0.2, 0.04, canopyProj - 0.36, ex, ez),
        );

        // Floor 2 glazed mezzanine above entrance canopy
        const lob2Bot = BASE_Y + 4.32;
        const lob2Top = BASE_Y + 6.82;
        const lob2H = lob2Top - lob2Bot;
        const lob2Y = (lob2Bot + lob2Top) * 0.5;
        buckets.hustWindowGlass.push(
          makeBox(lobX + nx * 0.03, lob2Y, lobZ + nz * 0.03, lobW - 0.18, lob2H - 0.12, 0.06, ex, ez),
        );
        buckets.hustDarkFrame.push(makeBox(lobX + nx * 0.06, lob2Top - 0.06, lobZ + nz * 0.06, lobW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(lobX + nx * 0.06, lob2Bot + 0.06, lobZ + nz * 0.06, lobW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(lobX + nx * 0.06, lob2Y + 0.25, lobZ + nz * 0.06, lobW, 0.07, 0.14, ex, ez));
        for (let m = 0; m <= 5; m++) {
          const ms = lobStart + (lobW * m) / 5;
          const [mxP, mzP] = at(ms);
          buckets.hustDarkFrame.push(makeBox(mxP + nx * 0.06, lob2Y, mzP + nz * 0.06, 0.1, lob2H, 0.14, ex, ez));
        }

        // Bold 3D gold-bronze 'C7' lettering centered over the entrance portal
        addC7Letters3D(lobX, BASE_Y + 8.08, lobZ, ex, ez, nx, nz, buckets);

        // 6. Zone C: East tall 2-story glass bays (3 bays, rightmost has Floor 1 dark louver grille)
        for (let i = 0; i < 3; i++) {
          const sPos = len * (0.818 + i * 0.066);
          const [bx, bz] = at(sPos);
          addC7TallBaseBay(bx, bz, BASE_Y + 0.72, BASE_Y + 6.76, 2.22, ex, ez, nx, nz, buckets, i === 2);
        }

        // 7. Upper Floors 3–8 regular punched dark-framed window grid (15 columns x 6 floors)
        const colCount = 15;
        const winStart = len * 0.04;
        const winEnd = len * 0.96;
        for (let fl = 2; fl < floorCount; fl++) {
          const wy = BASE_Y + 7.2 + (fl - 2 + 0.52) * floorH;
          for (let c = 0; c < colCount; c++) {
            const ws = winStart + ((winEnd - winStart) * c) / (colCount - 1);
            const [wx, wz] = at(ws);
            addC7PunchedWindow(wx, wy, wz, 2.05, 1.95, ex, ez, nx, nz, buckets);
          }
        }
      } else if (!isCourtyardEdge(pIdx, x1, z1, x2, z2, nx, nz, mx, mz)) {
        // Other exposed outer facades of C7's 5 wings (East spine, North facade, West tips)
        const ex = tx;
        const ez = tz;
        const margin = 1.7;
        const usable = len - margin * 2;
        if (usable < 2.2) continue;

        // Place continuous exposed perimeter golden-yellow planters with shrubs & palms (Photo 2)
        let runStart: number | null = null;
        const stepSample = 1.0;
        const sampleCount = Math.max(2, Math.floor((len - 0.8) / stepSample));
        for (let sIdx = 0; sIdx <= sampleCount; sIdx++) {
          const sDist = 0.4 + ((len - 0.8) * sIdx) / sampleCount;
          const sxP = x1 + ex * sDist;
          const szP = z1 + ez * sDist;
          const exposed =
            sIdx < sampleCount && !isCoveredByOtherPart(pIdx, sxP + nx * 0.65, szP + nz * 0.65, 1.5);
          if (exposed && runStart === null) {
            runStart = sDist;
          } else if (!exposed && runStart !== null) {
            const runLen = sDist - runStart;
            if (runLen >= 1.8) {
              const rMid = (runStart + sDist) * 0.5;
              addC7YellowPlanterBed(
                x1 + ex * rMid,
                z1 + ez * rMid,
                runLen,
                1.25,
                ex,
                ez,
                nx,
                nz,
                0.04,
                BASE_Y + 0.68,
                buckets,
                nav,
                { withPalms: true, addCollider: true },
              );
            }
            runStart = null;
          }
        }

        const bayCount = Math.max(1, Math.floor(usable / 3.85) + 1);
        const step = bayCount > 1 ? usable / (bayCount - 1) : 0;

        // Per-bay placement checking internal intersections so overlapping wing junctions stay clean
        for (let b = 0; b < bayCount; b++) {
          const distAlong = bayCount === 1 ? len * 0.5 : margin + b * step;
          const px = x1 + ex * distAlong;
          const pz = z1 + ez * distAlong;
          const spanW = bayCount > 1 ? Math.min(3.8, step) : Math.min(3.8, len - 1.2);

          if (!isCoveredByOtherPart(pIdx, px + nx * 0.55, pz + nz * 0.55, 1.5)) {
            addC7TallBaseBay(px, pz, BASE_Y + 0.68, BASE_Y + 6.72, 2.05, ex, ez, nx, nz, buckets, false);
          }

          if (!isCoveredByOtherPart(pIdx, px + nx * 0.55, pz + nz * 0.55, 7.15)) {
            buckets.hustWhiteMass.push(
              makeBox(px + nx * 0.09, BASE_Y + 7.12, pz + nz * 0.09, spanW + 0.06, 0.22, 0.18, ex, ez),
            );
          }

          for (let fl = 2; fl < floorCount; fl++) {
            const relY = 7.2 + (fl - 2 + 0.52) * floorH;
            if (isCoveredByOtherPart(pIdx, px + nx * 0.55, pz + nz * 0.55, relY)) continue;
            addC7PunchedWindow(px, BASE_Y + relY, pz, 1.98, 1.88, ex, ez, nx, nz, buckets);
          }
        }
      }
    }
  }

  return solidBlocks;
}

function createC1BreezeLatticeMesh(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(w, h);
  let mat: THREE.MeshStandardMaterial;
  if (typeof document === 'undefined') {
    mat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.65 });
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const cols = 8;
      const cell = canvas.width / cols;
      for (let row = 0; row < cols; row++) {
        for (let col = 0; col < cols; col++) {
          const bx = col * cell;
          const by = row * cell;
          // Recessed square breeze-block shadow cavity + cross-circle cutout motif
          ctx.fillStyle = '#333b45';
          ctx.fillRect(bx + cell * 0.16, by + cell * 0.16, cell * 0.68, cell * 0.68);
          ctx.fillStyle = '#efe9dc';
          ctx.fillRect(bx + cell * 0.43, by + cell * 0.14, cell * 0.14, cell * 0.72);
          ctx.fillRect(bx + cell * 0.14, by + cell * 0.43, cell * 0.72, cell * 0.14);
          ctx.beginPath();
          ctx.arc(bx + cell * 0.5, by + cell * 0.5, cell * 0.21, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#252c35';
          ctx.beginPath();
          ctx.arc(bx + cell * 0.5, by + cell * 0.5, cell * 0.11, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(Math.max(1, Math.round(w / 2.8)), Math.max(1, Math.round(h / 2.8)));
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texture,
      roughness: 0.72,
    });
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(cx, cy, cz);
  return mesh;
}

function createC1HustCrestMesh(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(w, h);
  let mat: THREE.MeshStandardMaterial;
  if (typeof document === 'undefined') {
    mat = new THREE.MeshStandardMaterial({ color: 0xc91f28, roughness: 0.38 });
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const W = canvas.width;
      const H = canvas.height;
      // Split red / cream field + gold border
      ctx.fillStyle = '#c81f27';
      ctx.fillRect(0, 0, W * 0.5, H * 0.78);
      ctx.fillStyle = '#f8f4ea';
      ctx.fillRect(W * 0.5, 0, W * 0.5, H * 0.78);
      // Gold bottom banner ("BÁCH KHOA")
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, H * 0.78, W, H * 0.22);

      // Gold outer border & divider
      ctx.strokeStyle = '#d49b27';
      ctx.lineWidth = 18;
      ctx.strokeRect(9, 9, W - 18, H - 18);

      // Small gold 5-pointed star top-left
      const drawStar = (sx: number, sy: number, rOuter: number, rInner: number, fill: string) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = i % 2 === 0 ? rOuter : rInner;
          const px = sx + Math.cos(ang) * r;
          const py = sy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      };
      drawStar(W * 0.24, H * 0.14, 24, 10, '#facc15');

      // Top-right label ("ĐẠI HỌC")
      ctx.fillStyle = '#c81f27';
      ctx.font = '800 34px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ĐẠI HỌC', W * 0.74, H * 0.14);

      // Iconic stylized HUST compass/caliper + circular gear emblem in center
      ctx.strokeStyle = '#d49b27';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.50, 96, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#d49b27';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(W * 0.55, H * 0.21);
      ctx.lineTo(W * 0.28, H * 0.73);
      ctx.moveTo(W * 0.45, H * 0.21);
      ctx.lineTo(W * 0.58, H * 0.69);
      ctx.stroke();

      // White accent caliper highlight
      ctx.fillStyle = '#d49b27';
      ctx.beginPath();
      ctx.arc(W * 0.50, H * 0.22, 16, 0, Math.PI * 2);
      ctx.fill();

      // Bottom "BÁCH KHOA"
      ctx.fillStyle = '#b91c1c';
      ctx.font = '900 72px "Segoe UI", sans-serif';
      ctx.fillText('BÁCH KHOA', W * 0.5, H * 0.89);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texture,
      roughness: 0.36,
      metalness: 0.08,
    });
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(cx, cy, cz);
  return mesh;
}

function createC1VietnamFlagMesh(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
): THREE.Mesh {
  const geom = new THREE.PlaneGeometry(w, h, 8, 2);
  // Subtle natural breeze wave along X
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const t = (px + w * 0.5) / w;
    pos.setZ(i, Math.sin(t * Math.PI * 1.9) * 0.14 * t);
  }
  geom.computeVertexNormals();
  let mat: THREE.MeshStandardMaterial;
  if (typeof document === 'undefined') {
    mat = new THREE.MeshStandardMaterial({ color: 0xda251d, side: THREE.DoubleSide, roughness: 0.55 });
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 340;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#da251d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffff00';
      ctx.beginPath();
      const sx = canvas.width * 0.5;
      const sy = canvas.height * 0.5;
      const rO = 90;
      const rI = 35;
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? rO : rI;
        const px = sx + Math.cos(ang) * r;
        const py = sy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texture,
      side: THREE.DoubleSide,
      roughness: 0.55,
    });
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(cx + w * 0.5, cy, cz);
  return mesh;
}

/**
 * Builds HUST's iconic Building C1 (Tòa nhà Hành chính C1) & Quảng trường C1 plaza
 * matching real-world campus photography:
 * - Warm cream 4-story flanking lecture/admin wings with cantilevered corridors & rust-red railings
 * - Central entrance portico with wide dark granite steps, flat white canopy & colonnade
 * - Tall perforated concrete breeze-block screen (gạch bông gió) adjacent to the HUST emblem wall
 * - Row of 9 white curved barrel-vault rooftop arches & central tall flagpole with Vietnam flag
 * - Quảng trường C1 circular dark granite fountain basin with water jets, flowerbeds,
 *   "I ❤️ BK" plaza sculpture, and twin-globe campus lamp posts
 */
function buildC1AdminBuilding(
  building: Footprint,
  shape: THREE.Shape,
  origin: XY,
  buckets: GeometryBuckets,
  visualGroup: THREE.Group,
  nav: BuildingNavData,
): THREE.BufferGeometry[] {
  const solidBlocks: THREE.BufferGeometry[] = [];
  const toWorld = (mx: number, my: number): [number, number] => [mx - origin[0], -(my - origin[1])];
  const worldRing = getWorldOuterRing(building.polygons, origin);
  if (worldRing.length < 3) return solidBlocks;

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

  const levels = Math.max(4, building.levels || 4);
  const floorH = (building.height || 14.4) / levels; // ~3.6m
  const mainH = floorH * levels;
  const roofY = BASE_Y + mainH;

  // Detect real HUST C1 coordinates vs unit-test footprints cleanly
  const isRealC1 = building.id === '7f41b2fc-58c3-4b94-be91-f5a3bd2b0c1b-0' || maxX - minX > 120;
  const xStart = isRealC1 ? 116.06 - origin[0] : minX;
  const xEnd = isRealC1 ? 282.23 - origin[0] : maxX;
  const cLeft = isRealC1 ? 184.11 - origin[0] : (minX + maxX) * 0.5 - 9.4;
  const cRight = isRealC1 ? 202.86 - origin[0] : (minX + maxX) * 0.5 + 9.4;
  const centralMidX = (cLeft + cRight) * 0.5;
  const centralW = cRight - cLeft;

  const mainBackZ = isRealC1 ? -(832.50 - origin[1]) : minZ + 2.0;
  const wingRecessFrontZ = isRealC1 ? -(819.25 - origin[1]) : maxZ - 3.6;
  const centralFrontZ = isRealC1 ? -(815.49 - origin[1]) : maxZ;

  // Solid picking block matching full 4-story main footprint
  if (building.parts?.length) {
    for (const part of building.parts) {
      const pShape = polygonShape(part.polygons, origin);
      if (!pShape) continue;
      solidBlocks.push(extrudeShape(pShape, BASE_Y, part.height || mainH));
    }
  } else {
    solidBlocks.push(extrudeShape(shape, BASE_Y, mainH));
  }

  // 1. Rear 1-story north annex if present (X 183..205.5, Y 832.5..844)
  if (isRealC1) {
    const annexMinX = 183.06 - origin[0];
    const annexMaxX = 205.56 - origin[0];
    const annexFrontZ = -(832.53 - origin[1]);
    const annexBackZ = -(844.05 - origin[1]);
    const aw = annexMaxX - annexMinX;
    const ad = annexFrontZ - annexBackZ;
    const acx = (annexMinX + annexMaxX) * 0.5;
    const acz = (annexFrontZ + annexBackZ) * 0.5;
    const annexH = 3.6;
    buckets.hustWhiteMass.push(makeBox(acx, BASE_Y + annexH * 0.5, acz, aw, annexH, ad));
    buckets.hustSubtleCap.push(makeBox(acx, BASE_Y + annexH + 0.14, acz, aw + 0.3, 0.28, ad + 0.3));
    pushRingWalls(rectRing(acx, acz, aw * 0.5, ad * 0.5), BASE_Y, BASE_Y + annexH, nav, 'wall');
  }

  // Helper to build a C1 flanking 4-story wing with genuine recessed South galleries & rust-red railings
  const addC1Wing = (wx1: number, wx2: number, frontZ: number, backZ: number) => {
    const w = wx2 - wx1;
    if (w < 2.0) return;
    const cx = (wx1 + wx2) * 0.5;
    const galleryD = 1.95;
    const coreFrontZ = frontZ - galleryD;
    const coreD = Math.max(4.5, coreFrontZ - backZ);
    const coreCz = (coreFrontZ + backZ) * 0.5;

    // Solid classroom core behind gallery
    buckets.hustWhiteMass.push(makeBox(cx, BASE_Y + mainH * 0.5, coreCz, w, mainH, coreD));
    pushRingWalls(rectRing(cx, coreCz, w * 0.5, coreD * 0.5), BASE_Y, roofY, nav, 'wall');

    // Ground-floor dark plinth band & rear/side mullions
    buckets.hustDarkPlinth.push(makeBox(cx, BASE_Y + 0.24, coreFrontZ + 0.05, w, 0.48, 0.12));

    // Overhanging concrete floor slabs + roof canopy along corridor face
    const slabD = galleryD + 0.35;
    const slabCz = frontZ - slabD * 0.5 + 0.15;
    for (let fl = 1; fl <= levels; fl++) {
      const sy = BASE_Y + fl * floorH;
      const thick = fl === levels ? 0.32 : 0.22;
      buckets.hustWhiteMass.push(makeBox(cx, sy - thick * 0.5, slabCz, w + 0.12, thick, slabD));
      buckets.hustFloorSlice.push(makeBox(cx, sy - thick * 0.5, frontZ + 0.18, w + 0.14, thick * 0.55, 0.08));
    }
    // Roof parapet crest
    buckets.hustWhiteMass.push(makeBox(cx, roofY + 0.36, frontZ + 0.02, w + 0.12, 0.72, 0.26));

    // Slender vertical corridor columns every ~4.3m
    const bayCount = Math.max(2, Math.round(w / 4.35));
    const stepX = w / bayCount;
    for (let b = 0; b <= bayCount; b++) {
      const px = wx1 + b * stepX;
      buckets.hustWhiteMass.push(makeBox(px, BASE_Y + mainH * 0.5, frontZ, 0.34, mainH, 0.34));
    }

    // Recessed classroom windows + rust-red corridor balcony railings on upper floors
    const redRailingMat = new THREE.MeshStandardMaterial({ color: 0xb8443c, roughness: 0.46, metalness: 0.15 });
    for (let fl = 0; fl < levels; fl++) {
      const flBaseY = BASE_Y + fl * floorH;
      for (let b = 0; b < bayCount; b++) {
        const bx = wx1 + (b + 0.5) * stepX;
        const winW = Math.max(1.8, stepX - 0.55);
        addRibbonWindowStrip(bx, flBaseY + 1.85, coreFrontZ + 0.04, winW, 1.85, 3, 1, 0, 0, 1, buckets);
      }
      if (fl >= 1) {
        // Horizontal rust-red corridor railing rails + balusters
        const railH = 1.02;
        const railTopY = flBaseY + railH;
        const topBar = makeBox(cx, railTopY, frontZ + 0.04, w - 0.1, 0.06, 0.07);
        const midBar = makeBox(cx, flBaseY + railH * 0.55, frontZ + 0.04, w - 0.1, 0.04, 0.05);
        const lowBar = makeBox(cx, flBaseY + 0.18, frontZ + 0.04, w - 0.1, 0.05, 0.06);
        visualGroup.add(new THREE.Mesh(topBar, redRailingMat));
        visualGroup.add(new THREE.Mesh(midBar, redRailingMat));
        visualGroup.add(new THREE.Mesh(lowBar, redRailingMat));

        const postCount = Math.max(4, Math.round(w / 1.45));
        for (let p = 0; p <= postCount; p++) {
          const postX = wx1 + 0.2 + ((w - 0.4) * p) / postCount;
          visualGroup.add(
            new THREE.Mesh(makeBox(postX, flBaseY + railH * 0.5, frontZ + 0.04, 0.045, railH, 0.045), redRailingMat),
          );
        }
        // Small warm potted greenery accents along corridor edge (Photo 1)
        for (let b = 0; b < bayCount; b += 2) {
          const gx = wx1 + (b + 0.5) * stepX;
          buckets.hustWarmBrick.push(makeBox(gx, flBaseY + 0.18, frontZ - 0.28, 0.9, 0.26, 0.34));
          buckets.hustPlanterFoliageLight.push(makeBox(gx, flBaseY + 0.38, frontZ - 0.28, 0.82, 0.24, 0.28));
        }
      }
    }

    // Low perimeter foliage bed along the wing ground facade
    if (w > 10) {
      buckets.hustDarkPlinth.push(makeBox(cx, BASE_Y + 0.08, frontZ + 1.05, w - 2.0, 0.22, 1.35));
      buckets.hustPlanterFoliage.push(makeBox(cx, BASE_Y + 0.32, frontZ + 1.05, w - 2.4, 0.34, 1.05));
    }
  };

  if (isRealC1) {
    const westPavEnd = 133.0 - origin[0];
    const eastPavStart = 243.58 - origin[0];
    const pavFrontZ = -(815.14 - origin[1]);
    addC1Wing(xStart, westPavEnd, pavFrontZ, mainBackZ);
    addC1Wing(westPavEnd, cLeft, wingRecessFrontZ, mainBackZ);
    addC1Wing(cRight, eastPavStart, wingRecessFrontZ, mainBackZ);
    addC1Wing(eastPavStart, xEnd, pavFrontZ, mainBackZ);
  } else {
    addC1Wing(xStart, cLeft, wingRecessFrontZ, mainBackZ);
    addC1Wing(cRight, xEnd, wingRecessFrontZ, mainBackZ);
  }

  // 2. Central Entrance Block: Ground Portico + Breeze-Block Screen + HUST Crest Wall
  const groundPlatformTopY = BASE_Y + 0.72;
  const porticoCanopyBotY = BASE_Y + 3.55;
  const porticoCanopyTopY = BASE_Y + 4.18;
  const canopyProj = 2.85;
  const canopyFrontZ = centralFrontZ + canopyProj;

  // Solid vestibule core behind open entrance portico (from Z = centralFrontZ - 3.2 to mainBackZ)
  const lobbyGlassZ = centralFrontZ - 2.75;
  const coreBackD = Math.max(5.0, lobbyGlassZ - mainBackZ);
  const coreBackCz = (lobbyGlassZ + mainBackZ) * 0.5;
  buckets.hustWhiteMass.push(makeBox(centralMidX, BASE_Y + mainH * 0.5, coreBackCz, centralW, mainH, coreBackD));
  pushRingWalls(rectRing(centralMidX, coreBackCz, centralW * 0.5, coreBackD * 0.5), BASE_Y, roofY, nav, 'wall');

  // Ground portico paved terrace + 5 dark-granite stepped entrance stairs
  const stepCount = 5;
  const stepRun = 0.56;
  const stairDepth = stepCount * stepRun;
  const porticoBaseW = centralW + 1.4;
  buckets.hustDarkPlinth.push(
    makeBox(centralMidX, (0.08 + groundPlatformTopY) * 0.5, (lobbyGlassZ + centralFrontZ + 0.4) * 0.5, porticoBaseW, groundPlatformTopY - 0.08, centralFrontZ + 0.4 - lobbyGlassZ),
  );
  const totalRise = groundPlatformTopY - 0.08;
  for (let s = 0; s < stepCount; s++) {
    const syTop = 0.08 + ((s + 1) * totalRise) / stepCount;
    const szFront = centralFrontZ + 0.4 + (stepCount - s) * stepRun;
    const dStep = szFront - (centralFrontZ + 0.4);
    buckets.hustDarkPlinth.push(
      makeBox(centralMidX, (0.08 + syTop) * 0.5, centralFrontZ + 0.4 + dStep * 0.5, porticoBaseW, syTop - 0.08, dStep),
    );
    if (s === 0 || s === 2 || s === 4) {
      const stepEdgeZ = szFront - stepRun * 0.45;
      for (const frac of [-0.3, 0, 0.3]) {
        nav.stepSeats.push({
          x: centralMidX + frac * centralW,
          z: stepEdgeZ,
          seatY: syTop,
          facingYaw: Math.PI,
          kind: 'step',
          label: 'Bậc thềm C1',
        });
      }
    }
  }
  nav.stairRamps.push({
    cx: centralMidX,
    cz: centralFrontZ + 0.4 + stairDepth * 0.5,
    fx: 0,
    fz: -1, // uphill toward North (-Z)
    halfL: stairDepth * 0.5 + 0.25,
    halfW: porticoBaseW * 0.48,
    yLow: 0.08,
    yHigh: groundPlatformTopY,
    floorNum: 0,
    buildingName: 'C1',
    label: 'Bậc sảnh chính C1',
  });
  nav.walkablePolys.push({
    ring: [
      [centralMidX - porticoBaseW * 0.5, lobbyGlassZ + 0.15],
      [centralMidX + porticoBaseW * 0.5, lobbyGlassZ + 0.15],
      [centralMidX + porticoBaseW * 0.5, centralFrontZ + 0.45],
      [centralMidX - porticoBaseW * 0.5, centralFrontZ + 0.45],
    ],
    surfaceY: groundPlatformTopY,
    ceilingY: porticoCanopyBotY,
    floorNum: 1,
    buildingName: 'C1',
  });

  // Wide overhanging flat white portico canopy slab + 4 crisp white square columns
  buckets.hustWhiteMass.push(
    makeBox(
      centralMidX,
      (porticoCanopyBotY + porticoCanopyTopY) * 0.5,
      (centralFrontZ + canopyFrontZ) * 0.5 - 0.3,
      centralW + 2.2,
      porticoCanopyTopY - porticoCanopyBotY,
      canopyProj + 0.9,
    ),
  );
  buckets.hustSubtleCap.push(
    makeBox(centralMidX, porticoCanopyTopY + 0.05, (centralFrontZ + canopyFrontZ) * 0.5 - 0.3, centralW + 2.35, 0.1, canopyProj + 1.0),
  );
  for (const cf of [-0.46, -0.17, 0.17, 0.46]) {
    const px = centralMidX + cf * centralW;
    buckets.hustWhiteMass.push(
      makeBox(px, (groundPlatformTopY + porticoCanopyBotY) * 0.5, centralFrontZ + canopyProj - 0.55, 0.46, porticoCanopyBotY - groundPlatformTopY, 0.46),
    );
    nav.cylinders.push({ x: px, z: centralFrontZ + canopyProj - 0.55, radius: 0.32, yMin: groundPlatformTopY, yMax: porticoCanopyBotY });
  }
  // Recessed glass vestibule double doors
  buckets.hustWindowGlass.push(
    makeBox(centralMidX, (groundPlatformTopY + porticoCanopyBotY) * 0.5, lobbyGlassZ + 0.05, centralW * 0.72, porticoCanopyBotY - groundPlatformTopY - 0.1, 0.1),
  );
  for (const mf of [-0.36, -0.18, 0, 0.18, 0.36]) {
    buckets.hustDarkFrame.push(
      makeBox(centralMidX + mf * centralW, (groundPlatformTopY + porticoCanopyBotY) * 0.5, lobbyGlassZ + 0.09, 0.09, porticoCanopyBotY - groundPlatformTopY, 0.14),
    );
  }

  // Upper central block above portico canopy: Left 2/3 Breeze-block Lattice + Right 1/3 HUST Emblem Wall
  const latticeSplitX = cLeft + centralW * 0.655;
  const upperH = roofY + 0.45 - porticoCanopyTopY;
  const upperMidY = porticoCanopyTopY + upperH * 0.5;
  const centralUpperD = Math.max(0.8, centralFrontZ - lobbyGlassZ);
  const centralUpperCz = (centralFrontZ + lobbyGlassZ) * 0.5;

  // Solid concrete mass behind & around central facade up to roof parapet
  buckets.hustWhiteMass.push(makeBox(centralMidX, upperMidY, centralUpperCz, centralW, upperH, centralUpperD));

  // Left 2/3 (3 vertical breeze-block lattice bays framed by 4 protruding white fins)
  const latticeW = latticeSplitX - cLeft - 0.35;
  const latticeCx = (cLeft + latticeSplitX) * 0.5;
  visualGroup.add(createC1BreezeLatticeMesh(latticeCx, upperMidY, centralFrontZ + 0.06, latticeW, upperH - 0.45));
  for (let i = 0; i <= 3; i++) {
    const finX = cLeft + 0.25 + ((latticeSplitX - cLeft - 0.5) * i) / 3;
    buckets.hustWhiteMass.push(makeBox(finX, upperMidY, centralFrontZ + 0.18, 0.30, upperH, 0.38));
  }
  for (let fl = 2; fl <= levels; fl++) {
    const bandY = BASE_Y + fl * floorH;
    buckets.hustWhiteMass.push(makeBox(latticeCx, bandY, centralFrontZ + 0.14, latticeW + 0.35, 0.22, 0.28));
  }

  // Right 1/3 Clean White Wall + Iconic Vertical Red/White/Gold HUST Emblem Plaque
  const crestW = cRight - latticeSplitX;
  const crestCx = (latticeSplitX + cRight) * 0.5;
  buckets.hustWhiteMass.push(makeBox(crestCx, upperMidY, centralFrontZ + 0.18, crestW, upperH, 0.42));
  const plaqueW = Math.min(4.45, crestW * 0.72);
  const plaqueH = plaqueW * 1.28;
  visualGroup.add(
    createC1HustCrestMesh(crestCx, BASE_Y + 9.85, centralFrontZ + 0.42, plaqueW, plaqueH),
  );

  // 3. Rooftop Row of 9 Curved White Barrel-Vault Arches (Photo 1 signature roofline!)
  const archSpanCount = 9;
  const archGroupW = Math.min(54.0, (xEnd - xStart) * 0.36);
  const archUnitW = archSpanCount > 0 ? archGroupW / archSpanCount : 5.4;
  const archFrontZ = centralFrontZ + 0.15;
  const archBackZ = mainBackZ + 1.2;
  const archDepth = Math.max(4.5, archFrontZ - archBackZ);
  const archBaseY = roofY + 0.55;
  const archRise = 1.42;

  const archShape = new THREE.Shape();
  const halfSpan = archUnitW * 0.5 - 0.10;
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = Math.PI - t * Math.PI * 0.66 - Math.PI * 0.17;
    const x = -halfSpan + t * halfSpan * 2;
    const y = Math.sin(t * Math.PI) * archRise;
    void ang;
    if (i === 0) archShape.moveTo(x, y);
    else archShape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const x = -halfSpan + t * halfSpan * 2;
    const y = Math.sin(t * Math.PI) * archRise - 0.22;
    archShape.lineTo(x, y);
  }
  archShape.closePath();

  const rawVaultGeom = normalizeGeometry(
    new THREE.ExtrudeGeometry(archShape, { depth: archDepth, bevelEnabled: false, curveSegments: 8 }),
  );
  // ExtrudeGeometry goes along +Z from 0..archDepth; position so front sits flush at archFrontZ
  for (let i = 0; i < archSpanCount; i++) {
    const ax = centralMidX - archGroupW * 0.5 + (i + 0.5) * archUnitW;
    const g = rawVaultGeom.clone();
    g.translate(ax, archBaseY, archBackZ);
    buckets.hustWhiteMass.push(g);
    // Support piers under arch spring points
    for (const side of [-1, 1]) {
      if (side === 1 && i < archSpanCount - 1) continue;
      const px = ax + side * (archUnitW * 0.5);
      buckets.hustWhiteMass.push(makeBox(px, roofY + 0.48, (archFrontZ + archBackZ) * 0.5, 0.34, 0.85, archDepth));
    }
  }
  rawVaultGeom.dispose();

  // 4. Rooftop Tall Center Flagpole + Waving Vietnam Flag
  const poleX = centralMidX;
  const poleZ = centralFrontZ - 0.35;
  const poleBotY = roofY + 0.9;
  const poleTopY = poleBotY + 9.2;
  buckets.hustSubtleCap.push(makeCylinder(poleX, (poleBotY + poleTopY) * 0.5, poleZ, 0.08, 0.14, poleTopY - poleBotY, 10));
  buckets.hustBronzeGold.push(makeBox(poleX, poleTopY + 0.14, poleZ, 0.24, 0.28, 0.24));
  visualGroup.add(createC1VietnamFlagMesh(poleX + 0.08, poleTopY - 0.95, poleZ + 0.04, 2.75, 1.82));

  // 5. Quảng trường C1 Plaza Features (Circular Granite Fountain, Flowerbeds, "I ❤️ BK", Twin-Globe Lamp Posts)
  const [fountainX, fountainZ] = isRealC1
    ? toWorld(196.50, 738.83)
    : [centralMidX, centralFrontZ + 76.5];
  const rOuter = 7.75;
  const rInner = 7.12;
  const basinBaseY = 0.08;
  const wallTopY = 0.66;

  // Low outer stepped plinth ring
  buckets.hustSubtleCap.push(
    makeCylinder(fountainX, basinBaseY + 0.08, fountainZ, 8.45, 8.55, 0.16, 40),
  );

  // Granite circular fountain wall with open interior hole
  const ringShape = new THREE.Shape();
  ringShape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
  const ringHole = new THREE.Path();
  ringHole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
  ringShape.holes.push(ringHole);
  const wallRingGeom = normalizeGeometry(
    new THREE.ExtrudeGeometry(ringShape, { depth: wallTopY - basinBaseY, bevelEnabled: false, curveSegments: 36 }),
  );
  wallRingGeom.rotateX(-Math.PI / 2);
  wallRingGeom.translate(fountainX, basinBaseY, fountainZ);
  buckets.hustDarkPlinth.push(wallRingGeom);

  // Stone coping cap rim around top of fountain wall
  const capShape = new THREE.Shape();
  capShape.absarc(0, 0, rOuter + 0.14, 0, Math.PI * 2, false);
  const capHole = new THREE.Path();
  capHole.absarc(0, 0, rInner - 0.10, 0, Math.PI * 2, true);
  capShape.holes.push(capHole);
  const capGeom = normalizeGeometry(
    new THREE.ExtrudeGeometry(capShape, { depth: 0.11, bevelEnabled: false, curveSegments: 36 }),
  );
  capGeom.rotateX(-Math.PI / 2);
  capGeom.translate(fountainX, wallTopY, fountainZ);
  buckets.hustFloorSlice.push(capGeom);

  // Collider cylinder so Street Mode avatar stops smoothly against the circular fountain wall
  nav.cylinders.push({ x: fountainX, z: fountainZ, radius: rOuter + 0.25, yMin: basinBaseY, yMax: wallTopY + 0.4 });

  // Reflective dark teal water surface + central nozzle block + translucent spray jets
  const waterDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(rInner + 0.04, rInner + 0.04, 0.08, 36),
    new THREE.MeshStandardMaterial({ color: 0x16526b, roughness: 0.15, metalness: 0.35 }),
  );
  waterDisc.position.set(fountainX, 0.52, fountainZ);
  visualGroup.add(waterDisc);

  buckets.hustDarkPlinth.push(makeBox(fountainX, 0.62, fountainZ, 1.35, 0.42, 1.35));
  const jetMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.72,
    roughness: 0.2,
  });
  const centerJet = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.45, 10), jetMat);
  centerJet.position.set(fountainX, 1.42, fountainZ);
  visualGroup.add(centerJet);
  for (const ringR of [2.4, 4.8]) {
    const count = ringR < 3 ? 10 : 18;
    for (let k = 0; k < count; k++) {
      const ang = (k * Math.PI * 2) / count;
      const jx = fountainX + Math.cos(ang) * ringR;
      const jz = fountainZ + Math.sin(ang) * ringR;
      buckets.hustDarkFrame.push(makeCylinder(jx, 0.56, jz, 0.06, 0.07, 0.18, 6));
      const jetH = ringR < 3 ? 0.92 : 0.68;
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.11, jetH, 6), jetMat);
      jet.position.set(jx, 0.58 + jetH * 0.5, jz);
      visualGroup.add(jet);
    }
  }

  // Low perimeter green grass & red floral strips behind fountain (strictly clear of benches X=184/208)
  const addPlazaFlowerStrip = (fx: number, fz: number, fw: number, fd: number) => {
    buckets.hustPlanterFoliage.push(makeBox(fx, 0.22, fz, fw, 0.26, fd));
    buckets.hustRedRailing.push(makeBox(fx, 0.37, fz, fw - 0.35, 0.14, fd - 0.35));
  };
  if (isRealC1) {
    const [flX1, flZ1] = toWorld(178.0, 748.5);
    const [flX2, flZ2] = toWorld(215.0, 748.5);
    addPlazaFlowerStrip(flX1, flZ1, 7.2, 2.0);
    addPlazaFlowerStrip(flX2, flZ2, 7.2, 2.0);
  }

  // "I ❤️ BK" plaza sculpture front-left behind fountain (Photo 1)
  const [loveX, loveZ] = isRealC1
    ? toWorld(188.6, 753.8)
    : [fountainX - 6.5, fountainZ - 14.0];
  buckets.hustWhiteMass.push(makeBox(loveX, 0.20, loveZ, 3.05, 0.24, 0.72));
  // White 3D "I"
  buckets.hustWhiteMass.push(makeBox(loveX - 1.08, 0.95, loveZ, 0.24, 1.24, 0.22));
  // Extruded glossy crimson 3D heart
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.34);
  heartShape.bezierCurveTo(-0.08, -0.24, -0.52, 0.04, -0.52, 0.36);
  heartShape.bezierCurveTo(-0.52, 0.62, -0.22, 0.72, 0, 0.46);
  heartShape.bezierCurveTo(0.22, 0.72, 0.52, 0.62, 0.52, 0.36);
  heartShape.bezierCurveTo(0.52, 0.04, 0.08, -0.24, 0, -0.34);
  const heartGeom = normalizeGeometry(
    new THREE.ExtrudeGeometry(heartShape, { depth: 0.24, bevelEnabled: false, curveSegments: 10 }),
  );
  heartGeom.translate(loveX - 0.32, 0.78, loveZ - 0.12);
  buckets.hustRedRailing.push(heartGeom);
  // White 3D "B" and "K"
  buckets.hustWhiteMass.push(makeBox(loveX + 0.38, 0.95, loveZ, 0.18, 1.24, 0.22));
  buckets.hustWhiteMass.push(makeBox(loveX + 0.58, 1.46, loveZ, 0.38, 0.18, 0.22));
  buckets.hustWhiteMass.push(makeBox(loveX + 0.58, 0.95, loveZ, 0.36, 0.16, 0.22));
  buckets.hustWhiteMass.push(makeBox(loveX + 0.58, 0.43, loveZ, 0.38, 0.18, 0.22));
  buckets.hustWhiteMass.push(makeBox(loveX + 0.74, 1.20, loveZ, 0.16, 0.52, 0.22));
  buckets.hustWhiteMass.push(makeBox(loveX + 0.74, 0.69, loveZ, 0.16, 0.52, 0.22));
  buckets.hustWhiteMass.push(makeBox(loveX + 1.02, 0.95, loveZ, 0.18, 1.24, 0.22));
  buckets.hustWhiteMass.push(makeSlopedBeam(loveX + 1.10, 0.95, loveZ, loveX + 1.40, 1.54, loveZ, 0.16, 0.20));
  buckets.hustWhiteMass.push(makeSlopedBeam(loveX + 1.10, 0.95, loveZ, loveX + 1.42, 0.36, loveZ, 0.16, 0.20));
  pushRingWalls(rectRing(loveX + 0.15, loveZ, 1.65, 0.45), 0.08, 1.7, nav, 'wall');

  // Classic twin-globe dark-green campus lamp posts around Quảng trường C1
  const globeMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.42,
    roughness: 0.25,
  });
  const lampPositions: [number, number][] = isRealC1
    ? [
        toWorld(182.8, 751.5),
        toWorld(210.2, 751.5),
        toWorld(185.6, 767.5),
        toWorld(207.4, 767.5),
        toWorld(185.6, 797.5),
        toWorld(207.4, 797.5),
      ]
    : [
        [centralMidX - 10, fountainZ + 12],
        [centralMidX + 10, fountainZ + 12],
      ];
  for (const [lx, lz] of lampPositions) {
    buckets.hustPlanterFoliage.push(makeCylinder(lx, 1.85, lz, 0.065, 0.09, 3.55, 8));
    buckets.hustDarkPlinth.push(makeCylinder(lx, 0.25, lz, 0.14, 0.18, 0.36, 8));
    buckets.hustPlanterFoliage.push(makeBox(lx, 3.52, lz, 0.88, 0.06, 0.06));
    for (const gxOff of [-0.38, 0.38]) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), globeMat);
      globe.position.set(lx + gxOff, 3.70, lz);
      visualGroup.add(globe);
    }
    nav.cylinders.push({ x: lx, z: lz, radius: 0.24, yMin: 0.08, yMax: 2.5 });
  }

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
  navData: BuildingNavData;
  pickBuilding(
    raycaster: THREE.Raycaster,
  ): { building: Footprint; index: number; point: THREE.Vector3 } | null;
  createSelectionFrame(building: Footprint): THREE.Group;
  dispose(): void;
}

const EXCLUDED_BUILDING_IDS = new Set(['2c20e477-af2f-4cb7-81df-3fedda733699-0']);

export function buildBuildingsLayer(buildings: Footprint[], origin: XY): BuildingsLayerResult {
  const visualGroup = new THREE.Group();
  const badgeGroup = new THREE.Group();
  const navData: BuildingNavData = {
    walkablePolys: [],
    stairRamps: [],
    wallSegments: [],
    cylinders: [],
    stepSeats: [],
    basementCutouts: [],
  };

  const buckets: GeometryBuckets = {
    genericMass: [],
    hustWhiteMass: [],
    hustFloorSlice: [],
    hustSubtleCap: [],
    hustRedRailing: [],
    hustCorridorShadow: [],
    hustWindowGlass: [],
    hustParkingFloor: [],
    hustDarkFrame: [],
    hustWarmBrick: [],
    hustBronzeGold: [],
    hustLibraryBlue: [],
    hustDarkPlinth: [],
    hustPlanterFoliage: [],
    hustPlanterFoliageLight: [],
    hustBasementLight: [],
    hustHazardYellow: [],
  };

  const pickingGeometries: THREE.BufferGeometry[] = [];
  const triangleCounts: { count: number; buildingIndex: number }[] = [];
  // Store exact 3D solid blocks per building so selection frame hugs the exact building mass
  const buildingBlocksMap = new Map<Footprint, THREE.BufferGeometry[]>();

  buildings.forEach((building, index) => {
    if (building.id && EXCLUDED_BUILDING_IDS.has(building.id)) return;
    const shape = polygonShape(building.polygons, origin);
    if (!shape) return;
    const height = building.height || 9;
    const solidBlocks: THREE.BufferGeometry[] = [];
    const nameKey = (building.name || '').trim();

    if (!building.isHust) {
      const blockGeom = extrudeShape(shape, BASE_Y, height);
      buckets.genericMass.push(blockGeom.clone());
      solidBlocks.push(blockGeom);
      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length >= 3) pushRingWalls(worldRing, BASE_Y, BASE_Y + height, navData, 'wall');
    } else if (building.archetype === 'hust_library') {
      const libBlocks = buildSymbolicLibrary(building, origin, buckets, visualGroup, navData);
      solidBlocks.push(...libBlocks);
      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length >= 3) pushRingWalls(worldRing, BASE_Y, BASE_Y + height, navData, 'wall');
    } else if (nameKey === 'C7') {
      solidBlocks.push(...buildC7ModernBuilding(building, shape, origin, buckets, visualGroup, navData));
    } else if (nameKey === 'C1') {
      solidBlocks.push(...buildC1AdminBuilding(building, shape, origin, buckets, visualGroup, navData));
    } else if (building.parts?.length) {
      // Multi-part HUST buildings (C7, Nhà B1, C1, KTX B7): render exact stepped part blocks + horizontal slices
      const baseH = building.archetype === 'hust_c1_admin' ? 3.6 : 3.6;
      const baseGeom = extrudeShape(shape, BASE_Y, baseH);
      buckets.hustWhiteMass.push(baseGeom.clone());
      solidBlocks.push(baseGeom);
      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length >= 3) pushRingWalls(worldRing, BASE_Y, BASE_Y + height, navData, 'wall');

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
    } else if (nameKey === 'D3-5' || nameKey === 'D35') {
      // D3-5: Hollow open-air 1st-floor pilotis + open stepped staircases at both ends + NO East railings
      const d35Blocks = buildD35HollowGroundBuilding(building, shape, origin, buckets, navData, visualGroup);
      solidBlocks.push(...d35Blocks);
    } else if (D_CLUSTER_NAMES.has(nameKey) || C_CORRIDOR_NAMES.has(nameKey) || isCClusterSpineConnector(building)) {
      // HUST D-cluster lecture halls (D3, D5, D7, D9) & C-cluster near C1 (C3, C4, C4b, C5, C10, C10b + spine wings):
      // genuine 3D recessed walkable corridors (1.85m deep), bright white frame + translucent glass + crimson-red railings
      const dBlocks = buildDCorridorBuilding(building, origin, buckets, navData, visualGroup);
      solidBlocks.push(...dBlocks);
    } else {
      // Other HUST buildings (D4, D6, D8, C2-C10, Dorms, etc.):
      // Clean white block + symbolic horizontal floor slices along facades
      const levels = building.levels || Math.max(1, Math.round(height / 3.6));
      const blockGeom = extrudeShape(shape, BASE_Y, height);
      buckets.hustWhiteMass.push(blockGeom.clone());
      solidBlocks.push(blockGeom);

      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length >= 3) {
        pushRingWalls(worldRing, BASE_Y, BASE_Y + height, navData, 'wall');
        if (levels >= 2) {
          addSymbolicFloorSlices(worldRing, levels, height, buckets.hustFloorSlice, 6.0);
        }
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
    { key: 'hustWhiteMass', params: { color: 0xffffff, emissive: 0x161a20, roughness: 0.46, metalness: 0.02 } },
    { key: 'hustFloorSlice', params: { color: 0xcbd5e1, roughness: 0.42, metalness: 0.08 } },
    { key: 'hustSubtleCap', params: { color: 0xebeef2, emissive: 0x12151a, roughness: 0.62 } },
    { key: 'hustRedRailing', params: { color: 0xb92b2b, roughness: 0.42, metalness: 0.25 } },
    { key: 'hustCorridorShadow', params: { color: 0xe6ecf2, emissive: 0x1a2028, roughness: 0.82 } },
    {
      key: 'hustWindowGlass',
      params: {
        color: 0xdaf0fc,
        emissive: 0x3b5870,
        emissiveIntensity: 0.28,
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.68,
      },
    },
    { key: 'hustParkingFloor', params: { color: 0xe5d8bd, emissive: 0x14120e, roughness: 0.86 } },
    { key: 'hustDarkFrame', params: { color: 0x414b59, roughness: 0.5, metalness: 0.25 } },
    { key: 'hustWarmBrick', params: { color: 0xd4aa6a, emissive: 0x161108, roughness: 0.86 } },
    { key: 'hustBronzeGold', params: { color: 0xc29b57, emissive: 0x241a08, roughness: 0.34, metalness: 0.58 } },
    { key: 'hustLibraryBlue', params: { color: 0x244c8f, emissive: 0x0a1730, roughness: 0.42, metalness: 0.12 } },
    { key: 'hustDarkPlinth', params: { color: 0x2a3038, roughness: 0.68, metalness: 0.1 } },
    { key: 'hustPlanterFoliage', params: { color: 0x2f6e31, emissive: 0x0b1c0c, roughness: 0.88 } },
    { key: 'hustPlanterFoliageLight', params: { color: 0x4b8f3e, emissive: 0x10220d, roughness: 0.84 } },
    {
      key: 'hustBasementLight',
      params: { color: 0xfefce8, emissive: 0xfef08a, emissiveIntensity: 0.85, roughness: 0.35 },
    },
    { key: 'hustHazardYellow', params: { color: 0xeab308, emissive: 0x241a02, roughness: 0.55 } },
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
    navData,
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
      const disposeGroup = (grp: THREE.Group) => {
        grp.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (!mat) continue;
              if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
              mat.dispose();
            }
          }
        });
      };
      disposeGroup(visualGroup);
      disposeGroup(badgeGroup);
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
