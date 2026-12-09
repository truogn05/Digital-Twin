import * as THREE from 'three';
import type { AgentPose } from './agentModels.ts';
import type { SeatSpot } from './buildings.ts';
import { StreetPlayerAvatar, type PlayerAnimState } from './streetPlayerModel.ts';
import {
  GRAVITY,
  JUMP_VELOCITY,
  MAX_STEP_UP,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  type StreetWorld,
  type SupportSample,
} from './streetWorld.ts';

export interface StreetHudState {
  active: boolean;
  pointerLocked: boolean;
  floorLabel: string;
  seatPrompt: string | null;
  isSitting: boolean;
  running: boolean;
  bumpToast: string | null;
}

export interface StreetControllerOptions {
  onHudChange?: (hud: StreetHudState) => void;
  onExitRequest?: () => void;
}

export interface StreetPlayerSnapshot {
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  cameraYaw: number;
  cameraPitch: number;
  cameraDist: number;
  onGround: boolean;
  animState: PlayerAnimState;
  isSitting: boolean;
  activeSeat: SeatSpot | null;
  nearestSeat: SeatSpot | null;
  floorNum: number;
  buildingName?: string;
  surfaceKind: SupportSample['surfaceKind'];
}

const WALK_SPEED = 3.4;
const RUN_SPEED = 6.2;
const FAST_RUN_SPEED = 8.6;
const DEFAULT_CAMERA_PITCH = 0.24;
const MIN_CAMERA_PITCH = -0.35;
const MAX_CAMERA_PITCH = 1.05;
const DEFAULT_CAMERA_DIST = 3.4;
const MIN_CAMERA_DIST = 1.8;
const MAX_CAMERA_DIST = 6.8;
const MOUSE_SENSITIVITY = 0.0028;
const COYOTE_TIME = 0.10;
const JUMP_BUFFER_TIME = 0.12;
const WALL_BUMP_DURATION = 0.28;
const WALL_BUMP_COOLDOWN = 0.65;
const AGENT_BUMP_COOLDOWN = 0.70;
const LAND_ANIM_DURATION = 0.18;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function wrapAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined') return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function formatFloorLabel(support: SupportSample, sittingSeat: SeatSpot | null): string {
  if (sittingSeat) {
    return `Đang ngồi · ${sittingSeat.label}`;
  }
  if (support.buildingName) {
    if (support.floorNum < 0) {
      const area = support.surfaceKind === 'stairs' ? 'Đường dốc xuống hầm' : 'Hầm gửi xe';
      return `${support.buildingName} · Hầm B${Math.abs(support.floorNum)} (${area})`;
    }
    const floor = Math.max(1, support.floorNum);
    const area = support.surfaceKind === 'stairs' ? 'Cầu thang' : 'Hành lang';
    return `${support.buildingName} · Tầng ${floor} (${area})`;
  }
  if (support.surfaceKind === 'stairs') {
    return 'Bậc thềm ngoài trời';
  }
  if (support.surfaceKind === 'sidewalk') {
    return 'Vỉa hè · Cổng TĐN';
  }
  return 'Mặt đường · Khuôn viên';
}

export class StreetController {
  readonly avatar = new StreetPlayerAvatar();

  private active = false;
  private pointerLocked = false;
  private dragPointerId: number | null = null;
  private dragLastX = 0;
  private dragLastY = 0;
  private dragMoved = false;

  // Player kinematic state
  private x = 0;
  private y = 0.38;
  private z = 0;
  private vy = 0;
  private playerYaw = Math.PI / 2;
  private speed = 0;
  private onGround = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpStartTimer = 0;
  private landTimer = 0;
  private airTime = 0;
  private peakAirHeight = 0;
  private lastSupport: SupportSample;

  // Sitting & bump state
  private activeSeat: SeatSpot | null = null;
  private nearestSeat: SeatSpot | null = null;
  private bumpKind: 'wall' | 'agent' | null = null;
  private bumpTimer = 0;
  private bumpDuration = WALL_BUMP_DURATION;
  private bumpDirLocalX = 0;
  private wallBumpCooldown = 0;
  private agentBumpCooldown = 0;
  private knockVx = 0;
  private knockVz = 0;
  private bumpToast: string | null = null;
  private bumpToastTimer = 0;

  // Input state
  private keys = new Set<string>();
  private sprintToggle = false;
  private manualMoveFwd = 0;
  private manualMoveStrafe = 0;
  private manualSprint = false;
  private manualFastSprint = false;
  private useManualMove = false;

  // 3rd-person camera state
  private cameraYaw = Math.PI / 2;
  private cameraPitch = DEFAULT_CAMERA_PITCH;
  private desiredCameraDist = DEFAULT_CAMERA_DIST;
  private currentCameraDist = DEFAULT_CAMERA_DIST;
  private smoothedCamPos = new THREE.Vector3();
  private smoothedCamLook = new THREE.Vector3();
  private cameraInitialized = false;

  private animState: PlayerAnimState = 'idle';
  private lastHudJson = '';

  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement | null;
  private readonly world: StreetWorld;
  private readonly options: StreetControllerOptions;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement | null,
    world: StreetWorld,
    options: StreetControllerOptions = {},
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.world = world;
    this.options = options;
    this.avatar.group.visible = false;
    this.lastSupport = this.world.sampleSupport(world.spawn.x, world.spawn.z, world.spawn.y);
    this.resetToSpawn();
    if (this.domElement && typeof window !== 'undefined') {
      this.attachListeners();
    }
  }

  private attachListeners() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerlockchange', this.handlePointerLockChange);
      document.addEventListener('mousemove', this.handleMouseMove);
    }
    if (this.domElement) {
      this.domElement.addEventListener('pointerdown', this.handlePointerDown);
      this.domElement.addEventListener('pointermove', this.handlePointerMove);
      this.domElement.addEventListener('pointerup', this.handlePointerUp);
      this.domElement.addEventListener('pointercancel', this.handlePointerUp);
      this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    }
  }

  private detachListeners() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleWindowBlur);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
      document.removeEventListener('mousemove', this.handleMouseMove);
    }
    if (this.domElement) {
      this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.domElement.removeEventListener('pointermove', this.handlePointerMove);
      this.domElement.removeEventListener('pointerup', this.handlePointerUp);
      this.domElement.removeEventListener('pointercancel', this.handlePointerUp);
      this.domElement.removeEventListener('wheel', this.handleWheel);
    }
  }

  isActive(): boolean {
    return this.active;
  }

  getCameraYaw(): number {
    return this.cameraYaw;
  }

  getState(): StreetPlayerSnapshot {
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      vy: this.vy,
      yaw: this.playerYaw,
      cameraYaw: this.cameraYaw,
      cameraPitch: this.cameraPitch,
      cameraDist: this.currentCameraDist,
      onGround: this.onGround,
      animState: this.animState,
      isSitting: this.activeSeat !== null,
      activeSeat: this.activeSeat,
      nearestSeat: this.nearestSeat,
      floorNum: this.lastSupport.floorNum,
      buildingName: this.lastSupport.buildingName,
      surfaceKind: this.lastSupport.surfaceKind,
    };
  }

  getHudState(): StreetHudState {
    let seatPrompt: string | null = null;
    if (this.activeSeat) {
      seatPrompt = '[Shift] Đứng dậy';
    } else if (this.nearestSeat) {
      seatPrompt = `[Shift] Ngồi ${this.nearestSeat.label}`;
    }
    return {
      active: this.active,
      pointerLocked: this.pointerLocked,
      floorLabel: formatFloorLabel(this.lastSupport, this.activeSeat),
      seatPrompt,
      isSitting: this.activeSeat !== null,
      running: this.isSprinting(),
      bumpToast: this.bumpToast,
    };
  }

  activate(resetSpawn = true) {
    this.active = true;
    this.avatar.group.visible = true;
    this.keys.clear();
    if (resetSpawn) {
      this.resetToSpawn();
    } else {
      this.cameraInitialized = false;
    }
    this.syncAvatarTransform();
    this.updateCamera(1);
    this.emitHud(true);
  }

  deactivate() {
    if (!this.active) return;
    this.active = false;
    this.avatar.group.visible = false;
    this.keys.clear();
    this.dragPointerId = null;
    this.exitPointerLock();
    this.emitHud(true);
  }

  resetToSpawn() {
    const sp = this.world.spawn;
    this.x = sp.x;
    this.y = sp.y;
    this.z = sp.z;
    this.vy = 0;
    this.playerYaw = sp.yaw;
    this.cameraYaw = sp.yaw;
    this.cameraPitch = DEFAULT_CAMERA_PITCH;
    this.desiredCameraDist = DEFAULT_CAMERA_DIST;
    this.currentCameraDist = DEFAULT_CAMERA_DIST;
    this.speed = 0;
    this.onGround = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpStartTimer = 0;
    this.landTimer = 0;
    this.airTime = 0;
    this.peakAirHeight = 0;
    this.activeSeat = null;
    this.bumpKind = null;
    this.bumpTimer = 0;
    this.wallBumpCooldown = 0;
    this.agentBumpCooldown = 0;
    this.knockVx = 0;
    this.knockVz = 0;
    this.bumpToast = null;
    this.bumpToastTimer = 0;
    this.animState = 'idle';
    this.lastSupport = this.world.sampleSupport(this.x, this.z, this.y);
    this.y = this.lastSupport.groundY;
    this.nearestSeat = this.world.findNearestSeat(this.x, this.y, this.z);
    this.cameraInitialized = false;
    this.syncAvatarTransform();
    if (this.active) {
      this.updateCamera(1);
      this.emitHud(true);
    }
  }

  // Programmatic helpers for tests and automation
  setMoveInput(fwd: number, strafe: number, sprint = false, fastSprint = false) {
    this.useManualMove = true;
    this.manualMoveFwd = fwd;
    this.manualMoveStrafe = strafe;
    this.manualSprint = sprint;
    this.manualFastSprint = fastSprint;
  }

  clearManualMove() {
    this.useManualMove = false;
    this.manualMoveFwd = 0;
    this.manualMoveStrafe = 0;
    this.manualSprint = false;
    this.manualFastSprint = false;
  }

  setCameraAngles(yaw: number, pitch = this.cameraPitch, dist = this.desiredCameraDist) {
    this.cameraYaw = yaw;
    this.cameraPitch = clamp(pitch, MIN_CAMERA_PITCH, MAX_CAMERA_PITCH);
    this.desiredCameraDist = clamp(dist, MIN_CAMERA_DIST, MAX_CAMERA_DIST);
  }

  teleport(x: number, y: number, z: number, yaw = this.playerYaw) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vy = 0;
    this.playerYaw = yaw;
    this.activeSeat = null;
    this.onGround = true;
    this.lastSupport = this.world.sampleSupport(x, z, y);
    this.nearestSeat = this.world.findNearestSeat(x, y, z);
    this.syncAvatarTransform();
  }

  pressJump() {
    if (!this.active || this.activeSeat) return;
    this.jumpBufferTimer = JUMP_BUFFER_TIME;
  }

  pressSit(): boolean {
    if (!this.active) return false;
    if (this.activeSeat) {
      this.standUp();
      return true;
    }
    this.nearestSeat = this.world.findNearestSeat(this.x, this.y, this.z);
    if (this.nearestSeat && this.onGround) {
      this.sitOn(this.nearestSeat);
      return true;
    }
    return false;
  }

  private sitOn(seat: SeatSpot) {
    this.activeSeat = seat;
    this.x = seat.x;
    this.z = seat.z;
    this.y = Math.max(0.08, seat.seatY - 0.46);
    this.vy = 0;
    this.speed = 0;
    this.onGround = true;
    this.playerYaw = seat.facingYaw;
    this.bumpKind = null;
    this.bumpTimer = 0;
    this.knockVx = 0;
    this.knockVz = 0;
    this.animState = seat.kind === 'bench' ? 'sit_bench' : 'sit_step';
    this.syncAvatarTransform();
    this.emitHud(true);
  }

  private standUp() {
    if (!this.activeSeat) return;
    const seat = this.activeSeat;
    this.activeSeat = null;
    const stepOutDist = 0.56;
    const outX = seat.x + -Math.sin(seat.facingYaw) * stepOutDist;
    const outZ = seat.z + -Math.cos(seat.facingYaw) * stepOutDist;
    const resolved = this.world.resolveStaticCollisions(outX, outZ, Math.max(0.08, seat.seatY - 0.35), PLAYER_RADIUS);
    this.x = resolved.x;
    this.z = resolved.z;
    this.lastSupport = this.world.sampleSupport(this.x, this.z, Math.max(0.08, seat.seatY - 0.25));
    this.y = this.lastSupport.groundY;
    this.vy = 0;
    this.onGround = true;
    this.animState = 'idle';
    this.nearestSeat = this.world.findNearestSeat(this.x, this.y, this.z);
    this.syncAvatarTransform();
    this.emitHud(true);
  }

  private isHoldingCtrl(): boolean {
    if (this.useManualMove) return this.manualFastSprint;
    return this.keys.has('ControlLeft') || this.keys.has('ControlRight');
  }

  private isSprinting(): boolean {
    if (this.useManualMove) return this.manualSprint || this.manualFastSprint;
    return (
      this.sprintToggle ||
      this.isHoldingCtrl() ||
      this.keys.has('AltLeft') ||
      this.keys.has('AltRight')
    );
  }

  private exitPointerLock() {
    if (typeof document !== 'undefined' && document.pointerLockElement === this.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore browser exitPointerLock errors.
      }
    }
    this.pointerLocked = false;
  }

  private handlePointerLockChange = () => {
    this.pointerLocked = Boolean(
      this.domElement && typeof document !== 'undefined' && document.pointerLockElement === this.domElement,
    );
    this.emitHud(true);
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.dragPointerId = null;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.active) return;
    if (isEditableElement(e.target)) return;

    if (e.code === 'Escape') {
      if (!this.pointerLocked) {
        e.preventDefault();
        this.options.onExitRequest?.();
      }
      return;
    }

    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space' ||
      e.code === 'ControlLeft' ||
      e.code === 'ControlRight' ||
      (e.ctrlKey && e.code === 'KeyR')
    ) {
      e.preventDefault();
    }

    this.useManualMove = false;
    this.keys.add(e.code);

    if (e.repeat) return;

    if (e.code === 'Space') {
      this.pressJump();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
      this.pressSit();
    } else if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
      this.emitHud(true);
    } else if (e.code === 'KeyF') {
      this.sprintToggle = !this.sprintToggle;
      this.emitHud(true);
    } else if (e.code === 'KeyR') {
      this.resetToSpawn();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
      this.emitHud(true);
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.active || !this.pointerLocked) return;
    const dx = clamp(e.movementX, -140, 140);
    const dy = clamp(e.movementY, -140, 140);
    this.cameraYaw -= dx * MOUSE_SENSITIVITY;
    this.cameraPitch = clamp(this.cameraPitch + dy * MOUSE_SENSITIVITY, MIN_CAMERA_PITCH, MAX_CAMERA_PITCH);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.active || e.button !== 0) return;
    if (this.pointerLocked) return;
    this.dragPointerId = e.pointerId;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
    this.dragMoved = false;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.active || this.pointerLocked) return;
    if (this.dragPointerId !== e.pointerId) return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    if (Math.hypot(dx, dy) > 2) this.dragMoved = true;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
    this.cameraYaw -= dx * MOUSE_SENSITIVITY * 1.45;
    this.cameraPitch = clamp(this.cameraPitch + dy * MOUSE_SENSITIVITY * 1.35, MIN_CAMERA_PITCH, MAX_CAMERA_PITCH);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.active || this.dragPointerId !== e.pointerId) return;
    const wasClick = !this.dragMoved;
    this.dragPointerId = null;
    if (wasClick && !this.pointerLocked && this.domElement && typeof this.domElement.requestPointerLock === 'function') {
      try {
        const res = this.domElement.requestPointerLock() as unknown;
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => {
            // Pointer lock may be rejected by browser policy; drag fallback stays usable.
          });
        }
      } catch {
        // Ignore browser pointer lock errors.
      }
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (!this.active) return;
    e.preventDefault();
    const step = clamp(e.deltaY, -240, 240) * 0.004;
    this.desiredCameraDist = clamp(this.desiredCameraDist + step, MIN_CAMERA_DIST, MAX_CAMERA_DIST);
  };

  private readMoveAxes(): { fwd: number; strafe: number } {
    if (this.useManualMove) {
      return { fwd: this.manualMoveFwd, strafe: this.manualMoveStrafe };
    }
    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    return { fwd, strafe };
  }

  update(dt: number, agents: AgentPose[] = []) {
    if (!this.active) return;
    const safeDt = clamp(dt, 0.001, 0.05);

    // Tick timers
    if (this.wallBumpCooldown > 0) this.wallBumpCooldown = Math.max(0, this.wallBumpCooldown - safeDt);
    if (this.agentBumpCooldown > 0) this.agentBumpCooldown = Math.max(0, this.agentBumpCooldown - safeDt);
    if (this.jumpStartTimer > 0) this.jumpStartTimer = Math.max(0, this.jumpStartTimer - safeDt);
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - safeDt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeDt);
    if (this.bumpTimer > 0) {
      this.bumpTimer = Math.max(0, this.bumpTimer - safeDt);
      if (this.bumpTimer === 0) this.bumpKind = null;
    }
    if (this.bumpToastTimer > 0) {
      this.bumpToastTimer = Math.max(0, this.bumpToastTimer - safeDt);
      if (this.bumpToastTimer === 0) this.bumpToast = null;
    }

    if (this.activeSeat) {
      this.animState = this.activeSeat.kind === 'bench' ? 'sit_bench' : 'sit_step';
      this.speed = 0;
      const seatOffsetY = this.activeSeat.seatY - this.y + 0.08;
      this.syncAvatarTransform();
      this.avatar.update(
        {
          state: this.animState,
          speed: 0,
          airHeight: 0,
          seatOffsetY,
          bumpProgress: 0,
          bumpDirLocalX: 0,
        },
        safeDt,
      );
      this.updateCamera(safeDt);
      this.emitHud(false);
      return;
    }

    // Read directional input relative to cameraYaw
    const { fwd, strafe } = this.readMoveAxes();
    const inputLen = Math.hypot(fwd, strafe);
    const normFwd = inputLen > 1e-4 ? fwd / Math.max(1, inputLen) : 0;
    const normStrafe = inputLen > 1e-4 ? strafe / Math.max(1, inputLen) : 0;

    // Forward = (-sin(yaw), -cos(yaw)), Right = (cos(yaw), -sin(yaw))
    const fwdX = -Math.sin(this.cameraYaw);
    const fwdZ = -Math.cos(this.cameraYaw);
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    const moveDirX = fwdX * normFwd + rightX * normStrafe;
    const moveDirZ = fwdZ * normFwd + rightZ * normStrafe;
    const moveMag = Math.hypot(moveDirX, moveDirZ);
    const maxSpeed = this.isHoldingCtrl() ? FAST_RUN_SPEED : this.isSprinting() ? RUN_SPEED : WALK_SPEED;
    const desiredVx = moveDirX * maxSpeed;
    const desiredVz = moveDirZ * maxSpeed;

    // Decay knockback smoothly
    const knockDecay = Math.exp(-9.5 * safeDt);
    this.knockVx *= knockDecay;
    this.knockVz *= knockDecay;
    if (Math.hypot(this.knockVx, this.knockVz) < 0.02) {
      this.knockVx = 0;
      this.knockVz = 0;
    }

    // Proposed horizontal motion
    const prevX = this.x;
    const prevZ = this.z;
    const proposedX = prevX + (desiredVx + this.knockVx) * safeDt;
    const proposedZ = prevZ + (desiredVz + this.knockVz) * safeDt;

    // 1. Static collision with wall-sliding
    const staticCol = this.world.resolveStaticCollisions(proposedX, proposedZ, this.y, PLAYER_RADIUS);
    this.x = staticCol.x;
    this.z = staticCol.z;

    if (staticCol.hit && moveMag > 0.25 && this.wallBumpCooldown <= 0) {
      const dirX = moveDirX / moveMag;
      const dirZ = moveDirZ / moveMag;
      const headOnDot = dirX * staticCol.normalX + dirZ * staticCol.normalZ;
      if (headOnDot < -0.45) {
        this.bumpKind = 'wall';
        this.bumpDuration = WALL_BUMP_DURATION;
        this.bumpTimer = WALL_BUMP_DURATION;
        this.wallBumpCooldown = WALL_BUMP_COOLDOWN;
        const pRightX = Math.cos(this.playerYaw);
        const pRightZ = -Math.sin(this.playerYaw);
        this.bumpDirLocalX = clamp(staticCol.normalX * pRightX + staticCol.normalZ * pRightZ, -1, 1);
      }
    }

    // 2. Dynamic collision against live SUMO pedestrians, motorcycles & cars
    if (agents.length) {
      const dyn = this.world.resolveDynamicCollisions(this.x, this.z, this.y, agents, PLAYER_RADIUS);
      if (dyn.hit) {
        const afterPush = this.world.resolveStaticCollisions(
          this.x + dyn.pushX,
          this.z + dyn.pushZ,
          this.y,
          PLAYER_RADIUS,
        );
        this.x = afterPush.x;
        this.z = afterPush.z;

        const pushLen = Math.hypot(dyn.pushX, dyn.pushZ);
        if (pushLen > 1e-4) {
          const knockMag = dyn.severity === 'hard' ? 4.2 : 1.9;
          this.knockVx = (dyn.pushX / pushLen) * knockMag;
          this.knockVz = (dyn.pushZ / pushLen) * knockMag;
        }
        if (this.agentBumpCooldown <= 0) {
          this.bumpKind = 'agent';
          this.bumpDuration = dyn.severity === 'hard' ? 0.42 : 0.30;
          this.bumpTimer = this.bumpDuration;
          this.agentBumpCooldown = AGENT_BUMP_COOLDOWN;
          const pRightX = Math.cos(this.playerYaw);
          const pRightZ = -Math.sin(this.playerYaw);
          const pnx = pushLen > 1e-4 ? dyn.pushX / pushLen : 1;
          const pnz = pushLen > 1e-4 ? dyn.pushZ / pushLen : 0;
          this.bumpDirLocalX = clamp(pnx * pRightX + pnz * pRightZ, -1, 1);
          this.bumpToast =
            dyn.agentKind === 'car'
              ? 'Cẩn thận! Va chạm ô tô'
              : dyn.agentKind === 'motorcycle'
                ? 'Cẩn thận! Va chạm xe máy'
                : 'Chạm người đi bộ!';
          this.bumpToastTimer = 1.6;
        }
      }
    }

    // 3. Raised podium/ledge body-collision guard (prevents clipping into high non-stair platforms!)
    if (this.world.isBlockedByRaisedSlab(this.x, this.z, this.y)) {
      const xSlideOk = !this.world.isBlockedByRaisedSlab(this.x, prevZ, this.y);
      const zSlideOk = !this.world.isBlockedByRaisedSlab(prevX, this.z, this.y);
      if (xSlideOk) {
        this.z = prevZ;
      } else if (zSlideOk) {
        this.x = prevX;
      } else {
        this.x = prevX;
        this.z = prevZ;
      }
      if (moveMag > 0.25 && this.wallBumpCooldown <= 0) {
        this.bumpKind = 'wall';
        this.bumpDuration = WALL_BUMP_DURATION;
        this.bumpTimer = WALL_BUMP_DURATION;
        this.wallBumpCooldown = WALL_BUMP_COOLDOWN;
        this.bumpDirLocalX = 0;
      }
    }

    // 4. Support height, step-up & vertical jump/gravity physics
    let support = this.world.sampleSupport(this.x, this.z, this.y);
    if (this.onGround && support.groundY - this.y > MAX_STEP_UP) {
      // Unclimable sheer ledge without stair ramp: revert horizontal displacement
      this.x = prevX;
      this.z = prevZ;
      support = this.world.sampleSupport(this.x, this.z, this.y);
    }

    if (this.onGround) {
      this.coyoteTimer = COYOTE_TIME;
      const dy = support.groundY - this.y;
      if (dy < -0.45) {
        // Walked off an elevated ledge/corridor
        this.onGround = false;
        this.vy = 0;
      } else {
        this.y = support.groundY;
        this.vy = 0;
      }
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - safeDt);
    }

    // Trigger jump if buffered & eligible
    if (this.jumpBufferTimer > 0 && (this.onGround || this.coyoteTimer > 0)) {
      this.vy = JUMP_VELOCITY;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumpStartTimer = 0.18;
      this.landTimer = 0;
      this.airTime = 0;
      this.peakAirHeight = 0;
    }

    if (!this.onGround) {
      this.vy += GRAVITY * safeDt;
      this.y += this.vy * safeDt;
      this.airTime += safeDt;

      // Ceiling collision inside multi-floor corridors / overhangs
      if (this.vy > 0 && this.y + PLAYER_HEIGHT > support.ceilingY) {
        this.y = Math.max(support.groundY, support.ceilingY - PLAYER_HEIGHT);
        this.vy = 0;
      }

      const airH = Math.max(0, this.y - support.groundY);
      if (airH > this.peakAirHeight) this.peakAirHeight = airH;

      // Ground landing check
      if (this.vy <= 0 && this.y <= support.groundY) {
        this.y = support.groundY;
        this.vy = 0;
        this.onGround = true;
        if (this.airTime > 0.15 || this.peakAirHeight > 0.30) {
          this.landTimer = LAND_ANIM_DURATION;
        }
        this.airTime = 0;
        this.peakAirHeight = 0;
      }
    }

    this.lastSupport = support;

    // Compute actual horizontal speed & smoothly turn avatar toward movement heading
    const actualDx = this.x - prevX;
    const actualDz = this.z - prevZ;
    this.speed = Math.hypot(actualDx, actualDz) / safeDt;

    if (moveMag > 0.1) {
      const targetYaw = Math.atan2(-moveDirX, -moveDirZ);
      const diff = wrapAngleDiff(this.playerYaw, targetYaw);
      this.playerYaw += diff * (1 - Math.exp(-13 * safeDt));
    }

    // Nearest seat scan (when grounded)
    this.nearestSeat = this.onGround ? this.world.findNearestSeat(this.x, this.y, this.z) : null;

    // Resolve animation state machine priority
    const airHeight = Math.max(0, this.y - support.groundY);
    if (this.bumpTimer > 0 && this.bumpKind === 'agent') {
      this.animState = 'bump_agent';
    } else if (this.bumpTimer > 0 && this.bumpKind === 'wall') {
      this.animState = 'bump_wall';
    } else if (!this.onGround) {
      this.animState = this.jumpStartTimer > 0 && this.vy > 0 ? 'jump_up' : 'airborne';
    } else if (this.landTimer > 0) {
      this.animState = 'land';
    } else if (this.speed > 0.35) {
      if (support.surfaceKind === 'stairs') {
        this.animState = 'climb';
      } else if (this.isSprinting() && this.speed > 4.2) {
        this.animState = 'run';
      } else {
        this.animState = 'walk';
      }
    } else {
      this.animState = 'idle';
    }

    const bumpProgress =
      this.bumpTimer > 0 && this.bumpDuration > 0 ? 1 - this.bumpTimer / this.bumpDuration : 0;

    this.syncAvatarTransform();
    this.avatar.update(
      {
        state: this.animState,
        speed: this.speed,
        airHeight,
        seatOffsetY: 0.5,
        bumpProgress,
        bumpDirLocalX: this.bumpDirLocalX,
      },
      safeDt,
    );

    this.updateCamera(safeDt);
    this.emitHud(false);
  }

  private syncAvatarTransform() {
    this.avatar.group.position.set(this.x, this.y, this.z);
    this.avatar.group.rotation.y = this.playerYaw;
  }

  private updateCamera(dt: number) {
    const pivotX = this.x;
    const pivotY = this.y + (this.activeSeat ? 0.98 : 1.26);
    const pivotZ = this.z;

    const cosPitch = Math.cos(this.cameraPitch);
    const sinPitch = Math.sin(this.cameraPitch);
    const sinYaw = Math.sin(this.cameraYaw);
    const cosYaw = Math.cos(this.cameraYaw);

    // Camera sits BEHIND player along (+sinYaw*cosPitch, +sinPitch, +cosYaw*cosPitch)
    const rawCamX = pivotX + sinYaw * cosPitch * this.desiredCameraDist;
    const rawCamY = pivotY + sinPitch * this.desiredCameraDist;
    const rawCamZ = pivotZ + cosYaw * cosPitch * this.desiredCameraDist;

    const safeDist = this.world.resolveCameraDistance(
      pivotX,
      pivotY,
      pivotZ,
      rawCamX,
      rawCamY,
      rawCamZ,
      this.desiredCameraDist,
    );

    if (!this.cameraInitialized) {
      this.currentCameraDist = safeDist;
    } else {
      const distRate = safeDist < this.currentCameraDist ? 22 : 8;
      this.currentCameraDist = THREE.MathUtils.lerp(
        this.currentCameraDist,
        safeDist,
        1 - Math.exp(-distRate * dt),
      );
    }

    const targetCamX = pivotX + sinYaw * cosPitch * this.currentCameraDist;
    // Never crush camera below shoulder pivot on above-ground stairs or corridors
    const isAboveGroundStairs = this.lastSupport.surfaceKind === 'stairs' && this.lastSupport.floorNum >= 0;
    const ceilingCapY =
      !isAboveGroundStairs && Number.isFinite(this.lastSupport.ceilingY)
        ? this.lastSupport.floorNum < 0
          ? Math.max(this.y + 0.55, this.lastSupport.ceilingY - 0.22)
          : Math.max(pivotY + 0.18, this.lastSupport.ceilingY - 0.22)
        : Infinity;
    const targetCamY = Math.min(
      ceilingCapY,
      Math.max(this.y + 0.42, pivotY + sinPitch * this.currentCameraDist),
    );
    const targetCamZ = pivotZ + cosYaw * cosPitch * this.currentCameraDist;

    const lookX = pivotX - sinYaw * 0.45;
    const lookY = pivotY - 0.05;
    const lookZ = pivotZ - cosYaw * 0.45;

    if (!this.cameraInitialized) {
      this.smoothedCamPos.set(targetCamX, targetCamY, targetCamZ);
      this.smoothedCamLook.set(lookX, lookY, lookZ);
      this.cameraInitialized = true;
    } else {
      const camAlpha = 1 - Math.exp(-16 * dt);
      this.smoothedCamPos.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), camAlpha);
      this.smoothedCamLook.lerp(new THREE.Vector3(lookX, lookY, lookZ), camAlpha);
    }

    this.camera.position.copy(this.smoothedCamPos);
    this.camera.lookAt(this.smoothedCamLook);
    this.camera.updateMatrixWorld();
  }

  private emitHud(force: boolean) {
    if (!this.options.onHudChange) return;
    const hud = this.getHudState();
    const key = JSON.stringify(hud);
    if (!force && key === this.lastHudJson) return;
    this.lastHudJson = key;
    this.options.onHudChange(hud);
  }

  dispose() {
    this.deactivate();
    this.detachListeners();
    this.avatar.dispose();
  }
}
