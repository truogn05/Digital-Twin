import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  DEFAULT_CAMERA_LIMITS,
  computeGroundPanPose,
  intersectPanGroundPoint,
  intersectRayWithPlaneY,
  orbitPoseAroundPivot,
  zoomPoseTowardPoint,
} from './camera.ts';

function makeCamera(position: THREE.Vector3, target: THREE.Vector3): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, 1, 12000);
  cam.position.copy(position);
  cam.lookAt(target);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

function projectToNdc(cam: THREE.PerspectiveCamera, worldPoint: THREE.Vector3): THREE.Vector2 {
  const projected = worldPoint.clone().project(cam);
  return new THREE.Vector2(projected.x, projected.y);
}

test('intersectRayWithPlaneY handles downward, horizon, and distant rays', () => {
  const origin = new THREE.Vector3(10, 100, 20);
  const hit = intersectRayWithPlaneY(origin, new THREE.Vector3(0, -1, 0), 0);
  assert.ok(hit);
  assert.ok(Math.abs(hit.x - 10) < 1e-6);
  assert.ok(Math.abs(hit.y) < 1e-6);
  assert.ok(Math.abs(hit.z - 20) < 1e-6);

  assert.equal(intersectRayWithPlaneY(origin, new THREE.Vector3(1, 0.05, 0).normalize(), 0), null);
  assert.equal(intersectRayWithPlaneY(origin, new THREE.Vector3(0, -0.001, -1).normalize(), 0, 500), null);
});

test('intersectPanGroundPoint clamps grazing near-horizon rays safely', () => {
  const origin = new THREE.Vector3(0, 80, 0);
  const grazing = intersectPanGroundPoint(origin, new THREE.Vector3(0, 0.05, -1).normalize(), 0, 4500);
  assert.ok(grazing);
  assert.equal(grazing.y, 0);
  assert.ok(grazing.length() <= 4501);
});

test('ground-plane pan moves anchor point 1:1 to cursor at grazing tilt and close zoom', () => {
  // Simulate a close low camera (e.g. after focus()) looking obliquely across the map
  const startPose = {
    position: new THREE.Vector3(22, 36, 28),
    target: new THREE.Vector3(0, 0, 0),
  };
  const cam = makeCamera(startPose.position, startPose.target);
  const raycaster = new THREE.Raycaster();

  const ndcStart = new THREE.Vector2(-0.35, 0.25);
  const ndcEnd = new THREE.Vector2(0.45, -0.15);

  raycaster.setFromCamera(ndcStart, cam);
  const anchor = intersectPanGroundPoint(raycaster.ray.origin, raycaster.ray.direction, 0)!;
  raycaster.setFromCamera(ndcEnd, cam);
  const curGround = intersectPanGroundPoint(raycaster.ray.origin, raycaster.ray.direction, 0)!;

  const panned = computeGroundPanPose(startPose, anchor, curGround);
  assert.equal(panned.target.y, 0);
  assert.equal(panned.position.y, startPose.position.y);

  const movedCam = makeCamera(panned.position, panned.target);
  const anchorAfterNdc = projectToNdc(movedCam, anchor);
  assert.ok(Math.abs(anchorAfterNdc.x - ndcEnd.x) < 1e-4);
  assert.ok(Math.abs(anchorAfterNdc.y - ndcEnd.y) < 1e-4);
});

test('ground-plane pan clamps target within world bounds while preserving view offset', () => {
  const startPose = {
    position: new THREE.Vector3(100, 200, 100),
    target: new THREE.Vector3(0, 0, 0),
  };
  const next = computeGroundPanPose(
    startPose,
    new THREE.Vector3(5000, 0, -5000),
    new THREE.Vector3(0, 0, 0),
    { minX: -500, maxX: 500, minZ: -400, maxZ: 400 },
  );
  assert.deepEqual(next.target.toArray(), [500, 0, -400]);
  assert.deepEqual(next.position.toArray(), [600, 200, -300]);
});

test('orbitPoseAroundPivot rotates around off-center point without snapping it to screen center', () => {
  const startPose = {
    position: new THREE.Vector3(180, 260, 320),
    target: new THREE.Vector3(0, 0, 0),
  };
  const cam0 = makeCamera(startPose.position, startPose.target);
  const raycaster = new THREE.Raycaster();
  const ndcPivot = new THREE.Vector2(0.4, -0.2);
  raycaster.setFromCamera(ndcPivot, cam0);
  const pivot = intersectRayWithPlaneY(raycaster.ray.origin, raycaster.ray.direction, 0)!;

  const distBefore = startPose.position.distanceTo(pivot);
  const orbited = orbitPoseAroundPivot(startPose, pivot, 0.45, -0.18, DEFAULT_CAMERA_LIMITS);
  const distAfter = orbited.position.distanceTo(pivot);
  assert.ok(Math.abs(distAfter - distBefore) < 1e-6);

  const cam1 = makeCamera(orbited.position, orbited.target);
  const ndcPivotAfter = projectToNdc(cam1, pivot);
  assert.ok(Math.abs(ndcPivotAfter.x - ndcPivot.x) < 1e-4);
  assert.ok(Math.abs(ndcPivotAfter.y - ndcPivot.y) < 1e-4);
});

test('orbitPoseAroundPivot clamps polar angle and minimum camera height above ground', () => {
  const startPose = {
    position: new THREE.Vector3(0, 18, 220),
    target: new THREE.Vector3(0, 0, 0),
  };
  const farPivot = new THREE.Vector3(0, 0, -400);
  const tiltedDown = orbitPoseAroundPivot(startPose, farPivot, 0, 1.5, DEFAULT_CAMERA_LIMITS);
  assert.ok(tiltedDown.position.y >= DEFAULT_CAMERA_LIMITS.minCameraY - 1e-4);

  const viewBack = tiltedDown.position.clone().sub(tiltedDown.target).normalize();
  const polar = Math.acos(Math.max(-1, Math.min(1, viewBack.y)));
  assert.ok(polar <= DEFAULT_CAMERA_LIMITS.maxPolarAngle + 1e-4);

  const tiltedUp = orbitPoseAroundPivot(startPose, farPivot, 0, -3.0, DEFAULT_CAMERA_LIMITS);
  const viewUp = tiltedUp.position.clone().sub(tiltedUp.target).normalize();
  const polarUp = Math.acos(Math.max(-1, Math.min(1, viewUp.y)));
  assert.ok(polarUp >= DEFAULT_CAMERA_LIMITS.minPolarAngle - 1e-4);
});

test('zoomPoseTowardPoint keeps cursor ground point stationary and respects distance bounds', () => {
  const startPose = {
    position: new THREE.Vector3(150, 300, 250),
    target: new THREE.Vector3(0, 0, 0),
  };
  const cam0 = makeCamera(startPose.position, startPose.target);
  const raycaster = new THREE.Raycaster();
  const ndcFocus = new THREE.Vector2(-0.3, 0.2);
  raycaster.setFromCamera(ndcFocus, cam0);
  const focusPoint = intersectRayWithPlaneY(raycaster.ray.origin, raycaster.ray.direction, 0)!;

  const zoomedIn = zoomPoseTowardPoint(startPose, focusPoint, 0.6, DEFAULT_CAMERA_LIMITS);
  const cam1 = makeCamera(zoomedIn.position, zoomedIn.target);
  const ndcAfter = projectToNdc(cam1, focusPoint);
  assert.ok(Math.abs(ndcAfter.x - ndcFocus.x) < 1e-4);
  assert.ok(Math.abs(ndcAfter.y - ndcFocus.y) < 1e-4);

  const minZoomed = zoomPoseTowardPoint(startPose, focusPoint, 0.001, DEFAULT_CAMERA_LIMITS);
  assert.ok(minZoomed.position.distanceTo(minZoomed.target) >= DEFAULT_CAMERA_LIMITS.minDistance - 1e-4);

  const maxZoomed = zoomPoseTowardPoint(startPose, focusPoint, 1000, DEFAULT_CAMERA_LIMITS);
  assert.ok(maxZoomed.position.distanceTo(maxZoomed.target) <= DEFAULT_CAMERA_LIMITS.maxDistance + 1e-4);
});
