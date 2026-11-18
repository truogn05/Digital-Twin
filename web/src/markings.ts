import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CrosswalkSpec, XY } from './types.ts';

/** QCVN 41:2019/BGTVT zebra crosswalk stripe proportions (meters). */
export const ZEBRA_STRIPE_WIDTH = 0.45;
export const ZEBRA_STRIPE_GAP = 0.45;
export const CROSSWALK_Y = 0.115;

export interface ZebraStripe {
  /** Stripe center in SUMO XY coordinates. */
  cx: number;
  cy: number;
  /** Stripe length perpendicular to crossing (parallel to roadway). */
  length: number;
  /** Stripe thickness along curb-to-curb crossing axis. */
  thickness: number;
  /** Orientation angle (radians) of the stripe's length axis in SUMO XY. */
  angle: number;
  /** Four corner vertices in SUMO XY coordinates (CCW). */
  corners: [XY, XY, XY, XY];
}

function makeStripe(
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  nx: number,
  ny: number,
  length: number,
  thickness: number,
  angle: number,
): ZebraStripe {
  const ht = thickness * 0.5;
  const hl = length * 0.5;
  const corners: [XY, XY, XY, XY] = [
    [cx - ux * ht - nx * hl, cy - uy * ht - ny * hl],
    [cx + ux * ht - nx * hl, cy + uy * ht - ny * hl],
    [cx + ux * ht + nx * hl, cy + uy * ht + ny * hl],
    [cx - ux * ht + nx * hl, cy - uy * ht + ny * hl],
  ];
  return { cx, cy, length, thickness, angle, corners };
}

/**
 * Compute oriented zebra crosswalk stripes (QCVN 41:2019/BGTVT) in SUMO XY
 * coordinates for a single crosswalk centerline specification.
 */
export function computeZebraStripes(crosswalk: CrosswalkSpec): ZebraStripe[] {
  const shape = crosswalk.shape;
  if (!shape || shape.length < 2) return [];

  const beltLen = Math.max(2.6, Math.min(3.8, (crosswalk.width || 3.5) - 0.25));
  const pitch = ZEBRA_STRIPE_WIDTH + ZEBRA_STRIPE_GAP;
  const stripes: ZebraStripe[] = [];

  for (let seg = 0; seg < shape.length - 1; seg++) {
    const [x0, y0] = shape[seg];
    const [x1, y1] = shape[seg + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.hypot(dx, dy);
    if (length < 1e-4) continue;

    const ux = dx / length;
    const uy = dy / length;
    // Perpendicular to crossing axis -> parallel to roadway travel axis.
    const nx = -uy;
    const ny = ux;
    const angle = Math.atan2(ny, nx);

    const margin = Math.min(0.35, length * 0.12);
    const usable = length - 2 * margin;

    if (usable < 0.6) {
      if (usable < 0.2) continue;
      const thickness = Math.min(ZEBRA_STRIPE_WIDTH, usable);
      const s = length * 0.5;
      stripes.push(makeStripe(x0 + ux * s, y0 + uy * s, ux, uy, nx, ny, beltLen, thickness, angle));
      continue;
    }

    const count = Math.max(1, Math.floor((usable + ZEBRA_STRIPE_GAP) / pitch));
    const occupied = count * ZEBRA_STRIPE_WIDTH + (count - 1) * ZEBRA_STRIPE_GAP;
    const firstCenter = (length - occupied) * 0.5 + ZEBRA_STRIPE_WIDTH * 0.5;

    for (let i = 0; i < count; i++) {
      const s = firstCenter + i * pitch;
      stripes.push(
        makeStripe(x0 + ux * s, y0 + uy * s, ux, uy, nx, ny, beltLen, ZEBRA_STRIPE_WIDTH, angle),
      );
    }
  }

  return stripes;
}

function buildStripesGeometry(stripes: ZebraStripe[], origin: XY): THREE.BufferGeometry {
  const vertexCount = stripes.length * 6;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const [ox, oy] = origin;

  let p = 0;
  let n = 0;
  const pushVertex = (pt: XY) => {
    positions[p++] = pt[0] - ox;
    positions[p++] = CROSSWALK_Y;
    positions[p++] = -(pt[1] - oy);
    normals[n++] = 0;
    normals[n++] = 1;
    normals[n++] = 0;
  };

  for (const stripe of stripes) {
    const [c0, c1, c2, c3] = stripe.corners;
    // Two CCW triangles facing +Y in Three.js world coordinates.
    pushVertex(c0);
    pushVertex(c1);
    pushVertex(c2);
    pushVertex(c0);
    pushVertex(c2);
    pushVertex(c3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geometry;
}

/**
 * Build a single merged static mesh containing all zebra crosswalk markings.
 * Positioned at Y = 0.115 (strictly above road Y = 0.08, strictly below sidewalk Y = 0.14).
 */
export function buildCrosswalksMesh(crosswalks: CrosswalkSpec[], origin: XY): THREE.Mesh | null {
  if (!crosswalks.length) return null;

  const geometries: THREE.BufferGeometry[] = [];
  for (const cw of crosswalks) {
    const stripes = computeZebraStripes(cw);
    if (!stripes.length) continue;
    geometries.push(buildStripesGeometry(stripes, origin));
  }
  if (!geometries.length) return null;

  const merged = mergeGeometries(geometries, false);
  for (const geometry of geometries) geometry.dispose();
  if (!merged) return null;

  const material = new THREE.MeshStandardMaterial({
    color: 0xf4f6f8,
    roughness: 0.88,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(merged, material);
  mesh.renderOrder = 1;
  return mesh;
}
