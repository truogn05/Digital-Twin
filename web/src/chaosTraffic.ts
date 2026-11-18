import { bodyPosition } from './spatial.ts';
import type { Entity, Kind, XY } from './types.ts';

export interface ChaoticPose {
  x: number;
  z: number;
  yaw: number;
}

interface RiderTraits {
  hash: number;
  baseSlot: number;
  aggressiveness: number;
  weaveFreq: number;
  weaveAmp: number;
  phase0: number;
  u1: number;
  u2: number;
  u3: number;
}

interface InternalPose {
  entity: Entity;
  kind: Kind;
  x: number;
  z: number;
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  yaw: number;
  lat: number;
  along: number;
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
  const u1 = ((h % 1000) / 999);
  const u2 = ((((h >>> 10) ^ h) & 0x3ff) / 1023);
  const u3 = ((((h >>> 20) ^ h) & 0x3ff) / 1023);
  const slotIdx = ((h >>> 5) & 3) - 1.5; // -1.5, -0.5, +0.5, +1.5 (4 abreast bands)
  const baseSlot = Math.max(-1.25, Math.min(1.25, slotIdx * 0.72 + (u2 - 0.5) * 0.44));
  const aggressiveness = u1 - 0.45; // in [-0.45, +0.55]
  const weaveFreq = 0.65 + (h % 7) * 0.11;
  const weaveAmp = 0.32 + ((h >>> 4) % 5) * 0.08;
  const phase0 = ((h >>> 8) % 628) * 0.01;
  return { hash: h, baseSlot, aggressiveness, weaveFreq, weaveAmp, phase0, u1, u2, u3 };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Compute dynamic 3D traffic poses for all entities:
 * - Spreads motorcycles across 3-4 irregular lateral abreast lanes with weaving & overtaking
 * - Adds dynamic steering yaw into weaves/overtakes
 * - Separates overlapping motorcycles and steers them around car flanks without intersecting cars
 */
export function computeChaoticPoses(
  entities: Entity[],
  origin: XY,
  timeSec = 0,
): Map<string, ChaoticPose> {
  const t = Number.isFinite(timeSec) ? timeSec : 0;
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

    if (entity.type === 'pedestrian') {
      const pedPose: InternalPose = {
        entity,
        kind: 'pedestrian',
        x: baseX,
        z: baseZ,
        fx,
        fz,
        rx,
        rz,
        yaw: baseYaw,
        lat: 0,
        along: 0,
        traits: getRiderTraits(entity.id),
      };
      items.push(pedPose);
      continue;
    }

    const traits = getRiderTraits(entity.id);
    let along = 0;
    let lat = 0;
    let steerYaw = 0;

    if (entity.type === 'motorcycle') {
      if (entity.speed > 0.8) {
        const overtakeSpeed = 0.35 + Math.max(0, traits.aggressiveness) * 0.55;
        const overtakeCycle = (t * overtakeSpeed + traits.phase0) % (Math.PI * 2);
        along =
          traits.aggressiveness * 1.65 +
          Math.sin(overtakeCycle) * (0.45 + Math.max(0, traits.aggressiveness) * 0.95);
        const latWave =
          traits.weaveAmp * Math.sin(t * traits.weaveFreq + traits.phase0) +
          0.18 * Math.cos(t * traits.weaveFreq * 1.6 + traits.phase0 * 2.1);
        lat = clamp(traits.baseSlot + latWave, -1.35, 1.35);
        const dLat = traits.weaveAmp * traits.weaveFreq * Math.cos(t * traits.weaveFreq + traits.phase0);
        steerYaw = clamp(-Math.atan2(dLat, Math.max(2.2, entity.speed)) * 0.75, -0.22, 0.22);
      } else {
        lat = clamp(traits.baseSlot * 1.08 + Math.sin(traits.phase0) * 0.18, -1.35, 1.35);
        along = (traits.u1 - 0.5) * 1.35;
        steerYaw = (traits.u3 - 0.5) * 0.16;
      }
    } else {
      // Car
      along = (traits.u1 - 0.5) * 0.25;
      lat = (traits.u2 - 0.5) * 0.22;
      steerYaw = (traits.u3 - 0.5) * 0.025;
    }

    const item: InternalPose = {
      entity,
      kind: entity.type,
      x: baseX + fx * along + rx * lat,
      z: baseZ + fz * along + rz * lat,
      fx,
      fz,
      rx,
      rz,
      yaw: baseYaw + steerYaw,
      lat,
      along,
      traits,
    };
    items.push(item);
    if (entity.type === 'motorcycle') motorcycles.push(item);
    else if (entity.type === 'car') cars.push(item);
  }

  // Pass 1: Motorcycle swarm anti-overlap so bikes pack 3-4 abreast cleanly
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < motorcycles.length; i++) {
      const a = motorcycles[i];
      for (let j = i + 1; j < motorcycles.length; j++) {
        const b = motorcycles[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        if (Math.abs(dx) > 3.2 || Math.abs(dz) > 3.2) continue;
        if (a.fx * b.fx + a.fz * b.fz <= 0.45) continue;

        const dAlong = dx * a.fx + dz * a.fz;
        const dLat = dx * a.rx + dz * a.rz;
        const minLatSep = 0.62;
        if (Math.abs(dAlong) < 1.35 && Math.abs(dLat) < minLatSep) {
          const sign = dLat >= 0.02 ? 1 : dLat <= -0.02 ? -1 : (a.traits.hash & 1 ? 1 : -1);
          const pushLat = (minLatSep - Math.abs(dLat)) * 0.55;
          const pushAlong = dAlong >= 0 ? 0.18 : -0.18;

          a.x -= a.rx * sign * pushLat + a.fx * pushAlong;
          a.z -= a.rz * sign * pushLat + a.fz * pushAlong;
          b.x += a.rx * sign * pushLat + a.fx * pushAlong;
          b.z += a.rz * sign * pushLat + a.fz * pushAlong;
        }
      }
    }
  }

  // Pass 2: Car-flank overtaking & repulsion (push motorcycles cleanly to car's left or right flank)
  for (const moto of motorcycles) {
    for (const car of cars) {
      const dx = moto.x - car.x;
      const dz = moto.z - car.z;
      if (Math.abs(dx) > 5.5 || Math.abs(dz) > 5.5) continue;
      if (moto.fx * car.fx + moto.fz * car.fz <= 0.45) continue;

      const dAlong = dx * car.fx + dz * car.fz;
      const dLat = dx * car.rx + dz * car.rz;
      const longitudinalReach = car.entity.length * 0.5 + moto.entity.length * 0.5 + 0.85;
      if (Math.abs(dAlong) < longitudinalReach) {
        const minLat = car.entity.width * 0.5 + moto.entity.width * 0.5 + 0.16;
        if (Math.abs(dLat) < minLat) {
          const side = dLat >= 0.05 ? 1 : dLat <= -0.05 ? -1 : ((moto.traits.hash & 1) ? 1 : -1);
          const targetLat = side * minLat;
          const shift = targetLat - dLat;
          moto.x += car.rx * shift;
          moto.z += car.rz * shift;
          // Angle visibly into/out of the passing flank while passing car
          if (moto.entity.speed > 0.6) {
            const steerSign = dAlong < 0 ? -side : side * 0.5;
            moto.yaw = clamp(moto.yaw + steerSign * 0.11, -Math.PI * 2, Math.PI * 2);
          }
        }
      }
    }
  }

  const result = new Map<string, ChaoticPose>();
  for (const item of items) {
    result.set(item.entity.id, { x: item.x, z: item.z, yaw: item.yaw });
  }
  return result;
}
