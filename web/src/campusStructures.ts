import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FenceSpec, GateSpec, XY } from './types.ts';

const GROUND_Y = 0.14;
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

/**
 * Build all university perimeter fences (HUST, KTX, HUCE) and road median railings
 * as a compact set of merged static meshes (max 5 draw calls total).
 */
export function buildFencesMesh(fences: FenceSpec[] | undefined, origin: XY): THREE.Group | null {
  if (!fences?.length) return null;

  const plinthGeoms: THREE.BufferGeometry[] = [];
  const capGeoms: THREE.BufferGeometry[] = [];
  const ironGeoms: THREE.BufferGeometry[] = [];
  const huceTrimGeoms: THREE.BufferGeometry[] = [];
  const medianGeoms: THREE.BufferGeometry[] = [];

  const [ox, oy] = origin;

  for (const fence of fences) {
    const pts = fence.shape;
    if (!pts || pts.length < 2) continue;
    const isHuce = fence.style === 'huce_wall';
    const isMedian = fence.style === 'median_railing';

    for (let i = 0; i < pts.length - 1; i++) {
      const x0 = pts[i][0] - ox;
      const z0 = -(pts[i][1] - oy);
      const x1 = pts[i + 1][0] - ox;
      const z1 = -(pts[i + 1][1] - oy);
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.35) continue;

      const angleY = -Math.atan2(dz, dx);
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;

      if (isMedian) {
        // Low concrete jersey curb + white tubular railing
        plinthGeoms.push(makeBox(mx, GROUND_Y + 0.14, mz, len, 0.28, 0.26, angleY));
        medianGeoms.push(makeBox(mx, GROUND_Y + 0.68, mz, len, 0.06, 0.06, angleY));
        medianGeoms.push(makeBox(mx, GROUND_Y + 0.96, mz, len, 0.07, 0.07, angleY));
        const postCount = Math.max(2, Math.floor(len / 2.2) + 1);
        for (let p = 0; p < postCount; p++) {
          const t = postCount === 1 ? 0.5 : p / (postCount - 1);
          const px = x0 + dx * t;
          const pz = z0 + dz * t;
          medianGeoms.push(makeBox(px, GROUND_Y + 0.64, pz, 0.07, 0.78, 0.07, angleY));
        }
        continue;
      }

      // University perimeter fence: concrete plinth + masonry pillars + iron pickets
      const plinthH = isHuce ? 0.68 : 0.55;
      const totalH = isHuce ? 2.05 : 1.95;
      const plinthThick = isHuce ? 0.26 : 0.24;
      plinthGeoms.push(makeBox(mx, GROUND_Y + plinthH * 0.5, mz, len, plinthH, plinthThick, angleY));

      // Top & bottom iron rails
      const botRailY = GROUND_Y + plinthH + 0.12;
      const topRailY = GROUND_Y + totalH - 0.16;
      ironGeoms.push(makeBox(mx, botRailY, mz, len, 0.055, 0.06, angleY));
      ironGeoms.push(makeBox(mx, topRailY, mz, len, 0.06, 0.065, angleY));

      // Vertical iron pickets along span
      const picketStep = 0.42;
      const picketCount = Math.max(1, Math.floor(len / picketStep));
      const picketH = topRailY - botRailY + 0.18;
      const picketMidY = (topRailY + botRailY) * 0.5 + 0.04;
      for (let k = 1; k < picketCount; k++) {
        const t = k / picketCount;
        const px = x0 + dx * t;
        const pz = z0 + dz * t;
        ironGeoms.push(makeBox(px, picketMidY, pz, 0.045, picketH, 0.045, angleY));
      }

      // Masonry pillars every ~3.8m (and at segment endpoints)
      const pillarSpacing = isHuce ? 4.0 : 3.8;
      const bays = Math.max(1, Math.round(len / pillarSpacing));
      const pillarW = isHuce ? 0.40 : 0.36;
      for (let b = 0; b <= bays; b++) {
        const t = b / bays;
        const px = x0 + dx * t;
        const pz = z0 + dz * t;
        plinthGeoms.push(makeBox(px, GROUND_Y + totalH * 0.5, pz, pillarW, totalH, pillarW, angleY));
        if (isHuce) {
          huceTrimGeoms.push(makeBox(px, GROUND_Y + totalH + 0.05, pz, pillarW + 0.08, 0.10, pillarW + 0.08, angleY));
        } else {
          capGeoms.push(makeBox(px, GROUND_Y + totalH + 0.045, pz, pillarW + 0.08, 0.09, pillarW + 0.08, angleY));
        }
      }
    }
  }

  const group = new THREE.Group();
  const buckets: { geoms: THREE.BufferGeometry[]; params: THREE.MeshStandardMaterialParameters }[] = [
    { geoms: plinthGeoms, params: { color: 0xe5e9ef, roughness: 0.85 } },
    { geoms: capGeoms, params: { color: 0xcbd5e1, roughness: 0.72 } },
    { geoms: ironGeoms, params: { color: 0x1e293b, roughness: 0.48, metalness: 0.45 } },
    { geoms: huceTrimGeoms, params: { color: 0x1d4ed8, roughness: 0.52, metalness: 0.12 } },
    { geoms: medianGeoms, params: { color: 0xf1f5f9, roughness: 0.45, metalness: 0.3 } },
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

function createSignMaterial(text: string, bgColor: string, accentColor: string): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return new THREE.MeshStandardMaterial({ color: bgColor, roughness: 0.5 });
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 54px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 70);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.48, metalness: 0.05 });
}

function buildGuardBooth(accentHex: number): THREE.Group {
  const booth = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.18, metalness: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.52 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 1.8), bodyMat);
  base.position.y = 0.525;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.95, 1.72), glassMat);
  glass.position.y = 1.525;
  const topBand = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.28, 1.84), bodyMat);
  topBand.position.y = 2.14;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 2.25), roofMat);
  roof.position.y = 2.36;

  booth.add(base, glass, topBand, roof);
  return booth;
}

function buildBoomBarrier(armLength: number, raisedAngle = 1.08): THREE.Group {
  const group = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.2 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.34), boxMat);
  housing.position.y = 0.525;
  group.add(housing);

  // Pivoting striped boom arm extending along +Z, raised upward so motorcycles pass cleanly
  const pivot = new THREE.Group();
  pivot.position.set(0, 0.88, 0.12);
  pivot.rotation.x = -raisedAngle;
  const segCount = Math.max(4, Math.round(armLength / 0.55));
  const segLen = armLength / segCount;
  for (let i = 0; i < segCount; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.09, segLen * 0.98),
      i % 2 === 0 ? redMat : whiteMat,
    );
    seg.position.z = (i + 0.5) * segLen;
    pivot.add(seg);
  }
  group.add(pivot);
  return group;
}

function buildOpenGateWing(width: number, height: number, side: -1 | 1): THREE.Group {
  const wing = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 });
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 0.06), mat);
  frameTop.position.set(-width * 0.5, height - 0.1, 0);
  const frameBot = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 0.06), mat);
  frameBot.position.set(-width * 0.5, 0.22, 0);
  wing.add(frameTop, frameBot);

  const bars = Math.max(4, Math.floor(width / 0.28));
  for (let i = 0; i <= bars; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, height - 0.25, 0.04), mat);
    bar.position.set(-width * (i / bars), height * 0.5 + 0.06, 0);
    wing.add(bar);
  }
  // Slight inward open angle along side of entrance
  wing.rotation.y = side * 0.14;
  return wing;
}

function buildParabolGate(gate: GateSpec): THREE.Group {
  const parabolGroup = new THREE.Group();
  const archMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.08 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.72 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });

  const span = gate.span || 21.5;
  const halfSpan = span * 0.5;
  const peakH = 12.6;
  const pts: THREE.Vector3[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 - 1;
    const z = t * halfSpan;
    const y = peakH * (1 - t * t);
    pts.push(new THREE.Vector3(0, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const mainArch = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.56, 10, false), archMat);
  const secondArch = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.40, 10, false), archMat);
  secondArch.position.x = 1.75;
  secondArch.scale.set(1, 0.89, 0.95);
  parabolGroup.add(mainArch, secondArch);

  // Sculpted concrete pedestals & side piers
  for (const side of [-1, 1] as const) {
    const footing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 1.7), baseMat);
    footing.position.set(0.85, 0.675, side * halfSpan);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.16, 1.78), crimsonMat);
    accent.position.set(0.85, 1.35, side * halfSpan);
    parabolGroup.add(footing, accent);

    const wing = buildOpenGateWing(2.6, 2.0, side);
    wing.position.set(-0.2, 0, side * (halfSpan - 0.9));
    parabolGroup.add(wing);
  }

  // Horizontal HUST signboard mounted cleanly at portal height
  const signW = Math.min(11.5, span * 0.56);
  const signMat = createSignMaterial(gate.signText || 'ĐẠI HỌC BÁCH KHOA HÀ NỘI', '#b91c1c', '#f8fafc');
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, signW), [
    signMat,
    signMat,
    crimsonMat,
    crimsonMat,
    crimsonMat,
    crimsonMat,
  ]);
  signBoard.position.set(0.85, 5.2, 0);
  parabolGroup.add(signBoard);

  // Security booth tucked beside south footing
  const booth = buildGuardBooth(0xb91c1c);
  booth.position.set(1.6, 0, -(halfSpan - 2.2));
  parabolGroup.add(booth);

  return parabolGroup;
}

function buildArchitecturalGate(gate: GateSpec): THREE.Group {
  const group = new THREE.Group();
  const isHuce = gate.university === 'huce';
  const isPortal = gate.style === 'hust_portal';

  const accentHex = isHuce ? 0x1d4ed8 : 0xb91c1c;
  const accentCss = isHuce ? '#1d4ed8' : '#b91c1c';
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.5 });

  const span = gate.span || 10.0;
  const halfSpan = span * 0.5;
  const pillarH = isPortal ? 5.3 : gate.style === 'ktx_gate' ? 4.3 : 4.8;
  const pillarW = isPortal ? 0.88 : 0.76;

  const addPillar = (zPos: number, height = pillarH, width = pillarW) => {
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.55, width + 0.16), plinthMat);
    pBase.position.set(0, 0.275, zPos);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.55, width), pillarMat);
    shaft.position.set(0, 0.55 + (height - 0.55) * 0.5, zPos);
    const band = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.26, width + 0.08), accentMat);
    band.position.set(0, height - 0.55, zPos);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.18, width + 0.2), plinthMat);
    cap.position.set(0, height + 0.09, zPos);
    group.add(pBase, shaft, band, cap);
  };

  addPillar(-halfSpan);
  addPillar(halfSpan);
  if (gate.hasMedianBooth) {
    addPillar(0, pillarH * 0.92, pillarW * 0.86);
  }

  // Overhead portal fascia beam with Vietnamese university name (clearance >= 4.2m)
  const beamBottom = pillarH - 0.85;
  const beamH = 0.92;
  const signMat = createSignMaterial(
    gate.signText || (isHuce ? 'TRƯỜNG ĐẠI HỌC XÂY DỰNG HÀ NỘI' : 'ĐẠI HỌC BÁCH KHOA HÀ NỘI'),
    accentCss,
    '#f8fafc',
  );
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.42, beamH, span + pillarW * 0.8), [
    signMat,
    signMat,
    pillarMat,
    pillarMat,
    accentMat,
    accentMat,
  ]);
  beam.position.set(0, beamBottom + beamH * 0.5, 0);
  group.add(beam);

  // Guard booth
  const booth = buildGuardBooth(accentHex);
  if (gate.hasMedianBooth) {
    booth.position.set(1.15, 0, 0);
  } else {
    booth.position.set(0.95, 0, -(halfSpan - 1.35));
  }
  group.add(booth);

  // Open iron gate leaves folded beside outer pillars
  for (const side of [-1, 1] as const) {
    const wing = buildOpenGateWing(Math.min(2.4, span * 0.22), 2.05, side);
    wing.position.set(0.15, 0, side * (halfSpan - pillarW * 0.55));
    group.add(wing);
  }

  // Boom barriers (raised so traffic passes smoothly without visual clipping)
  if (gate.hasBarrier) {
    if (gate.hasMedianBooth) {
      const bSouth = buildBoomBarrier(Math.min(3.4, halfSpan * 0.42), 1.12);
      bSouth.position.set(0.35, 0, -0.75);
      bSouth.rotation.y = Math.PI;
      const bNorth = buildBoomBarrier(Math.min(3.4, halfSpan * 0.42), 1.12);
      bNorth.position.set(0.35, 0, 0.75);
      group.add(bSouth, bNorth);
    } else {
      const barrier = buildBoomBarrier(Math.min(3.5, span * 0.36), 1.12);
      barrier.position.set(0.35, 0, -(halfSpan - 0.85));
      group.add(barrier);
    }
  }

  return group;
}

function createLimestoneWallMaterial(withText: boolean): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return new THREE.MeshStandardMaterial({ color: 0xe8dec8, roughness: 0.82 });
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Base warm cream limestone mortar
    ctx.fillStyle = '#d3c5a9';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Split-face stacked beige/cream limestone blocks (matching real HUST TDN gate)
    const rows = 11;
    const rowH = canvas.height / rows;
    const palette = ['#eee5d3', '#e8dcc4', '#dfd1b6', '#f2ead9', '#e5d8be', '#d9cab0'];
    for (let r = 0; r < rows; r++) {
      let x = r % 2 === 0 ? 0 : -48;
      let col = 0;
      while (x < canvas.width) {
        const w = 96 + ((r * 37 + col * 53) % 52);
        ctx.fillStyle = palette[(r * 7 + col * 13) % palette.length];
        ctx.fillRect(x + 2, r * rowH + 2, w - 4, rowH - 4);
        // Subtle bevel highlight & shadow for split-face stone relief
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x + 2, r * rowH + 2, w - 4, 4);
        ctx.fillStyle = 'rgba(110,92,65,0.16)';
        ctx.fillRect(x + 2, (r + 1) * rowH - 6, w - 4, 4);
        x += w;
        col++;
      }
    }

    if (withText) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // 3D drop shadow for raised metal lettering
      ctx.shadowColor = 'rgba(30, 22, 14, 0.45)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 4;

      ctx.fillStyle = '#2e261f';
      ctx.font = '800 66px "Segoe UI", Arial, sans-serif';
      ctx.fillText('ĐẠI HỌC BÁCH KHOA HÀ NỘI', canvas.width / 2, canvas.height * 0.36, canvas.width - 72);

      ctx.shadowBlur = 3;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#3a3026';
      ctx.font = '600 32px "Segoe UI", Arial, sans-serif';
      ctx.fillText('HANOI UNIVERSITY OF SCIENCE AND TECHNOLOGY', canvas.width / 2, canvas.height * 0.51, canvas.width - 76);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.78, metalness: 0.04 });
}

function buildTranDaiNghiaGate(gate: GateSpec): THREE.Group {
  const group = new THREE.Group();
  const stoneFrontMat = createLimestoneWallMaterial(true);
  const stonePlainMat = createLimestoneWallMaterial(false);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb8bec7, roughness: 0.85 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4b3d2f, roughness: 0.95 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.45, metalness: 0.45 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, roughness: 0.3 });

  const span = gate.span || 17.6;
  const halfSpan = span * 0.5;

  // 1. Center split-face cream limestone sign wall on median island (5.8m wide x 3.15m tall x 0.68m thick)
  // +X faces outward toward Phố Trần Đại Nghĩa
  const wallW = 5.8;
  const wallH = 3.15;
  const wallD = 0.68;
  const signWall = new THREE.Mesh(new THREE.BoxGeometry(wallD, wallH, wallW), [
    stoneFrontMat, // +X (facing Trần Đại Nghĩa)
    stonePlainMat, // -X (facing inside campus)
    stonePlainMat,
    stonePlainMat,
    stonePlainMat,
    stonePlainMat,
  ]);
  signWall.position.set(0, wallH * 0.5, 0);
  group.add(signWall);

  // 2. Rectangular concrete planter curb & dense green hedge right along the front (+X) foot of the sign wall
  const planterCurb = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.28, wallW + 0.35), curbMat);
  planterCurb.position.set(wallD * 0.5 + 0.54, 0.14, 0);
  const planterSoil = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.29, wallW + 0.12), soilMat);
  planterSoil.position.set(wallD * 0.5 + 0.54, 0.145, 0);
  group.add(planterCurb, planterSoil);

  const bushMats = [
    new THREE.MeshStandardMaterial({ color: 0x4d7c2c, roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.90 }),
  ];
  const bushGeom = new THREE.DodecahedronGeometry(0.42, 1);
  const bushCount = 15;
  for (let i = 0; i < bushCount; i++) {
    const t = i / (bushCount - 1) - 0.5;
    const zPos = t * (wallW - 0.35);
    const rScale = 0.85 + ((i * 29) % 7) * 0.05;
    const bush = new THREE.Mesh(bushGeom, bushMats[i % bushMats.length]);
    bush.position.set(wallD * 0.5 + 0.50 + ((i % 2) * 0.1 - 0.05), 0.52 + (i % 3) * 0.06, zPos);
    bush.scale.set(1.05 * rScale, 0.88 * rScale, 1.15 * rScale);
    group.add(bush);
  }

  // 3. Two matching split-face cream limestone square pillars on outer North & South flanks (NO overhead beam)
  // Plus open pedestrian side-gate wings tucked neatly beside the outer faces (3.2m clear pedestrian gates on both flanks)
  const pillarH = 3.25;
  const pillarW = 0.96;
  for (const side of [-1, 1] as const) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(pillarW, pillarH, pillarW), stonePlainMat);
    pillar.position.set(0, pillarH * 0.5, side * halfSpan);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(pillarW + 0.08, 0.10, pillarW + 0.08), curbMat);
    cap.position.set(0, pillarH + 0.05, side * halfSpan);
    group.add(pillar, cap);

    // Low open wrought-iron pedestrian gate leaf folded inward beside the outer face of each stone pillar
    const pedLeaf = buildOpenGateWing(1.45, 1.85, side);
    pedLeaf.position.set(-0.1, 0, side * (halfSpan + pillarW * 0.52));
    group.add(pedLeaf);
  }

  // 4. Automatic barrier cabinet with orange beacon snug against the North (right-hand in photo) edge of sign wall
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.42, 0.46), darkMetalMat);
  cabinet.position.set(0.06, 0.71, -(wallW * 0.5 + 0.25));
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.18, 10), beaconMat);
  beacon.position.set(0.06, 1.51, -(wallW * 0.5 + 0.25));
  group.add(cabinet, beacon);

  // 5. Red circular No-Entry sign (biển cấm đi ngược chiều) just behind the sign wall on the campus side
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 8), curbMat);
  pole.position.set(-2.1, 1.175, -1.65);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.05, 18),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }),
  );
  disc.rotation.z = Math.PI * 0.5;
  disc.position.set(-2.1, 2.25, -1.65);
  const whiteBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.11, 0.44),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  );
  whiteBar.position.set(-2.1, 2.25, -1.65);
  group.add(pole, disc, whiteBar);

  return group;
}

/**
 * Build all university gates (HUST Parabol, Cổng Trần Đại Nghĩa, Cổng Đại Cồ Việt, KTX, HUCE).
 */
export function buildGatesGroup(gates: GateSpec[] | undefined, origin: XY): THREE.Group | null {
  if (!gates?.length) return null;
  const root = new THREE.Group();
  const [ox, oy] = origin;

  for (const gate of gates) {
    const obj =
      gate.style === 'parabol'
        ? buildParabolGate(gate)
        : gate.style === 'hust_portal'
          ? buildTranDaiNghiaGate(gate)
          : buildArchitecturalGate(gate);
    obj.position.set(gate.x - ox, GROUND_Y, -(gate.y - oy));
    obj.rotation.y = gate.angle || 0;
    obj.name = gate.id;
    root.add(obj);
  }
  return root;
}
