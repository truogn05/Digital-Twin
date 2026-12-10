import * as THREE from 'three';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'climb'
  | 'jump_up'
  | 'airborne'
  | 'land'
  | 'sit_bench'
  | 'sit_step'
  | 'bump_wall'
  | 'bump_agent';

export interface PlayerAnimInput {
  state: PlayerAnimState;
  speed: number;
  airHeight: number;      // feetY - groundY (>= 0)
  seatOffsetY: number;    // local pelvis offset when sitting
  bumpProgress: number;   // 0..1 during bump animation
  bumpDirLocalX: number;  // local X recoil direction (-1 left .. +1 right)
}

const STAND_PELVIS_Y = 0.72;

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function makeProfileGeometry(
  profile: [number, number][],
  radialSegments = 16,
  scaleZ = 1.0,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(pts, radialSegments);
  if (scaleZ !== 1.0) geom.scale(1, 1, scaleZ);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Proportionate (~1.64m standing), seamless 3D student avatar wearing the iconic HUST P.E. uniform:
 * red HUST track jacket with white side piping & back/chest "HUST" print, circular HUST
 * emblem on left sleeve, and navy gym track pants with crisp white outer stripes.
 * Local convention: feet at y = 0, forward = -Z, right = +X.
 */
export class StreetPlayerAvatar {
  readonly group = new THREE.Group();
  private readonly bodyRoot = new THREE.Group();
  private readonly shadowDisc: THREE.Mesh;
  private readonly pelvis = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly leftForearm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly rightForearm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly leftShin = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly rightShin = new THREE.Group();

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  private phase = 0;
  private idleTime = 0;

  constructor() {
    this.group.name = 'street-player-avatar';

    const redJacketMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xc81e24, roughness: 0.54, metalness: 0.03 }),
    );
    const redCollarMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.58 }),
    );
    const zipMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.45 }),
    );
    const whiteTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 }),
    );
    const navyPantsMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x13223b, roughness: 0.72 }),
    );
    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.64 }),
    );
    const hairMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.82 }),
    );
    const shoeMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 }),
    );
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.26, depthWrite: false }),
    );

    // Compact ground contact drop shadow
    const shadowGeom = this.trackGeom(new THREE.CircleGeometry(0.26, 18));
    shadowGeom.rotateX(-Math.PI / 2);
    this.shadowDisc = new THREE.Mesh(shadowGeom, shadowMat);
    this.shadowDisc.position.y = 0.022;
    this.group.add(this.shadowDisc);

    // Uniformly scale articulated body to ~1.64m to match SUMO pedestrians 1:1
    this.bodyRoot.scale.setScalar(1.13);
    this.group.add(this.bodyRoot);

    // Seamless sculpted pelvis bridging waist & hip sockets
    this.pelvis.position.set(0, STAND_PELVIS_Y, 0);
    this.bodyRoot.add(this.pelvis);

    const hipGeom = this.trackGeom(
      makeProfileGeometry(
        [
          [0.0, -0.07],
          [0.095, -0.055],
          [0.125, -0.01],
          [0.122, 0.04],
          [0.106, 0.075],
          [0.0, 0.08],
        ],
        16,
        0.72,
      ),
    );
    this.pelvis.add(new THREE.Mesh(hipGeom, navyPantsMat));

    // Seamless sculpted torso (red HUST P.E. track jacket + white side piping + chest/back prints)
    this.torso.position.set(0, 0.04, 0);
    this.pelvis.add(this.torso);

    const torsoGeom = this.trackGeom(
      makeProfileGeometry(
        [
          [0.0, 0.0],
          [0.112, 0.015],
          [0.118, 0.12],
          [0.136, 0.25],
          [0.148, 0.345],
          [0.126, 0.395],
          [0.068, 0.415],
          [0.0, 0.425],
        ],
        18,
        0.68,
      ),
    );
    this.torso.add(new THREE.Mesh(torsoGeom, redJacketMat));

    // Stand-up red collar + subtle front zip seam
    const collarGeom = this.trackGeom(
      makeProfileGeometry(
        [
          [0.062, 0.405],
          [0.056, 0.45],
          [0.046, 0.452],
          [0.0, 0.445],
        ],
        14,
        0.92,
      ),
    );
    this.torso.add(new THREE.Mesh(collarGeom, redCollarMat));

    const zipSeam = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.012, 0.39, 0.012)), zipMat);
    zipSeam.position.set(0, 0.215, -0.096);
    this.torso.add(zipSeam);

    // Crisp white side piping strips on left & right jacket flanks
    for (const side of [-1, 1]) {
      const piping = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.014, 0.34, 0.016)), whiteTrimMat);
      piping.position.set(side * 0.126, 0.19, -0.01);
      piping.rotation.z = -side * 0.095;
      this.torso.add(piping);
    }

    // Back print ("HUST / TRƯỜNG ĐẠI HỌC BÁCH KHOA HÀ NỘI") & Front left chest ("HUST")
    const backDecalMat = this.createUniformDecalMat(
      '#c81e24',
      [
        { text: 'HUST', y: 0.34, font: '800 96px "Segoe UI", sans-serif' },
        { text: 'TRƯỜNG ĐẠI HỌC BÁCH KHOA HÀ NỘI', y: 0.62, font: '700 22px "Segoe UI", sans-serif' },
        { text: 'HANOI UNIVERSITY OF SCIENCE AND TECHNOLOGY', y: 0.78, font: '600 14px "Segoe UI", sans-serif' },
      ],
      0xc81e24,
    );
    const backDecal = new THREE.Mesh(this.trackGeom(new THREE.PlaneGeometry(0.21, 0.14)), backDecalMat);
    backDecal.position.set(0, 0.285, 0.098);
    this.torso.add(backDecal);

    const chestDecalMat = this.createUniformDecalMat(
      '#c81e24',
      [{ text: 'HUST', y: 0.52, font: '800 84px "Segoe UI", sans-serif' }],
      0xc81e24,
    );
    const chestDecal = new THREE.Mesh(this.trackGeom(new THREE.PlaneGeometry(0.072, 0.032)), chestDecalMat);
    chestDecal.position.set(-0.056, 0.305, -0.098);
    chestDecal.rotation.y = Math.PI;
    this.torso.add(chestDecal);

    // Head + smooth neck + hair cap (total crown height ~1.48-1.50m)
    this.head.position.set(0, 0.43, 0);
    this.torso.add(this.head);

    const neck = new THREE.Mesh(
      this.trackGeom(new THREE.CylinderGeometry(0.044, 0.052, 0.075, 12)),
      skinMat,
    );
    neck.position.set(0, 0.025, 0);
    const cranium = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.102, 16, 12)), skinMat);
    cranium.position.set(0, 0.142, 0);
    cranium.scale.set(0.94, 1.05, 0.98);
    const hairCap = new THREE.Mesh(
      this.trackGeom(new THREE.SphereGeometry(0.108, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.60)),
      hairMat,
    );
    hairCap.position.set(0, 0.155, 0.012);
    hairCap.rotation.x = 0.22;
    this.head.add(neck, cranium, hairCap);

    // Circular HUST crest badge material for left sleeve
    const sleeveCrestMat = this.createCrestDecalMat();

    // Seamless articulated arms (shoulder cap -> tapered upper sleeve -> elbow -> forearm + white cuff + hand)
    const buildArm = (armGroup: THREE.Group, forearmGroup: THREE.Group, xOffset: number, isLeft: boolean) => {
      armGroup.position.set(xOffset, 0.365, 0);
      this.torso.add(armGroup);

      const shoulderCap = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.052, 12, 10)), redJacketMat);
      const upperGeom = this.trackGeom(
        makeProfileGeometry(
          [
            [0.0, -0.225],
            [0.041, -0.215],
            [0.044, -0.10],
            [0.050, 0.0],
            [0.0, 0.02],
          ],
          12,
        ),
      );
      const upper = new THREE.Mesh(upperGeom, redJacketMat);
      const elbowCap = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.040, 10, 8)), redJacketMat);
      elbowCap.position.set(0, -0.215, 0);
      armGroup.add(shoulderCap, upper, elbowCap);

      if (isLeft) {
        const crest = new THREE.Mesh(this.trackGeom(new THREE.CircleGeometry(0.026, 16)), sleeveCrestMat);
        crest.position.set(-0.047, -0.095, 0);
        crest.rotation.y = -Math.PI * 0.5;
        armGroup.add(crest);
      }

      forearmGroup.position.set(0, -0.215, 0);
      armGroup.add(forearmGroup);

      const lowerGeom = this.trackGeom(
        makeProfileGeometry(
          [
            [0.0, -0.195],
            [0.032, -0.185],
            [0.036, -0.09],
            [0.040, 0.0],
            [0.0, 0.015],
          ],
          12,
        ),
      );
      const lower = new THREE.Mesh(lowerGeom, redJacketMat);
      const cuff = new THREE.Mesh(
        this.trackGeom(new THREE.CylinderGeometry(0.034, 0.032, 0.022, 12)),
        whiteTrimMat,
      );
      cuff.position.set(0, -0.18, 0);
      const hand = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.034, 10, 8)), skinMat);
      hand.position.set(0, -0.215, 0);
      forearmGroup.add(lower, cuff, hand);
    };
    buildArm(this.leftArm, this.leftForearm, -0.158, true);
    buildArm(this.rightArm, this.rightForearm, 0.158, false);

    // Seamless articulated legs (navy HUST gym track pants + white outer stripes + left-thigh HUST mark)
    const pantsLogoMat = this.createUniformDecalMat(
      '#13223b',
      [{ text: 'HUST', y: 0.52, font: '800 84px "Segoe UI", sans-serif' }],
      0x13223b,
    );

    const buildLeg = (legGroup: THREE.Group, shinGroup: THREE.Group, xOffset: number, isLeft: boolean) => {
      const sideSign = isLeft ? -1 : 1;
      legGroup.position.set(xOffset, -0.02, 0);
      this.pelvis.add(legGroup);

      const hipSocket = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.056, 12, 10)), navyPantsMat);
      const thighGeom = this.trackGeom(
        makeProfileGeometry(
          [
            [0.0, -0.335],
            [0.046, -0.325],
            [0.052, -0.16],
            [0.058, 0.0],
            [0.0, 0.02],
          ],
          12,
        ),
      );
      const thigh = new THREE.Mesh(thighGeom, navyPantsMat);
      const kneeCap = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.045, 10, 8)), navyPantsMat);
      kneeCap.position.set(0, -0.325, 0);
      const thighStripe = new THREE.Mesh(
        this.trackGeom(new THREE.BoxGeometry(0.014, 0.31, 0.022)),
        whiteTrimMat,
      );
      thighStripe.position.set(sideSign * 0.050, -0.165, 0);
      legGroup.add(hipSocket, thigh, kneeCap, thighStripe);

      if (isLeft) {
        const legMark = new THREE.Mesh(this.trackGeom(new THREE.PlaneGeometry(0.046, 0.022)), pantsLogoMat);
        legMark.position.set(0, -0.11, -0.056);
        legMark.rotation.y = Math.PI;
        legGroup.add(legMark);
      }

      shinGroup.position.set(0, -0.325, 0);
      legGroup.add(shinGroup);

      const shinGeom = this.trackGeom(
        makeProfileGeometry(
          [
            [0.0, -0.315],
            [0.036, -0.305],
            [0.040, -0.15],
            [0.045, 0.0],
            [0.0, 0.015],
          ],
          12,
        ),
      );
      const shin = new THREE.Mesh(shinGeom, navyPantsMat);
      const shinStripe = new THREE.Mesh(
        this.trackGeom(new THREE.BoxGeometry(0.014, 0.295, 0.020)),
        whiteTrimMat,
      );
      shinStripe.position.set(sideSign * 0.041, -0.155, 0);
      const shoe = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.084, 0.058, 0.172)), shoeMat);
      shoe.position.set(0, -0.345, -0.032);
      const shoeAccent = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.088, 0.022, 0.125)), redJacketMat);
      shoeAccent.position.set(0, -0.332, -0.016);
      shinGroup.add(shin, shinStripe, shoe, shoeAccent);
    };
    buildLeg(this.leftLeg, this.leftShin, -0.072, true);
    buildLeg(this.rightLeg, this.rightShin, 0.072, false);
  }

  private createUniformDecalMat(
    bgHex: string,
    lines: { text: string; y: number; font: string }[],
    fallbackHex: number,
  ): THREE.MeshStandardMaterial {
    if (typeof document === 'undefined') {
      return this.trackMat(new THREE.MeshStandardMaterial({ color: fallbackHex, roughness: 0.55 }));
    }
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const line of lines) {
        ctx.font = line.font;
        ctx.fillText(line.text, canvas.width * 0.5, canvas.height * line.y, canvas.width - 28);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52 }));
  }

  private createCrestDecalMat(): THREE.MeshStandardMaterial {
    if (typeof document === 'undefined') {
      return this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
    }
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#c81e24';
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(64, 64, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(46, 36, 36, 42);
      ctx.fillStyle = '#c81e24';
      ctx.font = '700 18px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BK', 64, 58);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px "Segoe UI", sans-serif';
      ctx.fillText('1956', 64, 96);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  }

  private trackGeom<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  /**
   * Update articulated limb poses smoothly for all 8+ game animation states.
   */
  update(input: PlayerAnimInput, dt: number) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.idleTime += safeDt;

    // Update contact shadow position & fade based on jump height above floor
    const airH = Math.max(0, input.airHeight);
    this.shadowDisc.position.y = -airH + 0.022;
    const shadowScale = Math.max(0.45, 1 - airH * 0.32);
    this.shadowDisc.scale.set(shadowScale, shadowScale, 1);
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.26 - airH * 0.12);

    // Target joint values
    let pelvisY = STAND_PELVIS_Y;
    let torsoPitch = 0;
    let torsoRoll = 0;
    let torsoYaw = 0;
    let headPitch = 0;
    let headYaw = 0;

    let lLegX = 0;
    let rLegX = 0;
    let lKneeX = 0;
    let rKneeX = 0;

    let lArmX = 0;
    let rArmX = 0;
    let lArmZ = 0.08;
    let rArmZ = -0.08;
    let lElbowX = 0.12;
    let rElbowX = 0.12;

    const rate = 15;

    switch (input.state) {
      case 'idle': {
        const breath = Math.sin(this.idleTime * 2.4);
        pelvisY = STAND_PELVIS_Y + breath * 0.010;
        torsoPitch = breath * 0.015;
        lArmX = Math.sin(this.idleTime * 1.4) * 0.04;
        rArmX = -Math.sin(this.idleTime * 1.4) * 0.04;
        headYaw = Math.sin(this.idleTime * 0.7) * 0.08;
        break;
      }

      case 'walk':
      case 'run': {
        const isRun = input.state === 'run';
        const freq = isRun ? 11.8 : Math.max(6.2, input.speed * 2.5);
        this.phase += safeDt * freq;
        const s = Math.sin(this.phase);
        const c = Math.cos(this.phase);
        const amp = isRun ? 0.88 : Math.min(0.62, 0.28 + input.speed * 0.10);

        pelvisY = STAND_PELVIS_Y + Math.abs(c) * (isRun ? 0.055 : 0.032) - (isRun ? 0.025 : 0.008);
        torsoPitch = isRun ? -0.24 : -0.07;
        torsoYaw = -s * (isRun ? 0.14 : 0.07);
        headPitch = -torsoPitch * 0.65;

        lLegX = s * amp;
        rLegX = -s * amp;
        lKneeX = -Math.max(0, -c) * (isRun ? 1.15 : 0.65) - (isRun ? 0.12 : 0.04);
        rKneeX = -Math.max(0, c) * (isRun ? 1.15 : 0.65) - (isRun ? 0.12 : 0.04);

        lArmX = -s * amp * (isRun ? 1.05 : 0.78);
        rArmX = s * amp * (isRun ? 1.05 : 0.78);
        lElbowX = isRun ? 1.15 + Math.max(0, -s) * 0.35 : 0.28 + Math.max(0, -s) * 0.25;
        rElbowX = isRun ? 1.15 + Math.max(0, s) * 0.35 : 0.28 + Math.max(0, s) * 0.25;
        lArmZ = isRun ? 0.14 : 0.08;
        rArmZ = isRun ? -0.14 : -0.08;
        break;
      }

      case 'climb': {
        this.phase += safeDt * Math.max(7.2, input.speed * 3.1);
        const s = Math.sin(this.phase);
        const c = Math.cos(this.phase);
        pelvisY = STAND_PELVIS_Y + Math.abs(c) * 0.040 - 0.025;
        torsoPitch = -0.18;
        headPitch = 0.12;

        // Higher alternating knee lifts when ascending/descending stairs
        lLegX = Math.max(-0.25, s * 0.78 + 0.22);
        rLegX = Math.max(-0.25, -s * 0.78 + 0.22);
        lKneeX = -Math.max(0.15, (s + 0.5) * 0.85);
        rKneeX = -Math.max(0.15, (-s + 0.5) * 0.85);

        lArmX = -s * 0.58 + 0.15;
        rArmX = s * 0.58 + 0.15;
        lElbowX = 0.65;
        rElbowX = 0.65;
        break;
      }

      case 'jump_up':
      case 'airborne': {
        const up = input.state === 'jump_up';
        pelvisY = STAND_PELVIS_Y + (up ? 0.05 : 0.02);
        torsoPitch = up ? -0.12 : -0.06;
        lLegX = up ? 0.52 : 0.32;
        rLegX = up ? -0.24 : 0.16;
        lKneeX = up ? -0.82 : -0.58;
        rKneeX = up ? -0.45 : -0.48;
        lArmX = up ? 0.85 : 0.42;
        rArmX = up ? 0.65 : 0.42;
        lArmZ = 0.38;
        rArmZ = -0.38;
        lElbowX = 0.55;
        rElbowX = 0.55;
        break;
      }

      case 'land': {
        pelvisY = STAND_PELVIS_Y - 0.11;
        torsoPitch = -0.22;
        lLegX = 0.36;
        rLegX = 0.36;
        lKneeX = -0.72;
        rKneeX = -0.72;
        lArmX = -0.25;
        rArmX = -0.25;
        lArmZ = 0.22;
        rArmZ = -0.22;
        lElbowX = 0.45;
        rElbowX = 0.45;
        break;
      }

      case 'sit_bench':
      case 'sit_step': {
        const isBench = input.state === 'sit_bench';
        const breath = Math.sin(this.idleTime * 2.0);
        pelvisY = Math.max(0.24, input.seatOffsetY / 1.13) + breath * 0.008;
        torsoPitch = isBench ? 0.12 : -0.10;
        headPitch = isBench ? -0.06 : 0.05;
        headYaw = Math.sin(this.idleTime * 0.55) * 0.14;
        // Thighs forward (-Z), shins hanging straight down
        lLegX = 1.46;
        rLegX = 1.46;
        lKneeX = isBench ? -1.42 : -1.28;
        rKneeX = isBench ? -1.42 : -1.28;
        // Hands resting comfortably on thighs / knees
        lArmX = isBench ? 0.52 : 0.68;
        rArmX = isBench ? 0.52 : 0.68;
        lArmZ = 0.10;
        rArmZ = -0.10;
        lElbowX = isBench ? 0.72 : 0.58;
        rElbowX = isBench ? 0.72 : 0.58;
        break;
      }

      case 'bump_wall': {
        const p = Math.sin(Math.min(1, input.bumpProgress) * Math.PI);
        pelvisY = STAND_PELVIS_Y - 0.035 * p;
        torsoPitch = 0.20 * p;
        headYaw = 0.22 * Math.sin(input.bumpProgress * Math.PI * 2);
        lArmX = 1.15 * p;
        rArmX = 1.15 * p;
        lArmZ = 0.18 * p;
        rArmZ = -0.18 * p;
        lElbowX = 0.75 * p + 0.15;
        rElbowX = 0.75 * p + 0.15;
        lLegX = -0.18 * p;
        rLegX = 0.22 * p;
        lKneeX = -0.25 * p;
        rKneeX = -0.25 * p;
        break;
      }

      case 'bump_agent': {
        const p = Math.sin(Math.min(1, input.bumpProgress) * Math.PI);
        const dir = input.bumpDirLocalX >= 0 ? 1 : -1;
        pelvisY = STAND_PELVIS_Y - 0.06 * p;
        torsoPitch = 0.26 * p;
        torsoRoll = -dir * 0.24 * p;
        torsoYaw = dir * 0.30 * p;
        headYaw = -dir * 0.25 * p;
        lArmX = 0.95 * p;
        rArmX = 0.80 * p;
        lArmZ = 0.45 * p;
        rArmZ = -0.45 * p;
        lElbowX = 0.95 * p;
        rElbowX = 0.95 * p;
        lLegX = -0.25 * p;
        rLegX = 0.32 * p;
        lKneeX = -0.35 * p;
        rKneeX = -0.35 * p;
        break;
      }
    }

    const r = input.state === 'bump_wall' || input.state === 'bump_agent' ? 24 : rate;
    this.pelvis.position.y = damp(this.pelvis.position.y, pelvisY, r, safeDt);
    this.torso.rotation.x = damp(this.torso.rotation.x, torsoPitch, r, safeDt);
    this.torso.rotation.z = damp(this.torso.rotation.z, torsoRoll, r, safeDt);
    this.torso.rotation.y = damp(this.torso.rotation.y, torsoYaw, r, safeDt);
    this.head.rotation.x = damp(this.head.rotation.x, headPitch, r, safeDt);
    this.head.rotation.y = damp(this.head.rotation.y, headYaw, r, safeDt);

    this.leftLeg.rotation.x = damp(this.leftLeg.rotation.x, lLegX, r, safeDt);
    this.rightLeg.rotation.x = damp(this.rightLeg.rotation.x, rLegX, r, safeDt);
    this.leftShin.rotation.x = damp(this.leftShin.rotation.x, lKneeX, r, safeDt);
    this.rightShin.rotation.x = damp(this.rightShin.rotation.x, rKneeX, r, safeDt);

    this.leftArm.rotation.x = damp(this.leftArm.rotation.x, lArmX, r, safeDt);
    this.rightArm.rotation.x = damp(this.rightArm.rotation.x, rArmX, r, safeDt);
    this.leftArm.rotation.z = damp(this.leftArm.rotation.z, lArmZ, r, safeDt);
    this.rightArm.rotation.z = damp(this.rightArm.rotation.z, rArmZ, r, safeDt);
    this.leftForearm.rotation.x = damp(this.leftForearm.rotation.x, lElbowX, r, safeDt);
    this.rightForearm.rotation.x = damp(this.rightForearm.rotation.x, rElbowX, r, safeDt);
  }

  dispose() {
    this.group.removeFromParent();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
