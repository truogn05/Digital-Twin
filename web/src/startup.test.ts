import assert from 'node:assert/strict';
import test from 'node:test';
import { networksMatch, Startup } from './startup.ts';
import type { Entity, State } from './types.ts';

const vehicle: Entity = { id: 'motorcycle_1', type: 'motorcycle', x: 5, y: 8, angle: 0, length: 2, width: .8, speed: 4 };
const state: State = {
  type: 'state', status: 'running', networkId: 'network-a', runId: 'run-a', simTime: .2,
  demand: { motorcycle: 1200, car: 300, pedestrian: 600 }, seed: 42, entities: [], signals: [],
  metrics: { active: { motorcycle: 0, car: 0, pedestrian: 0 }, pending: 0, insertedLast60: 0, halting: 0, meanSpeed: 0, issued: { motorcycle: 0, car: 0, pedestrian: 0 } },
};

test('start prevents duplicate commands until a new run acknowledgement', () => {
  const startup = new Startup();
  assert.equal(startup.begin('reset', 10, 'run-a'), true);
  assert.equal(startup.begin('reset', 11, 'run-a'), false);
  assert.equal(startup.observe(state), undefined);
  assert.ok(startup.pending);
  startup.observe({ ...state, runId: 'run-b' });
  assert.equal(startup.pending, null);
});

test('focus occurs once for the first real vehicle, never a person when vehicle demand is positive', () => {
  const startup = new Startup();
  startup.begin('start', 0, null);
  startup.observe(state);
  const pedestrian = { ...vehicle, id: 'person_1', type: 'pedestrian' as const };
  assert.equal(startup.observe({ ...state, entities: [pedestrian] }), undefined);
  assert.equal(startup.observe({ ...state, entities: [pedestrian, vehicle] })?.id, vehicle.id);
  assert.equal(startup.observe({ ...state, entities: [vehicle] }), undefined);
});

test('pedestrian-only demand focuses a real person; camera interaction cancels autofocus', () => {
  const startup = new Startup();
  startup.begin('start', 0, null);
  const person = { ...vehicle, type: 'pedestrian' as const };
  const pedestrianState = { ...state, demand: { motorcycle: 0, car: 0, pedestrian: 600 }, entities: [person] };
  assert.equal(startup.observe(pedestrianState)?.type, 'pedestrian');
  startup.begin('reset', 10, 'run-a');
  startup.cancelFocus();
  assert.equal(startup.observe({ ...pedestrianState, runId: 'run-b' }), undefined);
});

test('startup timeout and errors stay visible through ordinary snapshots', () => {
  const startup = new Startup();
  startup.begin('start', 100, null);
  assert.equal(startup.expire(15099), false);
  assert.equal(startup.expire(15100), true);
  assert.ok(startup.error.includes('15 giây'));
  startup.observe(state);
  assert.ok(startup.error);
  startup.begin('start', 20000, null);
  assert.equal(startup.error, '');
  startup.observe({ ...state, status: 'error', message: 'SUMO failed' });
  assert.equal(startup.error, 'SUMO failed');
  assert.equal(startup.pending, null);
});

test('map and simulation must name the same nonempty network', () => {
  assert.equal(networksMatch('network-a', 'network-a'), true);
  assert.equal(networksMatch('network-a', 'network-b'), false);
  assert.equal(networksMatch(undefined, 'network-a'), false);
  assert.equal(networksMatch('', ''), false);
});
