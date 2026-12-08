import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GateSpec, MapData, XY } from './types.ts';
import { polygonShape } from './buildings.ts';

type SurfaceItem = MapData['surfaces'][number];

export const SIDEWALK_BASE_Y = 0.08;
export const SIDEWALK_DEPTH = 0.30;
export const SIDEWALK_TOP_Y = SIDEWALK_BASE_Y + SIDEWALK_DEPTH; // 0.38m

export const MEDIAN_BASE_Y = 0.08;
export const MEDIAN_DEPTH = 0.24;
export const MEDIAN_TOP_Y = MEDIAN_BASE_Y + MEDIAN_DEPTH; // 0.32m (clean white curb matching HUST Đường đôi)

export const D3_PLANTER_W = 3.0;
export const D3_PLANTER_D = 2.6;
export const D3_PLANTER_CURB_H = 0.22;
export const D3_PLANTER_GRASS_H = 0.14;

/** Return true for trees standing on the raised paved plaza directly in front of Building D3. */
export function isD3FrontSidewalkTree(tx: number, ty: number): boolean {
  return tx >= 356.5 && tx <= 431.5 && ty >= 587.0 && ty <= 598.5;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
UNIT_BOX.deleteAttribute('uv');

const TMP_MAT = new THREE.Matrix4();
const TMP_POS = new THREE.Vector3();
const TMP_QUAT = new THREE.Quaternion();
const TMP_SCALE = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function makeBox(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  angleY = 0,
): THREE.BufferGeometry {
  TMP_POS.set(cx, cy, cz);
  TMP_QUAT.setFromAxisAngle(Y_AXIS, angleY);
  TMP_SCALE.set(w, h, d);
  TMP_MAT.compose(TMP_POS, TMP_QUAT, TMP_SCALE);
  const g = UNIT_BOX.clone();
  g.applyMatrix4(TMP_MAT);
  return g;
}

function makeTransformedGeom(
  template: THREE.BufferGeometry,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  angleY = 0,
): THREE.BufferGeometry {
  TMP_POS.set(cx, cy, cz);
  TMP_QUAT.setFromAxisAngle(Y_AXIS, angleY);
  TMP_SCALE.set(sx, sy, sz);
  TMP_MAT.compose(TMP_POS, TMP_QUAT, TMP_SCALE);
  const g = template.clone();
  g.applyMatrix4(TMP_MAT);
  return g;
}

function hash2(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

/**
 * Ray-casting point-in-ring test in 2D SUMO coordinates.
 */
export function pointInRing(px: number, py: number, ring: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface IndexedPolygon {
  rings: XY[][];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function indexPolygons(items: { polygons: XY[][] }[]): IndexedPolygon[] {
  const out: IndexedPolygon[] = [];
  for (const item of items) {
    const outer = item.polygons[0];
    if (!outer || outer.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of outer) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    out.push({ rings: item.polygons, minX, maxX, minY, maxY });
  }
  return out;
}

export function pointInIndexedPolygons(px: number, py: number, polys: IndexedPolygon[]): boolean {
  for (const p of polys) {
    if (px < p.minX || px > p.maxX || py < p.minY || py > p.maxY) continue;
    if (!pointInRing(px, py, p.rings[0])) continue;
    let inHole = false;
    for (let h = 1; h < p.rings.length; h++) {
      if (pointInRing(px, py, p.rings[h])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

/**
 * Create procedural Hanoi terrazzo/stone paving tile material for sidewalk tops
 * and concrete curbstone block material for vertical sidewalk curb walls.
 */
export function createSidewalkMaterials(): {
  topMat: THREE.MeshStandardMaterial;
  curbMat: THREE.MeshStandardMaterial;
} {
  if (typeof document === 'undefined') {
    return {
      topMat: new THREE.MeshStandardMaterial({ color: 0xd2d8e0, roughness: 0.90, side: THREE.DoubleSide }),
      curbMat: new THREE.MeshStandardMaterial({ color: 0x6b7582, roughness: 0.88, side: THREE.DoubleSide }),
    };
  }

  // 1. Sidewalk top paving tiles (512x512 = 2m x 2m -> 4x4 grid of 50cm x 50cm tiles)
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 512;
  tileCanvas.height = 512;
  const ctx = tileCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#bcc4ce';
    ctx.fillRect(0, 0, 512, 512);
    const cells = 4;
    const cell = 512 / cells;
    for (let gx = 0; gx < cells; gx++) {
      for (let gy = 0; gy < cells; gy++) {
        const x0 = gx * cell;
        const y0 = gy * cell;
        const jitter = Math.round((hash2(gx + 1, gy + 3) - 0.5) * 14);
        const r = Math.min(240, Math.max(195, 214 + jitter));
        const g = Math.min(242, Math.max(198, 219 + jitter));
        const b = Math.min(246, Math.max(204, 224 + jitter));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x0 + 3, y0 + 3, cell - 6, cell - 6);

        // Subtle terrazzo inner groove (cross-cut accent)
        ctx.strokeStyle = 'rgba(130, 140, 152, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x0 + 10, y0 + 10, cell - 20, cell - 20);

        // Top-left bevel highlight & bottom-right soft shadow
        ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
        ctx.fillRect(x0 + 3, y0 + 3, cell - 6, 3);
        ctx.fillRect(x0 + 3, y0 + 3, 3, cell - 6);
        ctx.fillStyle = 'rgba(80, 90, 102, 0.16)';
        ctx.fillRect(x0 + 3, y0 + cell - 6, cell - 6, 3);
      }
    }

    // Fine stone speckles for authentic terrazzo texture
    for (let i = 0; i < 650; i++) {
      const sx = hash2(i, 17) * 512;
      const sy = hash2(i, 43) * 512;
      const dark = i % 3 !== 0;
      ctx.fillStyle = dark ? 'rgba(105, 115, 126, 0.16)' : 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Crisp mortar joint lines
    ctx.strokeStyle = 'rgba(95, 106, 118, 0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= cells; i++) {
      const pos = i * cell;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(512, pos);
      ctx.stroke();
    }
  }
  const tileTex = new THREE.CanvasTexture(tileCanvas);
  tileTex.wrapS = THREE.RepeatWrapping;
  tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.repeat.set(0.5, 0.5); // ExtrudeGeometry top UVs are in meters -> 0.5 repeat = 2m patch = 50cm tiles
  tileTex.colorSpace = THREE.SRGBColorSpace;
  tileTex.anisotropy = 8;

  // 2. Vertical curbstone block texture
  const curbCanvas = document.createElement('canvas');
  curbCanvas.width = 256;
  curbCanvas.height = 128;
  const cctx = curbCanvas.getContext('2d');
  if (cctx) {
    const grad = cctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#9aa5b2');
    grad.addColorStop(0.22, '#7b8694');
    grad.addColorStop(0.85, '#687380');
    grad.addColorStop(1, '#58626e');
    cctx.fillStyle = grad;
    cctx.fillRect(0, 0, 256, 128);

    // Concrete curb block joints (every ~1m)
    cctx.fillStyle = 'rgba(42, 48, 56, 0.45)';
    cctx.fillRect(0, 0, 4, 128);
    cctx.fillRect(128, 0, 4, 128);
    cctx.fillStyle = 'rgba(235, 240, 246, 0.25)';
    cctx.fillRect(4, 0, 2, 128);
    cctx.fillRect(132, 0, 2, 128);
  }
  const curbTex = new THREE.CanvasTexture(curbCanvas);
  curbTex.wrapS = THREE.RepeatWrapping;
  curbTex.wrapT = THREE.RepeatWrapping;
  curbTex.repeat.set(0.5, 1.0);
  curbTex.colorSpace = THREE.SRGBColorSpace;

  return {
    topMat: new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: 0.90,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    curbMat: new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
  };
}

function createMedianGrassMaterial(): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return new THREE.MeshStandardMaterial({ color: 0x7cb96e, roughness: 0.94, side: THREE.DoubleSide });
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#7bb86d';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = hash2(i, 5) * 256;
      const y = hash2(i, 11) * 256;
      const r = 1.5 + hash2(i, 23) * 4.0;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(84, 146, 72, 0.26)' : 'rgba(148, 206, 124, 0.24)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.35, 0.35);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide });
}

/**
 * Find vertical slice [yMin, yMax] of a polygon exterior ring at a given X coordinate.
 */
function verticalSpanAtX(ring: XY[], x: number): [number, number] | null {
  const ys: number[] = [];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x0, y0] = ring[j];
    const [x1, y1] = ring[i];
    if ((x0 <= x && x1 > x) || (x1 <= x && x0 > x)) {
      const t = (x - x0) / (x1 - x0);
      ys.push(y0 + t * (y1 - y0));
    }
  }
  if (ys.length < 2) return null;
  ys.sort((a, b) => a - b);
  return [ys[0], ys[ys.length - 1]];
}

/**
 * Build raised 3D median islands along Đường đôi Bách khoa matching real HUST photos:
 * - Low crisp white-painted concrete curb walls + bright white perimeter curb coping
 * - Open manicured grass nose (keeping East-end signs unobstructed)
 * - Low neatly trimmed ornamental shrubs & subtle floral accents
 * - Airy well-spaced shade trees & classic twin-globe median park lamp posts
 */
export function buildRaisedMediansGroup(
  raisedMedians: { polygons: XY[][] }[] | undefined,
  origin: XY,
): THREE.Group | null {
  if (!raisedMedians?.length) return null;

  const [ox, oy] = origin;
  const group = new THREE.Group();
  const medTopMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.78, side: THREE.DoubleSide });
  const medWallMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.80, side: THREE.DoubleSide });
  const medGrassMat = createMedianGrassMaterial();

  const copingGeoms: THREE.BufferGeometry[] = [];
  const soilRingGeoms: THREE.BufferGeometry[] = [];
  const trunkGeoms: THREE.BufferGeometry[] = [];
  const crownDarkGeoms: THREE.BufferGeometry[] = [];
  const crownMidGeoms: THREE.BufferGeometry[] = [];
  const crownLightGeoms: THREE.BufferGeometry[] = [];
  const shrubDarkGeoms: THREE.BufferGeometry[] = [];
  const shrubLightGeoms: THREE.BufferGeometry[] = [];
  const flowerRedGeoms: THREE.BufferGeometry[] = [];
  const flowerGoldGeoms: THREE.BufferGeometry[] = [];
  const lampPostGeoms: THREE.BufferGeometry[] = [];
  const lampGlobeGeoms: THREE.BufferGeometry[] = [];

  const unitCylRaw = new THREE.CylinderGeometry(1, 1, 1, 10);
  const unitCyl = unitCylRaw.index ? unitCylRaw.toNonIndexed() : unitCylRaw;
  unitCyl.deleteAttribute('uv');
  const unitTrunkRaw = new THREE.CylinderGeometry(0.13, 0.21, 1, 7);
  const unitTrunk = unitTrunkRaw.index ? unitTrunkRaw.toNonIndexed() : unitTrunkRaw;
  unitTrunk.deleteAttribute('uv');
  const unitCrownRaw = new THREE.IcosahedronGeometry(1, 1);
  const unitCrown = unitCrownRaw.index ? unitCrownRaw.toNonIndexed() : unitCrownRaw;
  unitCrown.deleteAttribute('uv');
  const unitShrubRaw = new THREE.DodecahedronGeometry(1, 1);
  const unitShrub = unitShrubRaw.index ? unitShrubRaw.toNonIndexed() : unitShrubRaw;
  unitShrub.deleteAttribute('uv');

  let treeIdx = 0;
  let shrubIdx = 0;

  for (const m of raisedMedians) {
    const shape = polygonShape(m.polygons, origin);
    if (!shape) continue;

    // 1. Extruded crisp white-painted concrete island body
    const extrude = new THREE.ExtrudeGeometry(shape, { depth: MEDIAN_DEPTH, bevelEnabled: false, curveSegments: 1 });
    extrude.rotateX(-Math.PI / 2);
    extrude.translate(0, MEDIAN_BASE_Y, 0);
    group.add(new THREE.Mesh(extrude, [medTopMat, medWallMat]));

    // 2. Textured manicured grass bed
    const grass = new THREE.ShapeGeometry(shape);
    grass.rotateX(-Math.PI / 2);
    grass.translate(0, MEDIAN_TOP_Y + 0.012, 0);
    group.add(new THREE.Mesh(grass, medGrassMat));

    const outer = m.polygons[0];
    if (!outer || outer.length < 3) continue;

    // 3. Raised bright white perimeter concrete curb coping framing the grass bed
    for (let i = 0; i < outer.length; i++) {
      const p0 = outer[i];
      const p1 = outer[(i + 1) % outer.length];
      const x0 = p0[0] - ox, z0 = -(p0[1] - oy);
      const x1 = p1[0] - ox, z1 = -(p1[1] - oy);
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.22) continue;
      const angleY = -Math.atan2(dz, dx);
      copingGeoms.push(makeBox((x0 + x1) * 0.5, MEDIAN_TOP_Y + 0.028, (z0 + z1) * 0.5, len + 0.05, 0.056, 0.24, angleY));
    }

    // 4. Sample centerline along X for airy shade trees, median lamp posts & low trimmed shrubs
    let minX = Infinity, maxX = -Infinity;
    for (const [x] of outer) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    const spanX = maxX - minX;
    if (spanX < 6.0) continue;

    // Keep the East nose (~12m) clear of tall trees so the red & blue campus signs stand cleanly over lawn
    const westTreeMargin = Math.min(7.0, spanX * 0.16);
    const eastTreeMargin = Math.min(13.0, spanX * 0.24);
    const usableTreeSpan = Math.max(0, spanX - westTreeMargin - eastTreeMargin);
    const treeCount = usableTreeSpan >= 10 ? Math.max(2, Math.floor(usableTreeSpan / 18.0) + 1) : 1;
    const treeXs: number[] = [];
    for (let t = 0; t < treeCount; t++) {
      const tx = treeCount === 1
        ? minX + westTreeMargin + usableTreeSpan * 0.5
        : minX + westTreeMargin + (usableTreeSpan * t) / (treeCount - 1);
      const span = verticalSpanAtX(outer, tx);
      if (!span) continue;
      const [yMin, yMax] = span;
      const localW = yMax - yMin;
      if (localW < 2.6) continue;
      const ty = (yMin + yMax) * 0.5;
      treeXs.push(tx);

      const wx = tx - ox;
      const wz = -(ty - oy);
      const seed = hash2(treeIdx + 1, 7);
      const scale = 0.86 + seed * 0.24;
      const trunkH = 2.85 * scale;
      const crownR = 1.65 * scale;

      // Subtle soil ring around tree base
      soilRingGeoms.push(makeTransformedGeom(unitCyl, wx, MEDIAN_TOP_Y + 0.02, wz, 0.72, 0.036, 0.72));

      // Slender trunk
      trunkGeoms.push(makeTransformedGeom(unitTrunk, wx, MEDIAN_TOP_Y + trunkH * 0.5, wz, scale, trunkH, scale));

      // Airy multi-lobe leafy canopy
      const baseCrownY = MEDIAN_TOP_Y + trunkH + crownR * 0.54;
      const ang0 = seed * Math.PI * 2;
      crownMidGeoms.push(
        makeTransformedGeom(unitCrown, wx, baseCrownY + 0.16 * scale, wz, crownR * 1.04, crownR * 0.74, crownR * 1.04, ang0),
      );
      crownDarkGeoms.push(
        makeTransformedGeom(
          unitCrown,
          wx + Math.cos(ang0) * crownR * 0.45,
          baseCrownY - 0.10 * scale,
          wz + Math.sin(ang0) * crownR * 0.45,
          crownR * 0.70,
          crownR * 0.56,
          crownR * 0.70,
          ang0 + 1.1,
        ),
      );
      crownLightGeoms.push(
        makeTransformedGeom(
          unitCrown,
          wx + Math.cos(ang0 + 2.3) * crownR * 0.40,
          baseCrownY + 0.24 * scale,
          wz + Math.sin(ang0 + 2.3) * crownR * 0.40,
          crownR * 0.66,
          crownR * 0.54,
          crownR * 0.66,
          ang0 + 2.2,
        ),
      );
      treeIdx++;
    }

    // Classic HUST twin-globe park lamp posts along the median center spine (matching photo)
    const lampStart = minX + 9.0;
    const lampEnd = maxX - 8.5;
    if (lampEnd > lampStart + 4.0) {
      const lampCount = Math.max(1, Math.floor((lampEnd - lampStart) / 16.5) + 1);
      for (let li = 0; li < lampCount; li++) {
        const lx = lampCount === 1
          ? (lampStart + lampEnd) * 0.5
          : lampStart + ((lampEnd - lampStart) * li) / (lampCount - 1);
        if (treeXs.some((tx) => Math.abs(tx - lx) < 2.2)) continue;
        const span = verticalSpanAtX(outer, lx);
        if (!span) continue;
        const [yMin, yMax] = span;
        if (yMax - yMin < 2.4) continue;
        const ly = (yMin + yMax) * 0.5;
        const wx = lx - ox;
        const wz = -(ly - oy);
        const postH = 3.25;
        lampPostGeoms.push(makeTransformedGeom(unitCyl, wx, MEDIAN_TOP_Y + 0.08, wz, 0.14, 0.16, 0.14));
        lampPostGeoms.push(makeTransformedGeom(unitCyl, wx, MEDIAN_TOP_Y + postH * 0.5, wz, 0.048, postH, 0.048));
        lampPostGeoms.push(makeBox(wx, MEDIAN_TOP_Y + postH - 0.10, wz, 0.06, 0.06, 0.78, 0));
        for (const side of [-0.36, 0.36]) {
          lampGlobeGeoms.push(makeTransformedGeom(unitCrown, wx, MEDIAN_TOP_Y + postH + 0.06, wz + side, 0.16, 0.17, 0.16));
        }
      }
    }

    // Low neatly trimmed ornamental shrubs along median spine (keep first 6.5m of East nose open grass)
    const shrubStart = minX + 3.2;
    const shrubEnd = maxX - 6.8;
    if (shrubEnd > shrubStart + 2.0) {
      const shrubSteps = Math.max(2, Math.floor((shrubEnd - shrubStart) / 3.4));
      for (let s = 0; s <= shrubSteps; s++) {
        const sx = shrubStart + ((shrubEnd - shrubStart) * s) / shrubSteps;
        const nearTree = treeXs.some((tx) => Math.abs(tx - sx) < 1.35);
        if (nearTree) continue;
        const span = verticalSpanAtX(outer, sx);
        if (!span) continue;
        const [yMin, yMax] = span;
        const localW = yMax - yMin;
        if (localW < 1.8) continue;
        const sy = (yMin + yMax) * 0.5;
        const wx = sx - ox;
        const wz = -(sy - oy);

        const hSeed = hash2(shrubIdx + 3, 19);
        const rMain = 0.34 + hSeed * 0.12;
        const targetBucket = shrubIdx % 2 === 0 ? shrubDarkGeoms : shrubLightGeoms;
        targetBucket.push(
          makeTransformedGeom(unitShrub, wx, MEDIAN_TOP_Y + rMain * 0.45, wz, rMain * 1.45, rMain * 0.62, rMain * 1.25, hSeed * 6.2),
        );

        // Low flanking groundcover tufts where median is wide enough
        if (localW >= 3.8 && shrubIdx % 2 === 0) {
          const flankOff = Math.min(1.1, localW * 0.24);
          const rSide = 0.26 + (1 - hSeed) * 0.10;
          const altBucket = shrubIdx % 2 === 0 ? shrubLightGeoms : shrubDarkGeoms;
          altBucket.push(
            makeTransformedGeom(unitShrub, wx + 0.2, MEDIAN_TOP_Y + rSide * 0.44, wz - flankOff, rSide * 1.2, rSide * 0.56, rSide * 1.05, hSeed * 3.1),
          );
          altBucket.push(
            makeTransformedGeom(unitShrub, wx - 0.2, MEDIAN_TOP_Y + rSide * 0.44, wz + flankOff, rSide * 1.2, rSide * 0.56, rSide * 1.05, hSeed * 4.7),
          );
        }

        // Subtle flower accents
        if (shrubIdx % 4 === 1) {
          const flowerBucket = shrubIdx % 2 === 0 ? flowerRedGeoms : flowerGoldGeoms;
          for (let f = 0; f < 2; f++) {
            const fa = hSeed * 6.28 + f * Math.PI;
            flowerBucket.push(
              makeTransformedGeom(
                unitShrub,
                wx + Math.cos(fa) * 0.30,
                MEDIAN_TOP_Y + rMain * 0.68 + 0.04,
                wz + Math.sin(fa) * 0.26,
                0.13,
                0.11,
                0.13,
              ),
            );
          }
        }
        shrubIdx++;
      }
    }
  }

  unitCyl.dispose();
  unitTrunk.dispose();
  unitCrown.dispose();
  unitShrub.dispose();

  const buckets: { geoms: THREE.BufferGeometry[]; params: THREE.MeshStandardMaterialParameters }[] = [
    { geoms: copingGeoms, params: { color: 0xf8fafc, roughness: 0.72 } },
    { geoms: soilRingGeoms, params: { color: 0x524234, roughness: 0.96 } },
    { geoms: trunkGeoms, params: { color: 0x6f513b, roughness: 0.92 } },
    { geoms: crownDarkGeoms, params: { color: 0x437f40, roughness: 0.84 } },
    { geoms: crownMidGeoms, params: { color: 0x589b52, roughness: 0.82 } },
    { geoms: crownLightGeoms, params: { color: 0x70b262, roughness: 0.80 } },
    { geoms: shrubDarkGeoms, params: { color: 0x457c35, roughness: 0.88 } },
    { geoms: shrubLightGeoms, params: { color: 0x5f9c42, roughness: 0.86 } },
    { geoms: flowerRedGeoms, params: { color: 0xd94b64, roughness: 0.72 } },
    { geoms: flowerGoldGeoms, params: { color: 0xeab308, roughness: 0.72 } },
    { geoms: lampPostGeoms, params: { color: 0x94a3b8, roughness: 0.45, metalness: 0.42 } },
    { geoms: lampGlobeGeoms, params: { color: 0xfefce8, emissive: 0x42381c, roughness: 0.28 } },
  ];

  for (const { geoms, params } of buckets) {
    if (!geoms.length) continue;
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    if (merged) {
      group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial(params)));
    }
  }

  return group.children.length ? group : null;
}

export interface SidewalkDetailsResult {
  group: THREE.Group;
  sidewalkPolys: IndexedPolygon[];
  lampCount: number;
  treePitCount: number;
  d3PlanterCount: number;
  binCount: number;
}

/**
 * Build rich sidewalk details (all merged into compact static meshes):
 * - Stone tree-pit surrounds & soil beds around trees on sidewalks (raised green planter beds in front of D3)
 * - Sleek cantilevered street lamps spaced neatly along sidewalk curbs
 * - Civic green/slate trash bins beside selected lamp intervals
 */
export function buildSidewalkDetailsGroup(
  surfaces: SurfaceItem[],
  trees: XY[] | undefined,
  gates: GateSpec[] | undefined,
  origin: XY,
): SidewalkDetailsResult {
  const [ox, oy] = origin;
  const sidewalkSurfaces = surfaces.filter((s) => s.kind === 'sidewalk');
  const sidewalkPolys = indexPolygons(sidewalkSurfaces);

  const pitRimGeoms: THREE.BufferGeometry[] = [];
  const pitSoilGeoms: THREE.BufferGeometry[] = [];
  const d3CurbBaseGeoms: THREE.BufferGeometry[] = [];
  const d3CurbCapGeoms: THREE.BufferGeometry[] = [];
  const d3GrassGeoms: THREE.BufferGeometry[] = [];
  const d3ShrubGeoms: THREE.BufferGeometry[] = [];
  const poleGeoms: THREE.BufferGeometry[] = [];
  const lampHeadGeoms: THREE.BufferGeometry[] = [];
  const lampGlowGeoms: THREE.BufferGeometry[] = [];
  const binBodyGeoms: THREE.BufferGeometry[] = [];

  const unitPole = new THREE.CylinderGeometry(0.055, 0.085, 1, 7).toNonIndexed();
  unitPole.deleteAttribute('uv');
  const unitBase = new THREE.CylinderGeometry(0.14, 0.18, 0.42, 8).toNonIndexed();
  unitBase.deleteAttribute('uv');
  const unitShrub = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
  unitShrub.deleteAttribute('uv');

  // 1. Tree planter beds & stone tree pits for all trees standing on raised sidewalks
  let treePitCount = 0;
  let d3PlanterCount = 0;
  for (const [tx, ty] of trees ?? []) {
    if (!pointInIndexedPolygons(tx, ty, sidewalkPolys)) continue;
    const wx = tx - ox;
    const wz = -(ty - oy);
    if (isD3FrontSidewalkTree(tx, ty)) {
      // Prominent 3.0m x 2.6m raised planter bed matching D3's wide front plaza
      for (const sz of [-1.21, 1.21]) {
        d3CurbBaseGeoms.push(makeBox(wx, SIDEWALK_TOP_Y + 0.08, wz + sz, D3_PLANTER_W, 0.16, 0.18));
        d3CurbCapGeoms.push(makeBox(wx, SIDEWALK_TOP_Y + 0.19, wz + sz, D3_PLANTER_W + 0.04, 0.06, 0.22));
      }
      for (const sx of [-1.41, 1.41]) {
        d3CurbBaseGeoms.push(makeBox(wx + sx, SIDEWALK_TOP_Y + 0.08, wz, 0.18, 0.16, 2.24));
        d3CurbCapGeoms.push(makeBox(wx + sx, SIDEWALK_TOP_Y + 0.19, wz, 0.22, 0.06, 2.20));
      }
      d3GrassGeoms.push(makeBox(wx, SIDEWALK_TOP_Y + D3_PLANTER_GRASS_H * 0.5, wz, 2.64, D3_PLANTER_GRASS_H, 2.24));
      pitSoilGeoms.push(makeBox(wx, SIDEWALK_TOP_Y + 0.078, wz, 1.04, 0.156, 1.04));
      let cornerIdx = 0;
      for (const sx of [-0.92, 0.92]) {
        for (const sz of [-0.74, 0.74]) {
          const angleY = hash2(tx + cornerIdx * 3.7, ty) * Math.PI * 2;
          d3ShrubGeoms.push(makeTransformedGeom(unitShrub, wx + sx, SIDEWALK_TOP_Y + 0.24, wz + sz, 0.34, 0.24, 0.34, angleY));
          cornerIdx++;
        }
      }
      d3PlanterCount++;
    } else {
      // Raised square concrete border (1.30m x 1.30m) + dark soil inset
      pitRimGeoms.push(makeBox(wx, SIDEWALK_TOP_Y + 0.032, wz - 0.58, 1.30, 0.064, 0.14));
      pitRimGeoms.push(makeBox(wx, SIDEWALK_TOP_Y + 0.032, wz + 0.58, 1.30, 0.064, 0.14));
      pitRimGeoms.push(makeBox(wx - 0.58, SIDEWALK_TOP_Y + 0.032, wz, 0.14, 0.064, 1.02));
      pitRimGeoms.push(makeBox(wx + 0.58, SIDEWALK_TOP_Y + 0.032, wz, 0.14, 0.064, 1.02));
      pitSoilGeoms.push(makeBox(wx, SIDEWALK_TOP_Y + 0.018, wz, 1.02, 0.036, 1.02));
    }
    treePitCount++;
  }

  // 2. Street lamps & civic trash bins along sidewalk curbs
  const placedLamps: XY[] = [];
  const treeList = trees ?? [];
  const gateList = gates ?? [];
  const minLampSpacingSq = 21.0 * 21.0;
  const minTreeDistSq = 3.0 * 3.0;
  const minGateDistSq = 6.5 * 6.5;

  let binCount = 0;

  for (const poly of sidewalkPolys) {
    const outer = poly.rings[0];
    if (!outer || outer.length < 3) continue;

    for (let i = 0; i < outer.length; i++) {
      const [x0, y0] = outer[i];
      const [x1, y1] = outer[(i + 1) % outer.length];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 8.5) continue;

      const ux = dx / segLen;
      const uy = dy / segLen;
      // Candidate left normal (-uy, ux); determine which side is inside the sidewalk polygon
      let nx = -uy;
      let ny = ux;
      const midX = (x0 + x1) * 0.5;
      const midY = (y0 + y1) * 0.5;
      if (!pointInIndexedPolygons(midX + nx * 0.45, midY + ny * 0.45, sidewalkPolys)) {
        nx = -nx;
        ny = -ny;
        if (!pointInIndexedPolygons(midX + nx * 0.45, midY + ny * 0.45, sidewalkPolys)) {
          continue;
        }
      }

      const inset = 0.52;
      const spacing = 26.0;
      for (let d = 5.5; d <= segLen - 5.5; d += spacing) {
        const lx = x0 + ux * d + nx * inset;
        const ly = y0 + uy * d + ny * inset;

        // Keep wide D3 front tiled sidewalk & flush TĐN fence/building back-edges clear of street lamps
        if (lx > 356.0 && lx < 431.0 && ly < 596.5) continue;
        if (ly > 530.0 && ly < 740.0 && ((lx > 441.5 && lx < 452.2) || (lx > 466.5 && lx < 476.0))) continue;

        if (!pointInIndexedPolygons(lx, ly, sidewalkPolys)) continue;

        let tooClose = false;
        for (const [px, py] of placedLamps) {
          const ddx = lx - px, ddy = ly - py;
          if (ddx * ddx + ddy * ddy < minLampSpacingSq) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        for (const [tx, ty] of treeList) {
          const ddx = lx - tx, ddy = ly - ty;
          if (ddx * ddx + ddy * ddy < minTreeDistSq) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        for (const g of gateList) {
          const ddx = lx - g.x, ddy = ly - g.y;
          if (ddx * ddx + ddy * ddy < minGateDistSq) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        placedLamps.push([lx, ly]);

        const wx = lx - ox;
        const wz = -(ly - oy);
        const poleH = 5.4;
        // Outward direction toward road is (-nx, -ny) in SUMO XY -> (-nx, +ny) in Three.js XZ
        const outX = -nx;
        const outZ = ny;
        const armAngleY = -Math.atan2(outZ, outX);

        // Cast-iron plinth base + tapered column
        poleGeoms.push(makeTransformedGeom(unitBase, wx, SIDEWALK_TOP_Y + 0.21, wz, 1, 1, 1));
        poleGeoms.push(makeTransformedGeom(unitPole, wx, SIDEWALK_TOP_Y + poleH * 0.5, wz, 1, poleH, 1));

        // Cantilever arm extending 1.15m toward roadway + sleek luminaire housing & warm LED panel
        const armLen = 1.15;
        const armY = SIDEWALK_TOP_Y + poleH - 0.12;
        poleGeoms.push(
          makeBox(wx + outX * (armLen * 0.45), armY, wz + outZ * (armLen * 0.45), armLen, 0.065, 0.065, armAngleY),
        );
        lampHeadGeoms.push(
          makeBox(wx + outX * armLen, armY + 0.02, wz + outZ * armLen, 0.48, 0.08, 0.22, armAngleY),
        );
        lampGlowGeoms.push(
          makeBox(wx + outX * armLen, armY - 0.03, wz + outZ * armLen, 0.40, 0.03, 0.16, armAngleY),
        );

        // Civic trash bin beside every 3rd lamp (offset 1.35m along sidewalk)
        if (placedLamps.length % 3 === 1) {
          const bx = lx + ux * 1.35 + nx * 0.15;
          const by = ly + uy * 1.35 + ny * 0.15;
          if (pointInIndexedPolygons(bx, by, sidewalkPolys)) {
            const bwx = bx - ox;
            const bwz = -(by - oy);
            const binAng = -Math.atan2(-uy, ux);
            poleGeoms.push(makeBox(bwx, SIDEWALK_TOP_Y + 0.08, bwz, 0.44, 0.16, 0.44, binAng));
            binBodyGeoms.push(makeBox(bwx, SIDEWALK_TOP_Y + 0.48, bwz, 0.40, 0.68, 0.40, binAng));
            poleGeoms.push(makeBox(bwx, SIDEWALK_TOP_Y + 0.86, bwz, 0.44, 0.10, 0.44, binAng));
            binCount++;
          }
        }
      }
    }
  }

  unitPole.dispose();
  unitBase.dispose();
  unitShrub.dispose();

  const group = new THREE.Group();
  const buckets: { geoms: THREE.BufferGeometry[]; params: THREE.MeshStandardMaterialParameters }[] = [
    { geoms: pitRimGeoms, params: { color: 0xbec7d2, roughness: 0.86 } },
    { geoms: pitSoilGeoms, params: { color: 0x524234, roughness: 0.96 } },
    { geoms: d3CurbBaseGeoms, params: { color: 0x8d97a5, roughness: 0.86 } },
    { geoms: d3CurbCapGeoms, params: { color: 0xf1f5f9, roughness: 0.74 } },
    { geoms: d3GrassGeoms, params: { color: 0x6ab05a, roughness: 0.92 } },
    { geoms: d3ShrubGeoms, params: { color: 0x488238, roughness: 0.86 } },
    { geoms: poleGeoms, params: { color: 0x334155, roughness: 0.48, metalness: 0.45 } },
    { geoms: lampHeadGeoms, params: { color: 0x475569, roughness: 0.42, metalness: 0.35 } },
    { geoms: lampGlowGeoms, params: { color: 0xfff8dc, emissive: 0xffe8a3, emissiveIntensity: 0.45, roughness: 0.3 } },
    { geoms: binBodyGeoms, params: { color: 0x2f7d4c, roughness: 0.68 } },
  ];

  for (const { geoms, params } of buckets) {
    if (!geoms.length) continue;
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    if (merged) {
      group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial(params)));
    }
  }

  return {
    group,
    sidewalkPolys,
    lampCount: placedLamps.length,
    treePitCount,
    d3PlanterCount,
    binCount,
  };
}
