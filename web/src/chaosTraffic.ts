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

/**
 * Lightweight 2D raster mask of drivable asphalt surfaces vs sidewalks built once from MapData.
 * Used in O(1) time per vehicle to guarantee lateral offsets never push vehicles onto sidewalks or off-road.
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
      const bit =
        surface.kind === 'road' || surface.kind === 'crossing'
          ? ROAD_BIT
          : surface.kind === 'sidewalk'
            ? SIDEWALK_BIT
            : 0;
      if (bit) this.rasterizePolygonWithHoles(surface.polygons, cellSize, bit);
    }
    for (const path of map.campusPaths ?? []) {
      if (path.kind === 'service_road') {
        this.rasterizePolygonWithHoles(path.polygons, cellSize, SERVICE_ROAD_BIT);
      }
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

  /** True if Three.js world coordinate (wx, wz) lies on drivable road/service_road and not on a sidewalk. */
  isDrivableWorld(wx: number, wz: number): boolean {
    const sx = wx + this.origin[0];
    const sy = this.origin[1] - wz;
    const gx = Math.floor((sx - this.minX) * this.invCell);
    const gy = Math.floor((sy - this.minY) * this.invCell);
    if (gx < 0 || gx >= this.cols || gy < 0 || gy >= this.rows) return true;
    const bits = this.grid[gy * this.cols + gx];
    if ((bits & SERVICE_ROAD_BIT) !== 0) return true;
    return (bits & ROAD_BIT) !== 0 && (bits & SIDEWALK_BIT) === 0;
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
    // Even lat = 0 grazes a curb corner (e.g. tight campus turn): nudge slightly onto clean asphalt if nearby.
    for (const step of [0.22, -0.22, 0.45, -0.45, 0.7, -0.7]) {
      if (this.fitsVehicle(baseX + rx * step, baseZ + rz * step, rx, rz, halfWidth)) {
        return step;
      }
    }
    return 0;
  }
}

interface RiderTraits {
  hash: number;
  baseSlot: number;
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
  const baseSlot = clamp(slotIdx * 0.62 + (u2 - 0.5) * 0.32, -1.02, 1.02);
  const aggressiveness = u1 - 0.45; // in [-0.45, +0.55]
  const weaveFreq = 0.65 + (h % 7) * 0.1;
  const spatialFreq = 0.14 + (h % 7) * 0.022;
  const weaveAmp = 0.24 + ((h >>> 4) % 5) * 0.055;
  const phase0 = ((h >>> 8) % 628) * 0.01;
  return { hash: h, baseSlot, aggressiveness, weaveFreq, spatialFreq, weaveAmp, phase0, u1, u2, u3 };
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

let frameCounter = 0;

/**
 * Compute smooth, curb-contained 3D traffic poses for all entities:
 * - Spreads motorcycles across 3-4 abreast tracks with velocity-proportional weaving & overtaking
 * - Eliminates sideways snaps when stopping: stopped vehicles latch in place with zero lateral velocity
 * - Clamps all lateral offsets against drivable road surfaces so vehicles never jump onto sidewalks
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

  const items: InternalPose[] = [];
  const motorcycles: InternalPose[] = [];
  const cars: InternalPose[] = [];

  for (const entity of entities) {
    const [baseX, baseZ] = bodyPosition(entity, origin);
    const headingRad = (entity.angle * Math.PI) / 180;
    const fx = Math.sin(headingRad);
    const fz = -Math.cos(headingRad);
    const rx = Math.cos(headingRad);
    const rz = Math.sin(headingRad);
    const baseYaw = -headingRad;
    const speed = Math.max(0, entity.speed || 0);

    if (entity.type === 'pedestrian') {
      items.push({
        entity,
        kind: 'pedestrian',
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
        traits: getRiderTraits(entity.id),
      });
      continue;
    }

    const traits = getRiderTraits(entity.id);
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
        0.12 * Math.cos(phase * 1.6 + traits.phase0 * 1.1);

      if (agentState && agentState.initialized && speed <= 0.12) {
        // Completely stopped: hold exact current lateral/longitudinal offset with zero twitch.
        lat = agentState.lat;
        along = agentState.along;
        steerYaw = agentState.steerYaw;
      } else {
        lat = clamp(traits.baseSlot + latWave * (stateMap ? 1 : moveFactor), -1.12, 1.12);
        const overtakeOsc = Math.sin(phase * 0.62 + traits.phase0 * 0.5);
        along =
          moveFactor *
          (traits.aggressiveness * 0.95 +
            overtakeOsc * (0.3 + Math.max(0, traits.aggressiveness) * 0.55));
        const dLatDs =
          (traits.weaveAmp * Math.cos(phase) -
            0.192 * Math.sin(phase * 1.6 + traits.phase0 * 1.1)) *
          (stateMap ? traits.spatialFreq : traits.weaveFreq / Math.max(2.2, speed));
        const restYaw = (traits.u3 - 0.5) * 0.05;
        steerYaw =
          restYaw * (1 - moveFactor) +
          clamp(-Math.atan2(dLatDs, 1) * 0.8, -0.2, 0.2) * moveFactor;
      }
    } else {
      // Car: subtle lane-keeping imperfection only
      along = (traits.u1 - 0.5) * 0.12 * moveFactor;
      lat = (traits.u2 - 0.5) * 0.14;
      steerYaw = (traits.u3 - 0.5) * 0.015 * moveFactor;
    }

    if (roadMask) {
      lat = roadMask.clampLateral(baseX, baseZ, rx, rz, lat, entity.width * 0.5);
    }

    const item: InternalPose = {
      entity,
      kind: entity.type,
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
      traits,
    };
    items.push(item);
    if (entity.type === 'motorcycle') motorcycles.push(item);
    else if (entity.type === 'car') cars.push(item);
  }

  // Pass 1: Smooth, mobility-weighted motorcycle anti-overlap (stopped bikes stay anchored!)
  for (let pass = 0; pass < 2; pass++) {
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
        const minLatSep = 0.58;
        const maxAlongSep = 1.35;
        if (Math.abs(dAlong) < maxAlongSep && Math.abs(dLat) < minLatSep) {
          const wA = stateMap ? a.moveFactor : 1;
          const wB = stateMap ? b.moveFactor : 1;
          const wSum = wA + wB;
          if (wSum < 1e-4) continue;
          const shareA = wA / wSum;
          const shareB = wB / wSum;

          // Smooth longitudinal envelope -> 0 at |dAlong| == maxAlongSep (no boundary step jump!)
          const alongEnv = 1 - Math.abs(dAlong) / maxAlongSep;
          const sign =
            dLat >= 0.03 ? 1 : dLat <= -0.03 ? -1 : a.traits.hash < b.traits.hash ? 1 : -1;
          const totalLatPush = (minLatSep - Math.abs(dLat)) * alongEnv * 0.9;
          const totalAlongPush = 0.22 * alongEnv * (dAlong >= 0 ? 1 : -1);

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

  // Pass 2: Smooth car-flank overtaking & repulsion (never shoves stopped bikes or onto sidewalks)
  for (const moto of motorcycles) {
    if (stateMap && moto.moveFactor <= 0.01) continue;
    for (const car of cars) {
      const dx = moto.x - car.x;
      const dz = moto.z - car.z;
      if (Math.abs(dx) > 5.0 || Math.abs(dz) > 5.0) continue;
      if (moto.fx * car.fx + moto.fz * car.fz <= 0.45) continue;

      const dAlong = dx * car.fx + dz * car.fz;
      const dLat = dx * car.rx + dz * car.rz;
      const bodyAlong = car.entity.length * 0.5 + moto.entity.length * 0.5;
      const outerAlong = bodyAlong + 0.55;
      if (Math.abs(dAlong) < outerAlong) {
        const minLat = car.entity.width * 0.5 + moto.entity.width * 0.5 + 0.14;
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
              !roadMask.fitsVehicle(preferredX, preferredZ, moto.rx, moto.rz, moto.entity.width * 0.5) &&
              roadMask.fitsVehicle(altX, altZ, moto.rx, moto.rz, moto.entity.width * 0.5)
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
            moto.yaw = clamp(moto.yaw + steerSign * 0.1 * env * moto.moveFactor, -Math.PI * 2, Math.PI * 2);
          }
        }
      }
    }
  }

  // Final pass: Road-curb containment + non-holonomic kinematic slew-rate smoothing
  const result = new Map<string, ChaoticPose>();
  for (const item of items) {
    if (item.kind !== 'pedestrian') {
      if (roadMask) {
        item.lat = roadMask.clampLateral(
          item.baseX,
          item.baseZ,
          item.rx,
          item.rz,
          item.lat,
          item.entity.width * 0.5,
        );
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
            // Vehicle is stopped: zero lateral/longitudinal/yaw jump!
            item.lat = st.lat;
            item.along = st.along;
            item.yaw = item.baseYaw + st.steerYaw;
          } else {
            const maxDeltaLat = (speed * 0.45 + 0.05) * dt;
            const maxDeltaAlong = (speed * 0.4 + 0.05) * dt;
            const maxDeltaYaw = (1.8 * item.moveFactor + 0.2) * dt;
            st.lat = moveToward(st.lat, item.lat, maxDeltaLat);
            // Prevent backward surge faster than forward speed during braking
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
    result.set(item.entity.id, { x: item.x, z: item.z, yaw: item.yaw });
  }

  if (stateMap && stateMap.size > entities.length * 2 + 256) {
    for (const [id, st] of stateMap) {
      if (st.frame !== curFrame) stateMap.delete(id);
    }
  }

  return result;
}
