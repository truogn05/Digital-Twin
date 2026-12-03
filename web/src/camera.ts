import * as THREE from 'three';

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CameraLimits {
  minDistance: number;
  maxDistance: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  minCameraY: number;
}

export const DEFAULT_CAMERA_LIMITS: CameraLimits = {
  minDistance: 20,
  maxDistance: 3200,
  minPolarAngle: 0.03,
  maxPolarAngle: Math.PI * 0.48,
  minCameraY: 4,
};

const UP = new THREE.Vector3(0, 1, 0);
const MIN_PAN_SLOPE = 0.035;
const MAX_PAN_RAY_DISTANCE = 4500;
const MAX_PIVOT_RAY_DISTANCE = 3500;
const ORBIT_DAMPING_RATE = 14;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Intersect a ray with horizontal plane `y = planeY` within `maxDistance`. */
export function intersectRayWithPlaneY(
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  planeY = 0,
  maxDistance = MAX_PIVOT_RAY_DISTANCE,
): THREE.Vector3 | null {
  if (Math.abs(direction.y) < 1e-6) return null;
  const t = (planeY - origin.y) / direction.y;
  if (t <= 0 || t > maxDistance) return null;
  return new THREE.Vector3(
    origin.x + direction.x * t,
    planeY,
    origin.z + direction.z * t,
  );
}

/**
 * Intersect a pan ray with `y = planeY`, clamping near-horizon rays to a minimum
 * downward slope so dragging near the top edge never teleports the camera.
 */
export function intersectPanGroundPoint(
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  planeY = 0,
  maxDistance = MAX_PAN_RAY_DISTANCE,
): THREE.Vector3 | null {
  const heightAbovePlane = origin.y - planeY;
  if (heightAbovePlane <= 0.1) return null;

  const dir = direction.clone().normalize();
  if (dir.y > -MIN_PAN_SLOPE) {
    const horizLen = Math.hypot(dir.x, dir.z);
    if (horizLen < 1e-6) return null;
    const clampedHoriz = Math.sqrt(1 - MIN_PAN_SLOPE * MIN_PAN_SLOPE);
    dir.x = (dir.x / horizLen) * clampedHoriz;
    dir.z = (dir.z / horizLen) * clampedHoriz;
    dir.y = -MIN_PAN_SLOPE;
  }

  const rawT = -heightAbovePlane / dir.y;
  const t = Math.min(rawT, maxDistance);
  return new THREE.Vector3(
    origin.x + dir.x * t,
    planeY,
    origin.z + dir.z * t,
  );
}

/** Shift camera & target horizontally by `anchorGround - currentGround`, clamped to bounds. */
export function computeGroundPanPose(
  startPose: CameraPose,
  anchorGround: THREE.Vector3,
  currentGround: THREE.Vector3,
  bounds?: WorldBounds,
): CameraPose {
  const offset = new THREE.Vector3(
    anchorGround.x - currentGround.x,
    0,
    anchorGround.z - currentGround.z,
  );
  const nextTarget = startPose.target.clone().add(offset);
  if (bounds) {
    nextTarget.x = clamp(nextTarget.x, bounds.minX, bounds.maxX);
    nextTarget.z = clamp(nextTarget.z, bounds.minZ, bounds.maxZ);
  }
  const applied = nextTarget.clone().sub(startPose.target);
  const nextPosition = startPose.position.clone().add(applied);
  return { position: nextPosition, target: nextTarget };
}

/** Compute camera pitch angle (0 = straight down, pi/2 = horizon) from view direction. */
function computePolarAngle(position: THREE.Vector3, target: THREE.Vector3): number {
  const backDir = position.clone().sub(target);
  const len = backDir.length();
  if (len < 1e-6) return 0.5;
  return Math.acos(clamp(backDir.y / len, -1, 1));
}

function rotatePoseStepAroundPivot(
  pose: CameraPose,
  pivot: THREE.Vector3,
  yawDelta: number,
  pitchDelta: number,
  limits: CameraLimits,
): CameraPose {
  const posOffset = pose.position.clone().sub(pivot);
  const targetOffset = pose.target.clone().sub(pivot);

  if (Math.abs(yawDelta) > 1e-7) {
    const qYaw = new THREE.Quaternion().setFromAxisAngle(UP, yawDelta);
    posOffset.applyQuaternion(qYaw);
    targetOffset.applyQuaternion(qYaw);
  }

  const yawedPos = pivot.clone().add(posOffset);
  const yawedTarget = pivot.clone().add(targetOffset);

  if (Math.abs(pitchDelta) <= 1e-7) {
    return { position: yawedPos, target: yawedTarget };
  }

  const currentPhi = computePolarAngle(yawedPos, yawedTarget);
  const clampedPhi = clamp(currentPhi + pitchDelta, limits.minPolarAngle, limits.maxPolarAngle);
  let rotAngle = clampedPhi - currentPhi;
  if (Math.abs(rotAngle) <= 1e-7) {
    return { position: yawedPos, target: yawedTarget };
  }

  const viewDir = yawedTarget.clone().sub(yawedPos).normalize();
  const rightAxis = new THREE.Vector3().crossVectors(viewDir, UP);
  if (rightAxis.lengthSq() < 1e-8) {
    rightAxis.set(1, 0, 0);
  } else {
    rightAxis.normalize();
  }

  const applyPitch = (angle: number): CameraPose => {
    const qPitch = new THREE.Quaternion().setFromAxisAngle(rightAxis, angle);
    return {
      position: pivot.clone().add(posOffset.clone().applyQuaternion(qPitch)),
      target: pivot.clone().add(targetOffset.clone().applyQuaternion(qPitch)),
    };
  };

  let candidate = applyPitch(rotAngle);
  if (candidate.position.y < limits.minCameraY && rotAngle > 0 && yawedPos.y >= limits.minCameraY) {
    // Bisect downward pitch so pivoting near the top of the viewport never dips below ground.
    let lo = 0;
    let hi = rotAngle;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) * 0.5;
      if (applyPitch(mid).position.y >= limits.minCameraY) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    candidate = applyPitch(lo);
  } else if (candidate.position.y < limits.minCameraY && yawedPos.y < limits.minCameraY) {
    return { position: yawedPos, target: yawedTarget };
  }

  return candidate;
}

/**
 * Orbit both `position` and `target` rigidly around `pivot`, keeping the cursor's
 * anchor point stationary in screen space without snapping it to the screen center.
 */
export function orbitPoseAroundPivot(
  pose: CameraPose,
  pivot: THREE.Vector3,
  yawDelta: number,
  pitchDelta: number,
  limits: CameraLimits = DEFAULT_CAMERA_LIMITS,
): CameraPose {
  return rotatePoseStepAroundPivot(pose, pivot, yawDelta, pitchDelta, limits);
}

/** Scale camera & target toward `focusPoint` so `focusPoint` stays under the cursor while zooming. */
export function zoomPoseTowardPoint(
  pose: CameraPose,
  focusPoint: THREE.Vector3,
  scaleFactor: number,
  limits: CameraLimits = DEFAULT_CAMERA_LIMITS,
  bounds?: WorldBounds,
): CameraPose {
  const curSpan = pose.position.distanceTo(pose.target);
  if (curSpan < 1e-5) return { position: pose.position.clone(), target: pose.target.clone() };

  const clampedSpan = clamp(curSpan * scaleFactor, limits.minDistance, limits.maxDistance);
  let actualScale = clampedSpan / curSpan;

  if (pose.position.y > focusPoint.y && actualScale < 1) {
    const minYScale = (limits.minCameraY - focusPoint.y) / (pose.position.y - focusPoint.y);
    if (actualScale < minYScale) {
      actualScale = Math.min(1, minYScale);
    }
  }

  const nextPosition = focusPoint.clone().addScaledVector(
    pose.position.clone().sub(focusPoint),
    actualScale,
  );
  const nextTarget = focusPoint.clone().addScaledVector(
    pose.target.clone().sub(focusPoint),
    actualScale,
  );

  if (bounds) {
    const clampedX = clamp(nextTarget.x, bounds.minX, bounds.maxX);
    const clampedZ = clamp(nextTarget.z, bounds.minZ, bounds.maxZ);
    nextPosition.x += clampedX - nextTarget.x;
    nextPosition.z += clampedZ - nextTarget.z;
    nextTarget.x = clampedX;
    nextTarget.z = clampedZ;
  }

  return { position: nextPosition, target: nextTarget };
}

export interface MapCameraOptions {
  limits?: Partial<CameraLimits>;
  pickPivot?: (ndc: THREE.Vector2) => THREE.Vector3 | null;
  onInteraction?: () => void;
}

type DragMode = 'none' | 'pan' | 'orbit';

/**
 * Map-oriented 3D camera controller:
 * - Right/middle drag (or Shift+left drag): 1:1 ground-plane raycast pan
 * - Left drag: cursor-anchored rigid orbit around the clicked point
 * - Wheel: zoom toward the ground point under the cursor
 */
export class MapCameraController {
  readonly target = new THREE.Vector3();
  private limits: CameraLimits;
  private bounds?: WorldBounds;
  private raycaster = new THREE.Raycaster();
  private mode: DragMode = 'none';
  private activePointerId: number | null = null;
  private activeTouches = new Map<number, { x: number; y: number }>();
  private pinchPrevDist = 0;

  private dragStartClient = { x: 0, y: 0 };
  private dragPrevClient = { x: 0, y: 0 };
  private orbitStarted = false;
  private startCamera = new THREE.PerspectiveCamera();
  private startPose: CameraPose = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  private panAnchorGround = new THREE.Vector3();

  private orbitPivot = new THREE.Vector3();
  private pendingYaw = 0;
  private pendingPitch = 0;
  private lastTickTime = performance.now();

  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private pickPivot?: (ndc: THREE.Vector2) => THREE.Vector3 | null;
  private onInteraction?: () => void;
  private enabled = true;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    options: MapCameraOptions = {},
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.limits = { ...DEFAULT_CAMERA_LIMITS, ...options.limits };
    this.pickPivot = options.pickPivot;
    this.onInteraction = options.onInteraction;

    this.domElement.style.touchAction = 'none';
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.domElement.addEventListener('pointerup', this.handlePointerEnd);
    this.domElement.addEventListener('pointercancel', this.handlePointerEnd);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  setBounds(bounds?: WorldBounds) {
    this.bounds = bounds;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.cancelInertia();
      this.mode = 'none';
      this.activePointerId = null;
      this.activeTouches.clear();
      this.orbitStarted = false;
    } else {
      this.lastTickTime = performance.now();
    }
  }

  getPose(): CameraPose {
    return {
      position: this.camera.position.clone(),
      target: this.target.clone(),
    };
  }

  setView(position: THREE.Vector3, target: THREE.Vector3) {
    this.cancelInertia();
    this.camera.position.copy(position);
    this.target.copy(target);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  getAzimuthalAngle(): number {
    return Math.atan2(
      this.camera.position.x - this.target.x,
      this.camera.position.z - this.target.z,
    );
  }

  cancelInertia() {
    this.pendingYaw = 0;
    this.pendingPitch = 0;
  }

  update(now = performance.now()): boolean {
    if (!this.enabled) {
      this.lastTickTime = now;
      return false;
    }
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;

    if (Math.abs(this.pendingYaw) < 1e-5 && Math.abs(this.pendingPitch) < 1e-5) {
      this.pendingYaw = 0;
      this.pendingPitch = 0;
      return false;
    }

    const alpha = 1 - Math.exp(-ORBIT_DAMPING_RATE * dt);
    const stepYaw = this.pendingYaw * alpha;
    const stepPitch = this.pendingPitch * alpha;
    this.pendingYaw -= stepYaw;
    this.pendingPitch -= stepPitch;

    const next = orbitPoseAroundPivot(
      { position: this.camera.position, target: this.target },
      this.orbitPivot,
      stepYaw,
      stepPitch,
      this.limits,
    );
    this.camera.position.copy(next.position);
    this.target.copy(next.target);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    return true;
  }

  private toNdc(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      rect.width ? ((clientX - rect.left) / rect.width) * 2 - 1 : 0,
      rect.height ? -((clientY - rect.top) / rect.height) * 2 + 1 : 0,
    );
  }

  private snapStartCamera() {
    this.startCamera.fov = this.camera.fov;
    this.startCamera.aspect = this.camera.aspect;
    this.startCamera.near = this.camera.near;
    this.startCamera.far = this.camera.far;
    this.startCamera.position.copy(this.camera.position);
    this.startCamera.up.copy(this.camera.up);
    this.startCamera.lookAt(this.target);
    this.startCamera.updateProjectionMatrix();
    this.startCamera.updateMatrixWorld();
    this.startPose = {
      position: this.camera.position.clone(),
      target: this.target.clone(),
    };
  }

  private resolveOrbitPivot(ndc: THREE.Vector2): THREE.Vector3 {
    if (this.pickPivot) {
      const picked = this.pickPivot(ndc);
      if (picked && picked.distanceTo(this.camera.position) <= MAX_PIVOT_RAY_DISTANCE) {
        return picked;
      }
    }
    this.raycaster.setFromCamera(ndc, this.camera);
    const groundHit = intersectRayWithPlaneY(
      this.raycaster.ray.origin,
      this.raycaster.ray.direction,
      0,
      MAX_PIVOT_RAY_DISTANCE,
    );
    if (groundHit) return groundHit;

    // Fallback to screen-center ground target when pointer aims above the horizon.
    const centerGround = new THREE.Vector3(this.target.x, 0, this.target.z);
    if (centerGround.distanceTo(this.camera.position) <= MAX_PIVOT_RAY_DISTANCE) {
      return centerGround;
    }
    return this.target.clone();
  }

  private beginPan(clientX: number, clientY: number) {
    this.mode = 'pan';
    this.cancelInertia();
    this.snapStartCamera();
    const ndc = this.toNdc(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.startCamera);
    const hit = intersectPanGroundPoint(this.raycaster.ray.origin, this.raycaster.ray.direction, 0);
    this.panAnchorGround.copy(hit ?? this.target);
    this.dragStartClient = { x: clientX, y: clientY };
    this.dragPrevClient = { x: clientX, y: clientY };
    this.onInteraction?.();
  }

  private beginOrbit(clientX: number, clientY: number) {
    this.mode = 'orbit';
    this.orbitStarted = false;
    this.cancelInertia();
    this.orbitPivot.copy(this.resolveOrbitPivot(this.toNdc(clientX, clientY)));
    this.dragStartClient = { x: clientX, y: clientY };
    this.dragPrevClient = { x: clientX, y: clientY };
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.enabled) return;
    if (e.pointerType === 'touch') {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 1) {
        this.activePointerId = e.pointerId;
        this.beginPan(e.clientX, e.clientY);
      } else if (this.activeTouches.size === 2) {
        this.mode = 'none';
        this.cancelInertia();
        const pts = [...this.activeTouches.values()];
        this.pinchPrevDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
      return;
    }

    if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
      this.activePointerId = e.pointerId;
      this.beginPan(e.clientX, e.clientY);
    } else if (e.button === 0) {
      this.activePointerId = e.pointerId;
      this.beginOrbit(e.clientX, e.clientY);
    } else {
      return;
    }

    try {
      this.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where pointer capture is unavailable.
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.enabled) return;
    if (e.pointerType === 'touch' && this.activeTouches.has(e.pointerId)) {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 2) {
        const pts = [...this.activeTouches.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        if (this.pinchPrevDist > 10 && dist > 10) {
          this.zoomAtClient(midX, midY, this.pinchPrevDist / dist);
        }
        this.pinchPrevDist = dist;
        return;
      }
    }

    if (this.activePointerId !== e.pointerId || this.mode === 'none') return;

    if (this.mode === 'pan') {
      const ndc = this.toNdc(e.clientX, e.clientY);
      this.raycaster.setFromCamera(ndc, this.startCamera);
      const curGround = intersectPanGroundPoint(this.raycaster.ray.origin, this.raycaster.ray.direction, 0);
      if (!curGround) return;
      const next = computeGroundPanPose(this.startPose, this.panAnchorGround, curGround, this.bounds);
      this.camera.position.copy(next.position);
      this.target.copy(next.target);
      this.camera.lookAt(this.target);
      this.camera.updateMatrixWorld();
      this.dragPrevClient = { x: e.clientX, y: e.clientY };
      return;
    }

    if (this.mode === 'orbit') {
      const totalDist = Math.hypot(
        e.clientX - this.dragStartClient.x,
        e.clientY - this.dragStartClient.y,
      );
      if (!this.orbitStarted) {
        if (totalDist <= 4) return;
        this.orbitStarted = true;
        this.onInteraction?.();
        // Start rotation cleanly from the threshold position without jumping.
        this.dragPrevClient = { x: e.clientX, y: e.clientY };
        return;
      }

      const dx = e.clientX - this.dragPrevClient.x;
      const dy = e.clientY - this.dragPrevClient.y;
      this.dragPrevClient = { x: e.clientX, y: e.clientY };

      const height = Math.max(200, this.domElement.clientHeight);
      const speed = (2 * Math.PI) / height;
      this.pendingYaw -= dx * speed;
      this.pendingPitch -= dy * speed;
    }
  };

  private handlePointerEnd = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      this.activeTouches.delete(e.pointerId);
      if (this.activeTouches.size === 1) {
        const [remainingId, pos] = [...this.activeTouches.entries()][0];
        this.activePointerId = remainingId;
        this.beginPan(pos.x, pos.y);
        return;
      }
      if (this.activeTouches.size === 0) {
        this.activePointerId = null;
        this.mode = 'none';
      }
      return;
    }

    if (this.activePointerId !== e.pointerId) return;
    this.activePointerId = null;
    this.mode = 'none';
    this.orbitStarted = false;
    try {
      if (this.domElement.hasPointerCapture(e.pointerId)) {
        this.domElement.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events.
    }
  };

  private zoomAtClient(clientX: number, clientY: number, scaleFactor: number) {
    this.cancelInertia();
    this.onInteraction?.();
    const ndc = this.toNdc(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const groundFocus =
      intersectRayWithPlaneY(this.raycaster.ray.origin, this.raycaster.ray.direction, 0, MAX_PAN_RAY_DISTANCE)
      ?? new THREE.Vector3(this.target.x, 0, this.target.z);

    const next = zoomPoseTowardPoint(
      { position: this.camera.position, target: this.target },
      groundFocus,
      scaleFactor,
      this.limits,
      this.bounds,
    );
    this.camera.position.copy(next.position);
    this.target.copy(next.target);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();

    if (this.mode === 'pan') {
      // Re-anchor active pan drag if user scrolls while holding right button.
      this.snapStartCamera();
      this.raycaster.setFromCamera(ndc, this.startCamera);
      const hit = intersectPanGroundPoint(this.raycaster.ray.origin, this.raycaster.ray.direction, 0);
      if (hit) this.panAnchorGround.copy(hit);
    }
  }

  private handleWheel = (e: WheelEvent) => {
    if (!this.enabled) return;
    e.preventDefault();
    if (!e.deltaY) return;
    const modeScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1;
    const delta = clamp(e.deltaY * modeScale, -400, 400);
    const scaleFactor = Math.exp(delta * 0.0012);
    this.zoomAtClient(e.clientX, e.clientY, scaleFactor);
  };

  dispose() {
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerup', this.handlePointerEnd);
    this.domElement.removeEventListener('pointercancel', this.handlePointerEnd);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
