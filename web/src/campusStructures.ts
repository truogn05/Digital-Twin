import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FenceSpec, GateSpec, XY } from './types.ts';

const GROUND_Y = 0.34;
const GATE_BASE_Y = 0.12;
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

function buildAccordionGate(width: number, height: number): THREE.Group {
  // Collapsible stainless-steel scissor-lattice gate (cổng xếp inox dạng kéo) matching real Parabol photo
  const group = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.28, metalness: 0.72 });
  const bays = Math.max(4, Math.floor(width / 0.55));
  const bayW = width / bays;
  const diagLen = Math.hypot(bayW, height * 0.82);
  const diagAngle = Math.atan2(height * 0.82, bayW);

  for (let i = 0; i <= bays; i++) {
    const z = -width * 0.5 + i * bayW;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, 0.055), i % 2 === 0 ? steelMat : darkMat);
    post.position.set(0, height * 0.5 + 0.06, z);
    group.add(post);
    if (i < bays) {
      const midZ = z + bayW * 0.5;
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, diagLen), darkMat);
      d1.position.set(0.02, height * 0.5 + 0.06, midZ);
      d1.rotation.x = diagAngle;
      const d2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, diagLen), steelMat);
      d2.position.set(-0.02, height * 0.5 + 0.06, midZ);
      d2.rotation.x = -diagAngle;
      group.add(d1, d2);
    }
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, width), steelMat);
  topBar.position.set(0, height + 0.06, 0);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, width), darkMat);
  botBar.position.set(0, 0.12, 0);
  group.add(topBar, botBar);
  return group;
}

function createParkingFasciaMaterial(): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return new THREE.MeshStandardMaterial({ color: 0xc23535, roughness: 0.45 });
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Authentic HUST D3-D5 red fascia background with subtle top/bottom aluminum trim
    ctx.fillStyle = '#c53838';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#992222';
    ctx.fillRect(0, 0, canvas.width, 10);
    ctx.fillRect(0, canvas.height - 10, canvas.width, 10);

    // Subtle vertical glossy highlight band
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 10, canvas.width, canvas.height - 20);

    // Left-center bold white text: "ĐIỂM TRÔNG GIỮ XE" + "D3 - D5"
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 58px "Segoe UI", Arial, sans-serif';
    ctx.fillText('ĐIỂM TRÔNG GIỮ XE', 38, canvas.height * 0.50, 560);

    ctx.fillStyle = '#fee2e2';
    ctx.font = '700 44px "Segoe UI", Arial, sans-serif';
    ctx.fillText('D3 - D5', 625, canvas.height * 0.52, 190);

    // Right circular blue-and-white (P) parking emblem matching photo
    const px = 905;
    const py = canvas.height * 0.50;
    const pr = 72;
    ctx.beginPath();
    ctx.arc(px, py, pr + 8, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 94px "Segoe UI", Arial, sans-serif';
    ctx.fillText('P', px + 2, py + 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.08 });
}

function createCorrugatedRoofMaterial(
  baseHex: string,
  ridgeHex: string,
  shadowHex: string,
  repeatX = 4,
  repeatY = 1,
): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.58, metalness: 0.35, side: THREE.DoubleSide });
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 64);
    const ribs = 16;
    const ribW = 256 / ribs;
    for (let i = 0; i < ribs; i++) {
      const x = i * ribW;
      ctx.fillStyle = ridgeHex;
      ctx.fillRect(x, 0, ribW * 0.38, 64);
      ctx.fillStyle = shadowHex;
      ctx.fillRect(x + ribW * 0.58, 0, ribW * 0.32, 64);
    }
    // Subtle sheet overlap seam
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 30, 256, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.54,
    metalness: 0.38,
    side: THREE.DoubleSide,
  });
}

function createMedianDirectionSignMaterial(): THREE.MeshStandardMaterial {
  if (typeof document === 'undefined') {
    return new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42 });
  }
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Classic Vietnamese blue traffic instruction board with crisp white border (matching HUST photo)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 300);
    ctx.fillStyle = '#1e40af';
    ctx.fillRect(10, 10, 492, 280);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 20, 472, 260);

    // Header text
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
    ctx.fillText('LỐI ĐI DÀNH CHO XE MÁY', 256, 62, 430);

    // Horizontal divider line
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(36, 92, 440, 3);

    // Straight upward arrow + curved right branch arrow
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(210, 250);
    ctx.lineTo(210, 140);
    ctx.stroke();
    // Up arrowhead
    ctx.beginPath();
    ctx.moveTo(210, 114);
    ctx.lineTo(182, 152);
    ctx.lineTo(238, 152);
    ctx.closePath();
    ctx.fill();

    // Right-turn curved branch
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(210, 212);
    ctx.quadraticCurveTo(215, 178, 286, 178);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(312, 178);
    ctx.lineTo(278, 158);
    ctx.lineTo(278, 198);
    ctx.closePath();
    ctx.fill();

    // Side labels
    ctx.textAlign = 'left';
    ctx.font = '700 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Vào trường', 44, 175, 125);
    ctx.fillText('Nhà xe / C7', 324, 178, 145);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.40, metalness: 0.08 });
}

function buildParkingCanopyGate(gate: GateSpec): THREE.Group {
  // Authentic HUST Điểm trông giữ xe D3–D5 (matching real photo):
  // 1) Front check-in pavilion with red fascia ("ĐIỂM TRÔNG GIỮ XE D3 - D5 (P)"), 3 round columns,
  //    sloped dark-green corrugated roof & side skirts, teal guard booth, and smart-card check-in island.
  // 2) Multi-bay sloped corrugated steel parking canopies (mái tôn chắn nắng mưa) covering the entire
  //    D3–D5 parking yard behind the entrance pavilion + neat parked motorbike rows.
  const group = new THREE.Group();
  const colMat = new THREE.MeshStandardMaterial({ color: 0xbec7d1, roughness: 0.50, metalness: 0.28 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.45, metalness: 0.55 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb92b2b, roughness: 0.45 });
  const tealBoothMat = new THREE.MeshStandardMaterial({ color: 0x1e6b6b, roughness: 0.65 });
  const orangeKioskMat = new THREE.MeshStandardMaterial({ color: 0xd94826, roughness: 0.42 });
  const yellowCurbMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72 });
  const darkAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

  const pavilionRoofMat = createCorrugatedRoofMaterial('#2f4a45', '#42665f', '#1f332f', 6, 2);
  const pavilionSkirtMat = createCorrugatedRoofMaterial('#2b4641', '#3e625b', '#1c2f2c', 6, 1);
  const shedRoofMat = createCorrugatedRoofMaterial('#66747d', '#86959e', '#49545c', 8, 3);
  const fasciaFrontMat = createParkingFasciaMaterial();

  const span = Math.max(6.8, gate.span || 6.8);
  const halfSpan = span * 0.5;
  const frontH = 3.25;
  const rearH = 2.85;
  const pavDepth = 9.0;

  // --- 1. Front Check-in Pavilion (local x = 0..9.0, z = -halfSpan..+halfSpan) ---
  // 3 sturdy front round columns (left, center lane divider, right) + mid & rear columns
  for (const cx of [0.0, 4.5, pavDepth]) {
    const colH = frontH - ((frontH - rearH) * cx) / pavDepth;
    const zPositions = cx === 0 ? [-halfSpan + 0.22, 0, halfSpan - 0.22] : [-halfSpan + 0.22, halfSpan - 0.22];
    for (const cz of zPositions) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, colH, 12), colMat);
      col.position.set(cx, colH * 0.5, cz);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.42), darkAsphaltMat);
      plinth.position.set(cx, 0.12, cz);
      group.add(col, plinth);
    }
  }

  // Front Red Fascia Signboard facing North (-X local, readable from Đường đôi Bách khoa)
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.82, span + 0.4), [
    crimsonMat,     // +X (inside)
    fasciaFrontMat, // -X (facing Đường đôi Bách khoa!)
    crimsonMat,
    crimsonMat,
    crimsonMat,
    crimsonMat,
  ]);
  fascia.position.set(-0.08, frontH + 0.36, 0);
  group.add(fascia);

  // Sloped dark teal-green corrugated roof over entrance pavilion
  const pavSlopeAngle = Math.atan2(frontH - rearH, pavDepth);
  const pavRoofLen = Math.hypot(pavDepth + 0.5, frontH - rearH);
  const pavRoof = new THREE.Mesh(new THREE.BoxGeometry(pavRoofLen, 0.09, span + 0.5), pavilionRoofMat);
  pavRoof.position.set(pavDepth * 0.5 + 0.1, (frontH + rearH) * 0.5 + 0.72, 0);
  pavRoof.rotation.z = -pavSlopeAngle;
  group.add(pavRoof);

  // Dark teal-green corrugated side valence skirts along both flanks of entrance pavilion (matching photo)
  const skirtH = 0.76;
  for (const side of [-1, 1] as const) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(pavRoofLen, skirtH, 0.08), pavilionSkirtMat);
    skirt.position.set(pavDepth * 0.5 + 0.1, (frontH + rearH) * 0.5 + 0.72 - skirtH * 0.5, side * (halfSpan + 0.16));
    skirt.rotation.z = -pavSlopeAngle;
    group.add(skirt);
  }

  // Teal guard booth room tucked on East (-Z) side of entrance pavilion (matching photo left background)
  const boothW = 4.6;
  const boothH = 2.65;
  const boothD = 1.9;
  const booth = new THREE.Mesh(new THREE.BoxGeometry(boothW, boothH, boothD), tealBoothMat);
  booth.position.set(2.9, boothH * 0.5, -(halfSpan + boothD * 0.5 + 0.12));
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(boothW + 0.3, 0.12, boothD + 0.3), pavilionRoofMat);
  boothRoof.position.set(2.9, boothH + 0.06, -(halfSpan + boothD * 0.5 + 0.12));
  group.add(booth, boothRoof);

  // Center check-in island with yellow safety curb & orange smart-card reader pedestals
  const islandCurb = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 0.44), yellowCurbMat);
  islandCurb.position.set(3.4, 0.09, 0);
  group.add(islandCurb);
  for (const kx of [1.8, 4.8]) {
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.18, 0.36), orangeKioskMat);
    kiosk.position.set(kx, 0.68, 0);
    group.add(kiosk);
  }

  // --- 2. Multi-Bay Corrugated Metal Parking Canopies (mái tôn chắn nắng mưa) covering D3–D5 yard ---
  // All 4 bays verified 100% inside parking[87] polygon (between building D3/D3-5 & HUST TDN iron fence)
  interface CanopyBay {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    hLow: number;
    hHigh: number;
    slopeToPositiveZ: boolean;
  }
  const bays: CanopyBay[] = [
    // Bay A: East-North wing directly behind check-in pavilion
    { x0: 9.8, x1: 28.0, z0: -8.0, z1: -0.5, hLow: 2.75, hHigh: 3.18, slopeToPositiveZ: false },
    // Bay B: West-North wing beside Bay A toward building D3
    { x0: 9.8, x1: 28.0, z0: 0.5, z1: 7.6, hLow: 2.75, hHigh: 3.18, slopeToPositiveZ: true },
    // Bay C: Mid-South wing spanning behind D3–D5
    { x0: 29.2, x1: 39.2, z0: -4.5, z1: 7.6, hLow: 2.75, hHigh: 3.22, slopeToPositiveZ: true },
    // Bay D: Far-South wing tapering cleanly along the East fence
    { x0: 40.2, x1: 48.2, z0: 0.2, z1: 7.6, hLow: 2.75, hHigh: 3.16, slopeToPositiveZ: true },
  ];

  const steelGeoms: THREE.BufferGeometry[] = [];
  const bikeDarkGeoms: THREE.BufferGeometry[] = [];
  const bikeBodyA: THREE.BufferGeometry[] = [];
  const bikeBodyB: THREE.BufferGeometry[] = [];
  const bikeBodyC: THREE.BufferGeometry[] = [];
  const bodyBuckets = [bikeBodyA, bikeBodyB, bikeBodyC];

  let bikeCounter = 0;

  for (const bay of bays) {
    const lenX = bay.x1 - bay.x0;
    const widZ = bay.z1 - bay.z0;
    const midX = (bay.x0 + bay.x1) * 0.5;
    const midZ = (bay.z0 + bay.z1) * 0.5;
    const hMid = (bay.hLow + bay.hHigh) * 0.5;
    const dH = bay.hHigh - bay.hLow;
    const pitchAngle = Math.atan2(dH, widZ) * (bay.slopeToPositiveZ ? 1 : -1);
    const roofW = Math.hypot(widZ + 0.35, dH);

    // Corrugated galvanized steel sloped roof panel
    const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(lenX + 0.3, 0.075, roofW), shedRoofMat);
    roofMesh.position.set(midX, hMid + 0.14, midZ);
    roofMesh.rotation.x = pitchAngle;
    group.add(roofMesh);

    // Steel pipe column grid & roof purlin beams
    const colRows = Math.max(2, Math.round(lenX / 4.8) + 1);
    const zCols = widZ > 9.5 ? [bay.z0 + 0.45, midZ, bay.z1 - 0.45] : [bay.z0 + 0.45, bay.z1 - 0.45];
    const heightAtZ = (z: number) => {
      const t = (z - bay.z0) / widZ;
      return bay.slopeToPositiveZ ? bay.hHigh - dH * t : bay.hLow + dH * t;
    };

    for (let r = 0; r < colRows; r++) {
      const cx = bay.x0 + 0.45 + ((lenX - 0.9) * r) / (colRows - 1);
      for (const cz of zCols) {
        const ch = heightAtZ(cz);
        steelGeoms.push(makeBox(cx, ch * 0.5, cz, 0.11, ch, 0.11));
        steelGeoms.push(makeBox(cx, 0.08, cz, 0.24, 0.16, 0.24));
      }
      // Transverse steel truss beam connecting columns across Z
      steelGeoms.push(makeBox(cx, hMid + 0.02, midZ, 0.09, 0.14, widZ - 0.5));
    }
    // Longitudinal purlins running along X
    for (const cz of zCols) {
      const ch = heightAtZ(cz);
      steelGeoms.push(makeBox(midX, ch + 0.02, cz, lenX, 0.11, 0.09));
    }

    // Neatly parked rows of low-poly student motorbikes under each corrugated canopy bay
    const rowZs = widZ > 9.5
      ? [bay.z0 + 1.5, bay.z0 + 4.3, bay.z1 - 4.3, bay.z1 - 1.5]
      : [bay.z0 + 1.55, bay.z1 - 1.55];
    for (const rz of rowZs) {
      for (let bx = bay.x0 + 1.2; bx <= bay.x1 - 1.2; bx += 1.05) {
        // Leave narrow pedestrian/rider aisle gaps every ~7 bikes
        if ((Math.round(bx) % 9) === 0) continue;
        const jitterX = (((bikeCounter * 17) % 7) - 3) * 0.03;
        const jitterA = (((bikeCounter * 31) % 9) - 4) * 0.035;
        const px = bx + jitterX;
        // Wheels + seat (dark)
        bikeDarkGeoms.push(makeBox(px, 0.28, rz, 0.46, 0.44, 1.55, jitterA));
        bikeDarkGeoms.push(makeBox(px, 0.72, rz - 0.12, 0.34, 0.14, 0.68, jitterA));
        // Colored scooter/motorbike fairing body
        const bodyBucket = bodyBuckets[bikeCounter % bodyBuckets.length];
        bodyBucket.push(makeBox(px, 0.54, rz + 0.12, 0.44, 0.36, 1.18, jitterA));
        // Handlebar/front shield
        bodyBucket.push(makeBox(px, 0.88, rz + 0.52, 0.56, 0.16, 0.22, jitterA));
        bikeCounter++;
      }
    }
  }

  const mergedParts: { geoms: THREE.BufferGeometry[]; mat: THREE.Material }[] = [
    { geoms: steelGeoms, mat: steelMat },
    { geoms: bikeDarkGeoms, mat: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 }) },
    { geoms: bikeBodyA, mat: new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.52, metalness: 0.2 }) },
    { geoms: bikeBodyB, mat: new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.48, metalness: 0.15 }) },
    { geoms: bikeBodyC, mat: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.52, metalness: 0.25 }) },
  ];
  for (const part of mergedParts) {
    if (!part.geoms.length) continue;
    const merged = mergeGeometries(part.geoms, false);
    for (const g of part.geoms) g.dispose();
    if (merged) group.add(new THREE.Mesh(merged, part.mat));
  }

  return group;
}

function buildParabolGate(gate: GateSpec): THREE.Group {
  const parabolGroup = new THREE.Group();
  const archMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.40, metalness: 0.06 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.45, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 });

  const span = gate.span || 21.5;
  const halfSpan = span * 0.5;
  const scale = Math.min(1.0, span / 18.0);
  const peakH = Math.max(8.6, 12.6 * scale);
  const archThickness = Math.max(0.85, 1.25 * scale);
  const archDepth = Math.max(1.2, 1.75 * scale);

  // Sculptural single white concrete parabolic arch (ExtrudeGeometry matching real Parabol photo)
  const archShape = new THREE.Shape();
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 - 1;
    const z = t * (halfSpan + archThickness * 0.55);
    const y = (peakH + archThickness * 0.65) * (1 - t * t);
    if (i === 0) archShape.moveTo(z, Math.max(0, y));
    else archShape.lineTo(z, Math.max(0, y));
  }
  for (let i = steps; i >= 0; i--) {
    const t = (i / steps) * 2 - 1;
    const z = t * (halfSpan - archThickness * 0.55);
    const y = (peakH - archThickness * 0.55) * (1 - t * t);
    archShape.lineTo(z, Math.max(0, y));
  }
  archShape.closePath();

  const extrudeGeom = new THREE.ExtrudeGeometry(archShape, {
    depth: archDepth,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Rotate so shape X maps to world Z (gate span) and extrude depth maps to world X
  extrudeGeom.rotateY(Math.PI * 0.5);
  extrudeGeom.translate(-archDepth * 0.5, 0, 0);
  const mainArch = new THREE.Mesh(extrudeGeom, archMat);
  parabolGroup.add(mainArch);

  // Two flat white cantilevered wing canopies (mái hiên phẳng hai bên) + prominent scissor accordion gates
  const canopyH = 3.55;
  const canopyW = Math.max(2.6, 3.8 * scale);
  const centerGapHalf = Math.max(2.2, halfSpan * 0.26);
  const accWidth = Math.max(2.2, halfSpan - centerGapHalf - 0.55);
  for (const side of [-1, 1] as const) {
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(archDepth * 1.12, 0.36, canopyW), archMat);
    canopy.position.set(0, canopyH, side * (halfSpan + canopyW * 0.45));
    const flankWall = new THREE.Mesh(new THREE.BoxGeometry(archDepth * 0.92, canopyH, 0.55), trimMat);
    flankWall.position.set(0, canopyH * 0.5, side * (halfSpan + archThickness * 0.4));
    parabolGroup.add(canopy, flankWall);

    // Prominent scissor-lattice accordion gate spanning from arch leg to center control bollard
    const acc = buildAccordionGate(accWidth, 1.72);
    acc.position.set(0, 0, side * (centerGapHalf + accWidth * 0.5 + 0.15));
    parabolGroup.add(acc);
  }

  // Two sleek white/dark control bollards framing the open central passage
  for (const side of [-1, 1] as const) {
    const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.6, 0.42), pillarMat);
    bollard.position.set(0, 0.8, side * centerGapHalf);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.46), darkMat);
    cap.position.set(0, 1.56, side * centerGapHalf);
    parabolGroup.add(bollard, cap);
  }

  return parabolGroup;
}

function buildHustMainGate(gate: GateSpec): THREE.Group {
  // Cổng số 1 Đại Cồ Việt (matching Google Street View photo):
  // Split-face cream limestone sign wall placed BESIDE the gate (not centered), plus white guard house on opposite flank, NO overhead beam.
  const group = new THREE.Group();
  const stoneFrontMat = createLimestoneWallMaterial(true);
  const stonePlainMat = createLimestoneWallMaterial(false);
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xb8bec7, roughness: 0.85 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.2, metalness: 0.5 });

  const span = gate.span || 11.5;
  const halfSpan = span * 0.5;

  // Right flank (+Z): split-face cream limestone sign wall BESIDE the gate opening
  const wallW = 5.0;
  const wallH = 2.6;
  const wallD = 0.58;
  const signWall = new THREE.Mesh(new THREE.BoxGeometry(wallD, wallH, wallW), [
    stonePlainMat,
    stoneFrontMat, // -X faces outward toward Đại Cồ Việt when gate.angle = -PI/2
    stonePlainMat,
    stonePlainMat,
    stonePlainMat,
    stonePlainMat,
  ]);
  // Put text on BOTH +X and -X so it reads clearly from Đại Cồ Việt regardless of orientation
  signWall.material = [stoneFrontMat, stoneFrontMat, stonePlainMat, stonePlainMat, stonePlainMat, stonePlainMat];
  signWall.position.set(0, wallH * 0.5, halfSpan + wallW * 0.5 - 0.6);
  group.add(signWall);

  // Low green shrubs along the front foot of the side limestone wall
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x4d7c2c, roughness: 0.88 });
  const bushGeom = new THREE.DodecahedronGeometry(0.36, 1);
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(bushGeom, bushMat);
    b.position.set(-0.68, 0.36, halfSpan - 0.4 + i * 0.56);
    b.scale.set(1.0, 0.8, 1.1);
    group.add(b);
  }

  // Left flank (-Z): stone pillar + white flat-roof guard house (nhà bảo vệ) matching Street View
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.8, 0.85), stonePlainMat);
  leftPillar.position.set(0, 1.4, -halfSpan);
  const leftCap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.95), curbMat);
  leftCap.position.set(0, 2.85, -halfSpan);
  group.add(leftPillar, leftCap);

  const guardHouse = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 3.8), whiteMat);
  guardHouse.position.set(0.8, 1.4, -halfSpan - 2.4);
  const guardRoof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 4.2), roofMat);
  guardRoof.position.set(0.8, 2.91, -halfSpan - 2.4);
  const guardWin = new THREE.Mesh(new THREE.BoxGeometry(3.26, 1.05, 2.1), glassMat);
  guardWin.position.set(0.8, 1.75, -halfSpan - 2.4);
  group.add(guardHouse, guardRoof, guardWin);

  // Compact retracted accordion gate beside left pillar
  const acc = buildAccordionGate(2.4, 1.65);
  acc.position.set(0, 0, -halfSpan + 1.65);
  group.add(acc);

  return group;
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

  // 5. Authentic East-nose median signs matching real Đường đôi Bách khoa photo:
  //    - Left (South, +Z): Red round No-Entry sign (Cấm đi ngược chiều) on galvanized post
  //    - Right (North, -Z): Blue rectangular directional sign mounted on twin silver-white legs
  const signX = -9.25;
  const medianTopLocalY = 0.20; // GATE_BASE_Y (0.12) + 0.20 = 0.32m (flush with white median top)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.35 });
  const signBackMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55, metalness: 0.25 });

  // 5a. Red No-Entry sign on left/South side of median nose (+Z)
  const noEntryZ = 0.95;
  const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.08, 12), darkMetalMat);
  baseCollar.position.set(signX, medianTopLocalY + 0.04, noEntryZ);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.046, 2.25, 10), poleMat);
  pole.position.set(signX, medianTopLocalY + 1.125, noEntryZ);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 0.045, 20),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 }),
  );
  disc.rotation.z = Math.PI * 0.5;
  disc.position.set(signX, medianTopLocalY + 2.18, noEntryZ);
  const whiteBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.11, 0.46),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 }),
  );
  whiteBar.position.set(signX, medianTopLocalY + 2.18, noEntryZ);
  group.add(baseCollar, pole, disc, whiteBar);

  // 5b. Blue rectangular campus direction sign on twin white/silver legs on right/North side (-Z)
  const dirZ = -1.05;
  const boardW = 1.48;
  const boardH = 0.86;
  const boardCenterY = medianTopLocalY + 1.48;
  const dirSignMat = createMedianDirectionSignMaterial();
  const dirBoard = new THREE.Mesh(new THREE.BoxGeometry(0.06, boardH, boardW), [
    dirSignMat,  // +X (facing East toward riders entering Cổng Trần Đại Nghĩa!)
    signBackMat, // -X (back side)
    signBackMat,
    signBackMat,
    signBackMat,
    signBackMat,
  ]);
  dirBoard.position.set(signX, boardCenterY, dirZ);
  group.add(dirBoard);

  for (const legOff of [-0.48, 0.48]) {
    const legH = 1.48;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, legH, 8), poleMat);
    leg.position.set(signX, medianTopLocalY + legH * 0.5, dirZ + legOff);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), darkMetalMat);
    foot.position.set(signX, medianTopLocalY + 0.03, dirZ + legOff);
    group.add(leg, foot);
  }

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
          : gate.style === 'hust_main'
            ? buildHustMainGate(gate)
            : gate.style === 'parking_canopy'
              ? buildParkingCanopyGate(gate)
              : buildArchitecturalGate(gate);
    obj.position.set(gate.x - ox, GATE_BASE_Y, -(gate.y - oy));
    obj.rotation.y = gate.angle || 0;
    obj.name = gate.id;
    root.add(obj);
  }
  return root;
}
