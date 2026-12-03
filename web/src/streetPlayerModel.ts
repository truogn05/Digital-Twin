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

const STAND_PELVIS_Y = 0.84;

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/**
 * Hierarchical articulated 3D student avatar in iconic HUST red for Street Exploration Mode.
 * Local convention: feet at y = 0, forward = -Z, right = +X.
 */
export class StreetPlayerAvatar {
  readonly group = new THREE.Group();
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

  private phase = 0;
  private idleTime = 0;

  constructor() {
    this.group.name = 'street-player-avatar';

    const redJacketMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.52, metalness: 0.04 }));
    const redAccentMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55 }));
    const whiteTrimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
    const pantsMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 }));
    const skinMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 }));
    const hairMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.82 }));
    const bagMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.78 }));
    const shoeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 }));
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.28, depthWrite: false }),
    );

    // Ground contact drop shadow
    const shadowGeom = this.trackGeom(new THREE.CircleGeometry(0.32, 18));
    shadowGeom.rotateX(-Math.PI / 2);
    this.shadowDisc = new THREE.Mesh(shadowGeom, shadowMat);
    this.shadowDisc.position.y = 0.025;
    this.group.add(this.shadowDisc);

    // Pelvis root
    this.pelvis.position.set(0, STAND_PELVIS_Y, 0);
    this.group.add(this.pelvis);

    const hipMesh = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.32, 0.14, 0.20)), pantsMat);
    this.pelvis.add(hipMesh);

    // Torso (red HUST jacket + subtle white chest band + dark student backpack)
    this.torso.position.set(0, 0.06, 0);
    this.pelvis.add(this.torso);

    const chest = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.38, 0.46, 0.22)), redJacketMat);
    chest.position.set(0, 0.25, 0);
    const chestStripe = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.39, 0.055, 0.228)), whiteTrimMat);
    chestStripe.position.set(0, 0.34, 0);
    const collar = new THREE.Mesh(this.trackGeom(new THREE.CylinderGeometry(0.085, 0.11, 0.07, 12)), redAccentMat);
    collar.position.set(0, 0.50, 0);
    const backpack = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.28, 0.36, 0.13)), bagMat);
    backpack.position.set(0, 0.26, 0.165);
    const bagPocket = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.22, 0.14, 0.04)), redAccentMat);
    bagPocket.position.set(0, 0.17, 0.235);
    this.torso.add(chest, chestStripe, collar, backpack, bagPocket);

    // Head + hair + neck
    this.head.position.set(0, 0.53, 0);
    this.torso.add(this.head);

    const neck = new THREE.Mesh(this.trackGeom(new THREE.CylinderGeometry(0.055, 0.062, 0.07, 10)), skinMat);
    neck.position.set(0, 0.03, 0);
    const cranium = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.125, 14, 12)), skinMat);
    cranium.position.set(0, 0.16, 0);
    cranium.scale.set(0.95, 1.04, 0.98);
    const hairCap = new THREE.Mesh(
      this.trackGeom(new THREE.SphereGeometry(0.131, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)),
      hairMat,
    );
    hairCap.position.set(0, 0.175, 0.015);
    hairCap.rotation.x = 0.22;
    this.head.add(neck, cranium, hairCap);

    // Helper to build articulated arms (shoulder -> upper sleeve -> elbow -> forearm + hand)
    const buildArm = (armGroup: THREE.Group, forearmGroup: THREE.Group, xOffset: number) => {
      armGroup.position.set(xOffset, 0.43, 0);
      this.torso.add(armGroup);

      const shoulderCap = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.068, 10, 8)), redJacketMat);
      const upper = new THREE.Mesh(this.trackGeom(new THREE.CylinderGeometry(0.056, 0.050, 0.27, 10)), redJacketMat);
      upper.position.set(0, -0.135, 0);
      armGroup.add(shoulderCap, upper);

      forearmGroup.position.set(0, -0.27, 0);
      armGroup.add(forearmGroup);

      const lower = new THREE.Mesh(this.trackGeom(new THREE.CylinderGeometry(0.048, 0.040, 0.25, 10)), redJacketMat);
      lower.position.set(0, -0.125, 0);
      const hand = new THREE.Mesh(this.trackGeom(new THREE.SphereGeometry(0.044, 8, 8)), skinMat);
      hand.position.set(0, -0.265, 0);
      forearmGroup.add(lower, hand);
    };
    buildArm(this.leftArm, this.leftForearm, -0.235);
    buildArm(this.rightArm, this.rightForearm, 0.235);

    // Helper to build articulated legs (hip -> thigh -> knee -> shin + sneaker)
    const buildLeg = (legGroup: THREE.Group, shinGroup: THREE.Group, xOffset: number) => {
      legGroup.position.set(xOffset, -0.02, 0);
      this.pelvis.add(legGroup);

      const thigh = new THREE.Mesh(this.trackGeom(new THREE.CylinderGeometry(0.072, 0.060, 0.40, 10)), pantsMat);
      thigh.position.set(0, -0.20, 0);
      legGroup.add(thigh);

      shinGroup.position.set(0, -0.40, 0);
      legGroup.add(shinGroup);

      const shin = new THREE.Mesh(this.trackGeom(new THREE.CylinderGeometry(0.056, 0.046, 0.37, 10)), pantsMat);
      shin.position.set(0, -0.185, 0);
      const shoe = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.105, 0.075, 0.21)), shoeMat);
      shoe.position.set(0, -0.385, -0.04);
      const shoeAccent = new THREE.Mesh(this.trackGeom(new THREE.BoxGeometry(0.11, 0.028, 0.14)), redJacketMat);
      shoeAccent.position.set(0, -0.37, -0.02);
      shinGroup.add(shin, shoe, shoeAccent);
    };
    buildLeg(this.leftLeg, this.leftShin, -0.10);
    buildLeg(this.rightLeg, this.rightShin, 0.10);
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
    this.shadowDisc.position.y = -airH + 0.025;
    const shadowScale = Math.max(0.45, 1 - airH * 0.32);
    this.shadowDisc.scale.set(shadowScale, shadowScale, 1);
    (this.shadowDisc.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.28 - airH * 0.12);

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
        pelvisY = STAND_PELVIS_Y + breath * 0.012;
        torsoPitch = breath * 0.015;
        lArmX = Math.sin(this.idleTime * 1.4) * 0.04;
        rArmX = -Math.sin(this.idleTime * 1.4) * 0.04;
        headYaw = Math.sin(this.idleTime * 0.7) * 0.08;
        break;
      }

      case 'walk':
      case 'run': {
        const isRun = input.state === 'run';
        const freq = isRun ? 11.2 : Math.max(6.2, input.speed * 2.5);
        this.phase += safeDt * freq;
        const s = Math.sin(this.phase);
        const c = Math.cos(this.phase);
        const amp = isRun ? 0.85 : Math.min(0.62, 0.28 + input.speed * 0.10);

        pelvisY = STAND_PELVIS_Y + Math.abs(c) * (isRun ? 0.065 : 0.038) - (isRun ? 0.03 : 0.01);
        torsoPitch = isRun ? -0.22 : -0.07;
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
        pelvisY = STAND_PELVIS_Y + Math.abs(c) * 0.045 - 0.03;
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
        pelvisY = STAND_PELVIS_Y + (up ? 0.06 : 0.02);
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
        pelvisY = STAND_PELVIS_Y - 0.13;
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
        pelvisY = Math.max(0.32, input.seatOffsetY) + breath * 0.008;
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
        pelvisY = STAND_PELVIS_Y - 0.04 * p;
        torsoPitch = 0.20 * p; // slight recoil backward
        headYaw = 0.22 * Math.sin(input.bumpProgress * Math.PI * 2);
        // Both hands brace forward against the wall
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
        pelvisY = STAND_PELVIS_Y - 0.07 * p;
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
  }
}
