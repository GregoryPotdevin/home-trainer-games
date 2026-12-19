import * as THREE from 'three';
import { damp } from '../shared/stage';

export interface ExplorerSystem {
  root: THREE.Group;
  update: (
    dt: number,
    time: number,
    speed: number,
    yHeight: number,
    sliding: boolean,
    stumble: number,
  ) => void;
}

/**
 * Stylized adventure explorer (rounded proportions, fedora with ribbon, leather vest,
 * billowing crimson scarf, expedition backpack with bedroll & canteen, coiled whip,
 * articulated knees & elbows, laced explorer boots).
 * Oriented facing -Z (away from chase camera).
 */
export function createExplorer(): ExplorerSystem {
  const root = new THREE.Group();

  // Warm stylized materials
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xe6d3ad, roughness: 0.78 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x6f4325, roughness: 0.68 });
  const leatherDarkMat = new THREE.MeshStandardMaterial({ color: 0x452714, roughness: 0.62 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x6d5a3b, roughness: 0.88 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 0.52 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e140d, roughness: 0.92 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xebb991, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x4e2d18, roughness: 0.82 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.72 });
  const hatBandMat = new THREE.MeshStandardMaterial({ color: 0x26150b, roughness: 0.55 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd63b2f, roughness: 0.72, side: THREE.DoubleSide });
  const bedrollMat = new THREE.MeshStandardMaterial({ color: 0x4c6b48, roughness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdca84a, metalness: 0.82, roughness: 0.28 });
  const canteenMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.7, roughness: 0.35 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x8a5832, roughness: 0.76 });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.96;
  root.add(bodyPivot);

  // ---------- HIPS / PELVIS ----------
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.16, 6, 12), pantsMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.y = 0.04;
  pelvis.scale.set(0.95, 1, 0.82);
  bodyPivot.add(pelvis);

  // Leather utility belt + brass buckle + side pouch
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.09, 16), leatherDarkMat);
  belt.position.y = 0.14;
  belt.scale.set(1.06, 1, 0.82);
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.04), brassMat);
  buckle.position.set(0, 0.14, -0.205);
  bodyPivot.add(buckle);

  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.12), packMat);
  pouch.position.set(-0.26, 0.1, 0.03);
  bodyPivot.add(pouch);

  // Coiled explorer whip clipped to right hip
  const whip = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.12 - i * 0.014, 0.016, 8, 18), leatherDarkMat);
    coil.position.z = i * 0.022;
    whip.add(coil);
  }
  const whipStrap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.06), brassMat);
  whipStrap.position.set(0, 0.12, 0.02);
  whip.add(whipStrap);
  whip.position.set(0.27, 0.08, 0.05);
  whip.rotation.y = Math.PI / 2 - 0.15;
  bodyPivot.add(whip);

  // ---------- TORSO (tapered chest + open vest + satchel strap) ----------
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.16;
  bodyPivot.add(torsoPivot);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.34, 8, 14), shirtMat);
  chest.position.y = 0.32;
  chest.scale.set(1.08, 1.0, 0.78);
  torsoPivot.add(chest);

  // Open leather vest panels (back + two sides)
  const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.12), vestMat);
  vestBack.position.set(0, 0.31, 0.12);
  torsoPivot.add(vestBack);

  for (const s of [-1, 1]) {
    const vestSide = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.34), vestMat);
    vestSide.position.set(s * 0.18, 0.31, 0.0);
    torsoPivot.add(vestSide);

    const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), shirtMat);
    shoulderPad.position.set(s * 0.28, 0.48, 0);
    shoulderPad.scale.set(1.05, 0.85, 0.92);
    torsoPivot.add(shoulderPad);
  }

  // Diagonal crossbody leather strap
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 20), leatherDarkMat);
  strap.position.set(0, 0.32, 0);
  strap.rotation.set(0.12, 0, 0.72);
  strap.scale.set(0.95, 1.15, 0.65);
  torsoPivot.add(strap);

  // Shirt collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.035, 8, 16), shirtMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.58;
  torsoPivot.add(collar);

  // ---------- BACKPACK (with bedroll, flap, brass clasps, canteen) ----------
  const pack = new THREE.Group();
  pack.position.set(0, 0.31, 0.26);
  torsoPivot.add(pack);

  const packBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.22, 8, 12), packMat);
  packBody.scale.set(1.08, 1.0, 0.68);
  pack.add(packBody);

  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.18, 0.21), vestMat);
  packFlap.position.set(0, 0.14, 0.04);
  packFlap.rotation.x = 0.18;
  pack.add(packFlap);

  for (const s of [-1, 1]) {
    const pStrap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.03), leatherDarkMat);
    pStrap.position.set(s * 0.11, 0.04, 0.14);
    pack.add(pStrap);

    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.038), brassMat);
    clasp.position.set(s * 0.11, -0.02, 0.148);
    pack.add(clasp);

    // Shoulder harness wrapping forward over shoulders
    const harness = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.024, 6, 14, Math.PI * 1.15), leatherDarkMat);
    harness.position.set(s * 0.15, 0.08, -0.2);
    harness.rotation.y = Math.PI / 2;
    harness.rotation.z = 0.2;
    pack.add(harness);
  }

  // Rolled camping bedroll strapped across the top of the backpack
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.48, 14), bedrollMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.28, 0.02);
  pack.add(bedroll);

  for (const s of [-1, 1]) {
    const bTie = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14), leatherDarkMat);
    bTie.rotation.z = Math.PI / 2;
    bTie.position.set(s * 0.14, 0.28, 0.02);
    pack.add(bTie);
  }

  // Metal water canteen hanging on left side of backpack
  const canteen = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 14), canteenMat);
  canteen.rotation.z = Math.PI / 2;
  canteen.position.set(-0.22, -0.02, 0.02);
  pack.add(canteen);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), brassMat);
  cap.position.set(-0.22, 0.065, 0.02);
  pack.add(cap);

  // ---------- HEAD, HAIR, FEDORA & SCARF ----------
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.12, 10), skinMat);
  neck.position.y = 0.62;
  torsoPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.8;
  torsoPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 16), skinMat);
  head.scale.set(0.95, 1.06, 0.98);
  headGroup.add(head);

  // Ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), skinMat);
    ear.position.set(s * 0.185, -0.01, 0.01);
    ear.scale.set(0.55, 0.95, 0.7);
    headGroup.add(ear);
  }

  // Hair volume at back & sides peeking under fedora
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), hairMat);
  hairBack.position.set(0, 0.01, 0.05);
  hairBack.scale.set(1.02, 0.88, 0.96);
  headGroup.add(hairBack);
  for (let i = -2; i <= 2; i++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 6), hairMat);
    tuft.position.set(i * 0.072, -0.07, 0.165);
    tuft.rotation.x = 0.55;
    tuft.rotation.z = i * 0.18;
    headGroup.add(tuft);
  }

  // Expressive face (facing -Z)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
  nose.position.set(0, -0.02, -0.195);
  headGroup.add(nose);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e140e });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eye.position.set(s * 0.068, 0.02, -0.175);
    headGroup.add(eye);
  }

  // Sculpted Adventure Fedora
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.115, 0.0);
  hatGroup.rotation.x = 0.08;
  hatGroup.rotation.z = -0.04; // playful jaunty tilt!
  headGroup.add(hatGroup);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.028, 24), hatMat);
  brim.scale.set(0.92, 1, 1.12);
  hatGroup.add(brim);

  // Curved crown (pinched front-to-back like classic adventure fedora)
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.215, 0.19, 18), hatMat);
  crown.position.y = 0.095;
  crown.scale.set(0.9, 1.0, 1.08);
  hatGroup.add(crown);

  const crownTop = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 10), hatMat);
  crownTop.position.set(0, 0.16, 0.01);
  crownTop.scale.set(0.86, 0.45, 1.06);
  hatGroup.add(crownTop);

  // Dark leather hat ribbon band
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.212, 0.042, 20), hatBandMat);
  hatBand.position.y = 0.028;
  hatBand.scale.set(0.92, 1, 1.1);
  hatGroup.add(hatBand);

  // Flowing Crimson Adventure Scarf (3 articulated trailing segments!)
  const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.045, 8, 18), scarfMat);
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.y = 0.59;
  torsoPivot.add(scarfCollar);

  const scarfSegments: THREE.Group[] = [];
  let parentScarf: THREE.Object3D = torsoPivot;
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Group();
    if (i === 0) seg.position.set(0.06, 0.57, 0.15);
    else seg.position.set(0, 0, 0.24);
    const w = 0.14 - i * 0.02;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.024, 0.28), scarfMat);
    tail.position.z = 0.13;
    seg.add(tail);
    parentScarf.add(seg);
    scarfSegments.push(seg);
    parentScarf = seg;
  }

  // ---------- ARTICULATED ARMS (Shoulder -> Elbow -> Hand/Glove) ----------
  interface ArmRig {
    shoulder: THREE.Group;
    elbow: THREE.Group;
  }
  const makeArm = (side: -1 | 1): ArmRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 0.46, 0);
    torsoPivot.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.2, 6, 10), shirtMat);
    upper.position.y = -0.14;
    shoulder.add(upper);

    // Rolled shirt cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.075, 0.05, 10), shirtMat);
    cuff.position.y = -0.25;
    shoulder.add(cuff);

    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.19, 6, 10), skinMat);
    fore.position.y = -0.13;
    elbow.add(fore);

    // Leather fingerless adventure glove + fist
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), leatherDarkMat);
    glove.position.y = -0.26;
    elbow.add(glove);

    return { shoulder, elbow };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // ---------- ARTICULATED LEGS (Hip -> Knee -> Boot) ----------
  interface LegRig {
    hip: THREE.Group;
    knee: THREE.Group;
  }
  const makeLeg = (side: -1 | 1): LegRig => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, 0.0, 0);
    bodyPivot.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, 0.29, 6, 10), pantsMat);
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.26, 6, 10), pantsMat);
    shin.position.y = -0.18;
    knee.add(shin);

    // Boot cuff + leather boot + chunky explorer sole
    const bootTop = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.086, 0.15, 12), bootMat);
    bootTop.position.y = -0.34;
    knee.add(bootTop);

    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.14, 6, 10), bootMat);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(0, -0.45, -0.065);
    foot.scale.set(0.95, 1, 0.78);
    knee.add(foot);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.04, 0.26), soleMat);
    sole.position.set(0, -0.5, -0.065);
    knee.add(sole);

    return { hip, knee };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  let runPhase = 0;

  return {
    root,
    update: (dt, time, speed, yHeight, sliding, stumble) => {
      runPhase += dt * (4.6 + speed * 0.56);
      const sw = Math.sin(runPhase);
      const cw = Math.cos(runPhase);
      const inAir = yHeight > 0.06;

      root.position.set(0, yHeight, 0);

      // Whole-body pitch & athletic bounce (torso points +Y: negative X leans forward toward -Z, positive leans back)
      const targetBodyPitch = sliding ? 1.08 : inAir ? -0.18 : -0.16 - speed * 0.005;
      bodyPivot.rotation.x = damp(bodyPivot.rotation.x, targetBodyPitch, 11, dt);
      bodyPivot.rotation.y = damp(bodyPivot.rotation.y, sliding ? 0.28 : inAir ? 0.1 : sw * 0.12, 10, dt);
      bodyPivot.rotation.z = damp(bodyPivot.rotation.z, stumble > 0 ? Math.sin(time * 36) * 0.16 : cw * 0.045, 10, dt);

      const bob = inAir || sliding ? 0 : Math.abs(cw) * 0.085;
      bodyPivot.position.y = damp(bodyPivot.position.y, sliding ? 0.34 : 0.96, 12, dt) + bob;

      // Subtle counter-twist on torso for natural athletic sprint
      torsoPivot.rotation.y = damp(torsoPivot.rotation.y, sliding ? -0.22 : inAir ? -0.1 : -sw * 0.18, 10, dt);
      headGroup.rotation.x = damp(headGroup.rotation.x, sliding ? -0.78 : 0.14, 10, dt);

      // Right-hand rule for limbs hanging along -Y while facing -Z:
      //   rotation.x > 0 -> swings limb FORWARD (-Z)
      //   rotation.x < 0 -> swings limb BACKWARD (+Z)
      // Therefore: KNEES always <= 0 (bend back), ELBOWS always >= 0 (bend forward)!
      if (inAir) {
        // Heroic tucked leap
        legL.hip.rotation.x = 1.05;
        legL.knee.rotation.x = -1.1;
        legR.hip.rotation.x = -0.55;
        legR.knee.rotation.x = -0.75;
        armL.shoulder.rotation.x = 1.85;
        armL.shoulder.rotation.z = -0.26;
        armL.elbow.rotation.x = 0.72;
        armR.shoulder.rotation.x = -0.6;
        armR.shoulder.rotation.z = 0.34;
        armR.elbow.rotation.x = 1.08;
      } else if (sliding) {
        // Classic low baseball slide (feet forward under lintel, torso leaning back)
        legL.hip.rotation.x = 0.25;
        legL.knee.rotation.x = -0.14;
        legR.hip.rotation.x = 0.65;
        legR.knee.rotation.x = -1.25;
        armL.shoulder.rotation.x = -0.45;
        armL.shoulder.rotation.z = -0.42;
        armL.elbow.rotation.x = 0.75;
        armR.shoulder.rotation.x = 0.35;
        armR.shoulder.rotation.z = 0.5;
        armR.elbow.rotation.x = 0.9;
      } else {
        // Energetic forward sprint cycle with anatomically accurate knee/elbow flexion
        const stride = sw * 0.9;
        legL.hip.rotation.x = stride;
        legR.hip.rotation.x = -stride;
        legL.knee.rotation.x = -(0.12 + Math.max(0, cw) * 0.95 + Math.max(0, -sw) * 0.35);
        legR.knee.rotation.x = -(0.12 + Math.max(0, -cw) * 0.95 + Math.max(0, sw) * 0.35);

        armL.shoulder.rotation.x = -stride * 0.92;
        armR.shoulder.rotation.x = stride * 0.92;
        armL.shoulder.rotation.z = -0.14;
        armR.shoulder.rotation.z = 0.14;
        armL.elbow.rotation.x = 1.2 + Math.max(0, -sw) * 0.45;
        armR.elbow.rotation.x = 1.2 + Math.max(0, sw) * 0.45;
      }

      // Billowing crimson scarf physics!
      const wind = clampSpeed(speed);
      scarfSegments.forEach((seg, i) => {
        const wave = Math.sin(time * (11 + wind * 0.4) - i * 1.15);
        seg.rotation.x = -0.08 + wave * (0.12 + i * 0.08) + (inAir ? -0.25 : 0);
        seg.rotation.y = Math.cos(time * 8.5 - i * 1.3) * (0.14 + i * 0.09);
      });

      // Slight whip sway on hip
      whip.rotation.x = sw * 0.18;
    },
  };
}

function clampSpeed(s: number): number {
  return Math.max(0, Math.min(28, s));
}
