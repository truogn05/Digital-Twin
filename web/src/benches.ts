import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { BenchSpec, XY } from './types.ts';

/**
 * 3-seat stone park benches placed across HUST plazas (especially symmetric
 * arrangements on Tạ Quang Bửu Library plaza).
 * Local convention: ground at y = 0, front (facing direction) = -Z,
 * bench length runs along X, backrest sits at +Z.
 */
export const PLAZA_GROUND_Y = 0.035;
export const BENCH_SEAT_HEIGHT = 0.46;
export const BENCH_SEAT_TOP_Y = PLAZA_GROUND_Y + BENCH_SEAT_HEIGHT;
export const BENCH_NOMINAL_LENGTH = 2.2;

const SEAT_STONE = 0xdbe2ea;
const BACKREST_STONE = 0xcfd8e2;
const LEG_STONE = 0x9aa4b2;
const TRIM_STONE = 0xb5bfcc;

type V3 = [number, number, number];

function paint(source: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function roundBox(size: V3, radius: number, at: V3, color: number, rotX = 0): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius);
  if (rotX) g.rotateX(rotX);
  g.translate(...at);
  return paint(g, color);
}

function buildBenchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // Main granite seat slab (top surface at y = BENCH_SEAT_HEIGHT = 0.46m)
    roundBox([BENCH_NOMINAL_LENGTH, 0.075, 0.48], 0.02, [0, BENCH_SEAT_HEIGHT - 0.0375, 0], SEAT_STONE),
    // Under-seat stone apron beam connecting the two legs
    roundBox([BENCH_NOMINAL_LENGTH - 0.56, 0.07, 0.12], 0.015, [0, 0.24, 0.02], TRIM_STONE),
    // Gently reclined stone backrest behind the seat (+Z side)
    roundBox([BENCH_NOMINAL_LENGTH, 0.34, 0.065], 0.02, [0, 0.72, 0.23], BACKREST_STONE, -0.18),
  ];
  for (const side of [-1, 1]) {
    const legX = side * 0.78;
    // Solid carved stone leg base
    parts.push(roundBox([0.13, 0.39, 0.44], 0.02, [legX, 0.195, 0.01], LEG_STONE));
    // Foot plinth resting flush on plaza
    parts.push(roundBox([0.17, 0.06, 0.50], 0.015, [legX, 0.03, 0.01], TRIM_STONE));
    // Backrest support bracket rising from leg to backrest
    parts.push(roundBox([0.10, 0.40, 0.09], 0.015, [legX, 0.58, 0.205], LEG_STONE, -0.18));
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('benches: failed to merge bench geometry');
  merged.computeBoundingSphere();
  return merged;
}

export function buildBenchesMesh(
  benches: BenchSpec[],
  origin: XY,
  getBaseY?: (x: number, y: number) => number,
): THREE.InstancedMesh | null {
  if (!benches.length) return null;
  const geometry = buildBenchGeometry();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.04,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, benches.length);
  mesh.name = 'plaza-benches';
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  benches.forEach((bench, idx) => {
    const wx = bench.x - origin[0];
    const wz = -(bench.y - origin[1]);
    const scaleX = (bench.length || BENCH_NOMINAL_LENGTH) / BENCH_NOMINAL_LENGTH;
    const baseY = getBaseY ? getBaseY(bench.x, bench.y) : PLAZA_GROUND_Y;
    dummy.position.set(wx, baseY, wz);
    dummy.rotation.set(0, (-bench.angle * Math.PI) / 180, 0);
    dummy.scale.set(scaleX, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(idx, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
