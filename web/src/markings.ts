import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CrosswalkSpec, RoadArrowSpec, RoadMarkingLine, RoadMarkingsData, XY } from './types.ts';

/** Zebra crosswalk stripe proportions (meters). */
export const ZEBRA_STRIPE_WIDTH = 0.36;
export const ZEBRA_STRIPE_GAP = 0.36;
export const CROSSWALK_Y = 0.115;
export const ROAD_MARKING_YELLOW_Y = 0.112;
export const ROAD_MARKING_WHITE_Y = 0.114;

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

  const beltLen = Math.max(1.8, Math.min(2.6, (crosswalk.width || 2.4) - 0.15));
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

function pushQuad2D(
  out: number[],
  p0: XY,
  p1: XY,
  p2: XY,
  p3: XY,
  y: number,
  ox: number,
  oy: number,
) {
  const push = (pt: XY) => {
    out.push(pt[0] - ox, y, -(pt[1] - oy));
  };
  push(p0);
  push(p1);
  push(p2);
  push(p0);
  push(p2);
  push(p3);
}

function appendRibbonSegment(
  out: number[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number,
  y: number,
  ox: number,
  oy: number,
  lateralOffset = 0,
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return;
  const nx = -dy / len;
  const ny = dx / len;
  const ox0 = x0 + nx * lateralOffset;
  const oy0 = y0 + ny * lateralOffset;
  const ox1 = x1 + nx * lateralOffset;
  const oy1 = y1 + ny * lateralOffset;
  pushQuad2D(
    out,
    [ox0 - nx * halfWidth, oy0 - ny * halfWidth],
    [ox1 - nx * halfWidth, oy1 - ny * halfWidth],
    [ox1 + nx * halfWidth, oy1 + ny * halfWidth],
    [ox0 + nx * halfWidth, oy0 + ny * halfWidth],
    y,
    ox,
    oy,
  );
}

function appendDashedPolyline(
  out: number[],
  shape: XY[],
  width: number,
  dashLen: number,
  gapLen: number,
  y: number,
  ox: number,
  oy: number,
) {
  const period = dashLen + gapLen;
  const hw = width * 0.5;
  let phase = 0;
  for (let i = 0; i < shape.length - 1; i++) {
    const [x0, y0] = shape[i];
    const [x1, y1] = shape[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1e-4) continue;
    const ux = dx / segLen;
    const uy = dy / segLen;
    let cursor = 0;
    while (cursor < segLen - 1e-4) {
      const mod = phase % period;
      if (mod < dashLen) {
        const rem = Math.min(dashLen - mod, segLen - cursor);
        if (rem >= 0.25) {
          appendRibbonSegment(
            out,
            x0 + ux * cursor,
            y0 + uy * cursor,
            x0 + ux * (cursor + rem),
            y0 + uy * (cursor + rem),
            hw,
            y,
            ox,
            oy,
          );
        }
        cursor += rem;
        phase += rem;
      } else {
        const skip = Math.min(period - mod, segLen - cursor);
        cursor += skip;
        phase += skip;
      }
    }
  }
}

function appendArrow(out: number[], arrow: RoadArrowSpec, y: number, ox: number, oy: number) {
  const c = Math.cos(arrow.angle);
  const s = Math.sin(arrow.angle);
  const toWorld = (lx: number, ly: number): XY => [
    arrow.x + lx * c - ly * s,
    arrow.y + lx * s + ly * c,
  ];
  const pushTri = (a: XY, b: XY, d: XY) => {
    const pts = [a, b, d];
    for (const pt of pts) out.push(pt[0] - ox, y, -(pt[1] - oy));
  };
  const pushRect = (x0: number, x1: number, y0: number, y1: number) => {
    pushQuad2D(out, toWorld(x0, y0), toWorld(x1, y0), toWorld(x1, y1), toWorld(x0, y1), y, ox, oy);
  };

  const hasStraight =
    arrow.kind === 'straight' || arrow.kind === 'straight_left' || arrow.kind === 'straight_right';
  const hasLeft = arrow.kind === 'left' || arrow.kind === 'straight_left';
  const hasRight = arrow.kind === 'right' || arrow.kind === 'straight_right';

  // Main shaft along travel axis (+X)
  pushRect(-1.45, hasStraight ? 0.85 : 0.2, -0.11, 0.11);

  if (hasStraight) {
    pushTri(toWorld(0.75, -0.38), toWorld(1.65, 0), toWorld(0.75, 0.38));
  }
  if (hasLeft) {
    pushRect(-0.15, 0.18, 0.11, 0.62);
    pushTri(toWorld(-0.42, 0.56), toWorld(0.42, 0.56), toWorld(0.02, 1.15));
  }
  if (hasRight) {
    pushRect(-0.15, 0.18, -0.62, -0.11);
    pushTri(toWorld(-0.42, -0.56), toWorld(0.02, -1.15), toWorld(0.42, -0.56));
  }
}

function positionsToMesh(positions: number[], color: number, renderOrder: number): THREE.Mesh | null {
  if (!positions.length) return null;
  const posArr = new Float32Array(positions);
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = renderOrder;
  return mesh;
}

/**
 * Build merged static meshes for QCVN 41:2019 road markings (yellow centerlines,
 * white dashed/solid lane dividers, edge lines, stop bars, and directional arrows).
 */
export function buildRoadMarkingsMesh(
  markings: RoadMarkingsData | undefined,
  origin: XY,
): THREE.Group | null {
  if (!markings) return null;
  const lines: RoadMarkingLine[] = markings.lines ?? [];
  const arrows: RoadArrowSpec[] = markings.arrows ?? [];
  if (!lines.length && !arrows.length) return null;

  const [ox, oy] = origin;
  const yellowPos: number[] = [];
  const whitePos: number[] = [];

  for (const line of lines) {
    const pts = line.shape;
    if (!pts || pts.length < 2) continue;
    const w = line.width || 0.13;
    if (line.kind === 'yellow_solid') {
      for (let i = 0; i < pts.length - 1; i++) {
        appendRibbonSegment(yellowPos, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w * 0.5, ROAD_MARKING_YELLOW_Y, ox, oy);
      }
    } else if (line.kind === 'yellow_double') {
      const subW = Math.max(0.10, w * 0.85);
      const off = subW * 0.5 + 0.06;
      for (let i = 0; i < pts.length - 1; i++) {
        appendRibbonSegment(yellowPos, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], subW * 0.5, ROAD_MARKING_YELLOW_Y, ox, oy, -off);
        appendRibbonSegment(yellowPos, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], subW * 0.5, ROAD_MARKING_YELLOW_Y, ox, oy, off);
      }
    } else if (line.kind === 'yellow_dashed') {
      appendDashedPolyline(yellowPos, pts, w, 3.0, 3.0, ROAD_MARKING_YELLOW_Y, ox, oy);
    } else if (line.kind === 'white_dashed') {
      appendDashedPolyline(whitePos, pts, w, 2.5, 3.5, ROAD_MARKING_WHITE_Y, ox, oy);
    } else {
      // white_solid, stop_line, edge_line
      for (let i = 0; i < pts.length - 1; i++) {
        appendRibbonSegment(whitePos, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w * 0.5, ROAD_MARKING_WHITE_Y, ox, oy);
      }
    }
  }

  for (const arrow of arrows) {
    appendArrow(whitePos, arrow, ROAD_MARKING_WHITE_Y, ox, oy);
  }

  const group = new THREE.Group();
  const yellowMesh = positionsToMesh(yellowPos, 0xf4b41a, 1);
  if (yellowMesh) group.add(yellowMesh);
  const whiteMesh = positionsToMesh(whitePos, 0xf4f6f8, 1);
  if (whiteMesh) group.add(whiteMesh);
  return group.children.length ? group : null;
}
