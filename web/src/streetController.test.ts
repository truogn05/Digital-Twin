import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { buildBuildingsLayer } from './buildings.ts';
import { SIDEWALK_TOP_Y } from './streetscape.ts';
import { StreetWorld, computeTdnLeftSpawn } from './streetWorld.ts';
import { StreetController } from './streetController.ts';
import type { AgentPose } from './agentModels.ts';
import type { MapData } from './types.ts';

const mapPath = path.resolve(import.meta.dirname, '..', 'public', 'map.json');
const mapData: MapData = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const buildingsLayer = buildBuildingsLayer(mapData.buildings, mapData.origin);
const streetWorld = new StreetWorld(mapData, buildingsLayer.navData);

function makeController() {
  const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.15, 3500);
  const controller = new StreetController(camera, null, streetWorld);
  controller.activate(true);
  return { camera, controller };
}

test('spawn is fixed on the left side of Cổng Trần Đại Nghĩa sidewalk facing West', () => {
  const spawn = computeTdnLeftSpawn(mapData);
  assert.ok(Math.abs(spawn.y - SIDEWALK_TOP_Y) < 0.02, `expected sidewalk Y=${SIDEWALK_TOP_Y}, got ${spawn.y}`);
  assert.ok(Math.abs(spawn.yaw - Math.PI / 2) < 0.05, `expected West yaw ~PI/2, got ${spawn.yaw}`);

  const { controller } = makeController();
  const st = controller.getState();
  assert.ok(Math.hypot(st.x - spawn.x, st.z - spawn.z) < 0.05);
  assert.ok(Math.abs(st.y - SIDEWALK_TOP_Y) < 0.05);
  assert.equal(st.animState, 'idle');
  assert.equal(st.onGround, true);
  // Spawn point must not be colliding with any static obstacle
  const col = streetWorld.resolveStaticCollisions(st.x, st.z, st.y);
  assert.equal(col.hit, false, 'spawn point should be clear of static colliders');
  controller.dispose();
});

test('WASD moves relative to cameraYaw and Space executes full jump -> airborne -> land cycle', () => {
  const { controller } = makeController();
  // Face West (cameraYaw = PI/2 -> forward = -X)
  controller.setCameraAngles(Math.PI / 2, 0.24);
  const start = controller.getState();

  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 20; i++) controller.update(0.02);
  const moved = controller.getState();
  assert.ok(moved.x < start.x - 0.8, `expected movement West (-X), got dx=${moved.x - start.x}`);
  assert.equal(moved.animState, 'walk');

  // Stop & jump
  controller.setMoveInput(0, 0, false);
  controller.pressJump();
  controller.update(0.02);
  const jumped = controller.getState();
  assert.equal(jumped.onGround, false);
  assert.equal(jumped.animState, 'jump_up');

  let peakY = jumped.y;
  let sawAirborne = false;
  let sawLand = false;
  for (let i = 0; i < 120; i++) {
    controller.update(0.02);
    const s = controller.getState();
    if (s.y > peakY) peakY = s.y;
    if (s.animState === 'airborne') sawAirborne = true;
    if (s.animState === 'land') sawLand = true;
  }
  const landed = controller.getState();
  assert.ok(
    peakY > start.y + 0.55 && peakY < start.y + 0.85,
    `expected realistic jump peak in (0.55..0.85m), got ${peakY - start.y}`,
  );
  assert.equal(sawAirborne, true, 'expected airborne anim state');
  assert.equal(sawLand, true, 'expected land anim state on touch down');
  assert.equal(landed.onGround, true);
  assert.ok(Math.abs(landed.y - start.y) < 0.05);
  controller.dispose();
});

test('player climbs D3 front steps, walks through D3 hollow lobby, and ascends multi-floor switchback stairs to Floor 2+', () => {
  const { controller } = makeController();

  // 1. Climb D3 front steps ramp from ground/plaza (BASE_Y=0.34m) to top deck (~1.19m)
  const d3FrontRamp = buildingsLayer.navData.stairRamps.find(
    (r) => r.label.includes('D3') && r.yLow < 0.5 && r.yHigh > 1.0 && r.yHigh < 1.5,
  );
  assert.ok(d3FrontRamp, 'expected D3 exterior step ramp in navData');

  const ux = d3FrontRamp.fx;
  const uz = d3FrontRamp.fz;
  const yawUp = Math.atan2(-ux, -uz);
  const startX = d3FrontRamp.cx - ux * (d3FrontRamp.halfL - 0.15);
  const startZ = d3FrontRamp.cz - uz * (d3FrontRamp.halfL - 0.15);

  controller.teleport(startX, d3FrontRamp.yLow, startZ, yawUp);
  controller.setCameraAngles(yawUp, 0.24);
  controller.setMoveInput(1, 0, false);

  let sawClimb = false;
  for (let i = 0; i < 40; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'climb') sawClimb = true;
  }
  const topStep = controller.getState();
  assert.equal(sawClimb, true, 'expected climb animation on D3 steps');
  assert.ok(topStep.y > 0.95, `expected player elevated on D3 steps, got y=${topStep.y}`);

  // 2. Climb a real multi-floor switchback staircase (Floor 1 -> mid-landing -> Floor 2)
  const lowerFlight = buildingsLayer.navData.stairRamps.find(
    (r) => r.floorNum === 1 && r.yLow > 0.85 && r.yHigh > 2.3 && r.yHigh < 3.4,
  );
  assert.ok(lowerFlight, 'expected D-cluster switchback lower flight ramp');
  const upperFlight = buildingsLayer.navData.stairRamps.find(
    (r) =>
      r.floorNum === 2 &&
      Math.abs(r.yLow - lowerFlight.yHigh) < 0.2 &&
      Math.hypot(r.cx - lowerFlight.cx, r.cz - lowerFlight.cz) < 6.0 &&
      r.yHigh > lowerFlight.yHigh + 1.0,
  );
  assert.ok(upperFlight, 'expected D-cluster switchback upper return flight ramp');

  // Walk up lower flight (enough ticks to traverse full 2*halfL at 3.4 m/s)
  const lYaw = Math.atan2(-lowerFlight.fx, -lowerFlight.fz);
  controller.teleport(
    lowerFlight.cx - lowerFlight.fx * (lowerFlight.halfL - 0.15),
    lowerFlight.yLow,
    lowerFlight.cz - lowerFlight.fz * (lowerFlight.halfL - 0.15),
    lYaw,
  );
  controller.setCameraAngles(lYaw, 0.24);
  controller.setMoveInput(1, 0, false);
  const lowerTicks = Math.ceil((2 * lowerFlight.halfL) / (3.4 * 0.02)) + 8;
  for (let i = 0; i < lowerTicks; i++) controller.update(0.02);
  const mid = controller.getState();
  assert.ok(mid.y >= lowerFlight.yHigh - 0.35, `expected player to reach mid-landing ~${lowerFlight.yHigh}, got ${mid.y}`);

  // Walk up upper return flight to Floor 2
  const uYaw = Math.atan2(-upperFlight.fx, -upperFlight.fz);
  controller.teleport(
    upperFlight.cx - upperFlight.fx * (upperFlight.halfL - 0.15),
    upperFlight.yLow,
    upperFlight.cz - upperFlight.fz * (upperFlight.halfL - 0.15),
    uYaw,
  );
  controller.setCameraAngles(uYaw, 0.24);
  controller.setMoveInput(1, 0, false);
  const upperTicks = Math.ceil((2 * upperFlight.halfL) / (3.4 * 0.02)) + 8;
  for (let i = 0; i < upperTicks; i++) controller.update(0.02);
  const floor2 = controller.getState();
  assert.ok(floor2.y >= 4.0, `expected player on Floor 2+ (y >= 4.0), got y=${floor2.y}`);
  assert.ok(floor2.floorNum >= 2, `expected floorNum >= 2, got ${floor2.floorNum}`);
  controller.dispose();
});

test('static wall collision blocks penetration, allows diagonal wall-sliding, and triggers bump_wall', () => {
  const { controller } = makeController();
  // Pick a long solid outer wall segment of D3 or any building
  const wall = buildingsLayer.navData.wallSegments.find(
    (w) => w.kind === 'wall' && w.yMin < 0.5 && Math.hypot(w.x2 - w.x1, w.z2 - w.z1) > 8,
  );
  assert.ok(wall, 'expected a long ground-level wall segment');

  const mx = (wall.x1 + wall.x2) * 0.5;
  const mz = (wall.z1 + wall.z2) * 0.5;
  const segDx = wall.x2 - wall.x1;
  const segDz = wall.z2 - wall.z1;
  const segLen = Math.hypot(segDx, segDz);
  const tx = segDx / segLen;
  const tz = segDz / segLen;
  const nx = -tz;
  const nz = tx;

  // Position player 0.65m off one side of the wall and walk straight into it
  const startX = mx + nx * 0.65;
  const startZ = mz + nz * 0.65;
  const yawIntoWall = Math.atan2(nx, nz); // forward = (-sin, -cos) = (-nx, -nz)
  controller.teleport(startX, 0.1, startZ, yawIntoWall);
  controller.setCameraAngles(yawIntoWall, 0.24);
  controller.setMoveInput(1, 0, false);

  let sawWallBump = false;
  for (let i = 0; i < 25; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall') sawWallBump = true;
  }
  const hitState = controller.getState();
  const signedDist = (hitState.x - mx) * nx + (hitState.z - mz) * nz;
  assert.ok(signedDist >= 0.20, `player should not tunnel through wall, signedDist=${signedDist}`);
  assert.equal(sawWallBump, true, 'expected bump_wall animation on head-on wall impact');

  // Diagonal movement (45°) should slide smoothly along wall tangent
  const beforeSlideProj = (hitState.x - mx) * tx + (hitState.z - mz) * tz;
  controller.setMoveInput(1, 1, false);
  for (let i = 0; i < 25; i++) controller.update(0.02);
  const slidState = controller.getState();
  const afterSlideProj = (slidState.x - mx) * tx + (slidState.z - mz) * tz;
  assert.ok(Math.abs(afterSlideProj - beforeSlideProj) > 0.35, 'expected smooth wall-sliding along tangent');
  controller.dispose();
});

test('dynamic collision with SUMO pedestrian & motorcycle pushes player back and plays bump_agent', () => {
  const { controller } = makeController();
  const st = controller.getState();

  const pedAgent: AgentPose = {
    entity: { id: 'ped_1', type: 'pedestrian', x: 0, y: 0, angle: 0, speed: 1.3 },
    x: st.x + 0.15,
    z: st.z,
    yaw: 0,
    groundY: st.y,
  };
  controller.update(0.02, [pedAgent]);
  const afterPed = controller.getState();
  assert.equal(afterPed.animState, 'bump_agent');
  assert.ok(afterPed.x < st.x, 'expected pushback away from pedestrian');
  assert.equal(controller.getHudState().bumpToast, 'Chạm người đi bộ!');

  // Wait out cooldown and test motorcycle hard collision
  for (let i = 0; i < 45; i++) controller.update(0.02, []);
  const st2 = controller.getState();
  const motoAgent: AgentPose = {
    entity: { id: 'moto_1', type: 'motorcycle', x: 0, y: 0, angle: 0, speed: 8.0 },
    x: st2.x,
    z: st2.z + 0.3,
    yaw: 0,
    groundY: 0.08,
  };
  controller.update(0.02, [motoAgent]);
  const afterMoto = controller.getState();
  assert.equal(afterMoto.animState, 'bump_agent');
  assert.equal(controller.getHudState().bumpToast, 'Cẩn thận! Va chạm xe máy');
  controller.dispose();
});

test('E sits on and stands up from both stone benches and D3 steps', () => {
  const { controller } = makeController();

  // 1. Stone bench
  const benchSeat = streetWorld.seats.find((s) => s.kind === 'bench');
  assert.ok(benchSeat, 'expected stone bench seat spots');
  const nearX = benchSeat.x + -Math.sin(benchSeat.facingYaw) * 0.85;
  const nearZ = benchSeat.z + -Math.cos(benchSeat.facingYaw) * 0.85;
  controller.teleport(nearX, SIDEWALK_TOP_Y, nearZ);
  controller.update(0.02);

  const hudBefore = controller.getHudState();
  assert.ok(hudBefore.seatPrompt?.includes('[E]'), `expected [E] prompt near bench, got ${hudBefore.seatPrompt}`);

  assert.equal(controller.pressSit(), true);
  controller.update(0.02);
  const satBench = controller.getState();
  assert.equal(satBench.isSitting, true);
  assert.equal(satBench.animState, 'sit_bench');
  assert.ok(Math.hypot(satBench.x - benchSeat.x, satBench.z - benchSeat.z) < 0.05);

  assert.equal(controller.pressSit(), true);
  controller.update(0.02);
  const stoodBench = controller.getState();
  assert.equal(stoodBench.isSitting, false);
  assert.equal(stoodBench.animState, 'idle');
  assert.ok(Math.hypot(stoodBench.x - benchSeat.x, stoodBench.z - benchSeat.z) > 0.35);

  // 2. D3 step seat
  const stepSeat = streetWorld.seats.find((s) => s.kind === 'step');
  assert.ok(stepSeat, 'expected D3 step seat spots');
  const stepNearX = stepSeat.x + -Math.sin(stepSeat.facingYaw) * 0.7;
  const stepNearZ = stepSeat.z + -Math.cos(stepSeat.facingYaw) * 0.7;
  controller.teleport(stepNearX, Math.max(0.08, stepSeat.seatY - 0.35), stepNearZ);
  controller.update(0.02);

  assert.equal(controller.pressSit(), true);
  controller.update(0.02);
  const satStep = controller.getState();
  assert.equal(satStep.isSitting, true);
  assert.equal(satStep.animState, 'sit_step');

  assert.equal(controller.pressSit(), true);
  controller.update(0.02);
  assert.equal(controller.getState().isSitting, false);
  controller.dispose();
});

test('D-cluster buildings have unobstructed straight corridors, cut-out stairwell floor holes, and enclosed stairwell walls with open doorway', () => {
  const [ox, oy] = mapData.origin;

  // 1. All stair-tower buildings (D3, D5, D9) open stairwell shafts through Floors 2..5 slabs
  //    (D5 uses 1 inner hole for NW + an L-notched open SE corner for D5 NE -> D7!)
  for (const bName of ['D3', 'D5', 'D9']) {
    const holedSlabs = buildingsLayer.navData.walkablePolys.filter(
      (p) => p.buildingName === bName && p.floorNum >= 2 && p.holes && p.holes.length > 0,
    );
    assert.ok(holedSlabs.length >= 4, `expected cut-out stairwell holes on Floors 2..5 of ${bName}, got ${holedSlabs.length}`);
    assert.equal(holedSlabs[0].holes!.length, bName === 'D5' ? 1 : 2, `expected stairwell cutouts on ${bName}`);
  }

  // Verify D5 central North protruding porch steps exist in navData
  const d5FrontRamp = buildingsLayer.navData.stairRamps.find((r) => r.label?.includes('D5'));
  assert.ok(d5FrontRamp, 'expected D5 central protruding porch step ramp in navData');

  // 2. Straight unobstructed D3 Floor 2 North corridor directly behind the NE stairwell (map X=408..426, Y=581.7)
  const { controller } = makeController();
  const floor2Y = 0.34 + 3.6 + 0.16;
  const corrZ = -(581.7 - oy);
  const startX = 408.0 - ox;
  const yawEast = -Math.PI / 2; // forward = (-sin(-PI/2), -cos(-PI/2)) = (+1, 0) East
  controller.teleport(startX, floor2Y, corrZ, yawEast);
  controller.setCameraAngles(yawEast, 0.24);
  controller.setMoveInput(1, 0, true); // sprint East past NE stairwell (X=412..426)

  let hitWallOnCorridor = false;
  for (let i = 0; i < 140; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall') hitWallOnCorridor = true;
  }
  const eastEnd = controller.getState();
  assert.equal(hitWallOnCorridor, false, 'D3 North corridor behind NE stairwell must be completely unobstructed');
  assert.ok(eastEnd.x > 425.0 - ox, `expected player to walk past NE stairwell to X>425, got mapX=${eastEnd.x + ox}`);

  // 3. Enclosed D3 NE stairwell (X in [415.50, 426.10]): open West balcony X in [412.35, 417.85]
  //    lets player walk straight North from corridor to the North red railing (Y=588.35).
  controller.teleport(416.2 - ox, floor2Y, corrZ, 0); // yaw=0 faces North (-Z)
  controller.setCameraAngles(0, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 90; i++) controller.update(0.02);
  const insideTower = controller.getState();
  const mapYReached = oy - insideTower.z;
  // Must have entered past corridor line (Y > 583.5) AND been stopped by North railing (Y < 588.45)
  assert.ok(mapYReached > 583.5, `expected player to enter stairwell balcony area, mapY=${mapYReached}`);
  assert.ok(mapYReached < 588.45, `expected outer North railing to stop player, mapY=${mapYReached}`);

  // Verify West entry/exit mouth of D3 NE stairwell (X=418.07) is wide open (3-wall stairwell, no West wall):
  // walking East from the open cyan balcony (X=415.0, Y=585.6) enters straight onto the stairwell landing (mapX > 418.1).
  controller.teleport(415.0 - ox, floor2Y, -(585.6 - oy), -Math.PI / 2); // face East (+X)
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const enteredEastMapX = controller.getState().x + ox;
  assert.ok(enteredEastMapX > 418.1, `expected open West stairwell mouth at X=415.50, got mapX=${enteredEastMapX}`);

  // On Floor 5, the unguarded right-hand (South) drop-off where no further upper stairs exist must have a transverse red railing,
  // and the extended North red balcony railing must guard X=416.8 along the shortened North wall.
  const floor5Y = 0.34 + 4 * 3.6 + 0.16;
  controller.teleport(416.8 - ox, floor5Y, -(584.2 - oy), -Math.PI / 2); // face East (+X) toward ascending-side drop-off
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const floor5StoppedMapX = controller.getState().x + ox;
  assert.ok(floor5StoppedMapX < 418.2, `expected Floor 5 transverse stairwell railing to stop player, mapX=${floor5StoppedMapX}`);

  controller.teleport(416.8 - ox, floor5Y, -(585.6 - oy), 0); // face North (-Z) toward extended balcony railing at X=416.8
  controller.setCameraAngles(0, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const floor5NorthMapY = oy - controller.getState().z;
  assert.ok(floor5NorthMapY < 588.45, `expected extended North red railing at X=416.8, mapY=${floor5NorthMapY}`);

  // Verify cyan balcony (X=414.5) is open from corridor to North red railing (Y=588.35)
  controller.teleport(414.5 - ox, floor2Y, corrZ, 0);
  controller.setCameraAngles(0, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 90; i++) controller.update(0.02);
  const cyanReached = oy - controller.getState().z;
  assert.ok(cyanReached > 586.5 && cyanReached < 588.4, `expected open cyan balcony up to North railing, mapY=${cyanReached}`);

  // Verify Image 2 short East-end railing at X=428.95 blocks walking off East end on Floor 2
  controller.teleport(427.6 - ox, floor2Y, -(581.6 - oy), -Math.PI / 2); // face East (+X)
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 60; i++) controller.update(0.02);
  const eastRailX = controller.getState().x + ox;
  assert.ok(eastRailX < 428.95, `expected short East-end red railing to block Floor 2 drop-off, mapX=${eastRailX}`);

  // Verify D3 NW corridor West-end railing at X=354.95 blocks walking off West end on Floor 2
  controller.teleport(356.8 - ox, floor2Y, -(581.8 - oy), Math.PI / 2); // face West (-X)
  controller.setCameraAngles(Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 60; i++) controller.update(0.02);
  const westRailX = controller.getState().x + ox;
  assert.ok(westRailX > 354.95, `expected D3 NW West-face red railing to block Floor 2 drop-off, mapX=${westRailX}`);

  // Verify mirror D3 NW 3-wall stairwell: open East mouth lets player walk West from East balcony (X=365.5, Y=585.6) into landing (mapX < 363.5),
  // and on Floor 5 the transverse railing stops walking West into the North ascending-side drop-off (mapX > 362.5).
  controller.teleport(365.5 - ox, floor2Y, -(585.6 - oy), Math.PI / 2); // face West (-X)
  controller.setCameraAngles(Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const d3NwEnteredMapX = controller.getState().x + ox;
  assert.ok(d3NwEnteredMapX < 363.5, `expected open D3 NW East stairwell mouth, got mapX=${d3NwEnteredMapX}`);

  controller.teleport(364.2 - ox, floor5Y, -(587.0 - oy), Math.PI / 2); // face West (-X) on Floor 5 toward unified right-hand (North) ascending drop-off
  controller.setCameraAngles(Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const d3NwFloor5StoppedMapX = controller.getState().x + ox;
  assert.ok(d3NwFloor5StoppedMapX > 362.5, `expected D3 NW Floor 5 transverse railing to stop player, got mapX=${d3NwFloor5StoppedMapX}`);

  // Verify D5 NW 3-wall stairwell open East mouth (Y=539.75) lets player walk West onto landing (mapX < 363.0).
  controller.teleport(365.2 - ox, floor2Y, -(539.75 - oy), Math.PI / 2);
  controller.setCameraAngles(Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const d5NwEnteredMapX = controller.getState().x + ox;
  assert.ok(d5NwEnteredMapX < 363.0, `expected open D5 NW East stairwell mouth, got mapX=${d5NwEnteredMapX}`);

  // Verify D3-5 <-> D5 junction is unobstructed (D5 North railing stopped at X=413.42), walking straight South enters D5 N-S NE stairwell landing,
  // and widened D3-5 West corridor reaches X > 416.3 before meeting the compact WC block wall at X=417.0.
  controller.teleport(415.6 - ox, floor2Y, -(541.0 - oy), Math.PI); // face South (+Z) down D3-5 corridor
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 140; i++) controller.update(0.02);
  const d5NeEnteredMapY = oy - controller.getState().z;
  assert.ok(d5NeEnteredMapY < 534.0, `expected unobstructed D3-5 -> D5 NE stairwell entry, got mapY=${d5NeEnteredMapY}`);

  controller.teleport(415.0 - ox, floor5Y, -(533.2 - oy), Math.PI); // Floor 5 right-hand ascending lane guard
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 60; i++) controller.update(0.02);
  const d5NeFloor5StoppedY = oy - controller.getState().z;
  assert.ok(d5NeFloor5StoppedY > 531.3, `expected D5 NE Floor 5 transverse railing to stop player, got mapY=${d5NeFloor5StoppedY}`);

  controller.teleport(416.5 - ox, floor2Y, -(537.5 - oy), -Math.PI / 2); // face East (+X) toward WC wall at X=419.3
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const wcWallMapX = controller.getState().x + ox;
  assert.ok(wcWallMapX > 418.4 && wcWallMapX < 419.35, `expected widened D3-5 corridor up to WC wall at X=419.3, got mapX=${wcWallMapX}`);

  // 4. Walking from ground into elevated D3 podium away from steps is blocked cleanly (no clipping inside slab!)
  const outsideX = 403.0 - ox; // east of D3 front steps, where podium is sheer 1.19m high
  const outsideZ = -(584.2 - oy);
  controller.teleport(outsideX, 0.08, outsideZ, Math.PI); // yaw=PI faces South (+Z) into D3 podium
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, false);
  let bumpedPodium = false;
  for (let i = 0; i < 45; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall') bumpedPodium = true;
  }
  const stoppedPodium = controller.getState();
  const stoppedMapY = oy - stoppedPodium.z;
  assert.ok(stoppedMapY >= 582.7, `player must NOT clip into sheer 1.19m D3 podium, got mapY=${stoppedMapY}`);
  assert.equal(bumpedPodium, true, 'expected bump_wall when walking into sheer raised podium');

  // 5. D3 Floor 1 connector corridor (X=414.8) walks seamlessly South onto D3-5 North landing & down into D3-5 Floor 1,
  //    and East-side Floor-1 room blocks walking straight through toward TĐN fence
  const connX = 414.8 - ox;
  const connStartZ = -(581.5 - oy);
  const floor1Y = 0.34 + 0.85;
  controller.teleport(connX, floor1Y, connStartZ, Math.PI); // walk South (+Z) from D3 North corridor into D3-5
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, true);
  for (let i = 0; i < 200; i++) controller.update(0.02);
  const inD35 = controller.getState();
  const inD35MapY = oy - inD35.z;
  assert.ok(inD35MapY < 562.0, `expected player to walk seamlessly from D3 into D3-5 Floor 1, got mapY=${inD35MapY}`);

  // Try walking East (+X) into D3-5 South-East Floor-1 enclosed room at map Y=544 (z ≈ -51.5)
  const hallX = 416.0 - ox;
  const hallZ = -(544.0 - oy);
  controller.teleport(hallX, 0.42, hallZ, -Math.PI / 2); // face East (+X)
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 120; i++) controller.update(0.02);
  const stoppedRoom = controller.getState();
  const stoppedRoomMapX = stoppedRoom.x + ox;
  assert.ok(
    stoppedRoomMapX < 421.8,
    `expected D3-5 East Floor-1 room wall to block player from walking through to TĐN, got mapX=${stoppedRoomMapX}`,
  );
  controller.dispose();
});

test('C7 allows walking down the hollow basement ramp into underground parking B1 and detects both West courtyards', () => {
  const c7Ramp = buildingsLayer.navData.stairRamps.find((r) => r.buildingName === 'C7' && r.floorNum === -1);
  assert.ok(c7Ramp, 'expected C7 basement ramp in real map.json navData');

  const courtyardRamps = buildingsLayer.navData.stairRamps.filter(
    (r) => r.buildingName === 'C7' && r.label === 'Sân trong C7',
  );
  assert.equal(courtyardRamps.length, 2, 'expected both recessed West courtyards on real C7 in map.json');

  const { controller } = makeController();
  // Start just South of the C7 ramp entrance facing North (yaw = 0 -> -Z)
  controller.teleport(c7Ramp.cx, 0.08, c7Ramp.cz + c7Ramp.halfL + 0.8, 0);
  controller.setCameraAngles(0, 0.2);
  controller.setMoveInput(1, 0, true); // sprint North down the ramp into basement chamber

  let minY = Infinity;
  let reachedBasement = false;
  let sawBasementHud = false;
  for (let i = 0; i < 140; i++) {
    controller.update(0.02);
    const st = controller.getState();
    if (st.y < minY) minY = st.y;
    if (st.floorNum === -1 && st.y < -2.7) {
      reachedBasement = true;
      if (controller.getHudState().floorLabel.includes('Hầm B1')) {
        sawBasementHud = true;
      }
    }
  }
  assert.ok(minY < -2.8, `expected player to descend ramp below -2.8m, got minY=${minY}`);
  assert.equal(reachedBasement, true, 'expected player to reach C7 underground chamber (floorNum = -1)');
  assert.equal(sawBasementHud, true, 'expected Street Mode HUD to label underground C7 basement B1');

  // Walk back South (+Z, yaw = PI) up the ramp to ground level
  controller.setCameraAngles(Math.PI, 0.2);
  controller.setMoveInput(1, 0, true);
  for (let i = 0; i < 160; i++) {
    controller.update(0.02);
  }
  const exited = controller.getState();
  assert.ok(exited.y >= 0.05, `expected player to walk back up C7 ramp to ground level, got y=${exited.y}`);

  // Verify scene ground/land cutout triangulation with real map.json land polygons
  const cutouts = buildingsLayer.navData.basementCutouts;
  assert.equal(cutouts.length, 1, 'expected 1 C7 basement cutout in real map.json');
  const [ox, oy] = mapData.origin;
  const ptInRing = (px: number, pz: number, ring: [number, number][]) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i];
      const [xj, zj] = ring[j];
      if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi) inside = !inside;
    }
    return inside;
  };
  let punchedLandCount = 0;
  for (const f of mapData.land ?? []) {
    const outer = f.polygons?.[0];
    if (!outer || outer.length < 3) continue;
    const outerWorld: [number, number][] = outer.map(([x, y]) => [x - ox, -(y - oy)]);
    const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x - ox, y - oy)));
    for (const c of cutouts) {
      if (c.every(([cx, cz]) => ptInRing(cx, cz, outerWorld))) {
        shape.holes.push(new THREE.Path(c.map(([wx, wz]) => new THREE.Vector2(wx, -wz))));
        punchedLandCount++;
      }
    }
    const g = new THREE.ShapeGeometry(shape);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)));
    }
    g.dispose();
  }
  assert.ok(punchedLandCount >= 1, 'expected C7 basement cutout to punch real map.json land polygon');

  controller.dispose();
});

test('D3 has open West N-S through-corridor, unified right-hand stairs on all HUST stairwells, and Floor 1 left-side under-stair canteen', () => {
  const [ox, oy] = mapData.origin;

  // 1. Verify ALL 6 HUST stairwells (D3 x2, D5 x2, D9 x2) ascend strictly on the RIGHT-HAND side
  //    AND share uniform x1.5 lane width (halfW >= 1.25m -> laneDepth ~2.35m, spread < 0.05m)
  const stairRamps = buildingsLayer.navData.stairRamps;
  let checkedStairwells = 0;
  const f1HalfWidths: number[] = [];
  for (let i = 0; i < stairRamps.length - 1; i++) {
    const low = stairRamps[i];
    if (!low.label?.startsWith('Cầu thang ') || low.floorNum !== 1) continue;
    const up = stairRamps[i + 1];
    assert.equal(up.floorNum, 2);
    const rightOffset = (low.cx - up.cx) * -low.fz + (low.cz - up.cz) * low.fx;
    assert.ok(
      rightOffset > 0.3,
      `expected ${low.label} lower flight to ascend on RIGHT-hand side, got rightOffset=${rightOffset}`,
    );
    if (low.label !== 'Cầu thang D7 SW') {
      f1HalfWidths.push(low.halfW);
    }
    checkedStairwells++;
  }
  assert.equal(checkedStairwells, 7, 'expected 7 HUST switchback stairwells (D3 x2, D5 x2, D9 x2, D7 SW x1)');
  const minStairHalfW = Math.min(...f1HalfWidths);
  const maxStairHalfW = Math.max(...f1HalfWidths);
  assert.ok(
    minStairHalfW >= 1.25 && maxStairHalfW - minStairHalfW < 0.05,
    `expected uniform x1.5 stairwells (halfW >= 1.25, spread < 0.05), got [${minStairHalfW}, ${maxStairHalfW}]`,
  );

  const { controller } = makeController();

  // 2. D3 West N-S through-corridor Floor 1: walk straight South from X=366.3, Y=586.5 out to South courtyard (mapY < 565.0)
  const floor1Y = 0.34 + 0.85;
  controller.teleport(366.3 - ox, floor1Y, -(586.5 - oy), Math.PI); // face South (+Z)
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, true);
  let hitThroughWall = false;
  for (let i = 0; i < 200; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall') hitThroughWall = true;
  }
  const f1Out = controller.getState();
  const f1OutMapY = oy - f1Out.z;
  assert.equal(hitThroughWall, false, 'D3 Floor 1 West through-corridor must be unobstructed');
  assert.ok(f1OutMapY < 565.0, `expected player to exit South through D3 West corridor onto courtyard, got mapY=${f1OutMapY}`);

  // 3. D3 West N-S through-corridor Floor 2: walk straight South from X=366.3, Y=586.5 up to South red railing
  const floor2Y = 0.34 + 3.6 + 0.16;
  controller.teleport(366.3 - ox, floor2Y, -(586.5 - oy), Math.PI);
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, true);
  for (let i = 0; i < 200; i++) controller.update(0.02);
  const f2SouthMapY = oy - controller.getState().z;
  assert.ok(
    f2SouthMapY < 568.5 && f2SouthMapY > 566.8,
    `expected D3 Floor 2 West through-corridor to reach South red railing, got mapY=${f2SouthMapY}`,
  );

  // 4. D3 NW Floor 1: right-hand (North, Y=587.0) lane ascends to mid-landing (y ~ 2.645), then South+East return reaches Floor 2 (y ~ 4.10);
  //    meanwhile left-hand (South, Y=584.2) under-stair canteen blocks clipping under the upper flight
  controller.teleport(364.2 - ox, floor1Y, -(587.0 - oy), Math.PI / 2); // face West (-X)
  controller.setCameraAngles(Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 160; i++) controller.update(0.02);
  const midLanding = controller.getState();
  assert.ok(midLanding.y > 2.5, `expected D3 NW right-hand lane to climb to mid-landing (~2.645m), got y=${midLanding.y}`);

  // Turn South onto upper return lane, then walk East (-PI/2) up to Floor 2
  controller.setCameraAngles(Math.PI, 0.24);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  for (let i = 0; i < 160; i++) controller.update(0.02);
  const climbedFloor2 = controller.getState();
  assert.ok(climbedFloor2.y > 3.9, `expected switchback upper return to reach Floor 2 (~4.10m), got y=${climbedFloor2.y}`);

  controller.teleport(364.2 - ox, floor1Y, -(584.2 - oy), Math.PI / 2); // face West (-X) into open empty canteen alcove
  controller.setCameraAngles(Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 80; i++) controller.update(0.02);
  const stoppedCanteenX = controller.getState().x + ox;
  assert.ok(
    stoppedCanteenX > 361.0 && stoppedCanteenX < 362.5,
    `expected Floor 1 open empty canteen alcove to allow entry while stopping clipping under upper flight, got mapX=${stoppedCanteenX}`,
  );

  // 5. D3 South rear West-corridor East return railing (X=368.75, Y in [567.15, 568.95]) blocks walking East off Floor 2 slab
  controller.teleport(366.8 - ox, floor2Y, -(568.0 - oy), -Math.PI / 2); // face East (+X)
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const stoppedEastReturnX = controller.getState().x + ox;
  assert.ok(
    stoppedEastReturnX < 368.75,
    `expected D3 South rear East return red railing at X=368.75 to stop player, got mapX=${stoppedEastReturnX}`,
  );

  // 6. C-cluster buildings near C1 (C3, C4, C4b, C5, C10, C10b + 4 spine connectors) have D3/D5-style walkable floors & railings
  for (const cName of ['C3', 'C4', 'C4b', 'C5', 'C10', 'C10b']) {
    const hasFloor2 = buildingsLayer.navData.walkablePolys.some(
      (p) => p.buildingName === cName && p.floorNum === 2,
    );
    assert.equal(hasFloor2, true, `expected D3/D5-style walkable Floor 2 corridor on ${cName}`);
  }
  const hasSpineConnectorRailing = buildingsLayer.navData.wallSegments.some((seg) => {
    if (seg.kind !== 'railing') return false;
    const mx = (seg.x1 + seg.x2) * 0.5 + ox;
    const my = oy - (seg.z1 + seg.z2) * 0.5;
    return mx >= 251 && mx <= 266 && my >= 664 && my <= 816;
  });
  assert.equal(hasSpineConnectorRailing, true, 'expected crimson-red corridor railings on C1-C10 vertical spine connectors');

  controller.dispose();
});

test('Compact avatar stays below Floor 1 ceiling when jumping, Ctrl sprints faster, and staircase camera pitch responds cleanly', () => {
  const [ox, oy] = mapData.origin;
  const { camera, controller } = makeController();

  // 1. Jumping on D3 Floor 1 corridor (y=1.19m, ceiling=3.80m) stays strictly below ceiling
  const floor1Y = 0.34 + 0.85;
  controller.teleport(388.0 - ox, floor1Y, -(581.7 - oy), 0);
  controller.pressJump();
  let maxHeadY = 0;
  for (let i = 0; i < 60; i++) {
    controller.update(0.02);
    const headY = controller.getState().y + 1.52;
    if (headY > maxHeadY) maxHeadY = headY;
  }
  assert.ok(maxHeadY < 3.55, `expected jumping avatar crown to stay well below 3.80m Floor 1 ceiling, got ${maxHeadY}`);

  // 2. Hold-Shift fast sprint moves faster than standard RUN_SPEED (6.2 m/s -> >7.5 m/s) and emits running HUD + run anim
  const spawn = computeTdnLeftSpawn(mapData);
  controller.teleport(spawn.x, spawn.y, spawn.z, Math.PI / 2);
  controller.setCameraAngles(Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false, true);
  for (let i = 0; i < 30; i++) controller.update(0.02); // 0.6s
  const sprinted = controller.getState();
  const distMoved = Math.hypot(sprinted.x - spawn.x, sprinted.z - spawn.z);
  assert.ok(distMoved > 4.6, `expected Shift fast sprint (~8.6 m/s) to move > 4.6m in 0.6s, moved ${distMoved}`);
  assert.equal(sprinted.animState, 'run');
  assert.equal(controller.getHudState().running, true);

  // 3. On D3 Floor 1->2 switchback stairs (~2.65m), camera stays above shoulder pivot and responds to pitch changes
  controller.setMoveInput(0, 0, false, false);
  controller.teleport(360.2 - ox, 2.65, -(587.0 - oy), Math.PI / 2);
  controller.setCameraAngles(-Math.PI / 2, 0.35, 3.0);
  for (let i = 0; i < 60; i++) controller.update(0.02);
  const stStair = controller.getState();
  const pivotY = stStair.y + 1.26;
  assert.ok(
    camera.position.y > pivotY + 0.15,
    `expected staircase camera (pitch 0.35) to sit above shoulder pivot (${pivotY}), got camY=${camera.position.y}`,
  );
  const camYMidPitch = camera.position.y;

  // Pitching higher moves camera higher; pitching lower moves camera lower
  controller.setCameraAngles(-Math.PI / 2, 0.72, 3.0);
  for (let i = 0; i < 60; i++) controller.update(0.02);
  assert.ok(
    camera.position.y > camYMidPitch + 0.3,
    `expected higher cameraPitch (0.72) to raise staircase camera above ${camYMidPitch}, got ${camera.position.y}`,
  );

  controller.setCameraAngles(-Math.PI / 2, -0.15, 3.0);
  for (let i = 0; i < 60; i++) controller.update(0.02);
  assert.ok(
    camera.position.y < camYMidPitch - 0.2,
    `expected lower cameraPitch (-0.15) to lower staircase camera below ${camYMidPitch}, got ${camera.position.y}`,
  );

  controller.dispose();
});

test('Unwanted D3-D5 block removed, D3-5 Floor 1 has 2 rooms & clear D5 steps, and D5 NE links diagonally to D7', () => {
  const [ox, oy] = mapData.origin;

  // 1. Non-existent building between D3 and D5 is completely removed from mapData
  assert.equal(
    mapData.buildings.some((b) => b.id === '2c20e477-af2f-4cb7-81df-3fedda733699-0'),
    false,
    'expected non-existent building 2c20e477-af2f-4cb7-81df-3fedda733699-0 to be removed from map.json',
  );

  const { controller } = makeController();

  // 2. D3-5 Floor 1 North-East room (D3 end, mapY=564) blocks walking East into the enclosed room
  controller.teleport(416.0 - ox, 0.42, -(564.0 - oy), -Math.PI / 2);
  controller.setCameraAngles(-Math.PI / 2, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 120; i++) controller.update(0.02);
  const stoppedNorthRoomX = controller.getState().x + ox;
  assert.ok(
    stoppedNorthRoomX < 421.8,
    `expected D3-5 Floor 1 North-East connecting room to block walking East, got mapX=${stoppedNorthRoomX}`,
  );

  // 3. Walking straight South through D3-5 Floor 1 open bay at X=415.2 (Y=558.5 -> 534.0) hits ZERO columns,
  //    climbs D3-5 South steps, and leads straight into aligned D5 NE ascending stairs!
  controller.teleport(415.2 - ox, 0.42, -(558.5 - oy), Math.PI);
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, true);
  let hitD5Col = false;
  for (let i = 0; i < 240; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall') hitD5Col = true;
  }
  const climbedD5End = controller.getState();
  assert.equal(hitD5Col, false, 'expected D3->D3-5->D5 NE sightline & D5-end steps to be free of obstructing columns');
  assert.ok(
    climbedD5End.y > 1.25 && oy - climbedD5End.z < 533.0,
    `expected player walking straight South at X=415.2 to reach & climb D5 NE stairs unobstructed, got y=${climbedD5End.y}, mapY=${oy - climbedD5End.z}`,
  );

  // 4. D5 NE wide open South mid-landing links diagonally SW via "Cầu thang chéo D5–D7" into D7 Floor 2 corridor (NO middle railing!)
  const diagRamp = buildingsLayer.navData.stairRamps.find(
    (r) => r.label === 'Cầu thang chéo D5–D7' && r.floorNum === 2,
  );
  assert.ok(diagRamp, 'expected D5->D7 diagonal stair ramp in navData');
  assert.ok(diagRamp.halfW >= 2.2, `expected widened D5->D7 diagonal stair ramp (halfW >= 2.2), got ${diagRamp.halfW}`);

  const diagYaw = Math.atan2(-diagRamp.fx, -diagRamp.fz);
  // Start on East half of D5 NE mid-landing (417.0, 524.0) to prove there is NO East parapet or inner railing blocking D5->D7!
  controller.teleport(417.0 - ox, diagRamp.yLow, -(524.0 - oy), diagYaw);
  controller.setCameraAngles(diagYaw, 0.24);
  controller.setMoveInput(1, 0, false);
  let hitParapet = false;
  for (let i = 0; i < 120; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall') hitParapet = true;
  }
  const onD7Floor2 = controller.getState();
  assert.equal(hitParapet, false, 'D5 NE wide South mid-landing to D7 must not be blocked by parapet or inner railing');
  assert.ok(onD7Floor2.y >= 4.0, `expected diagonal stair to climb onto D7 Floor 2 (y >= 4.0), got y=${onD7Floor2.y}`);
  assert.equal(onD7Floor2.floorNum, 2, `expected floorNum = 2 on D7, got ${onD7Floor2.floorNum}`);

  // Also test starting from West ascending half of D5 NE mid-landing (414.8, 524.0)
  controller.teleport(414.8 - ox, diagRamp.yLow, -(524.0 - oy), diagYaw);
  controller.setCameraAngles(diagYaw, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 105; i++) controller.update(0.02);
  assert.ok(
    controller.getState().y >= 4.0,
    `expected West half of D5 NE mid-landing to climb smoothly onto D7 Floor 2, got y=${controller.getState().y}`,
  );

  // Step NW out of the D7 NE vestibule onto D7 Floor 2 NW corridor, then walk SW down D7 corridor
  const d7StepNwYaw = Math.atan2(0.85, 0.52); // forward (-0.85, -0.52) in XZ = (-0.85, +0.52) in map XY (WNW toward corridor mouth)
  controller.setCameraAngles(d7StepNwYaw, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 110; i++) controller.update(0.02);
  const d7CorrYaw = Math.atan2(0.7645, -0.6447); // forward (-0.7645, +0.6447) in XZ = (-0.7645, -0.6447) SW along D7 in map XY
  controller.setCameraAngles(d7CorrYaw, 0.24);
  controller.setMoveInput(1, 0, true);
  for (let i = 0; i < 80; i++) controller.update(0.02);
  const d7MidX = controller.getState().x + ox;
  assert.ok(d7MidX < 397.5, `expected player to walk freely from D7 NE vestibule onto D7 NW corridor, got mapX=${d7MidX}`);

  // 5. Restored D3 NE corner pocket entrance steps ('bậc thềm góc D3') exist and climb cleanly onto D3 Floor 1
  const d3NePocketRamp = buildingsLayer.navData.stairRamps.find(
    (r) => r.label === 'bậc thềm góc D3' && r.fz > 0.5,
  );
  assert.ok(d3NePocketRamp, 'expected D3 NE corner entrance step ramp in navData');
  controller.teleport(
    d3NePocketRamp.cx,
    0.08,
    d3NePocketRamp.cz - d3NePocketRamp.halfL - 0.1,
    Math.PI, // walk South (+Z) up the corner steps onto D3 Floor 1
  );
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  const climbedD3Corner = controller.getState();
  assert.ok(
    climbedD3Corner.y > 0.95,
    `expected player to climb restored D3 NE corner steps onto Floor 1, got y=${climbedD3Corner.y}`,
  );

  // 6. D7 SW entrance ("D7" canopy) climbs to Floor 2 via switchback stairs and crosses the open D7-D9 connector pavilion onto D9 Floor 2!
  const d7EntryRamp = buildingsLayer.navData.stairRamps.find((r) => r.label === 'Bậc cửa D7');
  assert.ok(d7EntryRamp, 'expected D7 entrance canopy step ramp');
  controller.teleport(d7EntryRamp.cx, 0.08, d7EntryRamp.cz - d7EntryRamp.halfL - 0.1, Math.PI);
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, false);
  for (let i = 0; i < 65; i++) controller.update(0.02);
  assert.ok(controller.getState().y > 1.0, `expected player to climb D7 front steps onto Floor 1, got y=${controller.getState().y}`);

  // Ascend D7 SW stairwell Floor 1 -> Floor 2 and cross Floor 2 West across D7 -> D7-D9 Connector -> D9!
  const f1ToMid = buildingsLayer.navData.stairRamps.find((r) => r.label === 'Cầu thang D7 SW' && r.floorNum === 1);
  assert.ok(f1ToMid, 'expected D7 SW Floor 1 lower flight');
  controller.teleport(f1ToMid.cx, f1ToMid.yLow, f1ToMid.cz - f1ToMid.halfL + 0.25, Math.PI);
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, true);
  for (let i = 0; i < 35; i++) controller.update(0.02);
  assert.ok(controller.getState().y > 2.4, `expected player on D7 SW mid-landing, got y=${controller.getState().y}`);

  // Walk Floor 2 along D7 SW front corridor (355.5, 490.2) -> D7-D9 Connector (349.5, 483.5) -> D9 NE (345.0, 480.0)
  const f2Start = buildingsLayer.navData.walkablePolys.find((p) => p.buildingName === 'D7-D9' && p.floorNum === 2)!;
  assert.ok(f2Start, 'expected D7-D9 connector Floor 2 walkable slab');
  const walkYawSw = Math.atan2(0.75, -0.66); // forward (-0.75, +0.66) in XZ = (-0.75, -0.66) SW in map XY from D7 corridor -> Connector -> D9 NE
  controller.teleport(355.5 - ox, f2Start.surfaceY, -(490.2 - oy), walkYawSw);
  controller.setCameraAngles(walkYawSw, 0.24);
  controller.setMoveInput(1, 0, true);
  let hitSeam = false;
  let hitDiagAt = '';
  for (let i = 0; i < 110; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall' && !hitSeam) {
      hitSeam = true;
      const st = controller.getState();
      const nearWalls = buildingsLayer.navData.wallSegments
        .filter((w) => {
          if (w.yMax < st.y || w.yMin > st.y + 1.6) return false;
          const vx = w.x2 - w.x1, vz = w.z2 - w.z1;
          const l2 = vx * vx + vz * vz || 1;
          const t = Math.max(0, Math.min(1, ((st.x - w.x1) * vx + (st.z - w.z1) * vz) / l2));
          return Math.hypot(st.x - (w.x1 + t * vx), st.z - (w.z1 + t * vz)) < 1.2;
        })
        .map((w) => `[${(w.x1 + ox).toFixed(1)},${(oy - w.z1).toFixed(1)}->${(w.x2 + ox).toFixed(1)},${(oy - w.z2).toFixed(1)} k=${w.kind}]`);
      const nearCols = buildingsLayer.navData.cylinders
        .filter((c) => c.yMax >= st.y && c.yMin <= st.y + 1.6 && Math.hypot(st.x - c.x, st.z - c.z) < c.radius + 1.0)
        .map((c) => `cyl(${(c.x + ox).toFixed(1)},${(oy - c.z).toFixed(1)},r=${c.radius})`);
      hitDiagAt = `mapX=${(st.x + ox).toFixed(2)}, mapY=${(oy - st.z).toFixed(2)}, y=${st.y.toFixed(2)}, col=${[...nearWalls, ...nearCols].join('; ')}`;
    }
  }
  const onD9F2 = controller.getState();
  assert.equal(hitSeam, false, `D7 Floor 2 -> D7-D9 open connector -> D9 Floor 2 must have zero blocking wall/railing (hit at ${hitDiagAt})`);
  assert.ok(onD9F2.x + ox < 346.2, `expected player to reach D9 Floor 2 across D7-D9 connector, got mapX=${onD9F2.x + ox}`);
  assert.ok(onD9F2.y > 3.9, `expected player to stay elevated on Floor 2 across D7-D9 connector, got y=${onD9F2.y}`);

  // Also verify open Floor 1 ground pilotis underneath D7-D9 connector (N-S walk at X=349.5 from Y=490 to Y=476 without obstacle!)
  controller.teleport(349.5 - ox, 0.14, -(490.0 - oy), Math.PI);
  controller.setCameraAngles(Math.PI, 0.24);
  controller.setMoveInput(1, 0, true);
  let hitUnderBridge = false;
  for (let i = 0; i < 100; i++) {
    controller.update(0.02);
    if (controller.getState().animState === 'bump_wall') hitUnderBridge = true;
  }
  assert.equal(hitUnderBridge, false, 'ground breezeway under D7-D9 connector must stay completely open');
  assert.ok(oy - controller.getState().z < 478.0, `expected unobstructed ground walk under D7-D9 connector, got mapY=${oy - controller.getState().z}`);

  controller.dispose();
});
