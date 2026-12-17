import * as THREE from 'three';
import {
  GIFT_PALETTES,
  KID_BEANIE_COLORS,
  KID_COAT_COLORS,
  clamp,
  damp,
} from './constants';

export type KidState = 'chasing' | 'diving' | 'celebrating' | 'safe_celebrate';

interface KidEntity {
  id: number;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  pomPom: THREE.Mesh;
  heldGift: THREE.Group;
  baseX: number;
  rowZ: number;
  phaseOffset: number;
  strideSpeed: number;
  scale: number;
  state: KidState;
  stateTimer: number;
  extraBackZ: number;
  xPos: number;
  zPos: number;
  yPos: number;
  spinAngle: number;
}

export interface KidCatchResult {
  worldPos: THREE.Vector3;
  doveInSnow: boolean;
}

export interface KidsHordeSystem {
  group: THREE.Group;
  update: (
    dt: number,
    hordeFrontZ: number,
    hordeSpeedMps: number,
    isSafeZone: boolean,
    isCandySurge: boolean,
    dangerFactor: number,
    safeStopZ: number,
  ) => void;
  pickTargetKidId: (preferFront?: boolean) => number;
  getKidWorldPos: (kidId: number, out: THREE.Vector3) => THREE.Vector3;
  getKidHeadWorldPos: (kidId: number, out: THREE.Vector3) => THREE.Vector3;
  celebrateCatch: (kidId: number, isGolden: boolean) => KidCatchResult;
  getFrontChaserHeadPos: (out: THREE.Vector3) => THREE.Vector3 | null;
  getRandomSafeKidHeadPos: (out: THREE.Vector3) => THREE.Vector3 | null;
  reset: () => void;
  dispose: () => void;
}

const KID_COUNT = 24;

export function createKidsHordeSystem(): KidsHordeSystem {
  const group = new THREE.Group();
  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geoms.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Shared geometries for silky 60 FPS performance across 24 articulated kids
  const torsoGeo = regGeo(new THREE.CapsuleGeometry(0.21, 0.28, 6, 10));
  const headGeo = regGeo(new THREE.SphereGeometry(0.2, 12, 10));
  const beanieGeo = regGeo(
    new THREE.SphereGeometry(0.215, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
  );
  const beanieCuffGeo = regGeo(new THREE.TorusGeometry(0.205, 0.042, 8, 14));
  const pomGeo = regGeo(new THREE.SphereGeometry(0.072, 8, 8));
  const armGeo = regGeo(new THREE.CapsuleGeometry(0.062, 0.24, 5, 8));
  const mittenGeo = regGeo(new THREE.SphereGeometry(0.068, 8, 8));
  const legGeo = regGeo(new THREE.CapsuleGeometry(0.072, 0.22, 5, 8));
  const bootGeo = regGeo(new THREE.BoxGeometry(0.11, 0.09, 0.19));
  const scarfGeo = regGeo(new THREE.TorusGeometry(0.165, 0.045, 6, 12));
  const eyeGeo = regGeo(new THREE.SphereGeometry(0.024, 6, 6));
  const cheekGeo = regGeo(new THREE.SphereGeometry(0.036, 6, 6));
  const smileGeo = regGeo(new THREE.TorusGeometry(0.046, 0.012, 6, 10, Math.PI));
  const heldBoxGeo = regGeo(new THREE.BoxGeometry(0.26, 0.24, 0.26));
  const heldRibGeo = regGeo(new THREE.BoxGeometry(0.27, 0.25, 0.055));

  // Shared materials
  const skinTones = [0xffcfb3, 0xf6bc96, 0xd89b72, 0xffdcc4].map((c) =>
    regMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 })),
  );
  const coatMats = KID_COAT_COLORS.map((c) =>
    regMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, metalness: 0.03 })),
  );
  const beanieMats = KID_BEANIE_COLORS.map((c) =>
    regMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })),
  );
  const pantsMat = regMat(new THREE.MeshStandardMaterial({ color: 0x2c3c58, roughness: 0.85 }));
  const bootMat = regMat(new THREE.MeshStandardMaterial({ color: 0x45281a, roughness: 0.75 }));
  const whiteFluffMat = regMat(new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.92 }));
  const eyeMat = regMat(new THREE.MeshStandardMaterial({ color: 0x1a1a24, roughness: 0.2 }));
  const cheekMat = regMat(new THREE.MeshStandardMaterial({ color: 0xf27983, roughness: 0.65 }));
  const smileMat = regMat(new THREE.MeshStandardMaterial({ color: 0x8a2430, roughness: 0.5 }));
  const goldRibMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd257,
      roughness: 0.3,
      metalness: 0.65,
      emissive: 0x664400,
      emissiveIntensity: 0.3,
    }),
  );

  const kids: KidEntity[] = [];

  for (let i = 0; i < KID_COUNT; i++) {
    const row = Math.floor(i / 4); // 6 rows of 4 kids
    const col = i % 4;
    const jitterX = (((i * 37) % 11) - 5) * 0.08;
    const baseX = (col - 1.5) * 1.52 + (row % 2 === 0 ? 0.25 : -0.25) + jitterX;
    const rowZ = row * 1.55 + ((i * 19) % 7) * 0.14;
    const scale = 0.86 + ((i * 23) % 7) * 0.042;

    const coatMat = coatMats[i % coatMats.length];
    const beanieMat = beanieMats[(i * 3 + 1) % beanieMats.length];
    const skinMat = skinTones[i % skinTones.length];
    const giftColor = GIFT_PALETTES[i % GIFT_PALETTES.length].box;
    const heldBoxMat = regMat(
      new THREE.MeshStandardMaterial({ color: giftColor, roughness: 0.45, metalness: 0.1 }),
    );

    const root = new THREE.Group();
    root.scale.setScalar(scale);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.56;
    root.add(bodyPivot);

    // Puffy coat torso
    const torso = new THREE.Mesh(torsoGeo, coatMat);
    torso.position.y = 0.18;
    bodyPivot.add(torso);

    // Cozy scarf around neck
    const scarf = new THREE.Mesh(scarfGeo, beanieMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.41;
    bodyPivot.add(scarf);

    // Head + cheerful cartoon face
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.62;
    bodyPivot.add(headGroup);

    const head = new THREE.Mesh(headGeo, skinMat);
    headGroup.add(head);

    // Eyes, cheeks, big grin facing -Z (toward Santa!)
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.068, 0.03, -0.175);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.068, 0.03, -0.175);
    const cheekL = new THREE.Mesh(cheekGeo, cheekMat);
    cheekL.position.set(-0.11, -0.02, -0.155);
    const cheekR = new THREE.Mesh(cheekGeo, cheekMat);
    cheekR.position.set(0.11, -0.02, -0.155);
    const smile = new THREE.Mesh(smileGeo, smileMat);
    smile.position.set(0, -0.04, -0.18);
    smile.rotation.z = Math.PI;
    headGroup.add(eyeL, eyeR, cheekL, cheekR, smile);

    // Beanie + fluffy cuff + bobbing pom-pom
    const beanie = new THREE.Mesh(beanieGeo, beanieMat);
    beanie.position.y = 0.04;
    headGroup.add(beanie);

    const cuff = new THREE.Mesh(beanieCuffGeo, whiteFluffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.07;
    headGroup.add(cuff);

    const pomPom = new THREE.Mesh(pomGeo, whiteFluffMat);
    pomPom.position.set(0, 0.28, 0.02);
    headGroup.add(pomPom);

    // Articulated arms
    const buildArm = (side: -1 | 1): THREE.Group => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.26, 0.34, 0);
      const sleeve = new THREE.Mesh(armGeo, coatMat);
      sleeve.position.y = -0.14;
      const mitten = new THREE.Mesh(mittenGeo, beanieMat);
      mitten.position.y = -0.29;
      armPivot.add(sleeve, mitten);
      bodyPivot.add(armPivot);
      return armPivot;
    };
    const armL = buildArm(-1);
    const armR = buildArm(1);

    // Articulated legs
    const buildLeg = (side: -1 | 1): THREE.Group => {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.11, -0.04, 0);
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.y = -0.17;
      const boot = new THREE.Mesh(bootGeo, bootMat);
      boot.position.set(0, -0.34, -0.04);
      legPivot.add(leg, boot);
      bodyPivot.add(legPivot);
      return legPivot;
    };
    const legL = buildLeg(-1);
    const legR = buildLeg(1);

    // Held celebration gift (shown when celebrating a catch!)
    const heldGift = new THREE.Group();
    heldGift.position.set(0, 0.92, -0.12);
    const hgBox = new THREE.Mesh(heldBoxGeo, heldBoxMat);
    const hgRib1 = new THREE.Mesh(heldRibGeo, goldRibMat);
    const hgRib2 = new THREE.Mesh(heldRibGeo, goldRibMat);
    hgRib2.rotation.y = Math.PI / 2;
    heldGift.add(hgBox, hgRib1, hgRib2);
    heldGift.visible = false;
    bodyPivot.add(heldGift);

    root.position.set(baseX, 0, 12 + rowZ);
    group.add(root);

    kids.push({
      id: i,
      root,
      bodyPivot,
      headGroup,
      armL,
      armR,
      legL,
      legR,
      pomPom,
      heldGift,
      baseX,
      rowZ,
      phaseOffset: i * 0.93,
      strideSpeed: 10.5 + (i % 5) * 0.9,
      scale,
      state: 'chasing',
      stateTimer: 0,
      extraBackZ: 0,
      xPos: baseX,
      zPos: 12 + rowZ,
      yPos: 0,
      spinAngle: 0,
    });
  }

  let elapsed = 0;

  return {
    group,
    update: (dt, hordeFrontZ, hordeSpeedMps, isSafeZone, isCandySurge, dangerFactor, safeStopZ) => {
      elapsed += dt;
      const runIntensity = clamp(hordeSpeedMps / 8.5, 0.5, 1.55) * (isCandySurge ? 1.25 : 1.0);

      for (const kid of kids) {
        const stride = elapsed * kid.strideSpeed * runIntensity + kid.phaseOffset;

        if (isSafeZone) {
          kid.state = 'safe_celebrate';
        } else if (kid.state === 'safe_celebrate') {
          kid.state = 'chasing';
          kid.extraBackZ = 0;
          kid.heldGift.visible = false;
          kid.spinAngle = 0;
        }

        if (kid.state === 'diving') {
          kid.stateTimer -= dt;
          kid.extraBackZ += dt * 4.2;
          const t = clamp(1 - kid.stateTimer / 1.15, 0, 1);

          // Hilarious belly-slide dive into the snow!
          const hop = Math.sin(t * Math.PI) * 0.35;
          kid.yPos = hop * (1 - t * 0.65);
          kid.bodyPivot.position.y = 0.24 + kid.yPos;
          kid.bodyPivot.rotation.x = -Math.PI * 0.46; // Face-first snow slide!
          kid.bodyPivot.rotation.y = Math.sin(t * Math.PI * 2) * 0.18;
          kid.bodyPivot.rotation.z = Math.sin(elapsed * 16 + kid.id) * 0.1;

          // Arms reaching eagerly forward, legs kicking happily in air!
          kid.armL.rotation.x = -Math.PI * 0.85;
          kid.armR.rotation.x = -Math.PI * 0.85;
          kid.armL.rotation.z = 0.24;
          kid.armR.rotation.z = -0.24;
          kid.legL.rotation.x = 0.4 + Math.sin(elapsed * 22 + kid.id) * 0.45;
          kid.legR.rotation.x = 0.4 - Math.sin(elapsed * 22 + kid.id) * 0.45;
          kid.heldGift.visible = t > 0.35;
          kid.heldGift.position.set(0, 0.72, -0.35);

          if (kid.stateTimer <= 0) {
            kid.state = 'celebrating';
            kid.stateTimer = 2.0;
          }
        } else if (kid.state === 'celebrating') {
          kid.stateTimer -= dt;
          kid.extraBackZ += dt * 3.4;

          // Joyful jumping & spinning holding gift overhead!
          const bounce = Math.abs(Math.sin(elapsed * 9.5 + kid.phaseOffset)) * 0.46;
          kid.bodyPivot.position.y = 0.56 + bounce;
          kid.bodyPivot.rotation.x = -0.05;
          kid.spinAngle += dt * 5.2;
          kid.bodyPivot.rotation.y = Math.sin(kid.spinAngle) * 0.9;
          kid.bodyPivot.rotation.z = Math.sin(elapsed * 8 + kid.id) * 0.14;

          kid.armL.rotation.x = -Math.PI * 0.92;
          kid.armR.rotation.x = -Math.PI * 0.92;
          kid.armL.rotation.z = 0.25;
          kid.armR.rotation.z = -0.25;
          kid.legL.rotation.x = Math.sin(elapsed * 12 + kid.id) * 0.35;
          kid.legR.rotation.x = -Math.sin(elapsed * 12 + kid.id) * 0.35;
          kid.heldGift.visible = true;
          kid.heldGift.position.set(0, 0.96, -0.08);
          kid.heldGift.rotation.y = elapsed * 3.5;

          if (kid.stateTimer <= 0) {
            kid.state = 'chasing';
            kid.heldGift.visible = false;
            kid.spinAngle = 0;
            // Rejoin smoothly from the back of the pack
            kid.extraBackZ = 4.2;
          }
        } else if (kid.state === 'safe_celebrate') {
          // Kids stop behind the Safe Zone archway jumping & cheering happily!
          const targetZ = Math.max(safeStopZ + 1.8 + kid.rowZ * 0.85, 5.5 + kid.rowZ);
          kid.zPos = damp(kid.zPos, targetZ, 3.2, dt);
          kid.xPos = damp(kid.xPos, kid.baseX * 1.08, 3.0, dt);

          const cheerJump = Math.abs(Math.sin(elapsed * 7.5 + kid.phaseOffset)) * 0.36;
          kid.bodyPivot.position.y = 0.56 + cheerJump;
          kid.bodyPivot.rotation.x = 0;
          kid.bodyPivot.rotation.y = Math.sin(elapsed * 2.5 + kid.phaseOffset) * 0.35;
          kid.bodyPivot.rotation.z = Math.sin(elapsed * 6 + kid.id) * 0.1;

          kid.armL.rotation.x = -Math.PI * 0.82 + Math.sin(elapsed * 11 + kid.id) * 0.25;
          kid.armR.rotation.x = -Math.PI * 0.82 - Math.sin(elapsed * 11 + kid.id) * 0.25;
          kid.armL.rotation.z = 0.32;
          kid.armR.rotation.z = -0.32;
          kid.legL.rotation.x = 0;
          kid.legR.rotation.x = 0;
          kid.heldGift.visible = kid.id % 2 === 0;
          kid.heldGift.position.set(0, 0.95, -0.06);
        } else {
          // 'chasing' — energetic cartoon sprint after Santa!
          kid.extraBackZ = damp(kid.extraBackZ, 0, 1.35, dt);
          const weaveX = Math.sin(elapsed * 1.8 + kid.phaseOffset) * 0.32;
          const targetX = clamp(kid.baseX + weaveX, -3.55, 3.55);
          const surgePush = isCandySurge ? -0.35 * Math.sin(elapsed * 4 + kid.id) : 0;
          const targetZ = hordeFrontZ + kid.rowZ + kid.extraBackZ + surgePush;

          kid.xPos = damp(kid.xPos, targetX, 4.5, dt);
          kid.zPos = damp(kid.zPos, targetZ, 5.2, dt);

          const bounce = Math.abs(Math.sin(stride)) * (0.14 + (isCandySurge ? 0.06 : 0));
          kid.bodyPivot.position.y = 0.56 + bounce;
          kid.bodyPivot.rotation.x = -0.22 - (isCandySurge ? 0.1 : 0);
          kid.bodyPivot.rotation.y = Math.sin(stride) * 0.14;
          kid.bodyPivot.rotation.z = Math.cos(stride) * 0.08;

          // Front row kids wave hands eagerly overhead when close to Santa!
          const isFrontEager = kid.rowZ < 2.2 && (dangerFactor > 0.35 || isCandySurge);
          if (isFrontEager) {
            kid.armL.rotation.x = -Math.PI * 0.78 + Math.sin(stride * 1.4) * 0.35;
            kid.armR.rotation.x = -Math.PI * 0.78 - Math.sin(stride * 1.4) * 0.35;
            kid.armL.rotation.z = 0.28;
            kid.armR.rotation.z = -0.28;
          } else {
            kid.armL.rotation.x = Math.sin(stride) * 0.95 - 0.35;
            kid.armR.rotation.x = -Math.sin(stride) * 0.95 - 0.35;
            kid.armL.rotation.z = 0.16;
            kid.armR.rotation.z = -0.16;
          }

          kid.legL.rotation.x = -Math.sin(stride) * 0.92;
          kid.legR.rotation.x = Math.sin(stride) * 0.92;
          kid.heldGift.visible = false;
        }

        // Update Z smoothly during diving/celebrating too
        if (kid.state === 'diving' || kid.state === 'celebrating') {
          const targetZ = hordeFrontZ + kid.rowZ + kid.extraBackZ;
          kid.zPos = damp(kid.zPos, targetZ, 4.0, dt);
        }

        // Bobbing beanie pom-pom
        kid.pomPom.position.x = Math.sin(stride * 1.2) * 0.045;
        kid.pomPom.position.y = 0.28 + Math.abs(Math.cos(stride)) * 0.035;

        kid.root.position.set(kid.xPos, 0, kid.zPos);
      }
    },

    pickTargetKidId: (preferFront = true) => {
      const chasers = kids.filter((k) => k.state === 'chasing');
      if (chasers.length === 0) {
        return Math.floor(Math.random() * kids.length);
      }
      if (preferFront) {
        // Sort by closest to Santa (smallest zPos) and pick among front 8
        chasers.sort((a, b) => a.zPos - b.zPos);
        const poolSize = Math.min(8, chasers.length);
        return chasers[Math.floor(Math.random() * poolSize)].id;
      }
      return chasers[Math.floor(Math.random() * chasers.length)].id;
    },

    getKidWorldPos: (kidId, out) => {
      const kid = kids[clamp(kidId, 0, kids.length - 1)];
      out.set(kid.xPos, 0.95 * kid.scale, kid.zPos);
      return out;
    },

    getKidHeadWorldPos: (kidId, out) => {
      const kid = kids[clamp(kidId, 0, kids.length - 1)];
      out.set(kid.xPos, 1.55 * kid.scale, kid.zPos);
      return out;
    },

    celebrateCatch: (kidId, isGolden) => {
      const kid = kids[clamp(kidId, 0, kids.length - 1)];
      const doveInSnow = !isGolden && Math.random() < 0.36;
      kid.state = doveInSnow ? 'diving' : 'celebrating';
      kid.stateTimer = doveInSnow ? 1.15 : 2.35;
      kid.extraBackZ += isGolden ? 2.6 : 1.2;
      kid.heldGift.visible = true;
      return {
        worldPos: new THREE.Vector3(kid.xPos, 1.45 * kid.scale, kid.zPos),
        doveInSnow,
      };
    },

    getFrontChaserHeadPos: (out) => {
      let best: KidEntity | null = null;
      for (const kid of kids) {
        if (kid.state !== 'chasing') continue;
        if (!best || kid.zPos < best.zPos) {
          best = kid;
        }
      }
      if (!best) return null;
      // Pick randomly among front 5 chasers for variety
      const frontPool = kids.filter((k) => k.state === 'chasing' && k.zPos <= best!.zPos + 2.4);
      const chosen = frontPool[Math.floor(Math.random() * frontPool.length)] ?? best;
      out.set(chosen.xPos, 1.6 * chosen.scale, chosen.zPos);
      return out;
    },

    getRandomSafeKidHeadPos: (out) => {
      const frontSafe = kids.filter((k) => k.rowZ < 3.4);
      if (frontSafe.length === 0) return null;
      const chosen = frontSafe[Math.floor(Math.random() * frontSafe.length)];
      out.set(chosen.xPos, 1.65 * chosen.scale, chosen.zPos);
      return out;
    },

    reset: () => {
      for (const kid of kids) {
        kid.state = 'chasing';
        kid.stateTimer = 0;
        kid.extraBackZ = 0;
        kid.xPos = kid.baseX;
        kid.zPos = 11.5 + kid.rowZ;
        kid.spinAngle = 0;
        kid.heldGift.visible = false;
        kid.root.position.set(kid.xPos, 0, kid.zPos);
      }
    },

    dispose: () => {
      for (const g of geoms) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
