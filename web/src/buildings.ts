import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BuildingPart, Footprint, XY } from './types.ts';

const BASE_Y = 0.34;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
UNIT_BOX.deleteAttribute('uv');

const TMP_MAT = new THREE.Matrix4();
const TMP_POS = new THREE.Vector3();
const TMP_QUAT = new THREE.Quaternion();
const TMP_SCALE = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function normalizeGeometry(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (g !== geom) geom.dispose();
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  return g;
}

function makeBox(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  tx = 1,
  tz = 0,
): THREE.BufferGeometry {
  const angle = -Math.atan2(tz, tx);
  TMP_POS.set(cx, cy, cz);
  TMP_QUAT.setFromAxisAngle(Y_AXIS, angle);
  TMP_SCALE.set(w, h, d);
  TMP_MAT.compose(TMP_POS, TMP_QUAT, TMP_SCALE);
  const geom = UNIT_BOX.clone();
  geom.applyMatrix4(TMP_MAT);
  return geom;
}

export function polygonShape(rings: XY[][], origin: XY): THREE.Shape | null {
  if (!rings.length || rings[0].length < 3) return null;
  const points = (ring: XY[]) => ring.map(([x, y]) => new THREE.Vector2(x - origin[0], y - origin[1]));
  const shape = new THREE.Shape(points(rings[0]));
  rings
    .slice(1)
    .filter((ring) => ring.length >= 3)
    .forEach((ring) => shape.holes.push(new THREE.Path(points(ring))));
  return shape;
}

function extrudeShape(shape: THREE.Shape, yBottom: number, height: number): THREE.BufferGeometry {
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, height),
    bevelEnabled: false,
    curveSegments: 1,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, yBottom, 0);
  return normalizeGeometry(geom);
}

/**
 * Returns outer ring points in 3D ground plane (wx, wz) = (x - origin[0], -(y - origin[1]))
 * oriented so that signed area > 0, where outward normal of edge P_i -> P_{i+1} is (tz, -tx).
 */
function getWorldOuterRing(rings: XY[][], origin: XY): [number, number][] {
  if (!rings.length || rings[0].length < 3) return [];
  const raw: [number, number][] = rings[0].map(([x, y]) => [x - origin[0], -(y - origin[1])]);
  while (
    raw.length > 2 &&
    Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]) < 1e-3
  ) {
    raw.pop();
  }
  const pts: [number, number][] = [];
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) >= 0.4) {
      pts.push(p);
    }
  }
  if (pts.length < 3) return [];
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    area2 += x1 * z2 - x2 * z1;
  }
  if (area2 < 0) pts.reverse();
  return pts;
}

function makeCylinder(
  cx: number,
  cy: number,
  cz: number,
  rTop: number,
  rBottom: number,
  height: number,
  radialSegments = 12,
): THREE.BufferGeometry {
  const raw = new THREE.CylinderGeometry(rTop, rBottom, height, radialSegments);
  const geom = normalizeGeometry(raw);
  geom.translate(cx, cy, cz);
  return geom;
}

const D_CLUSTER_NAMES = new Set(['D3', 'D5', 'D3-5', 'D35', 'D7', 'D9']);

interface GeometryBuckets {
  genericMass: THREE.BufferGeometry[];
  hustWhiteMass: THREE.BufferGeometry[];
  hustFloorSlice: THREE.BufferGeometry[];
  hustSubtleCap: THREE.BufferGeometry[];
  hustRedRailing: THREE.BufferGeometry[];
  hustCorridorShadow: THREE.BufferGeometry[];
  hustWindowGlass: THREE.BufferGeometry[];
  hustParkingFloor: THREE.BufferGeometry[];
  hustBikeDark: THREE.BufferGeometry[];
  hustBikeRed: THREE.BufferGeometry[];
  hustBikeLight: THREE.BufferGeometry[];
}

interface PorchAnchor {
  cx: number;
  cz: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  halfW: number;
}

function findD3NorthPorchAnchor(worldRing: [number, number][]): PorchAnchor | null {
  let minProj = Infinity;
  let maxProj = -Infinity;
  let sumZ = 0;
  let totalLen = 0;
  let sumTx = 0;
  let sumTz = 0;
  let sumNx = 0;
  let sumNz = 0;

  for (let i = 0; i < worldRing.length; i++) {
    const [x1, z1] = worldRing[i];
    const [x2, z2] = worldRing[(i + 1) % worldRing.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 12.0) continue;
    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    // North-facing facade in Three.js world coordinates has nz < -0.7
    if (nz < -0.7) {
      minProj = Math.min(minProj, x1, x2);
      maxProj = Math.max(maxProj, x1, x2);
      sumZ += (z1 + z2) * 0.5 * len;
      sumTx += tx * len;
      sumTz += tz * len;
      sumNx += nx * len;
      sumNz += nz * len;
      totalLen += len;
    }
  }
  if (totalLen < 12.0) return null;
  const tLen = Math.hypot(sumTx, sumTz) || 1;
  const nLen = Math.hypot(sumNx, sumNz) || 1;
  return {
    cx: (minProj + maxProj) * 0.5,
    cz: sumZ / totalLen,
    tx: sumTx / tLen,
    tz: sumTz / tLen,
    nx: sumNx / nLen,
    nz: sumNz / nLen,
    halfW: 4.7,
  };
}

function clipRingByX(ring: XY[], cutX: number, keepLeft: boolean): XY[] {
  const pts = ring.slice();
  while (
    pts.length > 2 &&
    Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-4
  ) {
    pts.pop();
  }
  if (pts.length < 3) return [];
  const inside = (p: XY) => (keepLeft ? p[0] <= cutX : p[0] >= cutX);
  const out: XY[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const aIn = inside(a);
    const bIn = inside(b);
    if (aIn && bIn) {
      out.push(b);
    } else if (aIn && !bIn) {
      const denom = b[0] - a[0];
      const t = Math.abs(denom) > 1e-6 ? (cutX - a[0]) / denom : 0;
      out.push([cutX, a[1] + t * (b[1] - a[1])]);
    } else if (!aIn && bIn) {
      const denom = b[0] - a[0];
      const t = Math.abs(denom) > 1e-6 ? (cutX - a[0]) / denom : 0;
      out.push([cutX, a[1] + t * (b[1] - a[1])]);
      out.push(b);
    }
  }
  return out.length >= 3 ? out : [];
}

/**
 * Adds authentic HUST D-cluster (D3, D5, D3-5, D7, D9) open-corridor facade architecture:
 * - Bright white concrete floor slab ledges, rooftop parapet, and rhythmic vertical white columns
 * - Bright light-plaster interior corridors with white-framed translucent glass classroom windows & doors
 * - Iconic HUST crimson-red horizontal metal railings (top handrail, bottom rail, mid bars & posts)
 */
function addDClusterFacadeDetails(
  worldRing: [number, number][],
  levels: number,
  totalHeight: number,
  buckets: GeometryBuckets,
  options: { skipGroundFloor?: boolean; hollowCenterX?: { cx: number; halfW: number } | null } = {},
) {
  const floors = Math.max(1, levels);
  const floorH = totalHeight / floors;
  const startFloor = options.skipGroundFloor ? 1 : 0;
  const hollowX = options.hollowCenterX ?? null;

  for (let i = 0; i < worldRing.length; i++) {
    const [x1, z1] = worldRing[i];
    const [x2, z2] = worldRing[(i + 1) % worldRing.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 6.5) continue;

    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;

    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const bayCount = Math.max(2, Math.round(len / 4.4));
    const bayLen = len / bayCount;

    // Rooftop white parapet cornice
    buckets.hustWhiteMass.push(
      makeBox(
        midX + nx * 0.14,
        BASE_Y + totalHeight + 0.24,
        midZ + nz * 0.14,
        len + 0.18,
        0.52,
        0.34,
        tx,
        tz,
      ),
    );
    buckets.hustSubtleCap.push(
      makeBox(
        midX + nx * 0.14,
        BASE_Y + totalHeight + 0.52,
        midZ + nz * 0.14,
        len + 0.24,
        0.08,
        0.38,
        tx,
        tz,
      ),
    );

    // Bottom soffit slab ledge when ground floor is hollow (D3-5)
    if (startFloor === 1) {
      buckets.hustWhiteMass.push(
        makeBox(
          midX + nx * 0.15,
          BASE_Y + floorH + 0.12,
          midZ + nz * 0.15,
          len + 0.18,
          0.36,
          0.34,
          tx,
          tz,
        ),
      );
    }

    for (let f = startFloor; f < floors; f++) {
      const floorY = BASE_Y + f * floorH;

      // 1. White concrete horizontal floor slab ledge at top of each floor
      buckets.hustWhiteMass.push(
        makeBox(
          midX + nx * 0.15,
          floorY + floorH - 0.14,
          midZ + nz * 0.15,
          len + 0.18,
          0.34,
          0.34,
          tx,
          tz,
        ),
      );

      // 2. Rhythmic vertical white structural columns framing every bay
      for (let b = 0; b <= bayCount; b++) {
        const s = b * bayLen;
        const cxCol = x1 + tx * s;
        if (f === 0 && hollowX && Math.abs(cxCol - hollowX.cx) < hollowX.halfW - 0.1) {
          continue;
        }
        const px = cxCol + nx * 0.16;
        const pz = z1 + tz * s + nz * 0.16;
        buckets.hustWhiteMass.push(
          makeBox(px, floorY + floorH * 0.5, pz, 0.36, floorH, 0.34, tx, tz),
        );
      }

      // 3. Per-bay bright interior corridor wall, white-framed translucent glass windows & red railings
      const bayInnerW = Math.max(1.2, bayLen - 0.38);
      for (let b = 0; b < bayCount; b++) {
        const sMid = (b + 0.5) * bayLen;
        const bx = x1 + tx * sMid;
        const bz = z1 + tz * sMid;

        // Skip ground-floor wall, windows & railings across D3's hollow central through-lobby (North & South!)
        if (f === 0 && hollowX && Math.abs(bx - hollowX.cx) < hollowX.halfW + 0.4) {
          continue;
        }

        // Bright off-white interior corridor backing panel (airy, never gloomy)
        buckets.hustCorridorShadow.push(
          makeBox(
            bx + nx * 0.03,
            floorY + floorH * 0.48,
            bz + nz * 0.03,
            bayInnerW + 0.04,
            floorH - 0.44,
            0.05,
            tx,
            tz,
          ),
        );

        // Bright sky-tinted translucent classroom window & door glass
        const winW = Math.max(1.2, bayInnerW - 0.32);
        const winH = 1.65;
        const winY = floorY + 1.98;
        buckets.hustWindowGlass.push(
          makeBox(bx + nx * 0.065, winY, bz + nz * 0.065, winW, winH, 0.045, tx, tz),
        );

        // Crisp white aluminum window/door outer frame (sill, lintel, transom & vertical mullions)
        buckets.hustWhiteMass.push(
          makeBox(bx + nx * 0.085, winY + winH * 0.5, bz + nz * 0.085, winW + 0.10, 0.09, 0.07, tx, tz),
          makeBox(bx + nx * 0.085, winY - winH * 0.5, bz + nz * 0.085, winW + 0.10, 0.09, 0.07, tx, tz),
          makeBox(bx + nx * 0.085, winY + 0.34, bz + nz * 0.085, winW, 0.06, 0.06, tx, tz),
        );
        for (const mFrac of [-0.5, -0.17, 0.17, 0.5]) {
          const ms = mFrac * winW;
          buckets.hustWhiteMass.push(
            makeBox(
              bx + tx * ms + nx * 0.085,
              winY,
              bz + tz * ms + nz * 0.085,
              0.075,
              winH + 0.06,
              0.07,
              tx,
              tz,
            ),
          );
        }

        const rx = bx + nx * 0.24;
        const rz = bz + nz * 0.24;

        // Bold crimson-red top handrail
        buckets.hustRedRailing.push(
          makeBox(rx, floorY + 1.08, rz, bayInnerW, 0.085, 0.085, tx, tz),
        );
        // Bottom crimson rail
        buckets.hustRedRailing.push(
          makeBox(rx, floorY + 0.20, rz, bayInnerW, 0.055, 0.06, tx, tz),
        );
        // 2 intermediate horizontal crimson bars
        for (const barY of [0.50, 0.80]) {
          buckets.hustRedRailing.push(
            makeBox(rx, floorY + barY, rz, bayInnerW, 0.036, 0.045, tx, tz),
          );
        }
        // Vertical crimson stanchion posts inside the bay
        for (const postFrac of [-0.46, 0, 0.46]) {
          const ps = postFrac * bayInnerW;
          buckets.hustRedRailing.push(
            makeBox(
              rx + tx * ps,
              floorY + 0.64,
              rz + tz * ps,
              0.045,
              0.94,
              0.055,
              tx,
              tz,
            ),
          );
        }
      }
    }
  }
}

/**
 * Helper to find the South back wall Z opposite a North porch center X on D3.
 */
function findOppositeSouthWallZ(worldRing: [number, number][], centerX: number, northZ: number): number {
  let bestZ = northZ + 14.0;
  let bestDist = Infinity;
  for (let i = 0; i < worldRing.length; i++) {
    const [x1, z1] = worldRing[i];
    const [x2, z2] = worldRing[(i + 1) % worldRing.length];
    if ((x1 <= centerX && x2 >= centerX) || (x2 <= centerX && x1 >= centerX)) {
      const denom = x2 - x1;
      const t = Math.abs(denom) > 1e-6 ? (centerX - x1) / denom : 0.5;
      const zHit = z1 + t * (z2 - z1);
      if (zHit > northZ + 4.0 && zHit - northZ < bestDist) {
        bestDist = zHit - northZ;
        bestZ = zHit;
      }
    }
  }
  return bestZ;
}

/**
 * Builds building D3 with:
 * - Floors 2–5: full D-cluster white structural grid + bright glass + crimson-red railings
 * - Ground floor: HOLLOW OPEN THROUGH-LOBBY right through the center (no rooms!) connecting
 *   North front porch directly through to the South inner courtyard
 * - North front: protruding flat white concrete porch canopy on 2 bold round white columns + 5 wide steps
 * - South rear (courtyard side): matching 5 wide protruding steps WITHOUT the overhead concrete canopy
 */
function buildD3HollowCenterBuilding(
  building: Footprint,
  shape: THREE.Shape,
  origin: XY,
  buckets: GeometryBuckets,
): THREE.BufferGeometry[] {
  const worldRing = getWorldOuterRing(building.polygons, origin);
  const height = building.height || 18;
  const levels = building.levels || Math.max(2, Math.round(height / 3.6));
  const floorH = height / levels;
  const solidBlocks: THREE.BufferGeometry[] = [];

  const anchor = worldRing.length >= 3 ? findD3NorthPorchAnchor(worldRing) : null;
  if (!anchor) {
    const blockGeom = extrudeShape(shape, BASE_Y, height);
    buckets.hustWhiteMass.push(blockGeom.clone());
    solidBlocks.push(blockGeom);
    if (worldRing.length >= 3 && levels >= 2) {
      addDClusterFacadeDetails(worldRing, levels, height, buckets);
    }
    return solidBlocks;
  }

  // 1. Upper floors (Floors 2..N) full extruded footprint
  const upperGeom = extrudeShape(shape, BASE_Y + floorH, Math.max(3.0, height - floorH));
  buckets.hustWhiteMass.push(upperGeom.clone());
  solidBlocks.push(upperGeom);

  // 2. Ground floor split into West & East solid wings leaving a 9.6m-wide HOLLOW center through-lobby!
  const halfOpen = 4.8;
  const cutMapX = anchor.cx + origin[0];
  const outerRing = building.polygons[0];
  const westRing = clipRingByX(outerRing, cutMapX - halfOpen, true);
  const eastRing = clipRingByX(outerRing, cutMapX + halfOpen, false);
  for (const wingRing of [westRing, eastRing]) {
    if (wingRing.length < 3) continue;
    const wingShape = polygonShape([wingRing], origin);
    if (!wingShape) continue;
    const wingGeom = extrudeShape(wingShape, BASE_Y, floorH);
    buckets.hustWhiteMass.push(wingGeom.clone());
    solidBlocks.push(wingGeom);
  }

  // 3. Facade white frame, bright windows & red railings (skipping ground floor at hollow center!)
  addDClusterFacadeDetails(worldRing, levels, height, buckets, {
    hollowCenterX: { cx: anchor.cx, halfW: halfOpen },
  });

  // 4. Continuous elevated hollow through-lobby deck + North canopy & steps + South steps (no canopy)
  const { cx, cz: zNorth, tx, tz, nx, nz } = anchor;
  const zSouth = findOppositeSouthWallZ(worldRing, cx, zNorth);
  const bldgDepth = Math.max(8.0, zSouth - zNorth);

  const porchW = 9.4;
  const deckH = 0.85;
  const northDeckProtrude = 4.2;
  const southDeckProtrude = 1.6;
  const totalDeckLen = northDeckProtrude + bldgDepth + southDeckProtrude;
  const deckCenterZ = zNorth - northDeckProtrude + totalDeckLen * 0.5;

  // Continuous light-terrazzo elevated floor running straight through D3 from North porch to South steps
  const deckGeom = makeBox(cx, BASE_Y + deckH * 0.5, deckCenterZ, porchW, deckH, totalDeckLen);
  buckets.hustSubtleCap.push(deckGeom.clone());
  solidBlocks.push(deckGeom);

  // Interior white columns & ceiling beams inside the hollow ground through-lobby
  const innerColH = floorH - deckH;
  const innerColY = BASE_Y + deckH + innerColH * 0.5;
  for (const zOff of [0.18, 0.5, 0.82]) {
    const colZ = zNorth + bldgDepth * zOff;
    for (const side of [-1, 1]) {
      buckets.hustWhiteMass.push(
        makeBox(cx + side * (halfOpen - 0.35), innerColY, colZ, 0.42, innerColH, 0.42),
      );
    }
    buckets.hustWhiteMass.push(
      makeBox(cx, BASE_Y + floorH - 0.22, colZ, porchW, 0.44, 0.40),
    );
  }

  // Bright glass lobby side doors on the inner West & East walls of the open through-lobby
  for (const side of [-1, 1]) {
    const wallX = cx + side * (halfOpen - 0.04);
    const midTunnelZ = zNorth + bldgDepth * 0.5;
    buckets.hustWindowGlass.push(
      makeBox(wallX, BASE_Y + deckH + 1.25, midTunnelZ, 0.08, 2.2, Math.min(7.5, bldgDepth * 0.55)),
    );
    buckets.hustWhiteMass.push(
      makeBox(wallX, BASE_Y + deckH + 2.38, midTunnelZ, 0.12, 0.10, Math.min(7.7, bldgDepth * 0.56)),
    );
  }

  // 4a. NORTH FRONT: 5 wide protruding steps + thick protruding white concrete canopy on 2 bold round columns
  const stepCount = 5;
  const stepTread = 0.36;
  const stepRise = deckH / stepCount;
  for (let s = 0; s < stepCount; s++) {
    const sh = deckH - s * stepRise;
    const dist = northDeckProtrude + (s + 0.5) * stepTread;
    buckets.hustSubtleCap.push(
      makeBox(
        cx + nx * dist,
        BASE_Y + sh * 0.5,
        zNorth + nz * dist,
        porchW + s * 0.10,
        sh,
        stepTread + 0.04,
        tx,
        tz,
      ),
    );
  }

  const canopyW = porchW + 0.6;
  const canopyD = northDeckProtrude + 0.85;
  const canopyThick = 0.64;
  const canopyY = BASE_Y + floorH + 0.24;
  const canopyGeom = makeBox(
    cx + nx * (canopyD * 0.5),
    canopyY,
    zNorth + nz * (canopyD * 0.5),
    canopyW,
    canopyThick,
    canopyD,
    tx,
    tz,
  );
  buckets.hustWhiteMass.push(canopyGeom.clone());
  solidBlocks.push(canopyGeom);

  const colH = canopyY - canopyThick * 0.5 - (BASE_Y + deckH);
  const colCenterY = BASE_Y + deckH + colH * 0.5;
  for (const side of [-1, 1]) {
    const along = side * 3.2;
    const outDist = northDeckProtrude - 0.32;
    buckets.hustWhiteMass.push(
      makeCylinder(
        cx + tx * along + nx * outDist,
        colCenterY,
        zNorth + tz * along + nz * outDist,
        0.38,
        0.43,
        colH,
        14,
      ),
    );
    // Side crimson-red porch guardrails on North protruding deck
    const sideX = cx + tx * (side * (porchW * 0.5 - 0.12)) + nx * (northDeckProtrude * 0.48);
    const sideZ = zNorth + tz * (side * (porchW * 0.5 - 0.12)) + nz * (northDeckProtrude * 0.48);
    buckets.hustRedRailing.push(
      makeBox(sideX, BASE_Y + deckH + 0.96, sideZ, 0.08, 0.08, northDeckProtrude - 0.4, tx, tz),
      makeBox(sideX, BASE_Y + deckH + 0.52, sideZ, 0.05, 0.05, northDeckProtrude - 0.4, tx, tz),
    );
  }

  // 4b. SOUTH REAR (courtyard side): matching 5 wide protruding steps WITHOUT overhead concrete canopy!
  for (let s = 0; s < stepCount; s++) {
    const sh = deckH - s * stepRise;
    const stepZ = zSouth + southDeckProtrude + (s + 0.5) * stepTread;
    buckets.hustSubtleCap.push(
      makeBox(cx, BASE_Y + sh * 0.5, stepZ, porchW + s * 0.10, sh, stepTread + 0.04),
    );
  }
  for (const side of [-1, 1]) {
    const railX = cx + side * (porchW * 0.5 - 0.12);
    const railZ = zSouth + southDeckProtrude * 0.5;
    buckets.hustRedRailing.push(
      makeBox(railX, BASE_Y + deckH + 0.96, railZ, 0.08, 0.08, southDeckProtrude - 0.2),
      makeBox(railX, BASE_Y + deckH + 0.52, railZ, 0.05, 0.05, southDeckProtrude - 0.2),
    );
  }

  return solidBlocks;
}

/**
 * Builds building D3-5 with a genuine HOLLOW open-air ground floor (tầng 1 rỗng) used for
 * covered motorbike parking, with OPEN STEPPED STAIRCASES at BOTH North (to D3) and South (to D5)
 * ends instead of closed solid walls (matching real HUST photo).
 */
function buildD35HollowGroundBuilding(
  building: Footprint,
  shape: THREE.Shape,
  origin: XY,
  buckets: GeometryBuckets,
): THREE.BufferGeometry[] {
  const worldRing = getWorldOuterRing(building.polygons, origin);
  const height = building.height || 18;
  const levels = building.levels || Math.max(2, Math.round(height / 3.6));
  const floorH = height / levels;
  const solidBlocks: THREE.BufferGeometry[] = [];

  // 1. Upper floors (Floors 2..N) extruded cleanly above the open ground-floor pilotis
  const upperGeom = extrudeShape(shape, BASE_Y + floorH, Math.max(3.0, height - floorH));
  buckets.hustWhiteMass.push(upperGeom.clone());
  solidBlocks.push(upperGeom);

  if (worldRing.length < 3) return solidBlocks;

  // Full D-cluster white frame + bright glass + crimson-red railings on Floors 2..N
  addDClusterFacadeDetails(worldRing, levels, height, buckets, { skipGroundFloor: true });

  // Compute world bounds (in Three.js: minZ = North/D3 side, maxZ = South/D5 side)
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const [wx, wz] of worldRing) {
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const cx = (minX + maxX) * 0.5;
  const czMid = (minZ + maxZ) * 0.5;

  // 2. Full-length open columned ground floor + OPEN STEPPED STAIRCASES at both North (D3) & South (D5) ends!
  const landingD = Math.min(3.4, spanZ * 0.11);
  const landingH = 0.85;
  const stepCount = 5;
  const stepTread = 0.36;
  const stepRise = landingH / stepCount;
  const stairW = Math.max(4.0, spanX * 0.58);
  const stairTotalD = landingD + stepCount * stepTread;

  // Warm cream-terracotta tiled parking floor slab across the entire hollow ground floor
  buckets.hustParkingFloor.push(
    makeBox(cx, BASE_Y + 0.04, czMid, spanX - 0.4, 0.08, spanZ - 0.6),
  );

  // North staircase (leading up to D3's elevated 1st floor) & South staircase (leading up to D5's elevated 1st floor)
  for (const endDir of [-1, 1] as const) {
    // endDir = -1 -> North end (minZ, steps descend toward +Z); endDir = +1 -> South end (maxZ, steps descend toward -Z)
    const endZ = endDir === -1 ? minZ + 0.2 : maxZ - 0.2;
    const inward = -endDir; // +1 from North, -1 from South
    const landingCenterZ = endZ + inward * (landingD * 0.5);
    // Shift slightly west on the tapered South end so it sits squarely inside D3-5's South footprint
    const stairCx = endDir === 1 ? minX + spanX * 0.38 : cx;
    const curStairW = endDir === 1 ? Math.min(stairW, spanX * 0.52) : stairW;

    // Elevated bright terrazzo landing connecting straight into D3 / D5 hallway
    buckets.hustSubtleCap.push(
      makeBox(stairCx, BASE_Y + landingH * 0.5, landingCenterZ, curStairW, landingH, landingD),
    );
    // 5 wide steps descending smoothly from the landing down to the parking floor
    for (let s = 0; s < stepCount; s++) {
      const sh = landingH - s * stepRise;
      const sz = endZ + inward * (landingD + (s + 0.5) * stepTread);
      buckets.hustSubtleCap.push(
        makeBox(stairCx, BASE_Y + sh * 0.5, sz, curStairW, sh, stepTread + 0.04),
      );
    }
    // Side crimson-red handrails + slim white flank columns framing the open staircase passage
    for (const side of [-1, 1]) {
      const rx = stairCx + side * (curStairW * 0.5 + 0.06);
      const railMidZ = endZ + inward * (stairTotalD * 0.5);
      buckets.hustRedRailing.push(
        makeBox(rx, BASE_Y + landingH * 0.6 + 0.85, railMidZ, 0.07, 0.07, stairTotalD),
        makeBox(rx, BASE_Y + landingH * 0.6 + 0.45, railMidZ, 0.05, 0.05, stairTotalD),
      );
      buckets.hustWhiteMass.push(
        makeCylinder(rx + side * 0.45, BASE_Y + floorH * 0.5, endZ + inward * 1.4, 0.36, 0.38, floorH, 10),
      );
    }
  }

  // 3. Central open pilotis parking zone between North steps and South steps
  const openZ0 = minZ + stairTotalD + 0.6;
  const openZ1 = maxZ - stairTotalD - 0.6;
  const openLenZ = openZ1 - openZ0;
  if (openLenZ > 6.0 && spanX > 6.0) {
    // 3xN grid of thick round white cylindrical concrete pilotis columns + overhead white ceiling beams
    const colXs = [minX + 1.1, cx, maxX - 1.1];
    const rowCount = Math.max(3, Math.round(openLenZ / 5.4) + 1);
    const colZs: number[] = [];
    for (let r = 0; r < rowCount; r++) {
      const cz = openZ0 + 0.9 + ((openLenZ - 1.8) * r) / (rowCount - 1);
      colZs.push(cz);
      for (const colX of colXs) {
        buckets.hustWhiteMass.push(
          makeCylinder(colX, BASE_Y + floorH * 0.5, cz, 0.42, 0.44, floorH, 12),
        );
      }
      // Transverse overhead white ceiling beam spanning East-West
      buckets.hustWhiteMass.push(
        makeBox(cx, BASE_Y + floorH - 0.24, cz, spanX - 0.4, 0.48, 0.46),
      );
    }
    // Longitudinal overhead white ceiling beams running full length from North to South
    for (const colX of colXs) {
      buckets.hustWhiteMass.push(
        makeBox(colX, BASE_Y + floorH - 0.24, czMid, 0.46, 0.48, spanZ - 1.2),
      );
    }

    // Dense neat rows of parked student motorbikes inside the hollow D3-5 ground floor
    const bikeRowXs = [minX + 3.0, minX + 5.6, maxX - 5.6, maxX - 3.0];
    const bodyBuckets = [buckets.hustBikeRed, buckets.hustBikeLight, buckets.hustBikeDark];
    let bikeIdx = 0;
    for (const rx of bikeRowXs) {
      for (let bz = openZ0 + 1.1; bz <= openZ1 - 1.1; bz += 1.05) {
        if (colZs.some((cz) => Math.abs(cz - bz) < 0.72)) continue;
        const jz = (((bikeIdx * 13) % 7) - 3) * 0.025;
        const ja = (((bikeIdx * 29) % 9) - 4) * 0.04;
        const px = rx;
        const pz = bz + jz;
        const tx = Math.cos(ja);
        const tz = Math.sin(ja);
        buckets.hustBikeDark.push(makeBox(px, BASE_Y + 0.30, pz, 1.52, 0.42, 0.44, tx, tz));
        buckets.hustBikeDark.push(makeBox(px - 0.10, BASE_Y + 0.72, pz, 0.65, 0.14, 0.32, tx, tz));
        const bkt = bodyBuckets[bikeIdx % bodyBuckets.length];
        bkt.push(makeBox(px + 0.12, BASE_Y + 0.56, pz, 1.15, 0.34, 0.42, tx, tz));
        bkt.push(makeBox(px + 0.50, BASE_Y + 0.88, pz, 0.22, 0.16, 0.54, tx, tz));
        bikeIdx++;
      }
    }
  }

  return solidBlocks;
}

/**
 * Adds symbolic horizontal floor/window slice bands along the exterior walls of a polygon block.
 */
function addSymbolicFloorSlices(
  worldRing: [number, number][],
  levels: number,
  totalHeight: number,
  sliceBucket: THREE.BufferGeometry[],
  minEdgeLen = 6.5,
) {
  const floors = Math.max(1, levels);
  const floorH = totalHeight / floors;
  const bandH = Math.min(1.35, floorH * 0.38);

  for (let i = 0; i < worldRing.length; i++) {
    const [x1, z1] = worldRing[i];
    const [x2, z2] = worldRing[(i + 1) % worldRing.length];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < minEdgeLen) continue;

    const tx = dx / len;
    const tz = dz / len;
    // Outward normal in (wx, wz) when area > 0 is (tz, -tx)
    const nx = tz;
    const nz = -tx;

    const midX = (x1 + x2) * 0.5 + nx * 0.04;
    const midZ = (z1 + z2) * 0.5 + nz * 0.04;
    const bandW = Math.max(2.0, len - 1.8);

    for (let f = 0; f < floors; f++) {
      // Leave a clean ground base below the first band
      const bandCenterY = BASE_Y + (f + 0.58) * floorH;
      if (bandCenterY + bandH * 0.5 > BASE_Y + totalHeight - 0.35) continue;
      sliceBucket.push(makeBox(midX, bandCenterY, midZ, bandW, bandH, 0.08, tx, tz));
    }
  }
}

/**
 * Builds the minimalist white stepped 3D architectural model for Tạ Quang Bửu Library
 * matching the reference screenshot:
 * - Central 10-story white tower with 9 horizontal gray slice bands
 * - West & East 4-story side wings with 3 horizontal gray slice bands
 * - South entrance canopy, columns & steps
 * - Rooftop elevator box (tum mái)
 * Returns the exact solid blocks of the library for tight 3D selection & raycasting.
 */
function buildSymbolicLibrary(
  building: Footprint,
  origin: XY,
  buckets: GeometryBuckets,
): THREE.BufferGeometry[] {
  const worldRing = getWorldOuterRing(building.polygons, origin);
  if (worldRing.length < 3) return [];

  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const [wx, wz] of worldRing) {
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;

  const towerW = spanX * 0.48; // ~40m
  const towerD = spanZ * 0.9; // ~46.8m
  const towerH = building.height || 36; // 10 floors

  const wingW = (spanX - towerW) * 0.5; // ~21.6m each side
  const wingD = spanZ * 0.82; // ~42.6m
  const wingH = towerH * 0.44; // ~16m (4 floors)

  const solidBlocks: THREE.BufferGeometry[] = [];

  // 1. Central 10-story tower block
  const towerBlock = makeBox(cx, BASE_Y + towerH * 0.5, cz, towerW, towerH, towerD);
  buckets.hustWhiteMass.push(towerBlock.clone());
  solidBlocks.push(towerBlock);

  // 9 symbolic horizontal floor slices on the central tower (front & back faces)
  const towerBandW = towerW - 3.6;
  const towerFloorH = towerH / 10;
  for (let fl = 1; fl <= 9; fl++) {
    const bandY = BASE_Y + fl * towerFloorH + 0.2;
    for (const dir of [-1, 1]) {
      buckets.hustFloorSlice.push(
        makeBox(cx, bandY, cz + dir * (towerD * 0.5 + 0.04), towerBandW, 1.45, 0.08),
      );
    }
  }

  // 2. West & East 4-story wings
  for (const side of [-1, 1]) {
    const wingX = cx + side * (towerW * 0.5 + wingW * 0.5);
    const wingBlock = makeBox(wingX, BASE_Y + wingH * 0.5, cz, wingW, wingH, wingD);
    buckets.hustWhiteMass.push(wingBlock.clone());
    solidBlocks.push(wingBlock);

    // 3 horizontal floor slices on each wing (front, back, and outer side face)
    const wingFloorH = wingH / 4;
    for (let fl = 1; fl <= 3; fl++) {
      const bandY = BASE_Y + fl * wingFloorH + 0.15;
      for (const zDir of [-1, 1]) {
        buckets.hustFloorSlice.push(
          makeBox(wingX, bandY, cz + zDir * (wingD * 0.5 + 0.04), wingW - 2.2, 1.3, 0.08),
        );
      }
      buckets.hustFloorSlice.push(
        makeBox(
          wingX + side * (wingW * 0.5 + 0.04),
          bandY,
          cz,
          wingD - 3.0,
          1.3,
          0.08,
          0,
          1,
        ),
      );
    }
  }

  // 3. Rooftop elevator/skylight box (tum mái)
  const tumW = towerW * 0.4;
  const tumD = towerD * 0.38;
  const tumH = 2.8;
  const tumBlock = makeBox(cx, BASE_Y + towerH + tumH * 0.5, cz, tumW, tumH, tumD);
  buckets.hustSubtleCap.push(tumBlock.clone());
  solidBlocks.push(tumBlock);

  // 4. South entrance canopy & steps facing Đài phun nước Bách Khoa (+wz direction)
  const frontZ = cz + towerD * 0.5;
  const canopyW = towerW * 0.65;
  const canopyD = 3.8;
  const canopyY = BASE_Y + 5.8;
  const canopyBlock = makeBox(cx, canopyY, frontZ + canopyD * 0.5, canopyW, 0.55, canopyD);
  buckets.hustWhiteMass.push(canopyBlock.clone());
  solidBlocks.push(canopyBlock);

  for (const colOffset of [-0.34, -0.11, 0.11, 0.34]) {
    buckets.hustWhiteMass.push(
      makeBox(cx + canopyW * colOffset, BASE_Y + 2.9, frontZ + canopyD - 0.5, 0.7, 5.8, 0.7),
    );
  }
  buckets.hustSubtleCap.push(
    makeBox(cx, BASE_Y + 0.45, frontZ + canopyD * 0.55, canopyW + 2.4, 0.9, canopyD + 1.4),
  );

  return solidBlocks;
}

function createBuildingBadge(text: string, x: number, y: number, z: number): THREE.Sprite {
  if (typeof document === 'undefined') {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
    sprite.position.set(x, y, z);
    return sprite;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 88;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(16, 12, 352, 64, 14);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 32px "Segoe UI", sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 192, 45, 330);
  }
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
  );
  sprite.position.set(x, y, z);
  sprite.scale.set(28, 6.4, 1);
  sprite.renderOrder = 8;
  return sprite;
}

const BADGE_NAMES = new Set([
  'D3',
  'D5',
  'D3-5',
  'D7',
  'D4',
  'D6',
  'D8',
  'D9',
  'D2A',
  'D2B',
  'Thư viện Tạ Quang Bửu',
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C7',
  'C9',
  'C10',
  'Nhà B1',
  'Nhà TC',
  'Nhà thi đấu Bách Khoa',
]);

export interface BuildingsLayerResult {
  visualGroup: THREE.Group;
  badgeGroup: THREE.Group;
  pickBuilding(
    raycaster: THREE.Raycaster,
  ): { building: Footprint; index: number; point: THREE.Vector3 } | null;
  createSelectionFrame(building: Footprint): THREE.Group;
  dispose(): void;
}

export function buildBuildingsLayer(buildings: Footprint[], origin: XY): BuildingsLayerResult {
  const visualGroup = new THREE.Group();
  const badgeGroup = new THREE.Group();

  const buckets: GeometryBuckets = {
    genericMass: [],
    hustWhiteMass: [],
    hustFloorSlice: [],
    hustSubtleCap: [],
    hustRedRailing: [],
    hustCorridorShadow: [],
    hustWindowGlass: [],
    hustParkingFloor: [],
    hustBikeDark: [],
    hustBikeRed: [],
    hustBikeLight: [],
  };

  const pickingGeometries: THREE.BufferGeometry[] = [];
  const triangleCounts: { count: number; buildingIndex: number }[] = [];
  // Store exact 3D solid blocks per building so selection frame hugs the exact building mass
  const buildingBlocksMap = new Map<Footprint, THREE.BufferGeometry[]>();

  buildings.forEach((building, index) => {
    const shape = polygonShape(building.polygons, origin);
    if (!shape) return;
    const height = building.height || 9;
    const solidBlocks: THREE.BufferGeometry[] = [];
    const nameKey = (building.name || '').trim();

    if (!building.isHust) {
      const blockGeom = extrudeShape(shape, BASE_Y, height);
      buckets.genericMass.push(blockGeom.clone());
      solidBlocks.push(blockGeom);
    } else if (building.archetype === 'hust_library') {
      const libBlocks = buildSymbolicLibrary(building, origin, buckets);
      solidBlocks.push(...libBlocks);
    } else if (building.parts?.length) {
      // Multi-part HUST buildings (C7, Nhà B1, C1, KTX B7): render exact stepped part blocks + horizontal slices
      const baseH = building.archetype === 'hust_c1_admin' ? 3.6 : 3.6;
      const baseGeom = extrudeShape(shape, BASE_Y, baseH);
      buckets.hustWhiteMass.push(baseGeom.clone());
      solidBlocks.push(baseGeom);

      building.parts.forEach((part: BuildingPart) => {
        const partShape = polygonShape(part.polygons, origin);
        const partRing = getWorldOuterRing(part.polygons, origin);
        if (!partShape || partRing.length < 3) return;
        const partGeom = extrudeShape(partShape, BASE_Y, part.height);
        buckets.hustWhiteMass.push(partGeom.clone());
        solidBlocks.push(partGeom);
        if (part.levels >= 2) {
          addSymbolicFloorSlices(partRing, part.levels, part.height, buckets.hustFloorSlice, 5.5);
        }
      });
    } else if (nameKey === 'D3-5' || nameKey === 'D35') {
      // D3-5: Hollow open-air 1st-floor pilotis motorbike parking + open stepped staircases at both ends
      const d35Blocks = buildD35HollowGroundBuilding(building, shape, origin, buckets);
      solidBlocks.push(...d35Blocks);
    } else if (nameKey === 'D3') {
      // D3: Hollow center ground-floor through-lobby + North porch canopy & steps + South rear steps (no canopy)
      const d3Blocks = buildD3HollowCenterBuilding(building, shape, origin, buckets);
      solidBlocks.push(...d3Blocks);
    } else if (D_CLUSTER_NAMES.has(nameKey)) {
      // HUST D-cluster lecture halls (D5, D7, D9): bright white frame + white-framed glass + crimson-red railings
      const levels = building.levels || Math.max(1, Math.round(height / 3.6));
      const blockGeom = extrudeShape(shape, BASE_Y, height);
      buckets.hustWhiteMass.push(blockGeom.clone());
      solidBlocks.push(blockGeom);

      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length >= 3 && levels >= 2) {
        addDClusterFacadeDetails(worldRing, levels, height, buckets);
      }
    } else {
      // Other HUST buildings (D4, D6, D8, C2-C10, Dorms, etc.):
      // Clean white block + symbolic horizontal floor slices along facades
      const levels = building.levels || Math.max(1, Math.round(height / 3.6));
      const blockGeom = extrudeShape(shape, BASE_Y, height);
      buckets.hustWhiteMass.push(blockGeom.clone());
      solidBlocks.push(blockGeom);

      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length >= 3 && levels >= 2) {
        addSymbolicFloorSlices(worldRing, levels, height, buckets.hustFloorSlice, 6.0);
      }
    }

    buildingBlocksMap.set(building, solidBlocks);
    for (const blk of solidBlocks) {
      const pickClone = blk.clone();
      const triCount = pickClone.getAttribute('position').count / 3;
      pickingGeometries.push(pickClone);
      triangleCounts.push({ count: triCount, buildingIndex: index });
    }

    // Add rooftop badge for key HUST buildings
    if (building.name && BADGE_NAMES.has(building.name)) {
      const worldRing = getWorldOuterRing(building.polygons, origin);
      if (worldRing.length) {
        let cx = 0,
          cz = 0;
        for (const [wx, wz] of worldRing) {
          cx += wx;
          cz += wz;
        }
        cx /= worldRing.length;
        cz /= worldRing.length;
        badgeGroup.add(createBuildingBadge(building.name, cx, BASE_Y + height + 4.5, cz));
      }
    }
  });

  const materialConfigs: {
    key: keyof GeometryBuckets;
    params: THREE.MeshStandardMaterialParameters;
  }[] = [
    { key: 'genericMass', params: { color: 0xd8dfe6, roughness: 0.88 } },
    { key: 'hustWhiteMass', params: { color: 0xffffff, emissive: 0x161a20, roughness: 0.46, metalness: 0.02 } },
    { key: 'hustFloorSlice', params: { color: 0xcbd5e1, roughness: 0.42, metalness: 0.08 } },
    { key: 'hustSubtleCap', params: { color: 0xebeef2, emissive: 0x12151a, roughness: 0.62 } },
    { key: 'hustRedRailing', params: { color: 0xb92b2b, roughness: 0.42, metalness: 0.25 } },
    { key: 'hustCorridorShadow', params: { color: 0xe6ecf2, emissive: 0x1a2028, roughness: 0.82 } },
    {
      key: 'hustWindowGlass',
      params: {
        color: 0xdaf0fc,
        emissive: 0x3b5870,
        emissiveIntensity: 0.28,
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.68,
      },
    },
    { key: 'hustParkingFloor', params: { color: 0xe5d8bd, emissive: 0x14120e, roughness: 0.86 } },
    { key: 'hustBikeDark', params: { color: 0x1f2937, roughness: 0.85 } },
    { key: 'hustBikeRed', params: { color: 0x991b1b, roughness: 0.50, metalness: 0.20 } },
    { key: 'hustBikeLight', params: { color: 0xdbeafe, roughness: 0.48, metalness: 0.15 } },
  ];

  for (const { key, params } of materialConfigs) {
    const list = buckets[key];
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    if (merged) {
      visualGroup.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial(params)));
    }
    list.forEach((g) => g.dispose());
  }

  let pickingMesh: THREE.Mesh | null = null;
  const totalTriangles = triangleCounts.reduce((acc, item) => acc + item.count, 0);
  const faceToBuilding = new Int32Array(totalTriangles);
  let offset = 0;
  for (const item of triangleCounts) {
    faceToBuilding.fill(item.buildingIndex, offset, offset + item.count);
    offset += item.count;
  }
  if (pickingGeometries.length) {
    const mergedPick = mergeGeometries(pickingGeometries, false);
    if (mergedPick) {
      pickingMesh = new THREE.Mesh(
        mergedPick,
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      );
      pickingMesh.updateMatrixWorld(true);
    }
    pickingGeometries.forEach((g) => g.dispose());
  }

  return {
    visualGroup,
    badgeGroup,
    pickBuilding(raycaster: THREE.Raycaster) {
      if (!pickingMesh || !visualGroup.visible) return null;
      const hits: THREE.Intersection[] = [];
      pickingMesh.raycast(raycaster, hits);
      if (!hits.length) return null;
      hits.sort((a, b) => a.distance - b.distance);
      const hit = hits[0];
      const faceIdx = hit.faceIndex ?? -1;
      if (faceIdx < 0 || faceIdx >= faceToBuilding.length) return null;
      const bIndex = faceToBuilding[faceIdx];
      return { building: buildings[bIndex], index: bIndex, point: hit.point };
    },
    createSelectionFrame(building: Footprint) {
      const blocks = buildingBlocksMap.get(building);
      return createBuildingSelectionFrame(building, origin, blocks);
    },
    dispose() {
      if (pickingMesh) {
        pickingMesh.geometry.dispose();
        (pickingMesh.material as THREE.Material).dispose();
      }
      buildingBlocksMap.forEach((blocks) => blocks.forEach((b) => b.dispose()));
      buildingBlocksMap.clear();
    },
  };
}

/**
 * Wraps ONLY the exact 3D blocks of the selected building — no outer bounding box
 * and no empty air around stepped or L/U-shaped buildings.
 */
export function createBuildingSelectionFrame(
  building: Footprint,
  origin: XY,
  exactBlocks?: THREE.BufferGeometry[],
): THREE.Group {
  const group = new THREE.Group();
  let blocks = exactBlocks ? exactBlocks.map((b) => b.clone()) : [];

  if (!blocks.length) {
    const shape = polygonShape(building.polygons, origin);
    if (!shape) return group;
    blocks = [extrudeShape(shape, BASE_Y, building.height || 9)];
  }

  const shellMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x0284c7,
  });

  for (const blockGeom of blocks) {
    const edgesGeom = new THREE.EdgesGeometry(blockGeom, 24);
    group.add(new THREE.LineSegments(edgesGeom, edgeMat.clone()));
    group.add(new THREE.Mesh(blockGeom, shellMat.clone()));
  }

  shellMat.dispose();
  edgeMat.dispose();
  return group;
}
