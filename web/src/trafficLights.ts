import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PedSignalHead, SignalAssembly, VehicleSignalHead, XY } from './types.ts';

export type VehicleAspect = 'green' | 'yellow' | 'red' | 'off';
export type PedAspect = 'green' | 'red' | 'off';

// Sidewalk top surface sits at Y = 0.38m in scene.ts
const BASE_Y = 0.38;

const LIT_RED = new THREE.Color(0xff2a2a);
const DIM_RED = new THREE.Color(0x3b1515);
const LIT_YELLOW = new THREE.Color(0xffc414);
const DIM_YELLOW = new THREE.Color(0x3d3010);
const LIT_GREEN = new THREE.Color(0x18e865);
const DIM_GREEN = new THREE.Color(0x10331e);

const IDENTITY_QUAT = new THREE.Quaternion();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const ARM2_QUAT = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, -Math.PI / 2);

export interface CornerVehiclePole {
  primary: VehicleSignalHead;
  secondary: VehicleSignalHead | null;
}

/**
 * Pair the 4 approaches of an intersection onto 2 opposite corner L-shaped cantilever poles.
 * At the Tran Dai Nghia intersection:
 * - SE corner pole (northbound primary) also carries a 90° perpendicular arm facing West for eastbound HUST traffic.
 * - NW corner pole (southbound primary) also carries a 90° perpendicular arm facing East for westbound KTX traffic.
 * Each corner pole thus holds 2 horizontal 3-aspect heads facing 2 perpendicular traffic directions.
 */
export function pairCornerVehiclePoles(heads: VehicleSignalHead[]): CornerVehiclePole[] {
  if (heads.length <= 2) {
    return heads.map((primary) => ({ primary, secondary: null }));
  }

  let bestNorth: VehicleSignalHead | null = null;
  let bestSouth: VehicleSignalHead | null = null;
  for (const h of heads) {
    if (h.dir[1] >= 0) {
      if (!bestNorth || Math.abs(h.dir[1]) > Math.abs(bestNorth.dir[1])) bestNorth = h;
    } else {
      if (!bestSouth || Math.abs(h.dir[1]) > Math.abs(bestSouth.dir[1])) bestSouth = h;
    }
  }

  const primaries = [bestNorth, bestSouth].filter((h): h is VehicleSignalHead => h !== null);
  const remaining = heads.filter((h) => !primaries.includes(h));

  // Pair SE pole (northbound, dir[1] >= 0) with eastbound approach (dir[0] >= 0) -> Arm 2 faces West.
  // Pair NW pole (southbound, dir[1] < 0) with westbound approach (dir[0] < 0) -> Arm 2 faces East.
  const poles: CornerVehiclePole[] = [];
  const used = new Set<VehicleSignalHead>();
  for (const primary of primaries) {
    const wantEastbound = primary.dir[1] >= 0;
    let bestSec: VehicleSignalHead | null = null;
    for (const cand of remaining) {
      if (used.has(cand)) continue;
      if (wantEastbound ? cand.dir[0] >= 0 : cand.dir[0] < 0) {
        if (!bestSec || Math.abs(cand.dir[0]) > Math.abs(bestSec.dir[0])) bestSec = cand;
      }
    }
    if (!bestSec) {
      bestSec = remaining.find((cand) => !used.has(cand)) ?? null;
    }
    if (bestSec) used.add(bestSec);
    poles.push({ primary, secondary: bestSec });
  }

  return poles.length ? poles : heads.slice(0, 2).map((primary) => ({ primary, secondary: null }));
}

export function selectPrimaryVehicleHeads(heads: VehicleSignalHead[]): VehicleSignalHead[] {
  return pairCornerVehiclePoles(heads).map((p) => p.primary);
}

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

interface PedLensBinding {
  tlsId: string;
  linkIndex: number;
  redIdx: number;
  greenIdx: number;
  lastAspect: PedAspect | null;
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

function appendCantileverArm(
  tlsId: string,
  linkIndices: number[],
  armLen: number,
  armFrame: THREE.Matrix4,
  poleGeoms: THREE.BufferGeometry[],
  housingGeoms: THREE.BufferGeometry[],
  lenses: LensRecord[],
  bindings: VehicleLensBinding[],
) {
  // Continuous horizontal cantilever arm along local -X at Y = 5.65m
  const armQuat = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, Math.PI / 2);
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.068, 0.095, armLen, 10),
    armFrame,
    makeLocalTransform(-armLen * 0.5, 5.65, 0, armQuat),
  );

  // Diagonal structural gusset brace between mast (0, 5.05) and arm (-0.75, 5.65)
  const braceLen = Math.hypot(0.75, 0.6);
  const braceAngle = Math.atan2(0.75, 0.6);
  const braceQuat = new THREE.Quaternion().setFromAxisAngle(Z_AXIS, braceAngle);
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.042, 0.042, braceLen, 6),
    armFrame,
    makeLocalTransform(-0.375, 5.35, 0, braceQuat),
  );

  // Single horizontal 3-aspect overhead housing centered over the approach lane
  const hx = -armLen * 0.64;
  pushTransformed(
    poleGeoms,
    new THREE.BoxGeometry(0.14, 0.14, 0.18),
    armFrame,
    makeLocalTransform(hx, 5.60, 0.09),
  );
  const set = appendVehicleHousing(housingGeoms, lenses, armFrame, hx, 5.56, 0.18);

  bindings.push({
    tlsId,
    linkIndices,
    sets: [set],
    lastAspect: null,
  });
}

function appendCornerVehiclePole(
  tlsId: string,
  pole: CornerVehiclePole,
  origin: XY,
  poleGeoms: THREE.BufferGeometry[],
  housingGeoms: THREE.BufferGeometry[],
  lenses: LensRecord[],
  bindings: VehicleLensBinding[],
) {
  const { primary, secondary } = pole;
  const yaw = vehicleHeadYaw(primary.dir);
  const headMatrix = makeHeadMatrix(primary.x, primary.y, yaw, origin);

  // Unified tapered galvanized steel mast (6.0m above sidewalk, anchored 0.12m into curb)
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.095, 0.13, 6.12, 10),
    headMatrix,
    makeLocalTransform(0, 2.94, 0),
  );
  // Base flange collar resting on sidewalk
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.19, 0.22, 0.28, 10),
    headMatrix,
    makeLocalTransform(0, 0.10, 0),
  );
  // Seamless top junction collar joining mast & perpendicular cantilever arm(s)
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.12, 0.12, 0.28, 10),
    headMatrix,
    makeLocalTransform(0, 5.65, 0),
  );

  // Arm 1: along local -X (across Tran Dai Nghia) with 1 horizontal 3-aspect head facing primary approach
  const arm1Len = Math.min(5.0, Math.max(4.4, primary.roadWidth * 1.45));
  appendCantileverArm(
    tlsId,
    primary.linkIndices,
    arm1Len,
    headMatrix,
    poleGeoms,
    housingGeoms,
    lenses,
    bindings,
  );

  // Arm 2: 90° perpendicular along local -Z (across East-West intersection) with 1 horizontal 3-aspect head
  // facing perpendicular cross-street approach (West on SE pole -> eastbound HUST; East on NW pole -> westbound KTX)
  if (secondary) {
    const arm2Len = Math.min(5.2, Math.max(4.6, (secondary.roadWidth || 3.2) * 1.5));
    const arm2Frame = new THREE.Matrix4().multiplyMatrices(
      headMatrix,
      makeLocalTransform(0, 0, 0, ARM2_QUAT),
    );
    appendCantileverArm(
      tlsId,
      secondary.linkIndices,
      arm2Len,
      arm2Frame,
      poleGeoms,
      housingGeoms,
      lenses,
      bindings,
    );
  }
}

function appendPedHead(
  tlsId: string,
  head: PedSignalHead,
  origin: XY,
  poleGeoms: THREE.BufferGeometry[],
  housingGeoms: THREE.BufferGeometry[],
  lenses: LensRecord[],
  bindings: PedLensBinding[],
) {
  const yaw = pedHeadYaw(head.dir);
  const headMatrix = makeHeadMatrix(head.x, head.y, yaw, origin);

  // Short galvanized steel vertical pole (2.62m above sidewalk, anchored 0.10m into curb)
  pushTransformed(
    poleGeoms,
    new THREE.CylinderGeometry(0.052, 0.06, 2.72, 8),
    headMatrix,
    makeLocalTransform(0, 1.26, 0),
  );
  // Square base plate bolted to curb
  pushTransformed(
    poleGeoms,
    new THREE.BoxGeometry(0.22, 0.06, 0.22),
    headMatrix,
    makeLocalTransform(0, 0.03, 0),
  );

  // Vertical 2-aspect matte dark housing mounted at top of pole (Red top, Green bottom)
  const bodyW = 0.34;
  const bodyH = 0.68;
  const bodyD = 0.24;
  const hy = 2.26;
  const hz = 0.10;
  const lensRadius = 0.115;

  // Short side/front mounting bracket
  pushTransformed(
    poleGeoms,
    new THREE.BoxGeometry(0.10, 0.10, 0.10),
    headMatrix,
    makeLocalTransform(0, hy, 0.04),
  );

  pushTransformed(
    housingGeoms,
    new THREE.BoxGeometry(bodyW, bodyH, bodyD),
    headMatrix,
    makeLocalTransform(0, hy, hz),
  );

  const frontZ = hz + bodyD * 0.5;
  const pedOffsets: [number, THREE.Color][] = [
    [0.16, DIM_RED],    // Top: Red
    [-0.16, DIM_GREEN], // Bottom: Green
  ];
  const indices: number[] = [];

  for (const [dy, dimColor] of pedOffsets) {
    const ly = hy + dy;
    // Top sun visor + left/right cheeks
    pushTransformed(
      housingGeoms,
      new THREE.BoxGeometry(0.25, 0.026, 0.14),
      headMatrix,
      makeLocalTransform(0, ly + 0.12, frontZ + 0.07),
    );
    for (const side of [-1, 1]) {
      pushTransformed(
        housingGeoms,
        new THREE.BoxGeometry(0.022, 0.11, 0.10),
        headMatrix,
        makeLocalTransform(side * 0.12, ly + 0.065, frontZ + 0.05),
      );
    }

    const localLens = new THREE.Matrix4().compose(
      new THREE.Vector3(0, ly, frontZ + 0.014),
      IDENTITY_QUAT,
      new THREE.Vector3(lensRadius, lensRadius, lensRadius * 0.45),
    );
    indices.push(lenses.length);
    lenses.push({
      matrix: new THREE.Matrix4().multiplyMatrices(headMatrix, localLens),
      dimColor,
    });
  }

  bindings.push({
    tlsId,
    linkIndex: head.linkIndex,
    redIdx: indices[0],
    greenIdx: indices[1],
    lastAspect: null,
  });
}

/**
 * Batched 3D traffic light renderer combining galvanized steel cantilever poles
 * (2 corner vehicle poles x 2 horizontal heads) and standalone pedestrian signal posts
 * (8 ped signals with vertical 2-aspect housings), sharing one InstancedMesh for all lenses.
 */
export class TrafficLightLayer {
  readonly group = new THREE.Group();
  private poleMesh: THREE.Mesh | null = null;
  private housingMesh: THREE.Mesh | null = null;
  private lensMesh: THREE.InstancedMesh | null = null;
  private vehicleBindings: VehicleLensBinding[] = [];
  private pedBindings: PedLensBinding[] = [];

  constructor(assemblies: SignalAssembly[], origin: XY) {
    if (!assemblies.length) return;

    const poleGeoms: THREE.BufferGeometry[] = [];
    const housingGeoms: THREE.BufferGeometry[] = [];
    const lenses: LensRecord[] = [];

    for (const assembly of assemblies) {
      const cornerPoles = pairCornerVehiclePoles(assembly.vehicleHeads);
      for (const pole of cornerPoles) {
        appendCornerVehiclePole(
          assembly.id,
          pole,
          origin,
          poleGeoms,
          housingGeoms,
          lenses,
          this.vehicleBindings,
        );
      }
      for (const ped of assembly.pedHeads) {
        appendPedHead(
          assembly.id,
          ped,
          origin,
          poleGeoms,
          housingGeoms,
          lenses,
          this.pedBindings,
        );
      }
    }

    if (poleGeoms.length) {
      const mergedPoles = mergeGeometries(poleGeoms, false);
      for (const g of poleGeoms) g.dispose();
      if (mergedPoles) {
        const poleMat = new THREE.MeshStandardMaterial({
          color: 0x9aa4ae,
          roughness: 0.42,
          metalness: 0.45,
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

    for (const binding of this.pedBindings) {
      const raw = stateById.get(binding.tlsId);
      const aspect: PedAspect =
        raw !== undefined ? resolvePedAspect(raw, binding.linkIndex) : 'off';
      if (aspect === binding.lastAspect) continue;

      const redColor = aspect === 'red' ? LIT_RED : DIM_RED;
      const greenColor = aspect === 'green' ? LIT_GREEN : DIM_GREEN;

      this.lensMesh.setColorAt(binding.redIdx, redColor);
      this.lensMesh.setColorAt(binding.greenIdx, greenColor);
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
    this.pedBindings = [];
  }
}
