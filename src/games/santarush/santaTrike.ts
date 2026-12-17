import * as THREE from 'three';
import { clamp, damp } from './constants';
import type { SantaRushTextures } from './textures';

export interface SantaTrikeSystem {
  group: THREE.Group;
  update: (
    dt: number,
    speedMps: number,
    cadenceRpm: number,
    ftpRatio: number,
    sackFullness: number,
    dangerFactor: number,
    isSurging: boolean,
  ) => void;
  triggerWobble: (impulse: number) => void;
  getSackWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  dispose: () => void;
}

function createSpokedWheel(
  radius: number,
  tubeRadius: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  spokeMat: THREE.Material,
  geoms: THREE.BufferGeometry[],
): THREE.Group {
  const wheel = new THREE.Group();

  // Outer rubber tire
  const tireGeo = new THREE.TorusGeometry(radius, tubeRadius, 12, 28);
  tireGeo.rotateY(Math.PI / 2);
  geoms.push(tireGeo);
  wheel.add(new THREE.Mesh(tireGeo, tireMat));

  // Red anodized inner rim
  const rimGeo = new THREE.TorusGeometry(radius - tubeRadius * 0.72, tubeRadius * 0.42, 8, 24);
  rimGeo.rotateY(Math.PI / 2);
  geoms.push(rimGeo);
  wheel.add(new THREE.Mesh(rimGeo, rimMat));

  // Center hub
  const hubGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12);
  hubGeo.rotateZ(Math.PI / 2);
  geoms.push(hubGeo);
  wheel.add(new THREE.Mesh(hubGeo, spokeMat));

  // Spokes (8 crossed pairs)
  const spokeGeo = new THREE.CylinderGeometry(0.008, 0.008, (radius - tubeRadius) * 2, 5);
  geoms.push(spokeGeo);
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.rotation.x = (i / 6) * Math.PI;
    wheel.add(spoke);
  }

  return wheel;
}

function createTubeBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  geoms: THREE.BufferGeometry[],
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  geoms.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function createSantaTrikeSystem(textures: SantaRushTextures): SantaTrikeSystem {
  const group = new THREE.Group();
  const trikeRoot = new THREE.Group();
  group.add(trikeRoot);

  const geoms: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geoms.push(g);
    return g;
  };

  // Materials
  const candyMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.candyCane,
      roughness: 0.32,
      metalness: 0.18,
    }),
  );
  const tireMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x20232a, roughness: 0.85, metalness: 0.05 }),
  );
  const rimRedMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xd9262e, roughness: 0.35, metalness: 0.45 }),
  );
  const chromeMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xdce6f2, roughness: 0.22, metalness: 0.85 }),
  );
  const woodMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.woodSlats,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );
  const darkMetalMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x2f3542, roughness: 0.5, metalness: 0.65 }),
  );
  const santaRedMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xd61f2c, roughness: 0.65, metalness: 0.04 }),
  );
  const sackRedMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xb81826, roughness: 0.72, metalness: 0.04 }),
  );
  const furWhiteMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.92, metalness: 0.0 }),
  );
  const skinMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xffcbb0, roughness: 0.68, metalness: 0.02 }),
  );
  const rosyMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xf27d7d, roughness: 0.62, metalness: 0.02 }),
  );
  const leatherMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.65, metalness: 0.1 }),
  );
  const beltMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x1b191d, roughness: 0.52, metalness: 0.15 }),
  );
  const goldMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffcf4d,
      roughness: 0.28,
      metalness: 0.78,
      emissive: 0x553600,
      emissiveIntensity: 0.25,
    }),
  );
  const helmetWhiteMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xf6f8fb, roughness: 0.25, metalness: 0.15 }),
  );
  const helmetRedMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xe3242b, roughness: 0.22, metalness: 0.18 }),
  );
  const headlightMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8d6,
      emissive: 0xffe484,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    }),
  );
  const fairyBulbMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff2b0,
      emissive: 0xffc94a,
      emissiveIntensity: 2.4,
      roughness: 0.2,
    }),
  );
  const teddyMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xc27b38, roughness: 0.88, metalness: 0.02 }),
  );

  // =========================================================================
  // 1. WHEELS & CANDY-CANE TRICYCLE CHASSIS
  // =========================================================================
  const wheelRadius = 0.44;
  const frontWheel = createSpokedWheel(wheelRadius, 0.055, tireMat, rimRedMat, chromeMat, geoms);
  frontWheel.position.set(0, wheelRadius, -1.24);
  trikeRoot.add(frontWheel);

  const rearWheelL = createSpokedWheel(wheelRadius, 0.058, tireMat, rimRedMat, chromeMat, geoms);
  rearWheelL.position.set(-0.74, wheelRadius, 1.15);
  trikeRoot.add(rearWheelL);

  const rearWheelR = createSpokedWheel(wheelRadius, 0.058, tireMat, rimRedMat, chromeMat, geoms);
  rearWheelR.position.set(0.74, wheelRadius, 1.15);
  trikeRoot.add(rearWheelR);

  // Rear axle
  const axle = createTubeBetween(
    new THREE.Vector3(-0.76, wheelRadius, 1.15),
    new THREE.Vector3(0.76, wheelRadius, 1.15),
    0.036,
    chromeMat,
    geoms,
  );
  trikeRoot.add(axle);

  // Key frame joints
  const pHeadTop = new THREE.Vector3(0, 1.24, -0.84);
  const pHeadBot = new THREE.Vector3(0, 0.92, -0.96);
  const pCrank = new THREE.Vector3(0, 0.48, -0.3);
  const pSeatTop = new THREE.Vector3(0, 1.14, 0.14);
  const pRearL = new THREE.Vector3(-0.56, 0.56, 0.65);
  const pRearR = new THREE.Vector3(0.56, 0.56, 0.65);

  // Front fork prongs
  trikeRoot.add(
    createTubeBetween(new THREE.Vector3(-0.08, wheelRadius, -1.24), pHeadBot, 0.03, candyMat, geoms),
    createTubeBetween(new THREE.Vector3(0.08, wheelRadius, -1.24), pHeadBot, 0.03, candyMat, geoms),
    // Head tube & stem
    createTubeBetween(pHeadBot, pHeadTop, 0.042, candyMat, geoms),
    // Top tube & down tube
    createTubeBetween(new THREE.Vector3(0, 1.14, -0.88), pSeatTop, 0.038, candyMat, geoms),
    createTubeBetween(pHeadBot, pCrank, 0.042, candyMat, geoms),
    // Seat tube
    createTubeBetween(pCrank, new THREE.Vector3(0, 1.24, 0.18), 0.038, candyMat, geoms),
    // Rear stays into cargo frame
    createTubeBetween(pCrank, pRearL, 0.032, candyMat, geoms),
    createTubeBetween(pCrank, pRearR, 0.032, candyMat, geoms),
    createTubeBetween(pSeatTop, new THREE.Vector3(-0.56, 0.96, 0.65), 0.028, candyMat, geoms),
    createTubeBetween(pSeatTop, new THREE.Vector3(0.56, 0.96, 0.65), 0.028, candyMat, geoms),
  );

  // Handlebars + grips
  const barL = new THREE.Vector3(-0.46, 1.32, -0.72);
  const barR = new THREE.Vector3(0.46, 1.32, -0.72);
  trikeRoot.add(
    createTubeBetween(new THREE.Vector3(-0.22, 1.3, -0.82), new THREE.Vector3(0.22, 1.3, -0.82), 0.024, chromeMat, geoms),
    createTubeBetween(new THREE.Vector3(-0.22, 1.3, -0.82), barL, 0.026, santaRedMat, geoms),
    createTubeBetween(new THREE.Vector3(0.22, 1.3, -0.82), barR, 0.026, santaRedMat, geoms),
  );

  // Brass Headlight mounted on front stem
  const lampHousing = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.085, 0.068, 0.14, 14)).rotateX(Math.PI / 2),
    darkMetalMat,
  );
  lampHousing.position.set(0, 1.04, -1.04);
  trikeRoot.add(lampHousing);

  const lampLens = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.075, 12, 10)), headlightMat);
  lampLens.position.set(0, 1.04, -1.11);
  lampLens.scale.set(1, 1, 0.4);
  trikeRoot.add(lampLens);

  // Warm forward headlight glow (subtle localized illumination on snow ahead)
  const headLight = new THREE.PointLight(0xffe09c, 2.2, 11, 1.6);
  headLight.position.set(0, 1.12, -1.65);
  trikeRoot.add(headLight);

  // Plush leather saddle
  const saddle = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.32, 0.09, 0.36)), leatherMat);
  saddle.position.set(0, 1.24, 0.18);
  trikeRoot.add(saddle);

  // =========================================================================
  // 2. CRANKSET & PEDALS (ANIMATED WITH CADENCE)
  // =========================================================================
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(pCrank);
  trikeRoot.add(crankGroup);

  const chainring = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 18)).rotateZ(Math.PI / 2),
    chromeMat,
  );
  chainring.position.x = 0.08;
  crankGroup.add(chainring);

  const crankLen = 0.2;
  const crankArmGeo = regGeo(new THREE.BoxGeometry(0.032, crankLen, 0.045));
  const pedalGeo = regGeo(new THREE.BoxGeometry(0.12, 0.035, 0.09));

  const crankArmL = new THREE.Mesh(crankArmGeo, chromeMat);
  crankArmL.position.set(-0.15, -crankLen * 0.5, 0);
  crankGroup.add(crankArmL);

  const crankArmR = new THREE.Mesh(crankArmGeo, chromeMat);
  crankArmR.position.set(0.15, crankLen * 0.5, 0);
  crankGroup.add(crankArmR);

  const pedalL = new THREE.Mesh(pedalGeo, darkMetalMat);
  pedalL.position.set(-0.21, -crankLen, 0);
  crankGroup.add(pedalL);

  const pedalR = new THREE.Mesh(pedalGeo, darkMetalMat);
  pedalR.position.set(0.21, crankLen, 0);
  crankGroup.add(pedalR);

  // =========================================================================
  // 3. WOODEN SLATTED CARGO BOX + CANDY-CANE GUARD RAILS
  // =========================================================================
  const boxCenterZ = 1.16;
  const boxW = 1.18;
  const boxH = 0.56;
  const boxD = 1.08;
  const boxBottomY = 0.52;

  const cargoFloor = new THREE.Mesh(regGeo(new THREE.BoxGeometry(boxW, 0.08, boxD)), woodMat);
  cargoFloor.position.set(0, boxBottomY, boxCenterZ);
  trikeRoot.add(cargoFloor);

  const sidePanelGeo = regGeo(new THREE.BoxGeometry(0.06, boxH, boxD));
  const leftPanel = new THREE.Mesh(sidePanelGeo, woodMat);
  leftPanel.position.set(-boxW / 2, boxBottomY + boxH / 2, boxCenterZ);
  trikeRoot.add(leftPanel);

  const rightPanel = new THREE.Mesh(sidePanelGeo, woodMat);
  rightPanel.position.set(boxW / 2, boxBottomY + boxH / 2, boxCenterZ);
  trikeRoot.add(rightPanel);

  const fbPanelGeo = regGeo(new THREE.BoxGeometry(boxW, boxH, 0.06));
  const frontPanel = new THREE.Mesh(fbPanelGeo, woodMat);
  frontPanel.position.set(0, boxBottomY + boxH / 2, boxCenterZ - boxD / 2);
  trikeRoot.add(frontPanel);

  const backPanel = new THREE.Mesh(fbPanelGeo, woodMat);
  backPanel.position.set(0, boxBottomY + boxH / 2, boxCenterZ + boxD / 2);
  trikeRoot.add(backPanel);

  // Candy-cane top rails around cargo box
  const railY = boxBottomY + boxH + 0.05;
  const x0 = -boxW / 2;
  const x1 = boxW / 2;
  const z0 = boxCenterZ - boxD / 2;
  const z1 = boxCenterZ + boxD / 2;
  trikeRoot.add(
    createTubeBetween(new THREE.Vector3(x0, railY, z0), new THREE.Vector3(x0, railY, z1), 0.032, candyMat, geoms),
    createTubeBetween(new THREE.Vector3(x1, railY, z0), new THREE.Vector3(x1, railY, z1), 0.032, candyMat, geoms),
    createTubeBetween(new THREE.Vector3(x0, railY, z0), new THREE.Vector3(x1, railY, z0), 0.032, candyMat, geoms),
    createTubeBetween(new THREE.Vector3(x0, railY, z1), new THREE.Vector3(x1, railY, z1), 0.032, candyMat, geoms),
  );

  // =========================================================================
  // 4. HUGE WOBBLING RED GIFT SACK + FAIRY LIGHTS + TOYS PEEKING OUT
  // =========================================================================
  const sackPivot = new THREE.Group();
  sackPivot.position.set(0, boxBottomY + 0.14, boxCenterZ + 0.02);
  trikeRoot.add(sackPivot);

  const sackBody = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.68, 20, 16)), sackRedMat);
  sackBody.scale.set(1.06, 0.94, 0.98);
  sackBody.position.set(0, 0.56, 0);
  sackPivot.add(sackBody);

  // Bulging side pouches for organic overflowing shape
  const bulgeGeo = regGeo(new THREE.SphereGeometry(0.36, 14, 12));
  const bulgeL = new THREE.Mesh(bulgeGeo, sackRedMat);
  bulgeL.position.set(-0.42, 0.54, 0.18);
  sackPivot.add(bulgeL);

  const bulgeR = new THREE.Mesh(bulgeGeo, sackRedMat);
  bulgeR.position.set(0.42, 0.5, -0.08);
  sackPivot.add(bulgeR);

  // Ruffled sack neck & golden rope cinch
  const sackNeck = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.44, 0.08, 10, 20)), sackRedMat);
  sackNeck.rotation.x = Math.PI / 2;
  sackNeck.position.set(0, 1.06, 0);
  sackPivot.add(sackNeck);

  const goldRope = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.45, 0.032, 8, 20)), goldMat);
  goldRope.rotation.x = Math.PI / 2;
  goldRope.position.set(0, 1.02, 0);
  sackPivot.add(goldRope);

  // Cute teddy bear peeking out the top of the sack!
  const teddyGroup = new THREE.Group();
  teddyGroup.position.set(-0.16, 1.28, -0.14);
  teddyGroup.rotation.set(-0.14, 0.35, 0.12);
  const teddyHead = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.16, 12, 10)), teddyMat);
  const teddySnout = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.065, 10, 8)), skinMat);
  teddySnout.position.set(0, -0.02, -0.13);
  const teddyEarGeo = regGeo(new THREE.SphereGeometry(0.055, 8, 8));
  const teddyEarL = new THREE.Mesh(teddyEarGeo, teddyMat);
  teddyEarL.position.set(-0.12, 0.13, 0);
  const teddyEarR = new THREE.Mesh(teddyEarGeo, teddyMat);
  teddyEarR.position.set(0.12, 0.13, 0);
  const teddyBody = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.17, 10, 10)), teddyMat);
  teddyBody.position.set(0, -0.2, 0.02);
  teddyGroup.add(teddyHead, teddySnout, teddyEarL, teddyEarR, teddyBody);
  sackPivot.add(teddyGroup);

  // Colorful wrapped gift corners poking out of the top of the sack
  const pokeColors = [0x3b86d6, 0x24a49c, 0xf5c42e, 0xe8558c];
  const pokePos: Array<[number, number, number, number]> = [
    [0.2, 1.22, -0.08, 0.28],
    [0.14, 1.2, 0.22, -0.32],
    [-0.24, 1.18, 0.18, 0.24],
    [0.02, 1.28, 0.06, -0.15],
  ];
  for (let i = 0; i < pokePos.length; i++) {
    const [px, py, pz, rot] = pokePos[i];
    const pMat = regMat(
      new THREE.MeshStandardMaterial({ color: pokeColors[i], roughness: 0.45, metalness: 0.1 }),
    );
    const pBox = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.28, 0.26, 0.26)), pMat);
    pBox.position.set(px, py, pz);
    pBox.rotation.set(rot, rot * 1.4, rot * 0.7);
    const rib = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.29, 0.27, 0.06)), goldMat);
    pBox.add(rib);
    sackPivot.add(pBox);
  }

  // Glowing golden fairy lights draped around Santa's sack!
  const fairyBulbs: THREE.Mesh[] = [];
  const bulbGeo = regGeo(new THREE.SphereGeometry(0.042, 8, 8));
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const h = 0.56 + Math.sin(angle * 3) * 0.16;
    const r = 0.71;
    const bulb = new THREE.Mesh(bulbGeo, fairyBulbMat);
    bulb.position.set(Math.cos(angle) * r, h, Math.sin(angle) * r);
    sackPivot.add(bulb);
    fairyBulbs.push(bulb);
  }

  // Warm glow emanating from the sack fairy lights
  const sackLight = new THREE.PointLight(0xffbe55, 1.3, 5.5, 2);
  sackLight.position.set(0, 0.85, 0.25);
  sackPivot.add(sackLight);

  // =========================================================================
  // 5. SANTA CLAUS (BEARD, COAT, CYCLING HELMET OVER SANTA HAT, PEDALING LEGS!)
  // =========================================================================
  const santaGroup = new THREE.Group();
  santaGroup.position.set(0, 1.26, 0.14);
  trikeRoot.add(santaGroup);

  // Pelvis / seated lower coat
  const pelvis = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.32, 14, 12)), santaRedMat);
  pelvis.scale.set(1.08, 0.84, 1.0);
  pelvis.position.set(0, 0.08, 0);
  santaGroup.add(pelvis);

  // Torso group (leans forward toward handlebars + bobs with cadence)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.14, 0);
  torsoGroup.rotation.x = -0.34; // Leaning forward onto handlebars
  santaGroup.add(torsoGroup);

  // Jolly round Santa belly & coat
  const belly = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.38, 16, 14)), santaRedMat);
  belly.scale.set(1.04, 1.15, 0.98);
  belly.position.set(0, 0.34, -0.02);
  torsoGroup.add(belly);

  // White fur coat hem & front trim
  const furHem = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.36, 0.068, 10, 20)), furWhiteMat);
  furHem.rotation.x = Math.PI / 2;
  furHem.position.set(0, 0.06, -0.01);
  torsoGroup.add(furHem);

  const furCollar = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.24, 0.068, 10, 18)), furWhiteMat);
  furCollar.rotation.x = Math.PI / 2;
  furCollar.position.set(0, 0.68, -0.02);
  torsoGroup.add(furCollar);

  // Black belt + gold buckle
  const belt = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.375, 0.048, 8, 20)), beltMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 0.24, -0.02);
  torsoGroup.add(belt);

  const buckle = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.14, 0.12, 0.06)), goldMat);
  buckle.position.set(0, 0.24, -0.39);
  torsoGroup.add(buckle);

  // Arms reaching forward to handlebars
  const createArm = (side: -1 | 1) => {
    const shoulder = new THREE.Vector3(side * 0.34, 0.56, -0.04);
    const elbow = new THREE.Vector3(side * 0.44, 0.38, -0.4);
    const hand = new THREE.Vector3(side * 0.4, 0.16, -0.82);

    torsoGroup.add(
      createTubeBetween(shoulder, elbow, 0.11, santaRedMat, geoms),
      createTubeBetween(elbow, hand, 0.095, santaRedMat, geoms),
    );
    const cuff = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.105, 10, 8)), furWhiteMat);
    cuff.position.copy(hand).lerp(elbow, 0.18);
    torsoGroup.add(cuff);

    const mitten = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.095, 10, 8)), santaRedMat);
    mitten.position.copy(hand);
    torsoGroup.add(mitten);
  };
  createArm(-1);
  createArm(1);

  // Head group (compensates forward torso lean + glances back at kids!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.86, -0.04);
  headGroup.rotation.x = 0.28;
  torsoGroup.add(headGroup);

  const head = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.24, 16, 14)), skinMat);
  headGroup.add(head);

  // Rosy nose & cheeks
  const nose = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.055, 10, 8)), rosyMat);
  nose.position.set(0, -0.01, -0.23);
  headGroup.add(nose);

  const cheekGeo = regGeo(new THREE.SphereGeometry(0.048, 8, 8));
  const cheekL = new THREE.Mesh(cheekGeo, rosyMat);
  cheekL.position.set(-0.12, -0.04, -0.19);
  const cheekR = new THREE.Mesh(cheekGeo, rosyMat);
  cheekR.position.set(0.12, -0.04, -0.19);
  headGroup.add(cheekL, cheekR);

  // Eyes & white eyebrows
  const eyeMat = regMat(new THREE.MeshStandardMaterial({ color: 0x1b1a22, roughness: 0.2 }));
  const eyeGeo = regGeo(new THREE.SphereGeometry(0.026, 8, 8));
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.08, 0.05, -0.215);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.08, 0.05, -0.215);
  headGroup.add(eyeL, eyeR);

  // Fluffy layered white beard & mustache
  const beardMain = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.22, 14, 12)), furWhiteMat);
  beardMain.scale.set(1.05, 1.12, 0.72);
  beardMain.position.set(0, -0.17, -0.14);
  headGroup.add(beardMain);

  const beardTip = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.14, 12, 10)), furWhiteMat);
  beardTip.position.set(0, -0.34, -0.12);
  headGroup.add(beardTip);

  const stacheGeo = regGeo(new THREE.SphereGeometry(0.075, 10, 8));
  const stacheL = new THREE.Mesh(stacheGeo, furWhiteMat);
  stacheL.scale.set(1.5, 0.7, 0.75);
  stacheL.position.set(-0.08, -0.07, -0.23);
  stacheL.rotation.z = 0.22;
  const stacheR = new THREE.Mesh(stacheGeo, furWhiteMat);
  stacheR.scale.set(1.5, 0.7, 0.75);
  stacheR.position.set(0.08, -0.07, -0.23);
  stacheR.rotation.z = -0.22;
  headGroup.add(stacheL, stacheR);

  // Back white hair fluff
  const hairBack = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.21, 12, 10)), furWhiteMat);
  hairBack.position.set(0, -0.02, 0.09);
  headGroup.add(hairBack);

  // Santa Hat under Cycling Helmet!
  const hatFurBand = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.235, 0.052, 10, 18)), furWhiteMat);
  hatFurBand.rotation.x = Math.PI / 2;
  hatFurBand.position.set(0, 0.13, 0.01);
  headGroup.add(hatFurBand);

  // Floppy Santa hat tail & white pom-pom poking out back of helmet
  const hatTailPivot = new THREE.Group();
  hatTailPivot.position.set(0, 0.2, 0.2);
  headGroup.add(hatTailPivot);

  const hatCone = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.12, 0.34, 10)), santaRedMat);
  hatCone.rotation.x = Math.PI * 0.62;
  hatCone.position.set(0, -0.04, 0.14);
  hatTailPivot.add(hatCone);

  const hatPom = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.078, 10, 10)), furWhiteMat);
  hatPom.position.set(0, -0.1, 0.3);
  hatTailPivot.add(hatPom);

  // Red-and-white vented Cycling Helmet ON TOP of Santa hat!
  const helmetShell = new THREE.Mesh(
    regGeo(new THREE.SphereGeometry(0.268, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    helmetWhiteMat,
  );
  helmetShell.scale.set(1.02, 0.96, 1.18);
  helmetShell.position.set(0, 0.15, -0.02);
  headGroup.add(helmetShell);

  // Sporty red aero racing stripe & visor on helmet
  const helmetStripe = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.11, 0.14, 0.54)),
    helmetRedMat,
  );
  helmetStripe.position.set(0, 0.34, -0.03);
  headGroup.add(helmetStripe);

  const helmetSideL = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(0.045, 0.09, 0.36)),
    helmetRedMat,
  );
  helmetSideL.position.set(-0.24, 0.24, -0.02);
  const helmetSideR = helmetSideL.clone();
  helmetSideR.position.x = 0.24;
  headGroup.add(helmetSideL, helmetSideR);

  // Aero helmet vents (dark recesses)
  const ventGeo = regGeo(new THREE.BoxGeometry(0.055, 0.04, 0.14));
  const ventL = new THREE.Mesh(ventGeo, darkMetalMat);
  ventL.position.set(-0.12, 0.33, -0.14);
  const ventR = ventL.clone();
  ventR.position.x = 0.12;
  headGroup.add(ventL, ventR);

  // =========================================================================
  // 6. ANIMATED PEDALING LEGS (EXACTLY TRACKING ROTATING PEDALS!)
  // =========================================================================
  const thighLen = 0.44;
  const shinLen = 0.42;

  interface AnimatedLeg {
    hip: THREE.Vector3;
    thigh: THREE.Mesh;
    shin: THREE.Mesh;
    boot: THREE.Mesh;
  }

  const buildLeg = (side: -1 | 1): AnimatedLeg => {
    const thigh = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.115, 0.095, thighLen, 10)),
      santaRedMat,
    );
    const shin = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.092, 0.075, shinLen, 10)),
      santaRedMat,
    );
    const boot = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.15, 0.13, 0.27)), leatherMat);
    trikeRoot.add(thigh, shin, boot);
    return {
      hip: new THREE.Vector3(side * 0.22, 1.24, 0.14),
      thigh,
      shin,
      boot,
    };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  const upAxis = new THREE.Vector3(0, 1, 0);
  const tmpFoot = new THREE.Vector3();
  const tmpKnee = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  const updateLegIK = (leg: AnimatedLeg, pedalLocalY: number, pedalLocalZ: number, sideX: number) => {
    // Foot target in trikeRoot coordinates
    tmpFoot.set(sideX, pCrank.y + pedalLocalY + 0.05, pCrank.z + pedalLocalZ);

    // 2D IK in the Y-Z plane (knee bends forward toward -Z!)
    const dy = tmpFoot.y - leg.hip.y;
    const dz = tmpFoot.z - leg.hip.z;
    const dist = clamp(Math.hypot(dy, dz), 0.18, thighLen + shinLen - 0.02);

    // Angle from hip to foot
    const baseAngle = Math.atan2(dz, dy);
    const cosKnee = clamp(
      (thighLen * thighLen + dist * dist - shinLen * shinLen) / (2 * thighLen * dist),
      -1,
      1,
    );
    const bendAngle = Math.acos(cosKnee);
    // Subtract bendAngle so knee goes forward (-Z)
    const thighAngle = baseAngle - bendAngle;

    tmpKnee.set(
      sideX * 0.96,
      leg.hip.y + Math.cos(thighAngle) * thighLen,
      leg.hip.z + Math.sin(thighAngle) * thighLen,
    );

    // Position thigh between hip and knee
    tmpMid.copy(leg.hip).add(tmpKnee).multiplyScalar(0.5);
    leg.thigh.position.copy(tmpMid);
    tmpDir.subVectors(tmpKnee, leg.hip).normalize();
    leg.thigh.quaternion.setFromUnitVectors(upAxis, tmpDir);

    // Position shin between knee and foot
    tmpMid.copy(tmpKnee).add(tmpFoot).multiplyScalar(0.5);
    leg.shin.position.copy(tmpMid);
    tmpDir.subVectors(tmpFoot, tmpKnee).normalize();
    leg.shin.quaternion.setFromUnitVectors(upAxis, tmpDir);

    // Boot at pedal
    leg.boot.position.copy(tmpFoot).add(new THREE.Vector3(0, 0.01, -0.05));
  };

  // Dynamic animation state
  let crankAngle = 0;
  let wheelAngle = 0;
  let elapsed = 0;
  let wobbleVel = 0;
  let wobbleOffset = 0;
  let smoothFullness = 1;
  let smoothLookBack = 0;
  let glanceTimer = 2.8;
  let glanceHold = 0;

  // Initial pose
  updateLegIK(legL, -crankLen, 0, -0.21);
  updateLegIK(legR, crankLen, 0, 0.21);

  return {
    group,
    triggerWobble: (impulse: number) => {
      wobbleVel += impulse;
    },
    getSackWorldPos: (out: THREE.Vector3) => {
      out.set(0, 1.35, 0.05);
      sackPivot.localToWorld(out);
      return out;
    },
    update: (dt, speedMps, cadenceRpm, ftpRatio, sackFullness, dangerFactor, isSurging) => {
      elapsed += dt;

      // Wheel rotation from road speed
      const dWheel = (speedMps / wheelRadius) * dt;
      wheelAngle -= dWheel;
      frontWheel.rotation.x = wheelAngle;
      rearWheelL.rotation.x = wheelAngle;
      rearWheelR.rotation.x = wheelAngle;

      // Crank rotation strictly synced with telemetry.cadence (RPM -> rad/s)
      const effectiveRpm = cadenceRpm > 2 ? cadenceRpm : speedMps > 0.4 ? 32 : 0;
      const radPerSec = (effectiveRpm / 60) * Math.PI * 2;
      crankAngle -= radPerSec * dt;
      crankGroup.rotation.x = crankAngle;

      // Keep pedals level
      pedalL.rotation.x = -crankAngle;
      pedalR.rotation.x = -crankAngle;

      // Exact pedal positions in Y-Z plane (rotation.x turns (0, y, z) -> (0, y cos - z sin, y sin + z cos))
      const sinC = Math.sin(crankAngle);
      const cosC = Math.cos(crankAngle);
      updateLegIK(legL, -crankLen * cosC, -crankLen * sinC, -0.21);
      updateLegIK(legR, crankLen * cosC, crankLen * sinC, 0.21);

      // Lively cycling sway & torso bob proportional to cadence & effort
      const effort = clamp(ftpRatio, 0, 1.4);
      const swayAmp = 0.025 + effort * 0.045 + (isSurging ? 0.035 : 0);
      trikeRoot.rotation.z = Math.sin(crankAngle) * swayAmp;
      trikeRoot.position.y = Math.abs(Math.sin(crankAngle)) * (0.015 + effort * 0.025);

      torsoGroup.rotation.x = -0.32 - effort * 0.14 + Math.sin(crankAngle * 2) * 0.035;
      torsoGroup.rotation.z = -Math.sin(crankAngle) * (0.04 + effort * 0.04);

      // Santa glancing back humorously over his shoulder at the kids!
      glanceTimer -= dt;
      if (dangerFactor > 0.45) {
        glanceHold = Math.max(glanceHold, 0.6);
      } else if (glanceTimer <= 0) {
        glanceHold = 1.15;
        glanceTimer = 4.2 + Math.random() * 3.5;
      }
      if (glanceHold > 0) {
        glanceHold = Math.max(0, glanceHold - dt);
      }
      const targetLookBack = glanceHold > 0 ? 1.15 : 0.16;
      smoothLookBack = damp(smoothLookBack, targetLookBack, 6.5, dt);
      headGroup.rotation.y = smoothLookBack;

      // Floppy Santa hat pom-pom bouncing in the wind
      hatTailPivot.rotation.z = Math.sin(elapsed * 9.5) * 0.24 - trikeRoot.rotation.z * 2.2;
      hatTailPivot.rotation.x = 0.1 + clamp(speedMps * 0.025, 0, 0.42);

      // Spring-damper gift sack wobble + fullness scale
      const springAccel = -42 * wobbleOffset - 6.5 * wobbleVel;
      wobbleVel += springAccel * dt;
      wobbleOffset += wobbleVel * dt;

      smoothFullness = damp(smoothFullness, clamp(sackFullness, 0.48, 1.14), 4.5, dt);
      const breath = 1 + Math.sin(elapsed * 6.2) * 0.025;
      sackPivot.scale.set(
        smoothFullness * breath,
        smoothFullness * (1 - wobbleOffset * 0.08),
        smoothFullness * breath,
      );
      sackPivot.rotation.z =
        Math.sin(crankAngle - 0.5) * (0.06 + effort * 0.05) + wobbleOffset * 0.18;
      sackPivot.rotation.x = Math.cos(crankAngle * 2) * 0.045 - wobbleOffset * 0.12;

      // Fairy light twinkle
      fairyBulbMat.emissiveIntensity = 1.9 + Math.sin(elapsed * 5.2) * 0.45 + (isSurging ? 0.7 : 0);
      for (let i = 0; i < fairyBulbs.length; i++) {
        const s = 0.88 + Math.sin(elapsed * 7 + i * 0.9) * 0.22;
        fairyBulbs[i].scale.setScalar(s);
      }
    },
    dispose: () => {
      for (const g of geoms) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
