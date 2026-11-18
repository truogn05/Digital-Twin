import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCrosswalksMesh,
  computeZebraStripes,
  CROSSWALK_Y,
  ZEBRA_STRIPE_GAP,
  ZEBRA_STRIPE_WIDTH,
} from './markings.ts';
import type { CrosswalkSpec, XY } from './types.ts';

const approx = (actual: number, expected: number, eps = 1e-6) => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `Expected ${actual} to be within ${eps} of ${expected}`,
  );
};

test('computeZebraStripes computes QCVN stripe count, 0.9m pitch, symmetry, and curb inset margin', () => {
  // 10m crossing running West -> East across a North-South road.
  const cw: CrosswalkSpec = {
    id: 'cw-ns',
    shape: [
      [100, 200],
      [110, 200],
    ],
    width: 3.5,
  };
  const stripes = computeZebraStripes(cw);
  // L = 10, margin = 0.35, usable = 9.30, pitch = 0.90 -> floor((9.30 + 0.45) / 0.90) = 10
  assert.equal(stripes.length, 10);

  const pitch = ZEBRA_STRIPE_WIDTH + ZEBRA_STRIPE_GAP;
  for (let i = 0; i < stripes.length; i++) {
    approx(stripes[i].thickness, ZEBRA_STRIPE_WIDTH);
    approx(stripes[i].length, 3.25); // 3.5 - 0.25
    approx(stripes[i].cy, 200);
    // Stripes must run parallel to the North-South roadway (angle = +pi/2)
    approx(Math.abs(Math.sin(stripes[i].angle)), 1);
    approx(Math.abs(Math.cos(stripes[i].angle)), 0);
    if (i > 0) {
      approx(stripes[i].cx - stripes[i - 1].cx, pitch);
    }
  }

  // Symmetric inset from both curb endpoints (x = 100 and x = 110), at least 0.35m clear
  const leftEdge = stripes[0].cx - stripes[0].thickness * 0.5;
  const rightEdge = stripes[stripes.length - 1].cx + stripes[stripes.length - 1].thickness * 0.5;
  approx(leftEdge - 100, 110 - rightEdge);
  assert.ok(leftEdge - 100 >= 0.35 - 1e-9, `Expected >= 0.35m curb margin, got ${leftEdge - 100}`);

  // Verify corner span along roadway (Y) equals beltLen and across road (X) equals thickness
  const [c0, c1, c2] = stripes[0].corners;
  approx(Math.hypot(c1[0] - c0[0], c1[1] - c0[1]), ZEBRA_STRIPE_WIDTH);
  approx(Math.hypot(c2[0] - c1[0], c2[1] - c1[1]), 3.25);
});

test('computeZebraStripes clamps belt length and handles short/degenerate crossings', () => {
  const narrow: CrosswalkSpec = {
    id: 'cw-narrow',
    shape: [
      [0, 0],
      [6, 0],
    ],
    width: 2.0,
  };
  const wide: CrosswalkSpec = {
    id: 'cw-wide',
    shape: [
      [0, 0],
      [6, 0],
    ],
    width: 5.0,
  };
  approx(computeZebraStripes(narrow)[0].length, 2.6);
  approx(computeZebraStripes(wide)[0].length, 3.8);

  // Short crossing: L = 0.7 -> margin = 0.084 -> usable = 0.532 (< 0.6) -> 1 centered stripe
  const shortCw: CrosswalkSpec = {
    id: 'cw-short',
    shape: [
      [10, 20],
      [10, 20.7],
    ],
    width: 3.5,
  };
  const shortStripes = computeZebraStripes(shortCw);
  assert.equal(shortStripes.length, 1);
  approx(shortStripes[0].cx, 10);
  approx(shortStripes[0].cy, 20.35);
  assert.ok(shortStripes[0].thickness <= 0.45 + 1e-9);

  // Degenerate tiny segment -> skipped
  const tiny: CrosswalkSpec = {
    id: 'cw-tiny',
    shape: [
      [0, 0],
      [0.1, 0],
    ],
    width: 3.5,
  };
  assert.equal(computeZebraStripes(tiny).length, 0);
});

test('computeZebraStripes orients diagonal crosswalk stripes parallel to roadway', () => {
  // Crossing along (+1, +1) -> roadway perpendicular is (-1, +1)
  const cw: CrosswalkSpec = {
    id: 'cw-diag',
    shape: [
      [0, 0],
      [5, 5],
    ],
    width: 3.6,
  };
  const stripes = computeZebraStripes(cw);
  assert.ok(stripes.length >= 5);
  const crossVec = [Math.SQRT1_2, Math.SQRT1_2];
  for (const s of stripes) {
    const longAxis = [Math.cos(s.angle), Math.sin(s.angle)];
    // Dot product of stripe long axis and crossing direction must be 0
    approx(longAxis[0] * crossVec[0] + longAxis[1] * crossVec[1], 0);
  }
});

test('buildCrosswalksMesh merges all stripes into one mesh at Y = 0.115 facing +Y', () => {
  const origin: XY = [100, 200];
  assert.equal(buildCrosswalksMesh([], origin), null);

  const mesh = buildCrosswalksMesh(
    [
      {
        id: 'cw-1',
        shape: [
          [100, 200],
          [108, 200],
        ],
        width: 3.5,
      },
      {
        id: 'cw-2',
        shape: [
          [110, 205],
          [110, 211],
        ],
        width: 3.5,
      },
    ],
    origin,
  );
  assert.ok(mesh);
  assert.equal(mesh.renderOrder, 1);

  const pos = mesh.geometry.getAttribute('position');
  const norm = mesh.geometry.getAttribute('normal');
  assert.ok(pos.count > 0 && pos.count % 6 === 0);
  for (let i = 0; i < pos.count; i++) {
    approx(pos.getY(i), CROSSWALK_Y, 1e-5);
    approx(norm.getX(i), 0);
    approx(norm.getY(i), 1);
    approx(norm.getZ(i), 0);
  }

  mesh.geometry.dispose();
  (mesh.material as { dispose: () => void }).dispose();
});
