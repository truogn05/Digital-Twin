import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BENCH_SEAT_TOP_Y } from './benches.ts';
import type { Entity, Kind } from './types.ts';

/**
 * Low-poly, cartoon-style 3D models for pedestrians, scooters and cars
 * (green stick figure, yellow scooter with a green rider, blue sedan) plus
 * simple procedural animation:
 *  - pedestrians swing arms/legs proportional to walking speed and bob slightly,
 *    sitting pedestrians sit upright on stone plaza benches with bent knees;
 *  - scooters and cars roll their wheels according to speed and have a subtle
 *    suspension bob.
 *
 * Every rigid part is a single InstancedMesh (vertex-coloured), so thousands of
 * agents still cost only a handful of draw calls.
 * Model convention: metres, ground at y = 0, forward = -Z, centred on origin.
 */

export const AGENT_COLORS = { pedestrian: 0x58cf55, motorcycle: 0xf6c90e, car: 0x3f9fea } as const;
const TIRE = 0x262a2e;
const RIM = 0xf7f7f7;
const DARK = 0x323a42;
const GLASS = 0xdff2ff;
const HEADLIGHT = 0xfff3b0;
const TAILLIGHT = 0xe53935;
const SITTING_TINT = 0x2b9e86;
const INCIDENT_TINT = 0xdc2626;

const VEHICLE_GROUND_Y = 0.09;
const PED_GROUND_Y = 0.145;
const STRIDE_LENGTH = 1.4; // metres per full walk cycle (two steps)
const HIP_Y = 0.8;
// Hip centre rests right on top of the stone bench seat (thigh radius 0.07m)
const SIT_HIP_WORLD_Y = BENCH_SEAT_TOP_Y + 0.068;

type Anim = 'static' | 'wheel' | 'leg' | 'seatedLeg' | 'arm';
type V3 = [number, number, number];

export interface AgentPose { entity: Entity; x: number; z: number; yaw: number }

interface Part {
  geometry: THREE.BufferGeometry;
  pivots: THREE.Vector3[];
  anim: Anim;
  mesh?: THREE.InstancedMesh;
  tint?: THREE.InstancedBufferAttribute;
}

interface KindModel { parts: Part[]; nominalLength: number; wheelRadius: number }

interface AnimState { phase: number; wheel: number; seed: number; frame: number }

// ---------------------------------------------------------------- geometry helpers

function paint(source: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  if (!merged) throw new Error('agentModels: failed to merge geometries');
  merged.computeBoundingSphere();
  return merged;
}

function box(size: V3, at: V3, color: number, rotX = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(...size);
  if (rotX) g.rotateX(rotX);
  g.translate(...at);
  return paint(g, color);
}

function roundBox(size: V3, radius: number, at: V3, color: number, rotX = 0): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius);
  if (rotX) g.rotateX(rotX);
  g.translate(...at);
  return paint(g, color);
}

function ball(radius: number, at: V3, color: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(radius, 14, 10);
  g.translate(...at);
  return paint(g, color);
}

/** Capsule between two points – used for all stick-figure limbs. */
function limb(a: V3, b: V3, radius: number, color: number): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const length = Math.max(0.001, dir.length());
  const g = new THREE.CapsuleGeometry(radius, length, 3, 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const mid = from.add(to).multiplyScalar(0.5);
  g.translate(mid.x, mid.y, mid.z);
  return paint(g, color);
}

/** Wheel centred at origin, axle along X: dark tyre, white rim, cross spokes (to make spinning visible). */
function wheel(radius: number, width: number): THREE.BufferGeometry {
  const tyre = new THREE.CylinderGeometry(radius, radius, width, 18);
  tyre.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(radius * 0.66, radius * 0.66, width * 1.08, 18);
  rim.rotateZ(Math.PI / 2);
  const spokeA = new THREE.BoxGeometry(width * 1.16, radius * 1.2, radius * 0.16);
  const spokeB = new THREE.BoxGeometry(width * 1.16, radius * 0.16, radius * 1.2);
  return merge([paint(tyre, TIRE), paint(rim, RIM), paint(spokeA, DARK), paint(spokeB, DARK)]);
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- models

function buildPedestrian(): KindModel {
  const c = AGENT_COLORS.pedestrian;
  const body = merge([
    ball(0.15, [0, 1.53, 0], c),
    limb([0, 0.86, 0], [0, 1.3, 0], 0.12, c),
  ]);
  const leg = limb([0, 0, 0], [0, -0.72, 0], 0.075, c);
  // Bent bench-sitting leg: thigh horizontal forward (-Z) on seat + lower leg down to plaza ground
  const seatedLeg = merge([
    limb([0, 0, 0], [0, -0.02, -0.34], 0.072, c),
    limb([0, -0.02, -0.34], [0, -0.45, -0.36], 0.068, c),
  ]);
  const arm = limb([0, 0, 0], [0, -0.55, 0], 0.062, c);
  return {
    nominalLength: 0.5,
    wheelRadius: 1,
    parts: [
      { geometry: body, pivots: [v(0, 0, 0)], anim: 'static' },
      { geometry: leg, pivots: [v(-0.085, HIP_Y, 0), v(0.085, HIP_Y, 0)], anim: 'leg' },
      { geometry: seatedLeg, pivots: [v(-0.095, HIP_Y, 0), v(0.095, HIP_Y, 0)], anim: 'seatedLeg' },
      { geometry: arm, pivots: [v(-0.2, 1.3, 0), v(0.2, 1.3, 0)], anim: 'arm' },
    ],
  };
}

function buildMotorcycle(): KindModel {
  const y = AGENT_COLORS.motorcycle;
  const g = AGENT_COLORS.pedestrian;
  const r = 0.25;
  const chassis = merge([
    // scooter body
    box([0.34, 0.1, 0.75], [0, 0.33, -0.02], y),
    roundBox([0.48, 0.4, 0.78], 0.12, [0, 0.55, 0.38], y),
    roundBox([0.44, 0.62, 0.16], 0.06, [0, 0.66, -0.44], y, 0.25),
    roundBox([0.18, 0.1, 0.4], 0.04, [0, 0.55, -0.62], y),
    roundBox([0.4, 0.12, 0.6], 0.04, [0, 0.8, 0.32], DARK),
    limb([0, 0.62, -0.5], [0, 1.12, -0.44], 0.035, DARK),
    limb([-0.31, 1.14, -0.43], [0.31, 1.14, -0.43], 0.026, DARK),
    ball(0.075, [0, 0.98, -0.56], HEADLIGHT),
    box([0.2, 0.06, 0.04], [0, 0.62, 0.78], TAILLIGHT),
    // rider
    ball(0.15, [0, 1.66, 0.12], g),
    limb([0, 0.95, 0.3], [0, 1.42, 0.18], 0.14, g),
    ...[-1, 1].flatMap((s) => [
      limb([0.12 * s, 0.92, 0.28], [0.16 * s, 0.98, -0.1], 0.075, g),
      limb([0.16 * s, 0.98, -0.1], [0.16 * s, 0.42, -0.18], 0.07, g),
      limb([0.19 * s, 1.36, 0.2], [0.24 * s, 1.18, -0.08], 0.06, g),
      limb([0.24 * s, 1.18, -0.08], [0.27 * s, 1.14, -0.4], 0.055, g),
    ]),
  ]);
  return {
    nominalLength: 2.0,
    wheelRadius: r,
    parts: [
      { geometry: chassis, pivots: [v(0, 0, 0)], anim: 'static' },
      { geometry: wheel(r, 0.11), pivots: [v(0, r, -0.62), v(0, r, 0.62)], anim: 'wheel' },
    ],
  };
}

function buildCar(): KindModel {
  const b = AGENT_COLORS.car;
  const r = 0.34;
  const body = merge([
    roundBox([1.76, 0.6, 4.4], 0.18, [0, 0.62, 0], b),
    roundBox([1.56, 0.56, 2.3], 0.2, [0, 1.12, 0.2], b),
    box([1.58, 0.3, 0.9], [0, 1.15, -0.32], GLASS),
    box([1.58, 0.3, 0.85], [0, 1.15, 0.75], GLASS),
    box([1.36, 0.3, 0.04], [0, 1.15, -0.96], GLASS),
    box([1.36, 0.3, 0.04], [0, 1.15, 1.36], GLASS),
    box([1.78, 0.04, 0.18], [0, 0.82, 0.1], DARK),
    box([1.8, 0.1, 0.12], [0, 0.4, -2.18], DARK),
    box([1.8, 0.1, 0.12], [0, 0.4, 2.18], DARK),
    ...[-1, 1].flatMap((s) => [
      box([0.36, 0.12, 0.04], [0.58 * s, 0.72, -2.2], HEADLIGHT),
      box([0.32, 0.12, 0.04], [0.6 * s, 0.74, 2.2], TAILLIGHT),
    ]),
  ]);
  return {
    nominalLength: 4.6,
    wheelRadius: r,
    parts: [
      { geometry: body, pivots: [v(0, 0, 0)], anim: 'static' },
      {
        geometry: wheel(r, 0.24),
        pivots: [v(-0.8, r, -1.38), v(0.8, r, -1.38), v(-0.8, r, 1.38), v(0.8, r, 1.38)],
        anim: 'wheel',
      },
    ],
  };
}

function hashSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ---------------------------------------------------------------- renderer

export class AgentRenderer {
  readonly group = new THREE.Group();
  private material: THREE.MeshStandardMaterial;
  private models: Record<Kind, KindModel>;
  private states = new Map<string, AnimState>();
  private frame = 0;
  private time = 0;
  private base = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private world = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private scl = new THREE.Vector3();
  private euler = new THREE.Euler();
  private yAxis = new THREE.Vector3(0, 1, 0);
  private sitTint = new THREE.Color(SITTING_TINT);
  private incidentTint = new THREE.Color(INCIDENT_TINT);

  constructor() {
    this.group.name = 'agents';
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
    // Per-instance tint (rgb + mix amount) used for sitting / incident highlighting.
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 instanceTint;')
        .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\n  vColor.rgb = mix(vColor.rgb, instanceTint.rgb, instanceTint.a);\n#endif');
    };
    this.material.customProgramCacheKey = () => 'agent-instance-tint';
    this.models = { pedestrian: buildPedestrian(), motorcycle: buildMotorcycle(), car: buildCar() };
  }

  /** Draw all agents. `dt` is the elapsed animation time in seconds (0 while paused). */
  update(poses: AgentPose[], dt: number) {
    this.frame++;
    this.time += dt;
    const grouped: Record<Kind, AgentPose[]> = { car: [], motorcycle: [], pedestrian: [] };
    for (const pose of poses) grouped[pose.entity.type]?.push(pose);
    (Object.keys(grouped) as Kind[]).forEach((kind) => this.drawKind(kind, grouped[kind], dt));
    if (this.states.size > poses.length * 2 + 256) {
      for (const [id, state] of this.states) if (state.frame !== this.frame) this.states.delete(id);
    }
  }

  private state(id: string): AnimState {
    let state = this.states.get(id);
    if (!state) {
      const seed = hashSeed(id);
      state = { phase: seed * Math.PI * 2, wheel: seed * Math.PI, seed, frame: this.frame };
      this.states.set(id, state);
    }
    state.frame = this.frame;
    return state;
  }

  private ensureCapacity(part: Part, needed: number): THREE.InstancedMesh {
    if (part.mesh && part.mesh.instanceMatrix.count >= needed) return part.mesh;
    if (part.mesh) { this.group.remove(part.mesh); part.mesh.dispose(); }
    const capacity = Math.max(64, 2 ** Math.ceil(Math.log2(Math.max(1, needed))));
    const mesh = new THREE.InstancedMesh(part.geometry, this.material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    tint.setUsage(THREE.DynamicDrawUsage);
    part.geometry.setAttribute('instanceTint', tint);
    part.mesh = mesh;
    part.tint = tint;
    this.group.add(mesh);
    return mesh;
  }

  private drawKind(kind: Kind, poses: AgentPose[], dt: number) {
    const model = this.models[kind];
    for (const part of model.parts) this.ensureCapacity(part, poses.length * part.pivots.length).count = poses.length * part.pivots.length;

    poses.forEach((pose, i) => {
      const { entity } = pose;
      const state = this.state(entity.id);
      const speed = Math.max(0, entity.speed || 0);
      const sitting = kind === 'pedestrian' && entity.pose === 'sit';
      const scale = kind === 'pedestrian' ? 1 : clamp((entity.length || model.nominalLength) / model.nominalLength, 0.8, 1.15);
      let amp: number;
      let bob: number;
      if (kind === 'pedestrian') {
        amp = sitting ? 0 : clamp(speed / 0.5, 0, 1);
        if (!sitting) state.phase += speed * dt * (Math.PI * 2 / STRIDE_LENGTH);
        bob = sitting ? 0 : Math.abs(Math.cos(state.phase)) * 0.035 * amp;
      } else {
        amp = clamp(speed / 4, 0, 1);
        state.wheel -= speed * dt / (model.wheelRadius * scale);
        bob = Math.sin(this.time * 9 + state.seed * Math.PI * 2) * (kind === 'car' ? 0.012 : 0.01) * amp;
      }

      const baseGroundY = sitting
        ? SIT_HIP_WORLD_Y - HIP_Y
        : kind === 'pedestrian'
          ? PED_GROUND_Y
          : VEHICLE_GROUND_Y;
      this.pos.set(pose.x, baseGroundY + bob, pose.z);
      this.quat.setFromAxisAngle(this.yAxis, pose.yaw);
      this.scl.setScalar(scale);
      this.base.compose(this.pos, this.quat, this.scl);

      const tintColor = entity.incident ? this.incidentTint : sitting ? this.sitTint : null;
      const tintMix = entity.incident ? 0.75 : sitting ? 0.55 : 0;

      for (const part of model.parts) {
        const mesh = part.mesh!;
        const tint = part.tint!;
        const hidePart =
          (part.anim === 'leg' && sitting) ||
          (part.anim === 'seatedLeg' && !sitting);
        part.pivots.forEach((pivot, j) => {
          const index = i * part.pivots.length + j;
          if (hidePart) {
            this.world.makeScale(0, 0, 0);
            mesh.setMatrixAt(index, this.world);
            tint.setXYZW(index, 0, 0, 0, 0);
            return;
          }
          const swing = j === 0 ? 1 : -1; // left / right in anti-phase
          switch (part.anim) {
            case 'wheel': this.euler.set(state.wheel, 0, 0); break;
            case 'leg': this.euler.set(Math.sin(state.phase) * 0.55 * amp * swing, 0, 0); break;
            case 'seatedLeg': this.euler.set(0, 0, 0); break;
            case 'arm': this.euler.set(sitting ? 0.55 : -Math.sin(state.phase) * 0.5 * amp * swing, 0, sitting ? -0.08 * swing : -0.12 * swing); break;
            default: this.euler.set(0, 0, 0);
          }
          this.local.makeRotationFromEuler(this.euler).setPosition(pivot);
          this.world.multiplyMatrices(this.base, this.local);
          mesh.setMatrixAt(index, this.world);
          if (tintColor) tint.setXYZW(index, tintColor.r, tintColor.g, tintColor.b, tintMix);
          else tint.setXYZW(index, 0, 0, 0, 0);
        });
      }
    });

    for (const part of model.parts) {
      part.mesh!.instanceMatrix.needsUpdate = true;
      part.tint!.needsUpdate = true;
    }
  }

  dispose() {
    for (const model of Object.values(this.models)) {
      for (const part of model.parts) { part.mesh?.dispose(); part.geometry.dispose(); }
    }
    this.material.dispose();
    this.group.clear();
    this.states.clear();
  }
}
