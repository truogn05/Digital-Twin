import { bodyPosition } from './spatial.ts';
import type { Entity, Kind, MapData, XY } from './types.ts';

export interface ChaoticPose {
  x: number;
  z: number;
  yaw: number;
}

export interface ChaosAgentState {
  phase: number;
  lat: number;
  along: number;
  steerYaw: number;
  initialized: boolean;
  frame: number;
}

export interface ChaosOptions {
  dtSec?: number;
  state?: Map<string, ChaosAgentState>;
  roadMask?: RoadSurfaceMask;
}

const ROAD_BIT = 1;
const SIDEWALK_BIT = 2;
const SERVICE_ROAD_BIT = 4;
const WALKABLE_BIT = 8;
const MEDIAN_BIT = 16;

/**
 * Lightweight 2D raster mask of drivable asphalt surfaces vs walkable sidewalks/plazas
 * built once from MapData. Used in O(1) time per agent to keep motorcycles on asphalt
 * and walking pedestrians inside valid walkable surfaces while seeking open gaps.
 */
export class RoadSurfaceMask {
  private readonly minX: number;
  private readonly minY: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly invCell: number;
  private readonly origin: XY;
  private readonly grid: Uint8Array;

  constructor(map: MapData, cellSize = 0.4) {
    this.origin = map.origin;
    const [bMinX, bMinY, bMaxX, bMaxY] = map.bounds;
    this.minX = bMinX;
    this.minY = bMinY;
    this.invCell = 1 / cellSize;
    this.cols = Math.max(1, Math.ceil((bMaxX - bMinX) * this.invCell));
    this.rows = Math.max(1, Math.ceil((bMaxY - bMinY) * this.invCell));
    this.grid = new Uint8Array(this.cols * this.rows);

    for (const surface of map.surfaces) {
      let bit = 0;
      if (surface.kind === 'road') bit = ROAD_BIT;
      else if (surface.kind === 'crossing') bit = ROAD_BIT | WALKABLE_BIT;
      else if (surface.kind === 'sidewalk') bit = SIDEWALK_BIT | WALKABLE_BIT;
      if (bit) this.rasterizePolygonWithHoles(surface.polygons, cellSize, bit);
    }
    for (const path of map.campusPaths ?? []) {
      if (path.kind === 'service_road') {
        this.rasterizePolygonWithHoles(path.polygons, cellSize, SERVICE_ROAD_BIT | WALKABLE_BIT);
      } else if (path.kind === 'footway') {
        this.rasterizePolygonWithHoles(path.polygons, cellSize, WALKABLE_BIT);
      }
    }
    for (const zone of map.campusZones ?? []) {
      if (zone.kind === 'plaza') {
        this.rasterizePolygonWithHoles(zone.polygons, cellSize, WALKABLE_BIT);
      }
    }
    for (const median of map.raisedMedians ?? []) {
      this.rasterizePolygonWithHoles(median.polygons, cellSize, MEDIAN_BIT | WALKABLE_BIT);
    }
  }

  private rasterizePolygonWithHoles(rings: XY[][], cellSize: number, bit: number) {
    if (!rings.length || rings[0].length < 3) return;
    let polyMinY = Infinity;
    let polyMaxY = -Infinity;
    for (const ring of rings) {
      for (const [, y] of ring) {
        if (y < polyMinY) polyMinY = y;
        if (y > polyMaxY) polyMaxY = y;
      }
    }
    const rowStart = Math.max(0, Math.floor((polyMinY - this.minY) * this.invCell));
    const rowEnd = Math.min(this.rows - 1, Math.floor((polyMaxY - this.minY) * this.invCell));
    const xs: number[] = [];

    for (let r = rowStart; r <= rowEnd; r++) {
      const sampleY = this.minY + (r + 0.5) * cellSize;
      xs.length = 0;
      for (const ring of rings) {
        const n = ring.length;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > sampleY) !== (yj > sampleY)) {
            const xHit = xi + ((sampleY - yi) * (xj - xi)) / (yj - yi);
            xs.push(xHit);
          }
        }
      }
      if (xs.length < 2) continue;
      xs.sort((a, b) => a - b);
      const rowOffset = r * this.cols;
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.floor((xs[k] - this.minX) * this.invCell));
        const c1 = Math.min(this.cols - 1, Math.floor((xs[k + 1] - this.minX) * this.invCell));
        for (let c = c0; c <= c1; c++) {
          this.grid[rowOffset + c] |= bit;
        }
      }
    }
  }

  private sampleBits(wx: number, wz: number): number | null {
    const sx = wx + this.origin[0];
    const sy = this.origin[1] - wz;
    const gx = Math.floor((sx - this.minX) * this.invCell);
    const gy = Math.floor((sy - this.minY) * this.invCell);
    if (gx < 0 || gx >= this.cols || gy < 0 || gy >= this.rows) return null;
    return this.grid[gy * this.cols + gx];
  }

  /** True if Three.js world coordinate (wx, wz) lies on drivable road/service_road and not on a sidewalk. */
  isDrivableWorld(wx: number, wz: number): boolean {
    const bits = this.sampleBits(wx, wz);
    if (bits === null) return true;
    if ((bits & SERVICE_ROAD_BIT) !== 0) return true;
    return (bits & ROAD_BIT) !== 0 && (bits & SIDEWALK_BIT) === 0;
  }

  /** True if Three.js world coordinate (wx, wz) lies on a walkable sidewalk, crossing, footway, or plaza. */
  isWalkableWorld(wx: number, wz: number): boolean {
    const bits = this.sampleBits(wx, wz);
    if (bits === null) return true;
    return (bits & WALKABLE_BIT) !== 0;
  }

  /** True if vehicle body half-width centred at (wx, wz) stays completely on drivable asphalt. */
  fitsVehicle(wx: number, wz: number, rx: number, rz: number, halfWidth: number): boolean {
    if (!this.isDrivableWorld(wx, wz)) return false;
    const pad = Math.max(0.18, halfWidth);
    return (
      this.isDrivableWorld(wx - rx * pad, wz - rz * pad) &&
      this.isDrivableWorld(wx + rx * pad, wz + rz * pad)
    );
  }

  /** True if walking pedestrian fits cleanly inside walkable surface. */
  fitsPedestrian(wx: number, wz: number, rx: number, rz: number, halfWidth = 0.2): boolean {
    if (!this.isWalkableWorld(wx, wz)) return false;
    const pad = Math.max(0.14, halfWidth);
    return (
      this.isWalkableWorld(wx - rx * pad, wz - rz * pad) &&
      this.isWalkableWorld(wx + rx * pad, wz + rz * pad)
    );
  }

  /** Ground elevation in metres for a pedestrian stepping onto raised sidewalks (0.38m) or medians (0.53m). */
  getPedestrianGroundY(wx: number, wz: number): number {
    const bits = this.sampleBits(wx, wz) ?? 0;
    if (bits & MEDIAN_BIT) return 0.53;
    if (bits & SIDEWALK_BIT) return 0.38;
    if (bits & ROAD_BIT) return 0.085;
    return 0.22;
  }

  /**
   * Clamp desired lateral offset so the vehicle never encroaches onto sidewalks or off-road areas.
   */
  clampLateral(
    baseX: number,
    baseZ: number,
    rx: number,
    rz: number,
    desiredLat: number,
    halfWidth: number,
  ): number {
    if (this.fitsVehicle(baseX + rx * desiredLat, baseZ + rz * desiredLat, rx, rz, halfWidth)) {
      return desiredLat;
    }
    if (this.fitsVehicle(baseX, baseZ, rx, rz, halfWidth)) {
      let lo = 0;
      let hi = desiredLat;
      for (let iter = 0; iter < 5; iter++) {
        const mid = (lo + hi) * 0.5;
        if (this.fitsVehicle(baseX + rx * mid, baseZ + rz * mid, rx, rz, halfWidth)) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      return lo;
    }
    for (const step of [0.22, -0.22, 0.45, -0.45, 0.7, -0.7]) {
      if (this.fitsVehicle(baseX + rx * step, baseZ + rz * step, rx, rz, halfWidth)) {
        return step;
      }
    }
    return 0;
  }

  /**
   * Clamp desired lateral offset for a walking pedestrian so they stay inside sidewalks/footways/crossings
   * when already on a walkable surface, or only shift conservatively when midblock-crossing asphalt.
   */
  clampPedestrianLateral(
    baseX: number,
    baseZ: number,
    rx: number,
    rz: number,
    desiredLat: number,
    halfWidth = 0.2,
  ): number {
    if (!this.isWalkableWorld(baseX, baseZ)) {
      const conservative = clamp(desiredLat, -0.32, 0.32);
      const tx = baseX + rx * conservative;
      const tz = baseZ + rz * conservative;
      if (this.isDrivableWorld(tx, tz) || this.isWalkableWorld(tx, tz)) return conservative;
      return 0;
    }
    if (this.fitsPedestrian(baseX + rx * desiredLat, baseZ + rz * desiredLat, rx, rz, halfWidth)) {
      return desiredLat;
    }
    let lo = 0;
    let hi = desiredLat;
    for (let iter = 0; iter < 5; iter++) {
      const mid = (lo + hi) * 0.5;
      if (this.fitsPedestrian(baseX + rx * mid, baseZ + rz * mid, rx, rz, halfWidth)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return lo;
  }
}

interface RiderTraits {
  hash: number;
  baseSlot: number;
  pedSlot: number;
  aggressiveness: number;
  weaveFreq: number;
  spatialFreq: number;
  weaveAmp: number;
  phase0: number;
  u1: number;
  u2: number;
  u3: number;
}

interface InternalPose {
  entity: Entity;
  kind: Kind;
  sitting: boolean;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  baseYaw: number;
  yaw: number;
  lat: number;
  along: number;
  moveFactor: number;
  halfW: number;
  halfL: number;
  traits: RiderTraits;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getRiderTraits(id: string): RiderTraits {
  const h = hashId(id);
  const u1 = (h % 1000) / 999;
  const u2 = (((h >>> 10) ^ h) & 0x3ff) / 1023;
  const u3 = (((h >>> 20) ^ h) & 0x3ff) / 1023;
  const slotIdx = ((h >>> 5) & 3) - 1.5; // -1.5, -0.5, +0.5, +1.5 (4 abreast bands)
  const baseSlot = clamp(slotIdx * 0.58 + (u2 - 0.5) * 0.34, -1.04, 1.04);
  const pedSlot = (u2 - 0.5) * 0.56;
  const aggressiveness = u1 - 0.42;
  const weaveFreq = 0.68 + (h % 7) * 0.11;
  const spatialFreq = 0.15 + (h % 7) * 0.024;
  const weaveAmp = 0.22 + ((h >>> 4) % 5) * 0.05;
  const phase0 = ((h >>> 8) % 628) * 0.01;
  return { hash: h, baseSlot, pedSlot, aggressiveness, weaveFreq, spatialFreq, weaveAmp, phase0, u1, u2, u3 };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

function vehicleHalfDims(entity: Entity): [number, number] {
  if (entity.type === 'car') {
    return [Math.max(entity.width || 1.52, 1.56) * 0.5, Math.max(entity.length || 3.8, 3.8) * 0.5];
  }
  if (entity.type === 'motorcycle') {
    return [Math.max(entity.width || 0.56, 0.58) * 0.5, Math.max(entity.length || 1.6, 1.6) * 0.5];
  }
  return [0.24, 0.24];
}

function syncItemOffsets(item: InternalPose, stateMap?: Map<string, ChaosAgentState>) {
  const dx = item.x - item.baseX;
  const dz = item.z - item.baseZ;
  item.along = dx * item.fx + dz * item.fz;
  item.lat = dx * item.rx + dz * item.rz;
  if (stateMap) {
    const st = stateMap.get(item.entity.id);
    if (st) {
      st.lat = item.lat;
      st.along = item.along;
    }
  }
}

const MOTO_GAP_CANDIDATES = [-1.1, -0.74, -0.38, 0, 0.38, 0.74, 1.1];
const PED_GAP_CANDIDATES = [-0.62, -0.34, 0, 0.34, 0.62];

let frameCounter = 0;

/**
 * Compute smooth, curb-contained 3D traffic poses with active gap-seeking
 * and hard 2D non-overlap resolution across all cars and motorcycles (moving or stopped):
 * - Motorcycles weave organically and steer into open lateral gaps beside slower traffic
 * - Walking pedestrians spread naturally and dodge slower/oncoming walkers
 * - Sitting pedestrians (`pose === 'sit'`) keep exact bench seat coordinates and facing angle
 * - Final iterative 2D separation solver guarantees zero visual overlap between cars and bikes
 *   without pushing vehicles onto sidewalks (falling back to longitudinal separation behind a car)
 */
export function computeChaoticPoses(
  entities: Entity[],
  origin: XY,
  timeSec = 0,
  options?: ChaosOptions,
): Map<string, ChaoticPose> {
  const t = Number.isFinite(timeSec) ? timeSec : 0;
  const stateMap = options?.state;
  const dt = stateMap ? clamp(options?.dtSec ?? 0, 0, 0.15) : 0;
  const roadMask = options?.roadMask;
  const curFrame = ++frameCounter;

  // When roadMask is present (live 3D scene fed by SUMO SL2015 sublane coordinates),
  // SUMO already spreads vehicles laterally across the carriageway; keep cosmetic drift compact
  // so it enhances organic motion without shoving vehicles into adjacent cars or curbs.
  const sublaneMode = Boolean(roadMask);

  const items: InternalPose[] = [];
  const motorcycles: InternalPose[] = [];
  const cars: InternalPose[] = [];
  const walkers: InternalPose[] = [];

  for (const entity of entities) {
    const [baseX, baseZ] = bodyPosition(entity, origin);
    const headingRad = (entity.angle * Math.PI) / 180;
    const fx = Math.sin(headingRad);
    const fz = -Math.cos(headingRad);
    const rx = Math.cos(headingRad);
    const rz = Math.sin(headingRad);
    const baseYaw = -headingRad;
    const speed = Math.max(0, entity.speed || 0);
    const traits = getRiderTraits(entity.id);
    const [halfW, halfL] = vehicleHalfDims(entity);

    if (entity.type === 'pedestrian') {
      const sitting = entity.pose === 'sit';
      if (sitting) {
        items.push({
          entity,
          kind: 'pedestrian',
          sitting: true,
          baseX,
          baseZ,
          x: baseX,
          z: baseZ,
          fx,
          fz,
          rx,
          rz,
          baseYaw,
          yaw: baseYaw,
          lat: 0,
          along: 0,
          moveFactor: 0,
          halfW,
          halfL,
          traits,
        });
        continue;
      }

      const moveFactor = smoothstep(0.05, 0.7, speed);
      const agentState = stateMap?.get(entity.id);
      let phase: number;
      if (stateMap) {
        if (agentState) {
          agentState.phase += speed * dt * 0.45;
          agentState.frame = curFrame;
          phase = agentState.phase;
        } else {
          phase = traits.phase0;
        }
      } else {
        phase = t * 0.55 + traits.phase0;
      }

      let lat = traits.pedSlot + Math.sin(phase) * 0.08 * moveFactor;
      const along = (traits.u1 - 0.5) * 0.22 * moveFactor;
      if (roadMask) {
        lat = roadMask.clampPedestrianLateral(baseX, baseZ, rx, rz, lat, 0.22);
      }
      const walkerItem: InternalPose = {
        entity,
        kind: 'pedestrian',
        sitting: false,
        baseX,
        baseZ,
        x: baseX + fx * along + rx * lat,
        z: baseZ + fz * along + rz * lat,
        fx,
        fz,
        rx,
        rz,
        baseYaw,
        yaw: baseYaw,
        lat,
        along,
        moveFactor,
        halfW,
        halfL,
        traits,
      };
      items.push(walkerItem);
      walkers.push(walkerItem);
      continue;
    }

    const moveFactor = smoothstep(0.12, 2.2, speed);
    let along = 0;
    let lat = 0;
    let steerYaw = 0;

    if (entity.type === 'motorcycle') {
      let phase: number;
      const agentState = stateMap?.get(entity.id);
      if (stateMap) {
        if (agentState) {
          agentState.phase += speed * dt * traits.spatialFreq;
          agentState.frame = curFrame;
          phase = agentState.phase;
        } else {
          phase = traits.phase0;
        }
      } else {
        phase = t * traits.weaveFreq + traits.phase0;
      }

      const latWave =
        traits.weaveAmp * Math.sin(phase) +
        0.11 * Math.cos(phase * 1.65 + traits.phase0 * 1.1);

      if (agentState && agentState.initialized && speed <= 0.12) {
        lat = agentState.lat;
        along = agentState.along;
        steerYaw = agentState.steerYaw;
      } else {
        const slotScale = sublaneMode ? 0.28 : 1.0;
        const waveScale = sublaneMode ? 0.55 : 1.0;
        const maxLat = sublaneMode ? 0.55 : 1.18;
        lat = clamp(
          traits.baseSlot * slotScale + latWave * waveScale * (stateMap ? 1 : moveFactor),
          -maxLat,
          maxLat,
        );
        const overtakeOsc = Math.sin(phase * 0.65 + traits.phase0 * 0.5);
        const alongScale = sublaneMode ? 0.25 : 0.85;
        along =
          moveFactor *
          alongScale *
          (traits.aggressiveness * 0.8 +
            overtakeOsc * (0.28 + Math.max(0, traits.aggressiveness) * 0.45));
        const dLatDs =
          (traits.weaveAmp * Math.cos(phase) -
            0.18 * Math.sin(phase * 1.65 + traits.phase0 * 1.1)) *
          waveScale *
          (stateMap ? traits.spatialFreq : traits.weaveFreq / Math.max(2.2, speed));
        const restYaw = (traits.u3 - 0.5) * 0.1;
        steerYaw =
          restYaw * (1 - moveFactor) +
          clamp(-Math.atan2(dLatDs, 1) * 0.8, -0.22, 0.22) * moveFactor;
      }
    } else {
      // Car: stay tightly aligned to SUMO geometry so car-to-car & car-to-bike clearance stays exact
      along = (traits.u1 - 0.5) * 0.08 * moveFactor;
      lat = (traits.u2 - 0.5) * 0.08;
      steerYaw = (traits.u3 - 0.5) * 0.015 * moveFactor;
    }

    if (roadMask) {
      lat = roadMask.clampLateral(baseX, baseZ, rx, rz, lat, halfW);
    }

    const item: InternalPose = {
      entity,
      kind: entity.type,
      sitting: false,
      baseX,
      baseZ,
      x: baseX + fx * along + rx * lat,
      z: baseZ + fz * along + rz * lat,
      fx,
      fz,
      rx,
      rz,
      baseYaw,
      yaw: baseYaw + steerYaw,
      lat,
      along,
      moveFactor,
      halfW,
      halfL,
      traits,
    };
    items.push(item);
    if (entity.type === 'motorcycle') motorcycles.push(item);
    else if (entity.type === 'car') cars.push(item);
  }

  // Pass 0 (Motorcycles): Proactive forward gap-seeking into open lateral space beside slower/stopped traffic
  const allVehicles: InternalPose[] = [...cars, ...motorcycles];
  for (const moto of motorcycles) {
    if (stateMap && moto.moveFactor <= 0.02) continue;
    const motoSpeed = Math.max(0, moto.entity.speed || 0);
    const blockers: { dAlong: number; dLat: number; halfW: number; weight: number }[] = [];

    for (const other of allVehicles) {
      if (other === moto) continue;
      const dx = other.x - moto.x;
      const dz = other.z - moto.z;
      if (Math.abs(dx) > 7.5 || Math.abs(dz) > 7.5) continue;
      if (moto.fx * other.fx + moto.fz * other.fz <= 0.45) continue;

      const dAlong = dx * moto.fx + dz * moto.fz;
      if (dAlong <= 0.2 || dAlong > 6.8) continue;
      const dLat = dx * moto.rx + dz * moto.rz;
      if (Math.abs(dLat) > 2.2) continue;

      const otherSpeed = Math.max(0, other.entity.speed || 0);
      const isBlocking = other.kind === 'car' || otherSpeed <= motoSpeed + 0.35;
      if (!isBlocking) continue;

      const distWeight = 1 - dAlong / 6.8;
      const kindWeight = other.kind === 'car' ? 1.55 : 1.0;
      blockers.push({
        dAlong,
        dLat,
        halfW: other.halfW + moto.halfW + 0.16,
        weight: distWeight * kindWeight,
      });
    }

    if (!blockers.length) continue;

    let directCost = 0;
    for (const b of blockers) {
      if (Math.abs(b.dLat) < b.halfW + 0.12) {
        directCost += b.weight * (1 - Math.abs(b.dLat) / (b.halfW + 0.12));
      }
    }
    if (directCost < 0.08) continue;

    let bestShift = 0;
    let bestScore = Infinity;
    const prefBias = moto.traits.hash & 1 ? 0.02 : -0.02;
    const latLimit = sublaneMode ? 0.95 : 1.24;
    for (const candShift of MOTO_GAP_CANDIDATES) {
      const targetLat = clamp(moto.lat + candShift, -latLimit, latLimit);
      const actualShift = targetLat - moto.lat;
      if (roadMask) {
        const cx = moto.baseX + moto.fx * moto.along + moto.rx * targetLat;
        const cz = moto.baseZ + moto.fz * moto.along + moto.rz * targetLat;
        if (!roadMask.fitsVehicle(cx, cz, moto.rx, moto.rz, moto.halfW)) continue;
      }
      let score = Math.abs(actualShift) * 0.18 + actualShift * prefBias;
      for (const b of blockers) {
        const clearance = Math.abs(b.dLat - actualShift);
        if (clearance < b.halfW + 0.22) {
          score += b.weight * 2.8 * (1 - clearance / (b.halfW + 0.22));
        }
      }
      if (score < bestScore) {
        bestScore = score;
        bestShift = actualShift;
      }
    }

    if (Math.abs(bestShift) > 0.04) {
      const apply = bestShift * clamp(directCost * 0.9, 0.25, 0.85) * (stateMap ? moto.moveFactor : 1);
      moto.lat = clamp(moto.lat + apply, -latLimit, latLimit);
      moto.x = moto.baseX + moto.fx * moto.along + moto.rx * moto.lat;
      moto.z = moto.baseZ + moto.fz * moto.along + moto.rz * moto.lat;
      moto.yaw = clamp(moto.yaw - Math.sign(apply) * Math.min(0.16, Math.abs(apply) * 0.18), -Math.PI * 2, Math.PI * 2);
    }
  }

  // Pass 1 (Motorcycles): Smooth, mobility-weighted anti-overlap (stopped bikes stay anchored!)
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < motorcycles.length; i++) {
      const a = motorcycles[i];
      for (let j = i + 1; j < motorcycles.length; j++) {
        const b = motorcycles[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) > 2.8 || Math.abs(dz) > 2.8) continue;
        if (a.fx * b.fx + a.fz * b.fz <= 0.45) continue;

        const dAlong = dx * a.fx + dz * a.fz;
        const dLat = dx * a.rx + dz * a.rz;
        const minLatSep = a.halfW + b.halfW + 0.10;
        const maxAlongSep = a.halfL + b.halfL + 0.12;
        if (Math.abs(dAlong) < maxAlongSep && Math.abs(dLat) < minLatSep) {
          const wA = stateMap ? a.moveFactor : 1;
          const wB = stateMap ? b.moveFactor : 1;
          const wSum = wA + wB;
          if (wSum < 1e-4) continue;
          const shareA = wA / wSum;
          const shareB = wB / wSum;

          const alongEnv = 1 - Math.abs(dAlong) / maxAlongSep;
          const sign =
            dLat >= 0.03 ? 1 : dLat <= -0.03 ? -1 : a.traits.hash < b.traits.hash ? 1 : -1;
          const totalLatPush = (minLatSep - Math.abs(dLat)) * alongEnv * 0.96;
          const totalAlongPush = 0.24 * alongEnv * (dAlong >= 0 ? 1 : -1);

          a.lat -= sign * totalLatPush * shareA;
          b.lat += sign * totalLatPush * shareB;
          a.along -= totalAlongPush * shareA;
          b.along += totalAlongPush * shareB;

          a.x = a.baseX + a.fx * a.along + a.rx * a.lat;
          a.z = a.baseZ + a.fz * a.along + a.rz * a.lat;
          b.x = b.baseX + b.fx * b.along + b.rx * b.lat;
          b.z = b.baseZ + b.fz * b.along + b.rz * b.lat;
        }
      }
    }
  }

  // Pass 2 (Motorcycles): Smooth car-flank overtaking & steering around moving/stopped cars
  for (const moto of motorcycles) {
    if (stateMap && moto.moveFactor <= 0.01) continue;
    for (const car of cars) {
      const dx = moto.x - car.x;
      const dz = moto.z - car.z;
      if (Math.abs(dx) > 5.0 || Math.abs(dz) > 5.0) continue;
      if (moto.fx * car.fx + moto.fz * car.fz <= 0.45) continue;

      const dAlong = dx * car.fx + dz * car.fz;
      const dLat = dx * car.rx + dz * car.rz;
      const bodyAlong = car.halfL + moto.halfL + 0.14;
      const outerAlong = bodyAlong + 0.65;
      if (Math.abs(dAlong) < outerAlong) {
        const minLat = car.halfW + moto.halfW + 0.16;
        if (Math.abs(dLat) < minLat) {
          const env =
            Math.abs(dAlong) <= bodyAlong
              ? 1
              : 1 - smoothstep(bodyAlong, outerAlong, Math.abs(dAlong));
          let side = dLat >= 0.05 ? 1 : dLat <= -0.05 ? -1 : moto.traits.hash & 1 ? 1 : -1;
          if (roadMask) {
            const preferredX = car.x + car.rx * (side * minLat);
            const preferredZ = car.z + car.rz * (side * minLat);
            const altX = car.x + car.rx * (-side * minLat);
            const altZ = car.z + car.rz * (-side * minLat);
            if (
              !roadMask.fitsVehicle(preferredX, preferredZ, moto.rx, moto.rz, moto.halfW) &&
              roadMask.fitsVehicle(altX, altZ, moto.rx, moto.rz, moto.halfW)
            ) {
              side = -side;
            }
          }
          const targetLatFromCar = side * minLat;
          const shift = (targetLatFromCar - dLat) * env;
          const proj = car.rx * moto.rx + car.rz * moto.rz;
          moto.lat += shift * (Math.abs(proj) > 0.2 ? Math.sign(proj) : 1);
          moto.x = moto.baseX + moto.fx * moto.along + moto.rx * moto.lat;
          moto.z = moto.baseZ + moto.fz * moto.along + moto.rz * moto.lat;
          if (moto.entity.speed > 0.8) {
            const steerSign = dAlong < 0 ? -side : side * 0.5;
            moto.yaw = clamp(moto.yaw + steerSign * 0.12 * env * moto.moveFactor, -Math.PI * 2, Math.PI * 2);
          }
        }
      }
    }
  }

  // Pass 3 (Walking Pedestrians): Proactive gap-seeking around slower/oncoming walkers
  for (const ped of walkers) {
    if (stateMap && ped.moveFactor <= 0.02) continue;
    const pedSpeed = Math.max(0, ped.entity.speed || 0);
    const obstacles: { dLat: number; weight: number }[] = [];

    for (const other of walkers) {
      if (other === ped) continue;
      const dx = other.x - ped.x;
      const dz = other.z - ped.z;
      if (Math.abs(dx) > 3.6 || Math.abs(dz) > 3.6) continue;
      const dAlong = dx * ped.fx + dz * ped.fz;
      if (dAlong <= 0.1 || dAlong > 3.2) continue;
      const dLat = dx * ped.rx + dz * ped.rz;
      if (Math.abs(dLat) > 1.2) continue;

      const dotDir = ped.fx * other.fx + ped.fz * other.fz;
      const oncoming = dotDir < -0.35;
      const slowerAhead = dotDir > 0.35 && (other.entity.speed || 0) <= pedSpeed + 0.15;
      if (!oncoming && !slowerAhead) continue;

      const weight = (1 - dAlong / 3.2) * (oncoming ? 1.35 : 1.0);
      obstacles.push({ dLat, weight });
    }

    if (!obstacles.length) continue;

    let blockedAhead = 0;
    for (const ob of obstacles) {
      if (Math.abs(ob.dLat) < 0.56) blockedAhead += ob.weight * (1 - Math.abs(ob.dLat) / 0.56);
    }
    if (blockedAhead < 0.08) continue;

    let bestShift = 0;
    let bestScore = Infinity;
    for (const candShift of PED_GAP_CANDIDATES) {
      const targetLat = clamp(ped.lat + candShift, -0.78, 0.78);
      const actualShift = targetLat - ped.lat;
      if (roadMask) {
        const cx = ped.baseX + ped.fx * ped.along + ped.rx * targetLat;
        const cz = ped.baseZ + ped.fz * ped.along + ped.rz * targetLat;
        if (roadMask.isWalkableWorld(ped.baseX, ped.baseZ) && !roadMask.fitsPedestrian(cx, cz, ped.rx, ped.rz, 0.22)) {
          continue;
        }
      }
      let score = Math.abs(actualShift) * 0.22 - actualShift * 0.03;
      for (const ob of obstacles) {
        const clearance = Math.abs(ob.dLat - actualShift);
        if (clearance < 0.6) score += ob.weight * 2.5 * (1 - clearance / 0.6);
      }
      if (score < bestScore) {
        bestScore = score;
        bestShift = actualShift;
      }
    }

    if (Math.abs(bestShift) > 0.03) {
      const apply = bestShift * clamp(blockedAhead * 0.85, 0.25, 0.85) * (stateMap ? ped.moveFactor : 1);
      ped.lat = clamp(ped.lat + apply, -0.78, 0.78);
      ped.x = ped.baseX + ped.fx * ped.along + ped.rx * ped.lat;
      ped.z = ped.baseZ + ped.fz * ped.along + ped.rz * ped.lat;
      ped.yaw = clamp(ped.yaw - Math.sign(apply) * Math.min(0.18, Math.abs(apply) * 0.26), -Math.PI * 2, Math.PI * 2);
    }
  }

  // Pass 4 (Walking Pedestrians): Soft anti-overlap matched to seamless human shoulder width (~0.52m)
  for (let i = 0; i < walkers.length; i++) {
    const a = walkers[i];
    for (let j = i + 1; j < walkers.length; j++) {
      const b = walkers[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      if (Math.abs(dx) > 0.9 || Math.abs(dz) > 0.9) continue;
      const dist = Math.hypot(dx, dz);
      const minSep = 0.54;
      if (dist < minSep) {
        const dLatA = dx * a.rx + dz * a.rz;
        const sign = dLatA >= 0.02 ? 1 : dLatA <= -0.02 ? -1 : a.traits.hash < b.traits.hash ? 1 : -1;
        const push = (minSep - dist) * 0.55;
        a.lat -= sign * push;
        b.lat += sign * push;
        a.x = a.baseX + a.fx * a.along + a.rx * a.lat;
        a.z = a.baseZ + a.fz * a.along + a.rz * a.lat;
        b.x = b.baseX + b.fx * b.along + b.rx * b.lat;
        b.z = b.baseZ + b.fz * b.along + b.rz * b.lat;
      }
    }
  }

  // Pass 5: Surface containment + kinematic slew-rate smoothing
  for (const item of items) {
    if (item.sitting) continue;

    if (item.kind === 'pedestrian') {
      if (roadMask) {
        item.lat = roadMask.clampPedestrianLateral(item.baseX, item.baseZ, item.rx, item.rz, item.lat, 0.22);
      } else {
        item.lat = clamp(item.lat, -0.82, 0.82);
      }
      if (stateMap) {
        let st = stateMap.get(item.entity.id);
        const speed = Math.max(0, item.entity.speed || 0);
        const desiredSteer = item.yaw - item.baseYaw;
        if (!st || !st.initialized) {
          st = {
            phase: st ? st.phase : item.traits.phase0,
            lat: item.lat,
            along: item.along,
            steerYaw: desiredSteer,
            initialized: true,
            frame: curFrame,
          };
          stateMap.set(item.entity.id, st);
        } else if (dt > 0) {
          if (speed <= 0.05) {
            item.lat = st.lat;
            item.along = st.along;
            item.yaw = item.baseYaw + st.steerYaw;
          } else {
            const maxDeltaLat = (speed * 0.65 + 0.15) * dt;
            const maxDeltaAlong = (speed * 0.35 + 0.05) * dt;
            const maxDeltaYaw = 2.2 * dt;
            st.lat = moveToward(st.lat, item.lat, maxDeltaLat);
            st.along = moveToward(st.along, item.along, maxDeltaAlong);
            st.steerYaw = moveToward(st.steerYaw, desiredSteer, maxDeltaYaw);
            item.lat = st.lat;
            item.along = st.along;
            item.yaw = item.baseYaw + st.steerYaw;
          }
          st.frame = curFrame;
        } else {
          item.lat = st.lat;
          item.along = st.along;
          item.yaw = item.baseYaw + st.steerYaw;
          st.frame = curFrame;
        }
      }
      item.x = item.baseX + item.fx * item.along + item.rx * item.lat;
      item.z = item.baseZ + item.fz * item.along + item.rz * item.lat;
      continue;
    }

    if (roadMask) {
      item.lat = roadMask.clampLateral(item.baseX, item.baseZ, item.rx, item.rz, item.lat, item.halfW);
    } else {
      item.lat = clamp(item.lat, -1.28, 1.28);
    }

    if (stateMap) {
      let st = stateMap.get(item.entity.id);
      const speed = Math.max(0, item.entity.speed || 0);
      const desiredSteer = item.yaw - item.baseYaw;
      if (!st || !st.initialized) {
        st = {
          phase: st ? st.phase : item.traits.phase0,
          lat: item.lat,
          along: item.along,
          steerYaw: desiredSteer,
          initialized: true,
          frame: curFrame,
        };
        stateMap.set(item.entity.id, st);
      } else if (dt > 0) {
        if (speed <= 0.12) {
          item.lat = st.lat;
          item.along = st.along;
          item.yaw = item.baseYaw + st.steerYaw;
        } else {
          const maxDeltaLat = (speed * 0.48 + 0.06) * dt;
          const maxDeltaAlong = (speed * 0.42 + 0.05) * dt;
          const maxDeltaYaw = (1.9 * item.moveFactor + 0.2) * dt;
          st.lat = moveToward(st.lat, item.lat, maxDeltaLat);
          const minAlong = st.along - speed * 0.55 * dt;
          st.along = Math.max(minAlong, moveToward(st.along, item.along, maxDeltaAlong));
          st.steerYaw = moveToward(st.steerYaw, desiredSteer, maxDeltaYaw);
          item.lat = st.lat;
          item.along = st.along;
          item.yaw = item.baseYaw + st.steerYaw;
        }
        st.frame = curFrame;
      } else {
        item.lat = st.lat;
        item.along = st.along;
        item.yaw = item.baseYaw + st.steerYaw;
        st.frame = curFrame;
      }
    }

    item.x = item.baseX + item.fx * item.along + item.rx * item.lat;
    item.z = item.baseZ + item.fz * item.along + item.rz * item.lat;
  }

  // Pass 6: Hard 2D non-overlap solver for ALL vehicles (cars & motorcycles, moving OR stopped).
  // Runs after roadMask clamping and state smoothing so no vehicle can ever be pushed back inside a car body.
  const carOverlapDepth = (cx: number, cz: number, moto: InternalPose, ignoreCar?: InternalPose): number => {
    let total = 0;
    for (const c of cars) {
      if (c === ignoreCar) continue;
      const dx = cx - c.x;
      const dz = cz - c.z;
      if (Math.abs(dx) > 4.8 || Math.abs(dz) > 4.8) continue;
      const dAlong = dx * c.fx + dz * c.fz;
      const dLat = dx * c.rx + dz * c.rz;
      const cosRel = Math.abs(c.fx * moto.fx + c.fz * moto.fz);
      const sinRel = Math.abs(c.rx * moto.fx + c.rz * moto.fz);
      const reqAlong = c.halfL + moto.halfL * cosRel + moto.halfW * sinRel + 0.16;
      const reqLat = c.halfW + moto.halfL * sinRel + moto.halfW * cosRel + 0.14;
      if (Math.abs(dAlong) < reqAlong && Math.abs(dLat) < reqLat) {
        total += Math.min(reqAlong - Math.abs(dAlong), reqLat - Math.abs(dLat)) + 1.0;
      }
    }
    return total;
  };

  const motoOverlapDepth = (cx: number, cz: number, moto: InternalPose): number => {
    let total = 0;
    for (const m of motorcycles) {
      if (m === moto) continue;
      const dx = cx - m.x;
      const dz = cz - m.z;
      if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4) continue;
      const dAlong = dx * m.fx + dz * m.fz;
      const dLat = dx * m.rx + dz * m.rz;
      const reqAlong = m.halfL + moto.halfL + 0.08;
      const reqLat = m.halfW + moto.halfW + 0.08;
      if (Math.abs(dAlong) < reqAlong && Math.abs(dLat) < reqLat) {
        total += Math.min(reqAlong - Math.abs(dAlong), reqLat - Math.abs(dLat)) + 0.5;
      }
    }
    return total;
  };

  const resolveCarMotoOverlaps = (): boolean => {
    let changed = false;
    for (const car of cars) {
      for (const moto of motorcycles) {
        const dx = moto.x - car.x;
        const dz = moto.z - car.z;
        if (Math.abs(dx) > 4.8 || Math.abs(dz) > 4.8) continue;

        const dAlong = dx * car.fx + dz * car.fz;
        const dLat = dx * car.rx + dz * car.rz;
        const cosRel = Math.abs(car.fx * moto.fx + car.fz * moto.fz);
        const sinRel = Math.abs(car.rx * moto.fx + car.rz * moto.fz);
        const reqAlong = car.halfL + moto.halfL * cosRel + moto.halfW * sinRel + 0.16;
        const reqLat = car.halfW + moto.halfL * sinRel + moto.halfW * cosRel + 0.14;

        if (Math.abs(dAlong) < reqAlong && Math.abs(dLat) < reqLat) {
          const candidates: { along: number; lat: number; penalty: number }[] = [
            { along: dAlong, lat: reqLat, penalty: 0 },
            { along: dAlong, lat: -reqLat, penalty: 0 },
            { along: -reqAlong, lat: dLat, penalty: 0.18 },
            { along: -reqAlong, lat: reqLat, penalty: 0.25 },
            { along: -reqAlong, lat: -reqLat, penalty: 0.25 },
            { along: reqAlong, lat: dLat, penalty: dAlong > 0.4 ? 0.35 : 1.8 },
            { along: -(reqAlong + 4.4), lat: dLat, penalty: 2.2 },
          ];

          let bestX = moto.x;
          let bestZ = moto.z;
          let bestCost = Infinity;

          for (const cand of candidates) {
            const cx = car.x + car.fx * cand.along + car.rx * cand.lat;
            const cz = car.z + car.fz * cand.along + car.rz * cand.lat;
            const fits = !roadMask || roadMask.fitsVehicle(cx, cz, moto.rx, moto.rz, moto.halfW);
            const otherCarPenalty = carOverlapDepth(cx, cz, moto, car) * 40;
            const otherMotoPenalty = motoOverlapDepth(cx, cz, moto) * 6;
            const moveDist = Math.hypot(cx - moto.x, cz - moto.z);
            const cost = moveDist + cand.penalty + otherCarPenalty + otherMotoPenalty + (fits ? 0 : 120);
            if (cost < bestCost) {
              bestCost = cost;
              bestX = cx;
              bestZ = cz;
            }
          }

          moto.x = bestX;
          moto.z = bestZ;
          syncItemOffsets(moto, stateMap);
          changed = true;
        }
      }
    }
    return changed;
  };

  for (let iter = 0; iter < 5; iter++) {
    let anyAdjusted = false;

    // 6a. Car <-> Car separation (prevent bumper-to-bumper or side overlap)
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) > 5.5 || Math.abs(dz) > 5.5) continue;
        const dAlong = dx * a.fx + dz * a.fz;
        const dLat = dx * a.rx + dz * a.rz;
        const cosRel = Math.abs(a.fx * b.fx + a.fz * b.fz);
        const sinRel = Math.abs(a.rx * b.fx + a.rz * b.fz);
        const reqAlong = a.halfL + b.halfL * cosRel + b.halfW * sinRel + 0.18;
        const reqLat = a.halfW + b.halfL * sinRel + b.halfW * cosRel + 0.14;
        if (Math.abs(dAlong) < reqAlong && Math.abs(dLat) < reqLat) {
          const penAlong = reqAlong - Math.abs(dAlong);
          const penLat = reqLat - Math.abs(dLat);
          const aMoving = (a.entity.speed || 0) > 0.12;
          const bMoving = (b.entity.speed || 0) > 0.12;
          const shareA = aMoving === bMoving ? 0.5 : aMoving ? 1 : 0;
          const shareB = 1 - shareA;
          if (penAlong <= penLat) {
            const sign = dAlong >= 0 ? 1 : -1;
            a.x -= a.fx * sign * penAlong * shareA;
            a.z -= a.fz * sign * penAlong * shareA;
            b.x += a.fx * sign * penAlong * shareB;
            b.z += a.fz * sign * penAlong * shareB;
          } else {
            const sign = dLat >= 0 ? 1 : -1;
            const candAx = a.x - a.rx * sign * penLat * shareA;
            const candAz = a.z - a.rz * sign * penLat * shareA;
            const candBx = b.x + a.rx * sign * penLat * shareB;
            const candBz = b.z + a.rz * sign * penLat * shareB;
            if (
              !roadMask ||
              (roadMask.fitsVehicle(candAx, candAz, a.rx, a.rz, a.halfW) &&
                roadMask.fitsVehicle(candBx, candBz, b.rx, b.rz, b.halfW))
            ) {
              a.x = candAx;
              a.z = candAz;
              b.x = candBx;
              b.z = candBz;
            } else {
              const signA = dAlong >= 0 ? 1 : -1;
              a.x -= a.fx * signA * penAlong * shareA;
              a.z -= a.fz * signA * penAlong * shareA;
              b.x += a.fx * signA * penAlong * shareB;
              b.z += a.fz * signA * penAlong * shareB;
            }
          }
          syncItemOffsets(a, stateMap);
          syncItemOffsets(b, stateMap);
          anyAdjusted = true;
        }
      }
    }

    // 6b. Car <-> Motorcycle hard separation
    if (resolveCarMotoOverlaps()) anyAdjusted = true;

    // 6c. Motorcycle <-> Motorcycle hard separation (never shoves a bike back into a car or sidewalk)
    for (let i = 0; i < motorcycles.length; i++) {
      const a = motorcycles[i];
      for (let j = i + 1; j < motorcycles.length; j++) {
        const b = motorcycles[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) > 2.6 || Math.abs(dz) > 2.6) continue;

        const dAlong = dx * a.fx + dz * a.fz;
        const dLat = dx * a.rx + dz * a.rz;
        const cosRel = Math.abs(a.fx * b.fx + a.fz * b.fz);
        const sinRel = Math.abs(a.rx * b.fx + a.rz * b.fz);
        const reqAlong = a.halfL + b.halfL * cosRel + b.halfW * sinRel + 0.10;
        const reqLat = a.halfW + b.halfL * sinRel + b.halfW * cosRel + 0.10;

        if (Math.abs(dAlong) < reqAlong && Math.abs(dLat) < reqLat) {
          const penLat = reqLat - Math.abs(dLat);
          const penAlong = reqAlong - Math.abs(dAlong);
          const aMoving = (a.entity.speed || 0) > 0.12;
          const bMoving = (b.entity.speed || 0) > 0.12;
          let shareA = 0.5;
          let shareB = 0.5;
          if (stateMap && aMoving !== bMoving) {
            shareA = aMoving ? 1 : 0;
            shareB = bMoving ? 1 : 0;
          }

          const latSign = dLat >= 0.02 ? 1 : dLat <= -0.02 ? -1 : a.traits.hash < b.traits.hash ? 1 : -1;
          const alongSign = dAlong >= 0 ? 1 : -1;

          const tryLatAx = a.x - a.rx * latSign * penLat * shareA;
          const tryLatAz = a.z - a.rz * latSign * penLat * shareA;
          const tryLatBx = b.x + a.rx * latSign * penLat * shareB;
          const tryLatBz = b.z + a.rz * latSign * penLat * shareB;
          const latClean =
            (!roadMask ||
              ((shareA === 0 || roadMask.fitsVehicle(tryLatAx, tryLatAz, a.rx, a.rz, a.halfW)) &&
                (shareB === 0 || roadMask.fitsVehicle(tryLatBx, tryLatBz, b.rx, b.rz, b.halfW)))) &&
            (shareA === 0 || carOverlapDepth(tryLatAx, tryLatAz, a) === 0) &&
            (shareB === 0 || carOverlapDepth(tryLatBx, tryLatBz, b) === 0);

          if (penLat <= penAlong * 1.15 && latClean) {
            a.x = tryLatAx;
            a.z = tryLatAz;
            b.x = tryLatBx;
            b.z = tryLatBz;
          } else {
            // Try longitudinal separation; if one side hits a car, push the free side instead
            const candAx = a.x - a.fx * alongSign * penAlong * shareA;
            const candAz = a.z - a.fz * alongSign * penAlong * shareA;
            const candBx = b.x + a.fx * alongSign * penAlong * shareB;
            const candBz = b.z + a.fz * alongSign * penAlong * shareB;
            const aHit = shareA > 0 && carOverlapDepth(candAx, candAz, a) > 0;
            const bHit = shareB > 0 && carOverlapDepth(candBx, candBz, b) > 0;
            if (aHit && !bHit) {
              b.x += a.fx * alongSign * penAlong;
              b.z += a.fz * alongSign * penAlong;
            } else if (bHit && !aHit) {
              a.x -= a.fx * alongSign * penAlong;
              a.z -= a.fz * alongSign * penAlong;
            } else {
              a.x = candAx;
              a.z = candAz;
              b.x = candBx;
              b.z = candBz;
            }
          }
          syncItemOffsets(a, stateMap);
          syncItemOffsets(b, stateMap);
          anyAdjusted = true;
        }
      }
    }

    // Final car-moto pass in each iteration ensures bikes stay strictly clear of cars
    if (resolveCarMotoOverlaps()) anyAdjusted = true;

    if (!anyAdjusted) break;
  }

  const result = new Map<string, ChaoticPose>();
  for (const item of items) {
    if (item.sitting) {
      result.set(item.entity.id, { x: item.baseX, z: item.baseZ, yaw: item.baseYaw });
    } else {
      result.set(item.entity.id, { x: item.x, z: item.z, yaw: item.yaw });
    }
  }

  if (stateMap && stateMap.size > entities.length * 2 + 256) {
    for (const [id, st] of stateMap) {
      if (st.frame !== curFrame) stateMap.delete(id);
    }
  }

  return result;
}
