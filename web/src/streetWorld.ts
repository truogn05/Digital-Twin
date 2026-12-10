import type { AgentPose } from './agentModels.ts';
import { BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y } from './benches.ts';
import type {
  BuildingNavData,
  CylinderCollider,
  SeatSpot,
  StairRamp,
  WalkablePoly,
  WallSegment,
} from './buildings.ts';
import {
  D3_PLANTER_D,
  D3_PLANTER_GRASS_H,
  D3_PLANTER_W,
  MEDIAN_TOP_Y,
  SIDEWALK_TOP_Y,
  isD3FrontSidewalkTree,
} from './streetscape.ts';
import type { MapData, XY } from './types.ts';

export const PLAYER_RADIUS = 0.24;
export const PLAYER_HEIGHT = 1.66;
export const MAX_STEP_UP = 0.48;
export const GRAVITY = -22.0;
export const JUMP_VELOCITY = 5.4;

const BASE_GROUND_Y = 0.08;
const GRID_CELL = 16;

interface IndexedWorldPoly {
  ring: [number, number][];
  holes?: [number, number][][];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  surfaceY: number;
  ceilingY: number;
  floorNum: number;
  buildingName?: string;
}

export interface SupportSample {
  groundY: number;
  ceilingY: number;
  surfaceKind: 'ground' | 'sidewalk' | 'stairs' | 'corridor';
  floorNum: number;
  buildingName?: string;
}

export interface StaticCollisionResult {
  x: number;
  z: number;
  hit: boolean;
  normalX: number;
  normalZ: number;
  kind: 'wall' | 'railing' | 'fence' | 'pillar' | null;
}

export interface DynamicCollisionResult {
  pushX: number;
  pushZ: number;
  hit: boolean;
  severity: 'soft' | 'hard' | null;
  agentKind: 'pedestrian' | 'motorcycle' | 'car' | null;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

function pointInRingXZ(x: number, z: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function indexPoly(
  ring: [number, number][],
  surfaceY: number,
  ceilingY = Infinity,
  floorNum = 0,
  buildingName?: string,
  holes?: [number, number][][],
): IndexedWorldPoly {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { ring, holes, minX, maxX, minZ, maxZ, surfaceY, ceilingY, floorNum, buildingName };
}

function closestPointOnSegment2D(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): { cx: number; cz: number; distSq: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  let t = 0;
  if (lenSq > 1e-8) {
    t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  }
  const cx = x1 + dx * t;
  const cz = z1 + dz * t;
  const ox = px - cx;
  const oz = pz - cz;
  return { cx, cz, distSq: ox * ox + oz * oz };
}

function segmentIntersect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): number | null {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-7) return null;
  const qpx = cx - ax;
  const qpz = cz - az;
  const t = (qpx * sZ - qpz * sX) / denom;
  const u = (qpx * rZ - qpz * rX) / denom;
  if (t >= 0.02 && t <= 1.0 && u >= 0 && u <= 1) return t;
  return null;
}

/**
 * Compute the fixed spawn point on the left side of Cổng Trần Đại Nghĩa
 * (looking West from Phố Trần Đại Nghĩa into HUST -> South sidewalk flank beside gate pillar).
 */
export function computeTdnLeftSpawn(map: MapData): SpawnPoint {
  const [ox, oy] = map.origin;
  const tdnGate = map.gates?.find((g) => g.id === 'gate-hust-tdn');
  const gx = tdnGate?.x ?? 448.79;
  const gy = tdnGate?.y ?? 606.07;
  // South flank sidewalk right in front/left of Cổng TĐN looking West into HUST
  // (clear of South limestone pillar at gy - 8.5 and center HUST sign wall at gy - 3.0)
  const mapX = gx + 1.50;
  const mapY = gy - 6.80;
  return {
    x: mapX - ox,
    y: SIDEWALK_TOP_Y,
    z: -(mapY - oy),
    yaw: Math.PI * 0.5, // local -Z rotated +PI/2 around Y -> (-1, 0, 0) West into Đường đôi Bách khoa
  };
}

/**
 * Unified 3D spatial collision, multi-floor corridor/staircase support, dynamic SUMO agent
 * interaction, and seat-spot solver for Street Mode.
 */
export class StreetWorld {
  private readonly sidewalkPolys: IndexedWorldPoly[] = [];
  private readonly medianPolys: IndexedWorldPoly[] = [];
  private readonly walkablePolys: IndexedWorldPoly[] = [];
  private readonly basementCutouts: IndexedWorldPoly[] = [];
  private readonly stairRamps: StairRamp[] = [];
  private readonly wallSegments: WallSegment[] = [];
  private readonly cylinders: CylinderCollider[] = [];
  private readonly seats: SeatSpot[] = [];

  private readonly wallGrid = new Map<string, number[]>();
  private readonly cylGrid = new Map<string, number[]>();
  private readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  readonly spawn: SpawnPoint;

  constructor(map: MapData, buildingNav?: BuildingNavData) {
    const [ox, oy] = map.origin;
    const [bMinX, bMinY, bMaxX, bMaxY] = map.bounds;
    this.bounds = {
      minX: bMinX - ox + 2,
      maxX: bMaxX - ox - 2,
      minZ: -(bMaxY - oy) + 2,
      maxZ: -(bMinY - oy) - 2,
    };

    // 1. Sidewalk & raised median polygons for ground elevation
    for (const surf of map.surfaces) {
      if (surf.kind !== 'sidewalk') continue;
      const outer = surf.polygons[0];
      if (!outer || outer.length < 3) continue;
      const worldRing: [number, number][] = outer.map(([x, y]) => [x - ox, -(y - oy)]);
      this.sidewalkPolys.push(indexPoly(worldRing, SIDEWALK_TOP_Y, Infinity, 0));
    }
    for (const med of map.raisedMedians ?? []) {
      const outer = med.polygons[0];
      if (!outer || outer.length < 3) continue;
      const worldRing: [number, number][] = outer.map(([x, y]) => [x - ox, -(y - oy)]);
      this.medianPolys.push(indexPoly(worldRing, MEDIAN_TOP_Y, Infinity, 0));
    }

    // 2. Building multi-floor walkable corridors, stairs, wall colliders, pillars, and step seats
    if (buildingNav) {
      for (const wp of buildingNav.walkablePolys) {
        this.walkablePolys.push(
          indexPoly(wp.ring, wp.surfaceY, wp.ceilingY, wp.floorNum, wp.buildingName, wp.holes),
        );
      }
      this.stairRamps.push(...buildingNav.stairRamps);
      for (const ring of buildingNav.basementCutouts ?? []) {
        if (ring.length >= 3) this.basementCutouts.push(indexPoly(ring, -Infinity));
      }
      for (const seg of buildingNav.wallSegments) this.addWall(seg);
      for (const cyl of buildingNav.cylinders) this.addCylinder(cyl);
      this.seats.push(...buildingNav.stepSeats);
    }

    // 3. Campus fences (solid waist-to-head barriers)
    for (const fence of map.fences ?? []) {
      const pts = fence.shape;
      for (let i = 0; i < pts.length - 1; i++) {
        const x1 = pts[i][0] - ox;
        const z1 = -(pts[i][1] - oy);
        const x2 = pts[i + 1][0] - ox;
        const z2 = -(pts[i + 1][1] - oy);
        if (Math.hypot(x2 - x1, z2 - z1) < 0.2) continue;
        this.addWall({ x1, z1, x2, z2, yMin: 0, yMax: 2.35, kind: 'fence' });
      }
    }

    // 4. Gate stone sign wall & flank pillars (e.g., Cổng Trần Đại Nghĩa)
    for (const gate of map.gates ?? []) {
      const gx = gate.x - ox;
      const gz = -(gate.y - oy);
      if (gate.style === 'hust_portal') {
        const halfSpan = (gate.span || 17.0) * 0.5;
        // Center limestone sign wall (0.68m x 5.8m)
        const hw = 0.55;
        const hd = 3.0;
        const wallCorners: [number, number][] = [
          [gx - hw, gz - hd],
          [gx + hw, gz - hd],
          [gx + hw, gz + hd],
          [gx - hw, gz + hd],
        ];
        for (let i = 0; i < 4; i++) {
          const [x1, z1] = wallCorners[i];
          const [x2, z2] = wallCorners[(i + 1) % 4];
          this.addWall({ x1, z1, x2, z2, yMin: 0, yMax: 3.3, kind: 'wall' });
        }
        // North & South outer limestone pillars
        for (const side of [-1, 1]) {
          this.addCylinder({ x: gx, z: gz + side * halfSpan, radius: 0.58, yMin: 0, yMax: 3.4 });
        }
      }
    }

    // 5. Tree trunks as solid cylinder colliders (+ raised planter bed tops in front of Building D3)
    for (const [tx, ty] of map.trees ?? []) {
      const wx = tx - ox;
      const wz = -(ty - oy);
      this.addCylinder({
        x: wx,
        z: wz,
        radius: 0.28,
        yMin: 0,
        yMax: 2.8,
      });
      if (isD3FrontSidewalkTree(tx, ty)) {
        const hw = D3_PLANTER_W * 0.5;
        const hd = D3_PLANTER_D * 0.5;
        this.sidewalkPolys.push(
          indexPoly(
            [
              [wx - hw, wz - hd],
              [wx + hw, wz - hd],
              [wx + hw, wz + hd],
              [wx - hw, wz + hd],
            ],
            SIDEWALK_TOP_Y + D3_PLANTER_GRASS_H,
            Infinity,
            0,
          ),
        );
      }
    }

    // 6. All 30 stone park benches -> 3 seats per bench (left, center, right)
    for (const bench of map.benches ?? []) {
      const bx = bench.x - ox;
      const bz = -(bench.y - oy);
      const yaw = (-bench.angle * Math.PI) / 180;
      const len = bench.length || 2.2;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      // Local X axis in Three.js after rotation.y = yaw: (cos, 0, -sin)
      const onSw = this.sidewalkPolys.some(
        (sw) =>
          bx >= sw.minX &&
          bx <= sw.maxX &&
          bz >= sw.minZ &&
          bz <= sw.maxZ &&
          pointInRingXZ(bx, bz, sw.ring),
      );
      const seatTopY = onSw ? SIDEWALK_TOP_Y + BENCH_SEAT_HEIGHT : BENCH_SEAT_TOP_Y;
      const offsets = len >= 1.8 ? [-0.68, 0, 0.68] : [0];
      for (const off of offsets) {
        this.seats.push({
          x: bx + cos * off,
          z: bz - sin * off,
          seatY: seatTopY,
          facingYaw: yaw,
          kind: 'bench',
          label: 'ghế đá',
        });
      }
      // Also add low bench collision collider so walking through bench legs bumps cleanly
      const halfL = len * 0.48;
      this.addWall({
        x1: bx - cos * halfL,
        z1: bz + sin * halfL,
        x2: bx + cos * halfL,
        z2: bz - sin * halfL,
        yMin: 0,
        yMax: 0.68,
        kind: 'wall',
      });
    }

    // Compute spawn and snap its Y onto actual ground/sidewalk surface
    const rawSpawn = computeTdnLeftSpawn(map);
    const support = this.sampleSupport(rawSpawn.x, rawSpawn.z, rawSpawn.y + 0.5);
    this.spawn = { ...rawSpawn, y: support.groundY };
  }

  private cellKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private addWall(seg: WallSegment) {
    const idx = this.wallSegments.length;
    this.wallSegments.push(seg);
    const minCx = Math.floor(Math.min(seg.x1, seg.x2) / GRID_CELL);
    const maxCx = Math.floor(Math.max(seg.x1, seg.x2) / GRID_CELL);
    const minCz = Math.floor(Math.min(seg.z1, seg.z2) / GRID_CELL);
    const maxCz = Math.floor(Math.max(seg.z1, seg.z2) / GRID_CELL);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this.cellKey(cx, cz);
        let bucket = this.wallGrid.get(key);
        if (!bucket) {
          bucket = [];
          this.wallGrid.set(key, bucket);
        }
        bucket.push(idx);
      }
    }
  }

  private addCylinder(cyl: CylinderCollider) {
    const idx = this.cylinders.length;
    this.cylinders.push(cyl);
    const minCx = Math.floor((cyl.x - cyl.radius) / GRID_CELL);
    const maxCx = Math.floor((cyl.x + cyl.radius) / GRID_CELL);
    const minCz = Math.floor((cyl.z - cyl.radius) / GRID_CELL);
    const maxCz = Math.floor((cyl.z + cyl.radius) / GRID_CELL);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this.cellKey(cx, cz);
        let bucket = this.cylGrid.get(key);
        if (!bucket) {
          bucket = [];
          this.cylGrid.set(key, bucket);
        }
        bucket.push(idx);
      }
    }
  }

  getSeatCount(): number {
    return this.seats.length;
  }

  /**
   * Sample the highest valid walking surface at (x, z) reachable from `feetY` (within MAX_STEP_UP),
   * plus the lowest ceiling strictly above the player's torso.
   */
  sampleSupport(x: number, z: number, feetY: number): SupportSample {
    const maxReachY = feetY + MAX_STEP_UP;
    const inBasementCutout = this.basementCutouts.some(
      (c) => x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ && pointInRingXZ(x, z, c.ring),
    );
    let bestY = inBasementCutout ? -Infinity : BASE_GROUND_Y;
    let ceilingY = Infinity;
    let surfaceKind: SupportSample['surfaceKind'] = 'ground';
    let floorNum = 0;
    let buildingName: string | undefined;

    if (!inBasementCutout) {
      // 1. Sidewalks
      for (const sw of this.sidewalkPolys) {
        if (x < sw.minX || x > sw.maxX || z < sw.minZ || z > sw.maxZ) continue;
        if (sw.surfaceY <= maxReachY && sw.surfaceY > bestY && pointInRingXZ(x, z, sw.ring)) {
          bestY = sw.surfaceY;
          surfaceKind = 'sidewalk';
        }
      }

      // 2. Raised medians
      for (const med of this.medianPolys) {
        if (x < med.minX || x > med.maxX || z < med.minZ || z > med.maxZ) continue;
        if (med.surfaceY <= maxReachY && med.surfaceY > bestY && pointInRingXZ(x, z, med.ring)) {
          bestY = med.surfaceY;
          surfaceKind = 'sidewalk';
        }
      }
    }

    // 3. Multi-floor walkable corridors, landings, underground chambers & decks (skip cut-out stairwell holes)
    for (const wp of this.walkablePolys) {
      if (x < wp.minX || x > wp.maxX || z < wp.minZ || z > wp.maxZ) continue;
      if (!pointInRingXZ(x, z, wp.ring)) continue;
      if (wp.holes && wp.holes.some((h) => pointInRingXZ(x, z, h))) continue;
      if (wp.surfaceY <= maxReachY && wp.surfaceY > bestY) {
        bestY = wp.surfaceY;
        surfaceKind = wp.floorNum !== 0 ? 'corridor' : 'ground';
        floorNum = wp.floorNum;
        buildingName = wp.buildingName;
      }
      if (wp.ceilingY > feetY + 0.6 && wp.ceilingY < ceilingY && wp.surfaceY <= feetY + 0.8 && wp.surfaceY >= feetY - 1.35) {
        ceilingY = wp.ceilingY;
      }
    }

    // 4. Continuous stair & basement ramps
    for (const ramp of this.stairRamps) {
      const dx = x - ramp.cx;
      const dz = z - ramp.cz;
      const along = dx * ramp.fx + dz * ramp.fz; // -halfL .. +halfL
      if (Math.abs(along) > ramp.halfL) continue;
      // Right axis perpendicular to (fx, fz) is (-fz, fx)
      const across = -dx * ramp.fz + dz * ramp.fx;
      if (Math.abs(across) > ramp.halfW) continue;
      const t = Math.max(0, Math.min(1, (along + ramp.halfL) / (2 * ramp.halfL)));
      const rampY = ramp.yLow + t * (ramp.yHigh - ramp.yLow);
      if (rampY <= maxReachY && rampY >= bestY - 0.04) {
        bestY = Math.max(bestY, rampY);
        surfaceKind = 'stairs';
        floorNum = ramp.floorNum;
        if (ramp.buildingName) buildingName = ramp.buildingName;
      }
    }

    // Above-ground stair shafts & outdoor steps have open headroom; keep basement ceilings for floorNum < 0
    if (surfaceKind === 'stairs' && floorNum >= 0) {
      ceilingY = Infinity;
    }

    if (bestY === -Infinity) {
      bestY = BASE_GROUND_Y;
    }

    return { groundY: bestY, ceilingY, surfaceKind, floorNum, buildingName };
  }

  /**
   * Returns true if (x, z, feetY) would clip horizontally into a solid elevated platform/podium
   * (surfaceY > feetY + MAX_STEP_UP and below player's head) without an accompanying stair ramp.
   * Prevents walking through elevated building podiums or non-stair ledges anywhere in the map.
   */
  isBlockedByRaisedSlab(x: number, z: number, feetY: number, radius = 0.22): boolean {
    for (const ramp of this.stairRamps) {
      const dx = x - ramp.cx;
      const dz = z - ramp.cz;
      const along = dx * ramp.fx + dz * ramp.fz;
      if (Math.abs(along) > ramp.halfL + 0.18) continue;
      const across = -dx * ramp.fz + dz * ramp.fx;
      if (Math.abs(across) > ramp.halfW + 0.15) continue;
      const t = Math.max(0, Math.min(1, (along + ramp.halfL) / (2 * ramp.halfL)));
      const rampY = ramp.yLow + t * (ramp.yHigh - ramp.yLow);
      if (rampY <= feetY + MAX_STEP_UP + 0.15 && rampY >= feetY - 0.9) {
        return false;
      }
    }

    const minBlockY = feetY + MAX_STEP_UP;
    const maxBlockY = feetY + PLAYER_HEIGHT - 0.05;
    const probes: [number, number][] = [
      [x, z],
      [x + radius, z],
      [x - radius, z],
      [x, z + radius],
      [x, z - radius],
    ];

    for (const wp of this.walkablePolys) {
      if (wp.surfaceY <= minBlockY || wp.surfaceY >= maxBlockY) continue;
      for (const [px, pz] of probes) {
        if (px < wp.minX || px > wp.maxX || pz < wp.minZ || pz > wp.maxZ) continue;
        if (!pointInRingXZ(px, pz, wp.ring)) continue;
        if (wp.holes && wp.holes.some((h) => pointInRingXZ(px, pz, h))) continue;
        return true;
      }
    }
    return false;
  }

  /**
   * Resolve horizontal static collisions (walls, railings, fences, columns, trees) with smooth wall-sliding.
   */
  resolveStaticCollisions(
    targetX: number,
    targetZ: number,
    feetY: number,
    radius = PLAYER_RADIUS,
  ): StaticCollisionResult {
    let x = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, targetX));
    let z = Math.max(this.bounds.minZ, Math.min(this.bounds.maxZ, targetZ));
    let hit = false;
    let accumNx = 0;
    let accumNz = 0;
    let hitKind: StaticCollisionResult['kind'] = null;

    const pMinY = feetY + 0.36; // allow stepping cleanly onto curbs/steps up to 0.36m
    const pMaxY = feetY + PLAYER_HEIGHT - 0.08;

    const minCx = Math.floor((x - radius - 1.0) / GRID_CELL);
    const maxCx = Math.floor((x + radius + 1.0) / GRID_CELL);
    const minCz = Math.floor((z - radius - 1.0) / GRID_CELL);
    const maxCz = Math.floor((z + radius + 1.0) / GRID_CELL);

    const wallSet = new Set<number>();
    const cylSet = new Set<number>();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this.cellKey(cx, cz);
        const wb = this.wallGrid.get(key);
        if (wb) for (const idx of wb) wallSet.add(idx);
        const cb = this.cylGrid.get(key);
        if (cb) for (const idx of cb) cylSet.add(idx);
      }
    }

    const rSq = radius * radius;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;

      for (const idx of wallSet) {
        const seg = this.wallSegments[idx];
        if (seg.yMax <= pMinY || seg.yMin >= pMaxY) continue;
        const { cx, cz, distSq } = closestPointOnSegment2D(x, z, seg.x1, seg.z1, seg.x2, seg.z2);
        if (distSq < rSq) {
          const dist = Math.sqrt(distSq);
          let nx: number;
          let nz: number;
          if (dist > 1e-5) {
            nx = (x - cx) / dist;
            nz = (z - cz) / dist;
          } else {
            const dx = seg.x2 - seg.x1;
            const dz = seg.z2 - seg.z1;
            const len = Math.hypot(dx, dz) || 1;
            nx = dz / len;
            nz = -dx / len;
          }
          const push = radius - dist + 0.002;
          x += nx * push;
          z += nz * push;
          accumNx += nx;
          accumNz += nz;
          hit = true;
          hitKind = hitKind ?? seg.kind;
          moved = true;
        }
      }

      for (const idx of cylSet) {
        const cyl = this.cylinders[idx];
        if (cyl.yMax <= pMinY || cyl.yMin >= pMaxY) continue;
        const dx = x - cyl.x;
        const dz = z - cyl.z;
        const minD = radius + cyl.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minD * minD) {
          const dist = Math.sqrt(distSq);
          const nx = dist > 1e-5 ? dx / dist : 1;
          const nz = dist > 1e-5 ? dz / dist : 0;
          const push = minD - dist + 0.002;
          x += nx * push;
          z += nz * push;
          accumNx += nx;
          accumNz += nz;
          hit = true;
          hitKind = hitKind ?? 'pillar';
          moved = true;
        }
      }

      if (!moved) break;
    }

    const nLen = Math.hypot(accumNx, accumNz);
    return {
      x,
      z,
      hit,
      normalX: nLen > 1e-5 ? accumNx / nLen : 0,
      normalZ: nLen > 1e-5 ? accumNz / nLen : 0,
      kind: hitKind,
    };
  }

  /**
   * Resolve dynamic collisions against live SUMO pedestrians, motorcycles, and cars.
   */
  resolveDynamicCollisions(
    px: number,
    pz: number,
    feetY: number,
    agents: AgentPose[],
    playerRadius = PLAYER_RADIUS,
  ): DynamicCollisionResult {
    if (!agents.length || feetY > 1.4 || feetY < -0.5) {
      return { pushX: 0, pushZ: 0, hit: false, severity: null, agentKind: null };
    }
    let pushX = 0;
    let pushZ = 0;
    let hit = false;
    let severity: DynamicCollisionResult['severity'] = null;
    let agentKind: DynamicCollisionResult['agentKind'] = null;

    for (const pose of agents) {
      const kind = pose.entity.type;
      const dx = px - pose.x;
      const dz = pz - pose.z;
      if (Math.abs(dx) > 3.5 || Math.abs(dz) > 3.5) continue;

      if (kind === 'pedestrian') {
        const minD = playerRadius + 0.30;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const nx = d > 1e-4 ? dx / d : 1;
          const nz = d > 1e-4 ? dz / d : 0;
          const overlap = minD - d;
          pushX += nx * (overlap + 0.08);
          pushZ += nz * (overlap + 0.08);
          hit = true;
          if (!severity) severity = 'soft';
          if (!agentKind) agentKind = 'pedestrian';
        }
      } else {
        // Oriented bounding box check for motorcycles & cars
        const halfW = kind === 'car' ? 0.96 : 0.42;
        const halfL = kind === 'car' ? 2.25 : 0.96;
        const cos = Math.cos(pose.yaw);
        const sin = Math.sin(pose.yaw);
        // Transform player offset into agent local space (rotation.y = yaw -> inverse = -yaw)
        const localX = dx * cos - dz * sin;
        const localZ = dx * sin + dz * cos;
        const clampedX = Math.max(-halfW, Math.min(halfW, localX));
        const clampedZ = Math.max(-halfL, Math.min(halfL, localZ));
        const diffX = localX - clampedX;
        const diffZ = localZ - clampedZ;
        const dSq = diffX * diffX + diffZ * diffZ;
        if (dSq < playerRadius * playerRadius) {
          const d = Math.sqrt(dSq);
          let lnx = 1;
          let lnz = 0;
          if (d > 1e-4) {
            lnx = diffX / d;
            lnz = diffZ / d;
          } else {
            lnx = localX >= 0 ? 1 : -1;
            lnz = 0;
          }
          // Rotate local normal back to world space (+yaw)
          const wnx = lnx * cos + lnz * sin;
          const wnz = -lnx * sin + lnz * cos;
          const overlap = playerRadius - d + 0.14;
          pushX += wnx * overlap;
          pushZ += wnz * overlap;
          hit = true;
          severity = 'hard';
          agentKind = kind;
        }
      }
    }

    return { pushX, pushZ, hit, severity, agentKind };
  }

  /**
   * Find the nearest bench or step seat spot within horizontal & vertical proximity.
   */
  findNearestSeat(x: number, feetY: number, z: number, maxHorizDist = 1.65): SeatSpot | null {
    let best: SeatSpot | null = null;
    let bestDistSq = maxHorizDist * maxHorizDist;
    for (const seat of this.seats) {
      if (Math.abs(seat.seatY - (feetY + 0.45)) > 1.1) continue;
      const dx = seat.x - x;
      const dz = seat.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = seat;
      }
    }
    return best;
  }

  /**
   * Spring-arm camera wall avoidance: shortens desired camera distance if a wall segment
   * intersects the ray from the player's shoulder to the desired camera position.
   */
  resolveCameraDistance(
    pivotX: number,
    pivotY: number,
    pivotZ: number,
    camX: number,
    camY: number,
    camZ: number,
    desiredDist: number,
  ): number {
    const minCx = Math.floor(Math.min(pivotX, camX) / GRID_CELL);
    const maxCx = Math.floor(Math.max(pivotX, camX) / GRID_CELL);
    const minCz = Math.floor(Math.min(pivotZ, camZ) / GRID_CELL);
    const maxCz = Math.floor(Math.max(pivotZ, camZ) / GRID_CELL);

    const wallSet = new Set<number>();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const wb = this.wallGrid.get(this.cellKey(cx, cz));
        if (wb) for (const idx of wb) wallSet.add(idx);
      }
    }

    let minT = 1.0;
    for (const idx of wallSet) {
      const seg = this.wallSegments[idx];
      if (seg.kind === 'railing') continue; // allow camera to look smoothly over low open railings
      const t = segmentIntersect2D(pivotX, pivotZ, camX, camZ, seg.x1, seg.z1, seg.x2, seg.z2);
      if (t !== null && t < minT) {
        const hitY = pivotY + (camY - pivotY) * t;
        if (hitY >= seg.yMin && hitY <= seg.yMax) {
          minT = t;
        }
      }
    }

    return Math.max(0.95, desiredDist * minT - (minT < 1.0 ? 0.20 : 0));
  }
}
