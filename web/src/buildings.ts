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
      my > maxY - 5.1 &&
      ((mx > maxX - 17.5 && mx < maxX - 3.2) || mx < minX + 12.0)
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
    if (maxY - minY > 15.5 && maxX - minX > 45 && mx < minX + 12.6 && my > maxY - 3.5) {
      return 'stair';
    }
    // North courtyard-facing side is open corridor
    if (ony > 0.5) return 'corridor';
    return 'wall';
  }

  if (nameKey === 'D7') {
    // Only the NW courtyard-facing diagonal (and West-North return) has open corridor
    if ((ony > 0.4 && onx < -0.2) || (ony > 0.7 && mx < minX + 12.0)) {
      return 'corridor';
    }
    return 'wall';
  }

  if (nameKey === 'D9') {
    // NW stair tower bay & SE stair tower bay are enclosed stairwells
    if (maxX - minX > 60) {
      if (mx < minX + 13.0 && my > maxY - 7.0) return 'stair';
      if (mx > maxX - 13.0 && my < minY + 7.0) return 'stair';
    }
    // North corridor + NE returns
    if (ony > 0.5) return 'corridor';
    if (Math.abs(onx) > 0.5 && my > minY + 15.0 && len < 9.0) {
      return 'corridor';
    }
    return 'wall';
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
    if (len < 12.0) continue;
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
    if (maxX - curr[0] > 1.8 && maxX - curr[0] < 6.5 && curr[1] - minZ > 1.8 && curr[1] - minZ < 6.5) {
      const l1 = Math.hypot(curr[0] - prev[0], curr[1] - prev[1]);
      const l2 = Math.hypot(next[0] - curr[0], next[1] - curr[1]);
      if (l1 >= 2.0 && l1 <= 6.5 && l2 >= 2.0 && l2 <= 6.5) {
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
  buildingName: string;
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
      // Real OSM D3: straight rectangular classrooms separated by a wide 2.8m N-S connector corridor
      // at X in [413.4, 416.2] linking D3 North corridor straight into D3-5 West corridor.
      // Main North corridor runs straight at Y in [580.6, 582.8] right behind the NE enclosed stairwell!
      const westCore = rectXY(minX + 0.25, 568.92, 413.40, 580.60);
      const eastCore = rectXY(417.00, 568.92, maxX - 0.25, 580.60);
      // Enclosed NE stairwell sits strictly in the East (red-marked) portion X in [416.25, 425.45],
      // leaving the West (cyan-marked) bay X in [412.18, 416.25] completely OPEN with red railings
      // looking straight through the D3 <-> D3-5 connector corridor!
      const neStair: StairwellSpec = {
        cx: 420.85,
        cy: 584.50,
        tx: 1,
        ty: 0,
        nx: 0,
        ny: 1,
        shaftW: 9.2,
        shaftD: 3.40,
        corridorSideWall: true, // solid white wall enclosing stairwell on corridor side (no red railing bars)
        flipFlights: true,      // ascend on right-hand side (+Z / -n) when entering to climb East
        openEntryEnd: true,     // leave the West entry/exit mouth completely open (3-wall stairwell)
        buildingName: 'D3',
      };
      const nwStair: StairwellSpec = {
        cx: 361.75,
        cy: 585.60,
        tx: -1, // lower flight climbs West (-X), upper return comes East (+X) — mirror of neStair
        ty: 0,
        nx: 0,
        ny: 1,
        shaftW: 9.2,
        shaftD: 4.40,
        corridorSideWall: true, // solid white corridor wall along flights (X in [357.15, 364.21])
        flipFlights: true,      // mirror symmetry: South (-n) lane ascends West, North (+n) returns East
        openEntryEnd: true,     // open East (-t) entry mouth + shortened North wall matching neStair
        buildingName: 'D3',
      };
      return { classroomCoresXY: [westCore, eastCore], stairwells: [neStair, nwStair] };
    }
    // Simple synthetic rectangular D3 (e.g., unit test)
    return {
      classroomCoresXY: [rectXY(minX + 0.1, minY + 0.1, maxX - 0.1, maxY - 2.1)],
      stairwells: [],
    };
  }

  if (nameKey === 'D3-5' || nameKey === 'D35') {
    if (spanY > 24 && outerXY.length > 4) {
      // Real OSM D3-5: Floors 2..5 have crisp rectangular classroom blocks (widened West corridor X in [413.5, 417.0]
      // matching both D3 connector and D5 N-S NE stairwell), plus compact WC block at SE facing the corridor.
      const mainCore = rectXY(417.00, 540.45, maxX - 0.18, maxY - 0.12);
      const wcCore: XY[] = [
        [417.00, 530.05],
        [422.15, 530.05],
        [422.15, 532.95],
        [424.20, 532.95],
        [424.20, 536.92],
        [426.42, 536.92],
        [426.42, 540.45],
        [417.00, 540.45],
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
      // Real OSM D5: crisp rectangular classroom blocks up to X=412.80, unobstructed 2.2m straight North corridor,
      // NW open-entry stairwell on West end, and N-S open-entry NE stairwell inline with D3-5 corridor.
      const mainCore = rectXY(minX + 0.2, 523.60, 412.80, 534.60);
      const nwStair: StairwellSpec = {
        cx: 361.30,
        cy: 538.55,
        tx: -1, // lower flight climbs West (-X), returns East (+X) matching D3 nwStair
        ty: 0,
        nx: 0,
        ny: 1,
        shaftW: 9.2,
        shaftD: 3.25,
        corridorSideWall: true,
        flipFlights: true,
        openEntryEnd: true,
        buildingName: 'D5',
      };
      const neCornerStair: StairwellSpec = {
        cx: 414.85,
        cy: 529.10,
        tx: 0,
        ty: -1, // walk straight South from D3-5 corridor straight onto/up D5 NE stairs
        nx: 1,
        ny: 0,  // +n East outer wall (X=416.75), -n West wall against D5 classrooms (X=412.95)
        shaftW: 11.0,
        shaftD: 3.80,
        corridorSideWall: true,
        flipFlights: true,      // right-hand (-n / West) lane ascends South, left-hand (+n / East) returns North
        openEntryEnd: true,     // open North (-t) entry mouth facing straight into D3-5 corridor
        keepOuterWallFull: true, // keep East exterior wall full length up to Y=534.60 meeting D3-5 WC
        buildingName: 'D5',
      };
      return { classroomCoresXY: [mainCore], stairwells: [nwStair, neCornerStair] };
    }
    return {
      classroomCoresXY: [rectXY(minX + 0.1, minY + 0.1, maxX - 0.1, maxY - 2.1)],
      stairwells: [],
    };
  }

  if (nameKey === 'D9' && spanX > 60 && outerXY.length > 4) {
    // Real OSM D9: clean oriented rectangular classroom blocks aligned to D9's true axis (~ -3 deg),
    // unobstructed straight North corridor + East hallway return, and BOTH NW & SE enclosed stairwells!
    const d9Cx = 302.81;
    const d9Cy = 472.59;
    const ux = 0.9986;
    const uy = -0.0525;
    const vx = 0.0525;
    const vy = 0.9986;
    const mainCore = orientedRectXY(d9Cx, d9Cy, ux, uy, vx, vy, -44.8, 32.6, -10.0, 1.50);
    const eastCore = orientedRectXY(d9Cx, d9Cy, ux, uy, vx, vy, 32.6, 41.5, -7.4, 4.20);
    const toMap = (u: number, v: number): [number, number] => [d9Cx + ux * u + vx * v, d9Cy + uy * u + vy * v];
    const [nwCx, nwCy] = toMap(-39.3, 6.2);
    const [seCx, seCy] = toMap(38.2, -9.9);
    const nwStair: StairwellSpec = {
      cx: nwCx,
      cy: nwCy,
      tx: -ux,
      ty: -uy,
      nx: vx,
      ny: vy, // outer wall North (+v); open doorway South (-v) directly onto North corridor
      shaftW: 10.4,
      shaftD: 4.4,
      buildingName: 'D9',
    };
    const seStair: StairwellSpec = {
      cx: seCx,
      cy: seCy,
      tx: -ux,
      ty: -uy,
      nx: -vx,
      ny: -vy, // outer wall South (-v); open doorway North (+v) onto East hallway return
      shaftW: 10.2,
      shaftD: 4.2,
      buildingName: 'D9',
    };
    return { classroomCoresXY: [mainCore, eastCore], stairwells: [nwStair, seStair] };
  }

  return null;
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
  const entryLen = Math.min(2.35, Math.max(1.85, spec.shaftW * 0.22));
  const midLen = Math.min(1.65, Math.max(1.35, spec.shaftW * 0.16));
  const entryStart = -halfW + wallT;
  const entryEnd = entryStart + entryLen;
  const midEnd = halfW - wallT;
  const midStart = midEnd - midLen;
  const flightSpan = Math.max(2.0, midStart - entryEnd);
  const stepsPerFlight = 7;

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
  // Right (+t) and optional Left (-t) solid opaque enclosing end walls
  for (const side of spec.openEntryEnd ? [1] : [-1, 1]) {
    const endCx = shaftCx + tx * (side * (halfW - wallT * 0.5));
    const endCz = shaftCz + tz * (side * (halfW - wallT * 0.5));
    buckets.hustWhiteMass.push(
      makeBox(endCx, BASE_Y + totalHeight * 0.5, endCz, wallT, totalHeight, spec.shaftD, tx, tz),
    );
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
      { x1: orX, z1: orZ, x2: irX, z2: irZ, yMin: BASE_Y, yMax: BASE_Y + totalHeight, kind: 'wall' },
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
    if (!spec.openEntryEnd) {
      nav.wallSegments.push({ x1: olX, z1: olZ, x2: ilX, z2: ilZ, yMin: BASE_Y, yMax: BASE_Y + totalHeight, kind: 'wall' });
    }
  }

  // 4. Solid entry landing + ascending concrete switchback stair flights (Floor 1 -> 2 -> ... -> N)
  const laneDepth = Math.max(1.05, (spec.shaftD - 2 * wallT) * 0.45);
  const laneSign = spec.flipFlights ? -1 : 1;
  const outerLaneOff = laneSign * (spec.shaftD - 2 * wallT) * 0.24;
  const innerLaneOff = -laneSign * (spec.shaftD - 2 * wallT) * 0.24;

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
      // Lower flight ramp: climbs +t on outer lane (+n) from baseY -> midY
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
        label: `Cầu thang ${spec.buildingName}`,
      });
      // Upper return flight ramp: climbs -t on inner lane (-n) from midY -> topY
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

    // Rooftop white parapet rim along every exterior edge (skip across D5 <-> D3-5 open junction)
    if (!(nameKey === 'D5' && role === 'corridor' && -nz > 0.5 && midMapX > 413.42)) {
      const parapetIn = role === 'wall' ? 0.0 : -0.16;
      buckets.hustWhiteMass.push(
        makeBox(
          midX + nx * parapetIn,
          BASE_Y + totalHeight + 0.26,
          midZ + nz * parapetIn,
          len + 0.12,
          0.52,
          0.30,
          tx,
          tz,
        ),
      );
      buckets.hustSubtleCap.push(
        makeBox(
          midX + nx * parapetIn,
          BASE_Y + totalHeight + 0.54,
          midZ + nz * parapetIn,
          len + 0.16,
          0.08,
          0.34,
          tx,
          tz,
        ),
      );
    }

    if (role === 'stair') {
      // Enclosed stairwell towers are built explicitly by addEnclosedSwitchbackStairwell
      // with solid exterior walls + glass stairwell windows + floor-slab cut-out openings.
      continue;
    }

    const bayCount = Math.max(1, Math.round(len / 4.3));
    const bayLen = len / bayCount;

    if (role === 'wall') {
      // Non-corridor classroom exterior: NO corridor, NO red railings — only clean white floor bands & pilasters
      for (let f = startFloor; f < floors; f++) {
        const colBottomY = BASE_Y + f * floorH;
        buckets.hustWhiteMass.push(
          makeBox(midX + nx * 0.04, colBottomY + floorH - 0.14, midZ + nz * 0.04, len + 0.08, 0.28, 0.10, tx, tz),
        );
        for (let b = 0; b <= bayCount; b++) {
          const s = b * bayLen;
          const cxCol = x1 + tx * s;
          const czCol = z1 + tz * s;
          if (f === 0 && hollowX && Math.abs(cxCol - hollowX.cx) < hollowX.halfW - 0.1) {
            continue;
          }
          // Keep D3 -> D3-5 connector corridor opening (map X in [413.2, 417.2]) clear of pilasters on all floors
          if (nameKey === 'D3' && nz > 0.5 && cxCol + ox > 413.2 && cxCol + ox < 417.2) {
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

        const rx = bx + nx * railOffset;
        const rz = bz + nz * railOffset;
        if (nav) {
          const halfBay = corrBayLen * 0.5;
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
          makeBox(rx, floorY + 1.06, rz, bayInnerW, 0.085, 0.085, tx, tz),
          makeBox(rx, floorY + 0.18, rz, bayInnerW, 0.055, 0.06, tx, tz),
        );
        for (const barY of [0.48, 0.78]) {
          buckets.hustRedRailing.push(
            makeBox(rx, floorY + barY, rz, bayInnerW, 0.036, 0.045, tx, tz),
          );
        }
        const stanchions = bayInnerW > 2.2 ? [-0.46, 0, 0.46] : [-0.44, 0.44];
        for (const postFrac of stanchions) {
          const ps = postFrac * bayInnerW;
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
    dists.push(role === 'corridor' ? 1.85 : role === 'stair' ? 2.6 : 0.0);
  }
  return dists;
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
): THREE.BufferGeometry[] {
  const nameKey = (building.name || '').trim();
  const isD3 = nameKey === 'D3';
  const isD5 = nameKey === 'D5';
  const height = building.height || 18;
  const levels = building.levels || Math.max(2, Math.round(height / 3.6));
  const floorH = height / levels;
  const solidBlocks: THREE.BufferGeometry[] = [];

  const outerXY = simplifyCollinearXY(building.polygons[0] || []);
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
  const holeMapRings: XY[][] = [];
  const holeWorldRings: [number, number][][] = [];
  if (plan) {
    for (const st of plan.stairwells) {
      const { holeMapXY, holeWorldXZ } = addEnclosedSwitchbackStairwell(st, origin, levels, height, buckets, nav);
      holeMapRings.push(holeMapXY);
      holeWorldRings.push(holeWorldXZ);
    }
  }
  const upperSlabShape =
    holeMapRings.length > 0 && outerXY.length >= 3
      ? polygonShapeWithHoles(outerXY, holeMapRings, origin) ?? outerShape
      : outerShape;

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
    if (outerWorldRing.length >= 3) {
      nav.walkablePolys.push({
        ring: outerWorldRing,
        holes: holeWorldRings.length > 0 ? holeWorldRings : undefined,
        surfaceY: BASE_Y + f * floorH + 0.16,
        ceilingY: BASE_Y + (f + 1) * floorH - 0.14,
        floorNum: f + 1,
        buildingName: nameKey,
      });
    }
  }
  buckets.hustWhiteMass.push(extrudeShape(outerShape, BASE_Y + height - 0.18, 0.36));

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

  // 3b. Explicit NE/NW open balcony railings & corridor end railings for D3 and D5 (matching 3-wall open-entry stairs)
  const isRealD3 = isD3 && outerXY.length > 4 && bbox.maxX - bbox.minX > 55;
  const isRealD5 = nameKey === 'D5' && outerXY.length > 4 && bbox.maxX - bbox.minX > 45;
  if (isRealD3 || isRealD5) {
    const [ox, oy] = origin;
    const addMultiFloorRailingSpan = (
      mx1: number,
      my1: number,
      mx2: number,
      my2: number,
      withEndColAtStart = false,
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
      for (let f = 0; f < levels; f++) {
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

    if (isRealD3) {
      // NE open balcony: North front edge + West return edge on all 5 floors (looking straight down D3-5 corridor!)
      addMultiFloorRailingSpan(412.35, 586.30, 418.42, 586.30, true);
      addMultiFloorRailingSpan(412.35, 582.80, 412.35, 586.30, false);

      // Short East-end corridor railing across all 5 floors (X=428.95, Y in [580.60, 582.50])
      addMultiFloorRailingSpan(428.95, 582.48, 428.95, 580.60, true);

      // Mirror NW open balcony + short West-end corridor railing matching NE
      addMultiFloorRailingSpan(364.18, 587.85, 368.20, 587.85, false);
      addMultiFloorRailingSpan(368.20, 587.85, 368.20, 583.10, true);
      addMultiFloorRailingSpan(357.12, 580.60, 357.12, 583.40, false);
    }

    if (isRealD5) {
      // D5 NW open balcony + short West-end corridor railing matching D3 NW (D5 NE stairwell left untouched!)
      addMultiFloorRailingSpan(363.72, 540.15, 368.38, 540.15, false);
      addMultiFloorRailingSpan(368.38, 540.15, 368.38, 536.96, true);
      addMultiFloorRailingSpan(356.60, 534.60, 356.60, 536.96, false);
    }
  }

  // 4. D5 central North protruding porch (3-sided steps + flat white canopy on 2 round columns, solid classroom wall behind)
  if (d5Porch) {
    const deckH = 0.85;
    const topDeckW = 6.8;
    const protrude = 3.6;
    addWrapAround3SideSteps(d5Porch.cx, d5Porch.cz, -1, topDeckW, protrude, deckH, 5, buckets, nav, 'bậc thềm trước D5');
    solidBlocks.push(makeBox(d5Porch.cx, BASE_Y + deckH * 0.5, d5Porch.cz - protrude * 0.5, topDeckW, deckH, protrude));

    const canopyW = 9.2;
    const canopyD = protrude + 0.85;
    const canopyThick = 0.60;
    const canopyY = BASE_Y + floorH + 0.22;
    const canopyGeom = makeBox(d5Porch.cx, canopyY, d5Porch.cz - canopyD * 0.5, canopyW, canopyThick, canopyD);
    buckets.hustWhiteMass.push(canopyGeom.clone());
    solidBlocks.push(canopyGeom);

    const colH = canopyY - canopyThick * 0.5 - (BASE_Y + deckH);
    const colCenterY = BASE_Y + deckH + colH * 0.5;
    for (const side of [-1, 1]) {
      const colX = d5Porch.cx + side * 2.95;
      const colZ = d5Porch.cz - (protrude - 0.35);
      buckets.hustWhiteMass.push(makeCylinder(colX, colCenterY, colZ, 0.38, 0.43, colH, 14));
      nav.cylinders.push({ x: colX, z: colZ, radius: 0.44, yMin: BASE_Y + deckH, yMax: canopyY });
    }
  }

  // 5. D3 special entrance features (hollow center lobby, 3-sided wrap-around steps North & South, NE corner steps)
  if (isD3 && anchor) {
    const { cx, cz: zNorth } = anchor;
    const zSouth = findOppositeSouthWallZ(outerWorldRing, cx, zNorth);
    const bldgDepth = Math.max(8.0, zSouth - zNorth);
    const deckH = 0.85;
    const topDeckW = 6.8;
    const northProtrude = 4.2;
    const southProtrude = 1.6;

    // 5a. North front 3-sided wrap-around steps + protruding flat white canopy on 2 round columns
    addWrapAround3SideSteps(cx, zNorth, -1, topDeckW, northProtrude, deckH, 5, buckets, nav, 'bậc thềm trước D3');
    solidBlocks.push(makeBox(cx, BASE_Y + deckH * 0.5, zNorth - northProtrude * 0.5, topDeckW, deckH, northProtrude));

    const canopyW = 9.4;
    const canopyD = northProtrude + 0.85;
    const canopyThick = 0.64;
    const canopyY = BASE_Y + floorH + 0.24;
    const canopyGeom = makeBox(cx, canopyY, zNorth - canopyD * 0.5, canopyW, canopyThick, canopyD);
    buckets.hustWhiteMass.push(canopyGeom.clone());
    solidBlocks.push(canopyGeom);

    const colH = canopyY - canopyThick * 0.5 - (BASE_Y + deckH);
    const colCenterY = BASE_Y + deckH + colH * 0.5;
    for (const side of [-1, 1]) {
      const colX = cx + side * 2.95;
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
    const baseW = Math.min(2.2, neCorner.widthX - 0.4);
    const baseD = Math.min(2.2, neCorner.depthZ - 0.4);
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
      const { holeMapXY, holeWorldXZ } = addEnclosedSwitchbackStairwell(st, origin, levels, height, buckets, nav);
      holeMapRings.push(holeMapXY);
      holeWorldRings.push(holeWorldXZ);
    }
  }
  const upperSlabShape =
    holeMapRings.length > 0 && outerXY.length >= 3
      ? polygonShapeWithHoles(outerXY, holeMapRings, origin) ?? outerShape
      : outerShape;

  // Picking/selection block covers upper floors (Floors 2..N) cleanly while keeping Floor 1 hollow
  solidBlocks.push(extrudeShape(outerShape, BASE_Y + floorH, Math.max(3.0, height - floorH)));

  // Cantilevered corridor floor slabs WITH stairwell cut-outs (Floors 2..N) + solid roof slab
  for (let f = 1; f < levels; f++) {
    buckets.hustWhiteMass.push(extrudeShape(upperSlabShape, BASE_Y + f * floorH - 0.14, 0.30));
    if (worldRing.length >= 3) {
      nav.walkablePolys.push({
        ring: worldRing,
        holes: holeWorldRings.length > 0 ? holeWorldRings : undefined,
        surfaceY: BASE_Y + f * floorH + 0.16,
        ceilingY: BASE_Y + (f + 1) * floorH - 0.14,
        floorNum: f + 1,
        buildingName: 'D3-5',
      });
    }
  }
  buckets.hustWhiteMass.push(extrudeShape(outerShape, BASE_Y + height - 0.18, 0.36));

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
        const doorX = 416.98 - ox;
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
  // - Extended North & South stepped landings reaching the round columns (North connects seamlessly to D3 Floor 1 corridor!)
  // - Enclosed Floor-1 service/office room on the South-East (East/left in view toward D5) blocking sightline to Phố TĐN
  // - Open columned shelter on North/West side (no static bikes)
  const landingH = 0.85;
  const stepCount = 5;
  const stepTread = 0.36;
  const stepRise = landingH / stepCount;
  const runLen = stepCount * stepTread;

  const northLandingD = Math.min(4.8, spanZ * 0.14);
  const southLandingD = Math.min(6.8, spanZ * 0.20);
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

  // 2a. Enclosed Floor-1 East-side room strictly inside D3-5's stepped footprint (map Y >= 540.5 for main bay,
  //     plus flush SE wing X <= 422.15 for Y in [530.2, 540.5] so NOTHING protrudes past the stepped facade!)
  const hasEastGroundRoom = spanZ > 24 && spanX > 10 && outerXY.length > 4;
  const roomX0 = cx - 0.15;
  const roomX1 = maxX - 0.18;
  const roomZ0 = czMid - 2.0; // extends Northward past the 2nd column row beside the extended South landing
  const roomZ1 = Math.min(maxZ - 0.20, -(540.50 - origin[1])); // flush with D3-5's main East wall (map Y >= 540.5)
  if (hasEastGroundRoom) {
    const rw = roomX1 - roomX0;
    const rd = Math.max(2.0, roomZ1 - roomZ0);
    const rcx = (roomX0 + roomX1) * 0.5;
    const rcz = (roomZ0 + roomZ1) * 0.5;
    // Solid crisp white room volume on Floor 1 (main bay)
    buckets.hustWhiteMass.push(makeBox(rcx, BASE_Y + floorH * 0.5, rcz, rw, floorH, rd));
    const roomRing = rectRing(rcx, rcz, rw * 0.5, rd * 0.5);
    pushRingWalls(roomRing, BASE_Y, BASE_Y + floorH, nav, 'wall');
    // Flush stepped South-East room strictly filling all 3 stepped offsets on Floor 1 (Y in [530.05, 540.50])
    const seRoomMapX0 = Math.min(roomX0 + origin[0], 419.5);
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
    // Bright white-framed translucent glass windows & doorway on the West (-X) and North (-Z) walls facing the hall
    const winH = Math.max(1.4, floorH - 1.55);
    const winY = BASE_Y + 1.05 + winH * 0.5;
    // West wall glass windows
    const westWinCount = Math.max(2, Math.round((rd - 2.4) / 3.4));
    const westBay = (rd - 1.6) / westWinCount;
    for (let i = 0; i < westWinCount; i++) {
      const wz = roomZ0 + 0.8 + (i + 0.5) * westBay;
      const ww = Math.max(1.2, westBay - 0.55);
      buckets.hustWindowGlass.push(makeBox(roomX0 - 0.03, winY, wz, 0.07, winH, ww));
      buckets.hustWhiteMass.push(
        makeBox(roomX0 - 0.04, winY + winH * 0.5, wz, 0.09, 0.08, ww + 0.12),
        makeBox(roomX0 - 0.04, winY - winH * 0.5, wz, 0.09, 0.08, ww + 0.12),
        makeBox(roomX0 - 0.04, winY, wz, 0.09, winH, 0.07),
      );
    }
    // North wall glass doorway + window facing open parking hall
    const nwSpan = Math.max(1.8, rw - 1.8);
    buckets.hustWindowGlass.push(makeBox(rcx, BASE_Y + 1.25, roomZ0 - 0.03, nwSpan, 2.25, 0.07));
    buckets.hustWhiteMass.push(
      makeBox(rcx, BASE_Y + 2.40, roomZ0 - 0.04, nwSpan + 0.16, 0.10, 0.09),
      makeBox(rcx, BASE_Y + 1.25, roomZ0 - 0.04, 0.08, 2.25, 0.09),
    );
  }

  // 2b. North (D3) & South (D5) extended open stepped landings reaching the round column lines
  for (const endDir of [-1, 1] as const) {
    const isNorth = endDir === -1;
    const endZ = isNorth ? minZ + 0.05 : maxZ - 0.05;
    const inward = -endDir;
    const curLandingD = isNorth ? northLandingD : southLandingD;
    const curTotalD = isNorth ? northTotalD : southTotalD;
    const landingCenterZ = endZ + inward * (curLandingD * 0.5);

    // Align North landing to West edge (minX) so it connects seamlessly to D3's Floor 1 connector corridor!
    // Align South landing across the West/center bay right up to the East Floor-1 room & columns!
    const landX0 = minX + 0.12;
    const landX1 = isNorth ? Math.min(maxX - 1.2, minX + spanX * 0.72) : Math.min(roomX0 - 0.08, minX + spanX * 0.54);
    const curStairW = Math.max(3.6, landX1 - landX0);
    const stairCx = (landX0 + landX1) * 0.5;

    buckets.hustSubtleCap.push(
      makeBox(stairCx, BASE_Y + landingH * 0.5, landingCenterZ, curStairW, landingH, curLandingD),
    );
    nav.walkablePolys.push({
      ring: rectRing(stairCx, landingCenterZ, curStairW * 0.5 + 0.12, curLandingD * 0.5 + 0.18),
      surfaceY: BASE_Y + landingH,
      ceilingY: BASE_Y + floorH - 0.14,
      floorNum: 1,
      buildingName: 'D3-5',
    });
    // Vertical skirt colliders on the non-stepped East/West sides of the raised landing
    for (const side of [-1, 1]) {
      const sx = stairCx + side * (curStairW * 0.5);
      nav.wallSegments.push({
        x1: sx,
        z1: endZ,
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
    // Continuous horizontal landing rail + sloped step rail on exposed side(s) (skip East rail where room wall sits)
    const zStepEdge = endZ + inward * curLandingD;
    const zBottom = endZ + inward * curTotalD;
    const landRailMidZ = endZ + inward * (curLandingD * 0.5);
    for (const side of [-1, 1]) {
      if (!isNorth && hasEastGroundRoom && side === 1) continue;
      const rx = stairCx + side * (curStairW * 0.5 + 0.06);
      buckets.hustRedRailing.push(
        makeBox(rx, BASE_Y + landingH + 0.92, landRailMidZ, 0.07, 0.07, curLandingD),
        makeBox(rx, BASE_Y + landingH + 0.50, landRailMidZ, 0.05, 0.05, curLandingD),
        makeSlopedBeam(rx, BASE_Y + landingH + 0.92, zStepEdge, rx, BASE_Y + 0.92, zBottom, 0.07, 0.07),
        makeSlopedBeam(rx, BASE_Y + landingH + 0.50, zStepEdge, rx, BASE_Y + 0.50, zBottom, 0.05, 0.05),
        makeBox(rx, BASE_Y + landingH + 0.46, endZ, 0.055, 0.94, 0.055),
        makeBox(rx, BASE_Y + landingH + 0.46, zStepEdge, 0.055, 0.94, 0.055),
        makeBox(rx, BASE_Y + 0.46, zBottom, 0.055, 0.94, 0.055),
      );
    }
  }

  // 3. Central open pilotis column & ceiling beam grid (columns frame the extended landings & East room cleanly!)
  const openZ0 = minZ + northTotalD + 0.4;
  const openZ1 = maxZ - southTotalD - 0.4;
  const openLenZ = openZ1 - openZ0;
  if (openLenZ > 4.0 && spanX > 6.0) {
    const colXs = [minX + 1.1, cx, maxX - 1.1];
    const rowCount = Math.max(3, Math.round(openLenZ / 5.4) + 1);
    for (let r = 0; r < rowCount; r++) {
      const cz = openZ0 + 0.5 + ((openLenZ - 1.0) * r) / (rowCount - 1);
      for (const colX of colXs) {
        // Skip interior East columns buried inside the enclosed East room
        if (hasEastGroundRoom && colX > roomX0 + 0.4 && cz > roomZ0 + 0.4) continue;
        buckets.hustWhiteMass.push(
          makeCylinder(colX, BASE_Y + floorH * 0.5, cz, 0.42, 0.44, floorH, 12),
        );
        nav.cylinders.push({ x: colX, z: cz, radius: 0.44, yMin: BASE_Y, yMax: BASE_Y + floorH });
      }
      buckets.hustWhiteMass.push(
        makeBox(cx, BASE_Y + floorH - 0.24, cz, spanX - 0.4, 0.48, 0.46),
      );
    }
    for (const colX of colXs) {
      if (hasEastGroundRoom && colX > roomX0 + 0.4) {
        const beamZ0 = minZ + 0.6;
        const beamLen = Math.max(1.0, roomZ1 - beamZ0);
        buckets.hustWhiteMass.push(
          makeBox(colX, BASE_Y + floorH - 0.24, (beamZ0 + roomZ1) * 0.5, 0.46, 0.48, beamLen),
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

  // Extrude solid white volumes + register wall colliders
  for (const part of partInfos) {
    const geom = extrudeShape(part.shape, BASE_Y, part.height);
    buckets.hustWhiteMass.push(geom.clone());
    solidBlocks.push(geom);
    pushRingWalls(part.ring, BASE_Y, BASE_Y + part.height, nav, 'wall');
  }

  // Locate main South facade edge (facing D3 across Đường đôi Bách khoa)
  // The real footprint splits the long South wall into several collinear short edges, so
  // group collinear South-facing edges into one continuous run.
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
  let mainDone = false;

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
        const len = mainMaxX - mainMinX;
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

        // 1. Warm ochre/tan low brick planter plinth (3 zones, broken cleanly at tunnel & lobby steps)
        const plinthZones: [number, number][] = [
          [0.01 * len, 0.138 * len],
          [0.292 * len, 0.542 * len],
          [0.782 * len, 0.99 * len],
        ];
        for (const [sA, sB] of plinthZones) {
          const zW = sB - sA;
          const [zx, zz] = at((sA + sB) * 0.5);
          buckets.hustWarmBrick.push(
            makeBox(zx + nx * 0.24, BASE_Y + 0.34, zz + nz * 0.24, zW, 0.68, 0.48, ex, ez),
          );
        }

        // 2. Zone A: West corner tall 2-story glass bays (3 bays)
        for (let i = 0; i < 3; i++) {
          const sPos = len * (0.032 + i * 0.044);
          const [bx, bz] = at(sPos);
          addC7TallBaseBay(bx, bz, BASE_Y + 0.68, BASE_Y + 6.76, 1.82, ex, ez, nx, nz, buckets, false);
        }

        // 3. West basement motorcycle ramp tunnel (Hầm gửi xe C7, Photo 2)
        const tunnelStart = len * 0.146;
        const tunnelEnd = len * 0.286;
        const tunnelW = tunnelEnd - tunnelStart;
        const [txMid, tzMid] = at((tunnelStart + tunnelEnd) * 0.5);
        // Floor 2 panoramic horizontal glass wall directly above tunnel + louver grille
        const f2Y = BASE_Y + 5.38;
        const f2H = 2.72;
        const f2Fx = txMid + nx * 0.06;
        const f2Fz = tzMid + nz * 0.06;
        buckets.hustDarkFrame.push(makeBox(f2Fx, f2Y + f2H * 0.5 - 0.06, f2Fz, tunnelW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(f2Fx, f2Y - f2H * 0.5 + 0.06, f2Fz, tunnelW, 0.12, 0.14, ex, ez));
        buckets.hustDarkFrame.push(makeBox(f2Fx, f2Y - f2H * 0.22, f2Fz, tunnelW, 0.07, 0.14, ex, ez));
        for (let m = 0; m <= 4; m++) {
          const ms = tunnelStart + (tunnelW * m) / 4;
          const [mxP, mzP] = at(ms);
          buckets.hustDarkFrame.push(makeBox(mxP + nx * 0.06, f2Y, mzP + nz * 0.06, 0.09, f2H, 0.14, ex, ez));
        }
        buckets.hustWindowGlass.push(
          makeBox(txMid + nx * 0.03, f2Y, tzMid + nz * 0.03, tunnelW - 0.14, f2H - 0.14, 0.06, ex, ez),
        );

        // Floor 1: West driveway opening (78%) + East louver grille (22%)
        const louverStart = tunnelEnd - tunnelW * 0.21;
        const openStart = tunnelStart;
        const openEnd = louverStart - 0.14;
        const openW = openEnd - openStart;
        const [ox, oz] = at((openStart + openEnd) * 0.5);
        const portalH = 3.66;
        // Dark tunnel depth frame + backing
        buckets.hustDarkFrame.push(makeBox(ox + nx * 0.05, BASE_Y + portalH - 0.09, oz + nz * 0.05, openW, 0.18, 0.35, ex, ez));
        buckets.hustDarkFrame.push(makeBox(ox + nx * 0.02, BASE_Y + portalH * 0.5, oz + nz * 0.02, openW - 0.2, portalH - 0.18, 0.06, ex, ez));
        // Descending tunnel ramp apron + yellow-bronze barrier arm
        buckets.hustCorridorShadow.push(makeBox(ox + nx * 0.35, BASE_Y + 0.04, oz + nz * 0.35, openW - 0.2, 0.08, 0.72, ex, ez));
        const [barX, barZ] = at(openStart + openW * 0.28);
        buckets.hustBronzeGold.push(makeBox(barX + nx * 0.22, BASE_Y + 1.05, barZ + nz * 0.22, openW * 0.48, 0.1, 0.1, ex, ez));
        // Side louver grille next to ramp
        const louverW = tunnelEnd - louverStart;
        const [lxG, lzG] = at((louverStart + tunnelEnd) * 0.5);
        buckets.hustDarkFrame.push(
          makeBox(lxG - ex * (louverW * 0.5 - 0.05) + nx * 0.06, BASE_Y + portalH * 0.5, lzG - ez * (louverW * 0.5 - 0.05) + nz * 0.06, 0.1, portalH, 0.14, ex, ez),
        );
        buckets.hustDarkFrame.push(
          makeBox(lxG + ex * (louverW * 0.5 - 0.05) + nx * 0.06, BASE_Y + portalH * 0.5, lzG + ez * (louverW * 0.5 - 0.05) + nz * 0.06, 0.1, portalH, 0.14, ex, ez),
        );
        for (let s = 0; s < 12; s++) {
          const sy = BASE_Y + 0.24 + ((portalH - 0.45) * s) / 11;
          buckets.hustDarkFrame.push(makeBox(lxG + nx * 0.06, sy, lzG + nz * 0.06, louverW - 0.1, 0.08, 0.14, ex, ez));
        }

        // 4. Zone B: Mid-West tall 2-story glass bays (4 bays + small window beside lobby)
        for (let i = 0; i < 4; i++) {
          const sPos = len * (0.318 + i * 0.054);
          const [bx, bz] = at(sPos);
          addC7TallBaseBay(bx, bz, BASE_Y + 0.68, BASE_Y + 6.76, 2.15, ex, ez, nx, nz, buckets, false);
        }
        const [smx, smz] = at(len * 0.522);
        addC7PunchedWindow(smx, BASE_Y + 5.55, smz, 1.9, 2.05, ex, ez, nx, nz, buckets);
        buckets.hustSubtleCap.push(makeBox(smx + nx * 0.04, BASE_Y + 1.7, smz + nz * 0.04, 1.35, 2.1, 0.08, ex, ez));

        // 5. Central-East Main Entrance Lobby (Sảnh chính C7, Photo 1)
        const lobStart = len * 0.55;
        const lobEnd = len * 0.774;
        const lobW = lobEnd - lobStart;
        const lobMidS = (lobStart + lobEnd) * 0.5;
        const [lobX, lobZ] = at(lobMidS);

        // Wide low entrance stone steps (3 steps up to lobby threshold)
        for (let st = 0; st < 3; st++) {
          const stepH = 0.15;
          const stepDepth = 1.9 - st * 0.52;
          const stepY = BASE_Y + stepH * 0.5 + st * stepH;
          buckets.hustSubtleCap.push(
            makeBox(lobX + nx * (stepDepth * 0.5), stepY, lobZ + nz * (stepDepth * 0.5), lobW + 0.8, stepH, stepDepth, ex, ez),
          );
        }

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
        // Translucent skylight accent along canopy top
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
          addC7TallBaseBay(bx, bz, BASE_Y + 0.68, BASE_Y + 6.76, 2.22, ex, ez, nx, nz, buckets, i === 2);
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
      } else {
        // Other exposed facades of C7's 5 wings (East/West/North & courtyard faces)
        const ex = tx;
        const ez = tz;
        const margin = 1.7;
        const usable = len - margin * 2;
        if (usable < 2.2) continue;

        const bayCount = Math.max(1, Math.floor(usable / 3.85) + 1);
        const step = bayCount > 1 ? usable / (bayCount - 1) : 0;

        // Per-bay placement checking internal intersections so overlapping wing junctions stay clean
        for (let b = 0; b < bayCount; b++) {
          const distAlong = bayCount === 1 ? len * 0.5 : margin + b * step;
          const px = x1 + ex * distAlong;
          const pz = z1 + ez * distAlong;
          const spanW = bayCount > 1 ? Math.min(3.8, step) : Math.min(3.8, len - 1.2);

          if (!isCoveredByOtherPart(pIdx, px + nx * 0.55, pz + nz * 0.55, 1.5)) {
            buckets.hustWarmBrick.push(
              makeBox(px + nx * 0.16, BASE_Y + 0.31, pz + nz * 0.16, spanW, 0.62, 0.32, ex, ez),
            );
            addC7TallBaseBay(px, pz, BASE_Y + 0.62, BASE_Y + 6.72, 2.05, ex, ez, nx, nz, buckets, false);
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

export function buildBuildingsLayer(buildings: Footprint[], origin: XY): BuildingsLayerResult {
  const visualGroup = new THREE.Group();
  const badgeGroup = new THREE.Group();
  const navData: BuildingNavData = {
    walkablePolys: [],
    stairRamps: [],
    wallSegments: [],
    cylinders: [],
    stepSeats: [],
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
      solidBlocks.push(...buildC7ModernBuilding(building, shape, origin, buckets, navData));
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
      const d35Blocks = buildD35HollowGroundBuilding(building, shape, origin, buckets, navData);
      solidBlocks.push(...d35Blocks);
    } else if (D_CLUSTER_NAMES.has(nameKey)) {
      // HUST D-cluster lecture halls (D3, D5, D7, D9): genuine 3D recessed walkable corridors (1.85m deep),
      // bright white frame + white-framed translucent glass + full crimson-red railings (+ D3 hollow lobby & stairs)
      const dBlocks = buildDCorridorBuilding(building, origin, buckets, navData);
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
