import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SignalAssembly, VehicleSignalHead, XY } from './types.ts';

export type VehicleAspect = 'green' | 'yellow' | 'red' | 'off';
export type PedAspect = 'green' | 'red' | 'off';

const BASE_Y = 0.14;

const LIT_RED = new THREE.Color(0xff2a2a);
const DIM_RED = new THREE.Color(0x3b1515);
const LIT_YELLOW = new THREE.Color(0xffc414);
const DIM_YELLOW = new THREE.Color(0x3d3010);
const LIT_GREEN = new THREE.Color(0x18e865);
const DIM_GREEN = new THREE.Color(0x10331e);

const IDENTITY_QUAT = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

/**
 * Yaw angle (`rotation.y`) for a vehicle traffic light whose approaching traffic
 * moves along `dir = [dx, dy]` in SUMO XY.
 * - Local +Z rotates to (-dx, 0, +dy) = -dir in Three.js -> faces approaching drivers.
 * - Local -X rotates to (-dy, 0, -dx) = left of travel -> cantilever extends across road.
 */
export function vehicleHeadYaw(dir: XY): number {
  return Math.atan2(-dir[0], dir[1]);
}

/**
 * Yaw angle (`rotation.y`) for a pedestrian signal head facing along `dir = [dx, dy]`
 * across the crosswalk in SUMO XY.
 * - Local +Z rotates to (+dx, 0, -dy) = +dir in Three.js -> faces pedestrians across crosswalk.
 */
export function pedHeadYaw(dir: XY): number {
  return Math.atan2(dir[0], -dir[1]);
}

/**
 * Resolve the 3-aspect vehicle light state from a SUMO tlLogic state string.
 * Priority when multiple movements share one approach head:
 * green (g/G) > yellow (y/Y) > red (r/R) > off.
 */
export function resolveVehicleAspect(state: string, linkIndices: number[]): VehicleAspect {
  let hasYellow = false;
  let hasRed = false;
  for (const idx of linkIndices) {
    if (idx < 0 || idx >= state.length) continue;
    const ch = state[idx];
    if (ch === 'g' || ch === 'G') return 'green';
    if (ch === 'y' || ch === 'Y') hasYellow = true;
    else if (ch === 'r' || ch === 'R') hasRed = true;
  }
  if (hasYellow) return 'yellow';
  if (hasRed) return 'red';
  return 'off';
}

/**
 * Resolve the 2-aspect pedestrian signal state from a SUMO tlLogic state string.
 */
export function resolvePedAspect(state: string, linkIndex: number): PedAspect {
  if (linkIndex < 0 || linkIndex >= state.length) return 'off';
  const ch = state[linkIndex];
  if (ch === 'g' || ch === 'G') return 'green';
  if (ch === 'r' || ch === 'R') return 'red';
  return 'off';
}

function normalizeGeometry(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
  if (nonIndexed !== geom) geom.dispose();
  if (nonIndexed.getAttribute('uv')) nonIndexed.deleteAttribute('uv');
  return nonIndexed;
}

function pushTransformed(
  bucket: THREE.BufferGeometry[],
  geom: THREE.BufferGeometry,
  headMatrix: THREE.Matrix4,
  localMatrix?: THREE.Matrix4,
) {
  const normalized = normalizeGeometry(geom);
  if (localMatrix) normalized.applyMatrix4(localMatrix);
  normalized.applyMatrix4(headMatrix);
  bucket.push(normalized);
}

function makeHeadMatrix(x: number, y: number, yaw: number, origin: XY): THREE.Matrix4 {
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  mat.compose(
    new THREE.Vector3(x - origin[0], BASE_Y, -(y - origin[1])),
    quat,
    new THREE.Vector3(1, 1, 1),
  );
  return mat;
}

function makeLocalTransform(
  px: number,
  py: number,
  pz: number,
  quat: THREE.Quaternion = IDENTITY_QUAT,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(px, py, pz),
    quat,
    new THREE.Vector3(1, 1, 1),
  );
}

interface LensRecord {
  matrix: THREE.Matrix4;
  dimColor: THREE.Color;
}

interface VehicleLensBinding {
  tlsId: string;
  linkIndices: number[];
  sets: { redIdx: number; yellowIdx: number; greenIdx: number }[];
  lastAspect: VehicleAspect | null;
}

function appendVehicleHousing(
  housingGeoms: THREE.BufferGeometry[],
  lenses: LensRecord[],
  headMatrix: THREE.Matrix4,
  hx: number,
  hy: number,
  hz: number,
): { redIdx: number; yellowIdx: number; greenIdx: number } {
  // Horizontal 3-aspect housing mounted along cantilever arm (Red left, Yellow mid, Green right)
  const bodyW = 1.16;
  const bodyH = 0.38;
  const bodyD = 0.28;
  const lensRadius = 0.13;
  const lensOffsets: [number, THREE.Color][] = [
    [-0.35, DIM_RED],
    [0.0, DIM_YELLOW],
    [0.35, DIM_GREEN],
  ];

  pushTransformed(
    housingGeoms,
    new THREE.BoxGeometry(bodyW, bodyH, bodyD),
    headMatrix,
    makeLocalTransform(hx, hy, hz),
  );

  const frontZ = hz + bodyD * 0.5;
  const indices: number[] = [];

  for (const [dx, dimColor] of lensOffsets) {
    const lx = hx + dx;
    // Top visor + left/right sun-hood cheeks
    pushTransformed(
      housingGeoms,
      new THREE.BoxGeometry(0.28, 0.028, 0.15),
      headMatrix,
      makeLocalTransform(lx, hy + 0.135, frontZ + 0.075),
    );
    for (const side of [-1, 1]) {
      pushTransformed(
        housingGeoms,
        new THREE.BoxGeometry(0.022, 0.12, 0.11),
        headMatrix,
        makeLocalTransform(lx + side * 0.135, hy + 0.075, frontZ + 0.055),
      );
    }

    const localLens = new THREE.Matrix4().compose(
      new THREE.Vector3(lx, hy, frontZ + 0.015),
      IDENTITY_QUAT,
      new THREE.Vector3(lensRadius, lensRadius, lensRadius * 0.45),
    );
    indices.push(lenses.length);
    lenses.push({
      matrix: new THREE.Matrix4().multiplyMatrices(headMatrix, localLens),
      dimColor,
    });
  }

  return { redIdx: indices[0], yellowIdx: indices[1], greenIdx: indices[2] };
}

function appendVehicleHead(
  tlsId: string,
  head: VehicleSignalHead,
  origin: XY,
  poleGeoms: THREE.BufferGeometry[],
  housingGeoms: THREE.BufferGeometry[],
  lenses: LensRecord[],
  bindings: VehicleLensBinding[],
) {
  const yaw = vehicleHeadYaw(head.dir);
  const headMatrix = makeHeadMatrix(head.x, head.y, yaw, origin);

  // Vertical tapered mast (5.8m above sidewalk, anchored 0.06m down to road level)
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.09, 0.11, 5.86, 8),
    headMatrix,
    makeLocalTransform(0, 2.87, 0),
  );
  // Base collar
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.17, 0.20, 0.34, 8),
    headMatrix,
    makeLocalTransform(0, 0.11, 0),
  );

  // Horizontal cantilever arm along local -X at Y = 5.45m
  const armLen = Math.min(4.8, Math.max(2.2, head.roadWidth * 0.52));
  const armQuat = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, Math.PI / 2);
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.065, 0.085, armLen, 8),
    headMatrix,
    makeLocalTransform(-armLen * 0.5, 5.45, 0, armQuat),
  );

  // Diagonal gusset brace between mast (0, 4.95) and arm (-0.65, 5.45)
  const braceLen = Math.hypot(0.65, 0.5);
  const braceAngle = Math.atan2(0.65, 0.5);
  const braceQuat = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, braceAngle);
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.04, 0.04, braceLen, 6),
    headMatrix,
    makeLocalTransform(-0.325, 5.20, 0, braceQuat),
  );

  // Single horizontal 3-aspect overhead housing centered along the cantilever arm
  const primaryX = -armLen * 0.68;
  pushTransformed(
    poleGeoms,
    new THREE.BoxGeometry(0.14, 0.12, 0.18),
    headMatrix,
    makeLocalTransform(primaryX, 5.44, 0.08),
  );
  const sets = [appendVehicleHousing(housingGeoms, lenses, headMatrix, primaryX, 5.42, 0.16)];

  bindings.push({
    tlsId,
    linkIndices: head.linkIndices,
    sets,
    lastAspect: null,
  });
}

/**
 * Batched 3D traffic light renderer combining galvanized steel cantilever poles,
 * matte dark horizontal housings/visors, and a single InstancedMesh for all lenses.
 */
export class TrafficLightLayer {
  readonly group = new THREE.Group();
  private poleMesh: THREE.Mesh | null = null;
  private housingMesh: THREE.Mesh | null = null;
  private lensMesh: THREE.InstancedMesh | null = null;
  private vehicleBindings: VehicleLensBinding[] = [];

  constructor(assemblies: SignalAssembly[], origin: XY) {
    if (!assemblies.length) return;

    const poleGeoms: THREE.BufferGeometry[] = [];
    const housingGeoms: THREE.BufferGeometry[] = [];
    const lenses: LensRecord[] = [];

    for (const assembly of assemblies) {
      for (const head of assembly.vehicleHeads) {
        appendVehicleHead(
          assembly.id,
          head,
          origin,
          poleGeoms,
          housingGeoms,
          lenses,
          this.vehicleBindings,
        );
      }
    }

    if (poleGeoms.length) {
      const mergedPoles = mergeGeometries(poleGeoms, false);
      for (const g of poleGeoms) g.dispose();
      if (mergedPoles) {
        const poleMat = new THREE.MeshStandardMaterial({
          color: 0x525c66,
          roughness: 0.55,
          metalness: 0.35,
        });
        this.poleMesh = new THREE.Mesh(mergedPoles, poleMat);
        this.group.add(this.poleMesh);
      }
    }

    if (housingGeoms.length) {
      const mergedHousings = mergeGeometries(housingGeoms, false);
      for (const g of housingGeoms) g.dispose();
      if (mergedHousings) {
        const housingMat = new THREE.MeshStandardMaterial({
          color: 0x1e242b,
          roughness: 0.75,
        });
        this.housingMesh = new THREE.Mesh(mergedHousings, housingMat);
        this.group.add(this.housingMesh);
      }
    }

    if (lenses.length) {
      const lensGeom = new THREE.SphereGeometry(1, 10, 8);
      const lensMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        toneMapped: false,
      });
      this.lensMesh = new THREE.InstancedMesh(lensGeom, lensMat, lenses.length);
      this.lensMesh.frustumCulled = false;
      for (let i = 0; i < lenses.length; i++) {
        this.lensMesh.setMatrixAt(i, lenses[i].matrix);
        this.lensMesh.setColorAt(i, lenses[i].dimColor);
      }
      this.lensMesh.instanceMatrix.needsUpdate = true;
      if (this.lensMesh.instanceColor) this.lensMesh.instanceColor.needsUpdate = true;
      this.group.add(this.lensMesh);
    }
  }

  /**
   * Update all vehicle and pedestrian signal lens colors from live SUMO signal states.
   */
  update(signals: { id: string; state: string }[]) {
    if (!this.lensMesh) return;

    const stateById = new Map<string, string>();
    for (const signal of signals) stateById.set(signal.id, signal.state);

    let dirty = false;

    for (const binding of this.vehicleBindings) {
      const raw = stateById.get(binding.tlsId);
      const aspect: VehicleAspect =
        raw !== undefined ? resolveVehicleAspect(raw, binding.linkIndices) : 'off';
      if (aspect === binding.lastAspect) continue;

      const redColor = aspect === 'red' ? LIT_RED : DIM_RED;
      const yellowColor = aspect === 'yellow' ? LIT_YELLOW : DIM_YELLOW;
      const greenColor = aspect === 'green' ? LIT_GREEN : DIM_GREEN;

      for (const set of binding.sets) {
        this.lensMesh.setColorAt(set.redIdx, redColor);
        this.lensMesh.setColorAt(set.yellowIdx, yellowColor);
        this.lensMesh.setColorAt(set.greenIdx, greenColor);
      }
      binding.lastAspect = aspect;
      dirty = true;
    }

    if (dirty && this.lensMesh.instanceColor) {
      this.lensMesh.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const mesh of [this.poleMesh, this.housingMesh, this.lensMesh]) {
      if (!mesh) continue;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.poleMesh = null;
    this.housingMesh = null;
    this.lensMesh = null;
    this.vehicleBindings = [];
  }
}
