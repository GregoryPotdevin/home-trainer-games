import * as THREE from 'three';
import { BASE_TOP_Y, COLLAR_TOP_Y, COZY_PALETTE, TABLE_Y } from './constants';
import type { BouleTextures } from './textures';

export interface MusicBoxBaseSystem {
  group: THREE.Group;
  update: (dt: number, cadenceRpm: number, isPedaling: boolean, swirlBoost: number) => void;
  dispose: () => void;
}

interface RotatingGear {
  mesh: THREE.Mesh;
  speedRatio: number;
}

/**
 * Builds a genuine toothed clockwork brass gear geometry with spoke cutouts.
 */
function createGearGeometry(
  outerRadius: number,
  teeth: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const rootRadius = outerRadius * 0.84;
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.36;
    const a3 = a0 + step * 0.64;
    const a4 = a0 + step * 0.82;

    const p0x = Math.cos(a0) * rootRadius;
    const p0y = Math.sin(a0) * rootRadius;
    if (i === 0) shape.moveTo(p0x, p0y);
    else shape.lineTo(p0x, p0y);

    shape.lineTo(Math.cos(a1) * rootRadius, Math.sin(a1) * rootRadius);
    shape.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
    shape.lineTo(Math.cos(a3) * outerRadius, Math.sin(a3) * outerRadius);
    shape.lineTo(Math.cos(a4) * rootRadius, Math.sin(a4) * rootRadius);
  }
  shape.closePath();

  // Center axle hole
  const axleHole = new THREE.Path();
  axleHole.absarc(0, 0, outerRadius * 0.18, 0, Math.PI * 2, true);
  shape.holes.push(axleHole);

  // Decorative spoke cutouts for larger gears
  if (outerRadius >= 0.42) {
    const spokes = 5;
    const innerR = outerRadius * 0.34;
    const outerCutR = outerRadius * 0.66;
    for (let s = 0; s < spokes; s++) {
      const sa0 = (s / spokes) * Math.PI * 2 + 0.16;
      const sa1 = ((s + 1) / spokes) * Math.PI * 2 - 0.16;
      const hole = new THREE.Path();
      hole.moveTo(Math.cos(sa0) * innerR, Math.sin(sa0) * innerR);
      hole.absarc(0, 0, outerCutR, sa0, sa1, false);
      hole.lineTo(Math.cos(sa1) * innerR, Math.sin(sa1) * innerR);
      hole.absarc(0, 0, innerR, sa1, sa0, true);
      shape.holes.push(hole);
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Builds an ornate vintage brass music-box wind-up key handle.
 */
function createWindUpKey(
  brassMat: THREE.Material,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const keyGroup = new THREE.Group();

  // Cylindrical brass shaft protruding along +X
  const shaftGeo = new THREE.CylinderGeometry(0.12, 0.14, 1.05, 16);
  geometries.push(shaftGeo);
  const shaft = new THREE.Mesh(shaftGeo, brassMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.52;
  keyGroup.add(shaft);

  // Decorative collar ring on shaft
  const ringGeo = new THREE.TorusGeometry(0.18, 0.055, 10, 20);
  geometries.push(ringGeo);
  const ring = new THREE.Mesh(ringGeo, brassMat);
  ring.rotation.y = Math.PI / 2;
  ring.position.x = 0.22;
  keyGroup.add(ring);

  // Scrolled heart/wing bow handle (2 graceful brass loops + center bridge)
  const loopGeo = new THREE.TorusGeometry(0.42, 0.09, 12, 24);
  geometries.push(loopGeo);

  const upperLoop = new THREE.Mesh(loopGeo, brassMat);
  upperLoop.position.set(1.22, 0.34, 0);
  upperLoop.scale.set(1.05, 0.88, 0.65);
  keyGroup.add(upperLoop);

  const lowerLoop = new THREE.Mesh(loopGeo, brassMat);
  lowerLoop.position.set(1.22, -0.34, 0);
  lowerLoop.scale.set(1.05, 0.88, 0.65);
  keyGroup.add(lowerLoop);

  const hubGeo = new THREE.SphereGeometry(0.21, 14, 14);
  geometries.push(hubGeo);
  const hub = new THREE.Mesh(hubGeo, brassMat);
  hub.position.set(0.98, 0, 0);
  hub.scale.set(0.9, 1.35, 0.72);
  keyGroup.add(hub);

  const tipGeo = new THREE.SphereGeometry(0.11, 12, 12);
  geometries.push(tipGeo);
  const tip = new THREE.Mesh(tipGeo, brassMat);
  tip.position.set(1.62, 0, 0);
  keyGroup.add(tip);

  return keyGroup;
}

export function createMusicBoxBase(textures: BouleTextures): MusicBoxBaseSystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const gears: RotatingGear[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Materials
  const walnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.walnut,
      color: 0x7c4e32,
      roughness: 0.44,
      metalness: 0.06,
    }),
  );
  const walnutDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.walnut,
      color: 0x4c2d1b,
      roughness: 0.52,
      metalness: 0.05,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.brass,
      color: 0xebc26b,
      roughness: 0.28,
      metalness: 0.84,
    }),
  );
  const antiqueBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.brass,
      color: 0xc99642,
      roughness: 0.38,
      metalness: 0.78,
      emissive: 0x5c360a,
      emissiveIntensity: 0.14,
    }),
  );
  const recessGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26130a,
      emissive: 0xffa63d,
      emissiveIntensity: 0.18,
      roughness: 0.7,
    }),
  );

  // =========================================================================
  // 1. CARVED SQUARE WALNUT MUSIC-BOX BODY
  // =========================================================================
  const boxHeight = BASE_TOP_Y - TABLE_Y; // ~2.97
  const boxCenterY = TABLE_Y + boxHeight * 0.5;
  const bodyWidth = 8.15;

  // Main carved wooden core
  const bodyGeo = trackGeo(new THREE.BoxGeometry(bodyWidth, boxHeight - 0.55, bodyWidth));
  const bodyMesh = new THREE.Mesh(bodyGeo, walnutMat);
  bodyMesh.position.y = boxCenterY;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Stepped top crown molding deck
  const topLipGeo = trackGeo(new THREE.BoxGeometry(bodyWidth + 0.65, 0.34, bodyWidth + 0.65));
  const topLip = new THREE.Mesh(topLipGeo, walnutMat);
  topLip.position.y = BASE_TOP_Y - 0.17;
  topLip.castShadow = true;
  topLip.receiveShadow = true;
  group.add(topLip);

  const subLipGeo = trackGeo(new THREE.BoxGeometry(bodyWidth + 0.32, 0.22, bodyWidth + 0.32));
  const subLip = new THREE.Mesh(subLipGeo, walnutDarkMat);
  subLip.position.y = BASE_TOP_Y - 0.42;
  group.add(subLip);

  // Stepped bottom plinth base
  const plinthGeo = trackGeo(new THREE.BoxGeometry(bodyWidth + 0.78, 0.36, bodyWidth + 0.78));
  const plinth = new THREE.Mesh(plinthGeo, walnutDarkMat);
  plinth.position.y = TABLE_Y + 0.18;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const plinthTrimGeo = trackGeo(new THREE.BoxGeometry(bodyWidth + 0.4, 0.18, bodyWidth + 0.4));
  const plinthTrim = new THREE.Mesh(plinthTrimGeo, walnutMat);
  plinthTrim.position.y = TABLE_Y + 0.44;
  group.add(plinthTrim);

  // Carved corner wooden pilasters with antique brass trim
  const pilasterGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.32, boxHeight - 0.5, 12));
  const cornerOffset = bodyWidth * 0.5 + 0.04;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pilaster = new THREE.Mesh(pilasterGeo, walnutDarkMat);
      pilaster.position.set(sx * cornerOffset, boxCenterY, sz * cornerOffset);
      group.add(pilaster);
    }
  }

  // Decorative brass trim strips running around top & bottom molding
  const trimBandGeo = trackGeo(new THREE.BoxGeometry(bodyWidth + 0.7, 0.055, bodyWidth + 0.7));
  const topTrimBand = new THREE.Mesh(trimBandGeo, antiqueBrassMat);
  topTrimBand.position.y = BASE_TOP_Y - 0.02;
  group.add(topTrimBand);

  const botTrimBand = new THREE.Mesh(trimBandGeo, antiqueBrassMat);
  botTrimBand.position.y = TABLE_Y + 0.36;
  group.add(botTrimBand);

  // Corner brass filigree scroll medallions on top walnut deck
  const filigreeRingGeo = trackGeo(new THREE.TorusGeometry(0.36, 0.045, 8, 16));
  const filigreeDotGeo = trackGeo(new THREE.SphereGeometry(0.11, 10, 10));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const fGroup = new THREE.Group();
      fGroup.position.set(sx * 3.55, BASE_TOP_Y + 0.02, sz * 3.55);
      const r1 = new THREE.Mesh(filigreeRingGeo, brassMat);
      r1.rotation.x = Math.PI / 2;
      fGroup.add(r1);
      const d1 = new THREE.Mesh(filigreeDotGeo, brassMat);
      d1.scale.y = 0.45;
      fGroup.add(d1);
      group.add(fGroup);
    }
  }

  // =========================================================================
  // 2. STEPPED POLISHED BRASS COLLAR BEZEL CRADLING THE SNOW GLOBE
  // =========================================================================
  const collarPoints = [
    new THREE.Vector2(3.65, BASE_TOP_Y),
    new THREE.Vector2(4.28, BASE_TOP_Y),
    new THREE.Vector2(4.22, BASE_TOP_Y + 0.14),
    new THREE.Vector2(4.06, BASE_TOP_Y + 0.24),
    new THREE.Vector2(4.12, BASE_TOP_Y + 0.34),
    new THREE.Vector2(3.96, BASE_TOP_Y + 0.44),
    new THREE.Vector2(3.86, COLLAR_TOP_Y + 0.04),
    new THREE.Vector2(3.68, COLLAR_TOP_Y + 0.02),
  ];
  const collarGeo = trackGeo(new THREE.LatheGeometry(collarPoints, 56));
  const collarMesh = new THREE.Mesh(collarGeo, brassMat);
  collarMesh.castShadow = true;
  collarMesh.receiveShadow = true;
  group.add(collarMesh);

  // Decorative brass beading around collar rim
  const beadGeo = trackGeo(new THREE.SphereGeometry(0.065, 8, 8));
  const beadCount = 44;
  for (let i = 0; i < beadCount; i++) {
    const a = (i / beadCount) * Math.PI * 2;
    const bead = new THREE.Mesh(beadGeo, brassMat);
    bead.position.set(Math.cos(a) * 4.09, BASE_TOP_Y + 0.34, Math.sin(a) * 4.09);
    group.add(bead);
  }

  // =========================================================================
  // 3. INTERLOCKING ROTATING BRASS CLOCKWORK GEARS (+Z & -Z FACES)
  // =========================================================================
  const gearSpecs = [
    { x: -1.15, y: 0.05, r: 0.82, teeth: 18, speed: 1.0 },
    { x: 0.22, y: -0.25, r: 0.56, teeth: 13, speed: -1.38 },
    { x: 1.18, y: 0.22, r: 0.48, teeth: 11, speed: 1.62 },
    { x: -2.25, y: -0.35, r: 0.42, teeth: 10, speed: -1.85 },
    { x: 2.02, y: -0.28, r: 0.36, teeth: 9, speed: -2.1 },
  ];

  const recessGeo = trackGeo(new THREE.BoxGeometry(5.6, 1.65, 0.12));
  const frameTopGeo = trackGeo(new THREE.BoxGeometry(5.85, 0.14, 0.18));
  const frameSideGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.85, 0.18));

  const buildClockworkFace = (zSign: 1 | -1) => {
    const faceGroup = new THREE.Group();
    faceGroup.position.set(0, boxCenterY - 0.02, zSign * (bodyWidth * 0.5 + 0.01));
    if (zSign === -1) {
      faceGroup.rotation.y = Math.PI;
    }

    // Recessed warm-lit gear bay
    const recess = new THREE.Mesh(recessGeo, recessGlowMat);
    recess.position.z = -0.02;
    faceGroup.add(recess);

    // Brass rectangular molding frame around bay
    const ft = new THREE.Mesh(frameTopGeo, antiqueBrassMat);
    ft.position.y = 0.88;
    faceGroup.add(ft);
    const fb = new THREE.Mesh(frameTopGeo, antiqueBrassMat);
    fb.position.y = -0.88;
    faceGroup.add(fb);
    const fl = new THREE.Mesh(frameSideGeo, antiqueBrassMat);
    fl.position.x = -2.86;
    faceGroup.add(fl);
    const fr = new THREE.Mesh(frameSideGeo, antiqueBrassMat);
    fr.position.x = 2.86;
    faceGroup.add(fr);

    for (const spec of gearSpecs) {
      const gGeo = trackGeo(createGearGeometry(spec.r, spec.teeth, 0.11));
      const gMesh = new THREE.Mesh(gGeo, brassMat);
      gMesh.position.set(spec.x, spec.y, 0.09);
      faceGroup.add(gMesh);
      gears.push({ mesh: gMesh, speedRatio: spec.speed });

      // Brass axle rivet
      const pin = new THREE.Mesh(beadGeo, antiqueBrassMat);
      pin.position.set(spec.x, spec.y, 0.16);
      pin.scale.setScalar(1.3);
      faceGroup.add(pin);
    }

    group.add(faceGroup);
  };

  buildClockworkFace(1);
  buildClockworkFace(-1);

  // =========================================================================
  // 4. GOLDEN WIND-UP KEY (+X FACE) & ORNATE BRASS MEDALLION (-X FACE)
  // =========================================================================
  const escutcheonGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.76, 0.12, 24));
  const escutcheon = new THREE.Mesh(escutcheonGeo, antiqueBrassMat);
  escutcheon.rotation.z = Math.PI / 2;
  escutcheon.position.set(bodyWidth * 0.5 + 0.05, boxCenterY - 0.05, 0);
  group.add(escutcheon);

  // Decorative brass filigree bars flanking the wind-up key
  const panelFrameGeo = trackGeo(new THREE.BoxGeometry(0.1, 1.72, 5.5));
  const keyPanelBack = new THREE.Mesh(panelFrameGeo, walnutDarkMat);
  keyPanelBack.position.set(bodyWidth * 0.5 + 0.01, boxCenterY - 0.02, 0);
  group.add(keyPanelBack);

  const sideOrnamentGeo = trackGeo(new THREE.TorusGeometry(0.45, 0.055, 8, 18));
  for (const sz of [-1.75, 1.75]) {
    const orn = new THREE.Mesh(sideOrnamentGeo, brassMat);
    orn.rotation.y = Math.PI / 2;
    orn.position.set(bodyWidth * 0.5 + 0.09, boxCenterY - 0.05, sz);
    group.add(orn);
  }

  const windUpKey = createWindUpKey(brassMat, geometries);
  windUpKey.position.set(bodyWidth * 0.5 + 0.08, boxCenterY - 0.05, 0);
  group.add(windUpKey);

  // Matching brass plaque medallion on opposite (-X) face for 360° orbit beauty
  const plaqueGeo = trackGeo(new THREE.BoxGeometry(0.12, 1.15, 3.6));
  const plaque = new THREE.Mesh(plaqueGeo, antiqueBrassMat);
  plaque.position.set(-(bodyWidth * 0.5 + 0.04), boxCenterY - 0.04, 0);
  group.add(plaque);

  const plaqueCenterGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 16));
  const plaqueCenter = new THREE.Mesh(plaqueCenterGeo, brassMat);
  plaqueCenter.rotation.z = Math.PI / 2;
  plaqueCenter.position.set(-(bodyWidth * 0.5 + 0.08), boxCenterY - 0.04, 0);
  group.add(plaqueCenter);

  // Subtle ambient warm rim accent
  const baseBrassEmissive = new THREE.Color(0x5c360a);
  const brassHighlight = new THREE.Color(COZY_PALETTE.goldLight);
  let smoothSpinRate = 0;

  return {
    group,
    update(dt, cadenceRpm, isPedaling, swirlBoost) {
      // Wind-up key & interlocking gears turn smoothly in sync with pedaling cadence
      const targetRate = isPedaling
        ? (0.5 + (Math.min(120, Math.max(0, cadenceRpm)) / 75) * 1.45) * (1 + swirlBoost * 0.6)
        : 0.06; // subtle cozy residual motion
      smoothSpinRate += (targetRate - smoothSpinRate) * Math.min(1, dt * 4.5);

      windUpKey.rotation.x += dt * smoothSpinRate * 1.25;
      for (const gear of gears) {
        gear.mesh.rotation.z += dt * smoothSpinRate * 0.65 * gear.speedRatio;
      }

      // Warm golden glow inside recessed clockwork bay deepens while pedaling or swirling
      const targetGlow = (isPedaling ? 0.34 : 0.14) + swirlBoost * 0.55;
      recessGlowMat.emissiveIntensity +=
        (targetGlow - recessGlowMat.emissiveIntensity) * Math.min(1, dt * 4);
      antiqueBrassMat.emissive.copy(baseBrassEmissive).lerp(brassHighlight, swirlBoost * 0.45);
      antiqueBrassMat.emissiveIntensity = 0.14 + swirlBoost * 0.32;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
