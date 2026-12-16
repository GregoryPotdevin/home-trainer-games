import * as THREE from 'three';

export interface SleighSystem {
  group: THREE.Group;
  trailGroup: THREE.Group;
  getWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  update: (
    time: number,
    dt: number,
    targetX: number,
    targetY: number,
    bankAngle: number,
    forwardSpeed: number,
    magicGlowNorm: number,
    blessingPulse: number,
  ) => void;
  triggerBlessingWave: () => void;
  reset: (x: number, y: number) => void;
  dispose: () => void;
}

const RIBBON_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uGlow;
  varying vec2 vUv;

  void main() {
    // vUv.x: 0 = right at sleigh, 1 = tail fadeout
    // vUv.y: 0..1 across ribbon width
    float along = 1.0 - vUv.x;
    float across = abs(vUv.y - 0.5) * 2.0;

    float core = exp(-across * across * 7.5);
    float outer = exp(-across * across * 1.9) * 0.45;

    float shimmer = 0.72 + 0.28 * sin(vUv.x * 28.0 - uTime * 5.2 + vUv.y * 6.0);
    float sparkle = pow(max(0.0, sin(vUv.x * 65.0 - uTime * 8.0) * sin(vUv.y * 24.0 + uTime * 3.0)), 4.0);

    float fadeHead = smoothstep(0.0, 0.05, vUv.x);
    float fadeTail = pow(along, 1.65);

    vec3 col = mix(vec3(1.0, 0.78, 0.34), vec3(1.0, 0.96, 0.78), core);
    col += vec3(1.0, 0.94, 0.72) * sparkle * 0.75;

    float alpha = (core + outer) * fadeHead * fadeTail * shimmer * (0.58 + uGlow * 0.42);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * (1.25 + uGlow * 0.55), clamp(alpha, 0.0, 0.92));
  }
`;

function createSparkleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255,254,240,1)');
    grad.addColorStop(0.24, 'rgba(255,226,142,0.92)');
    grad.addColorStop(0.55, 'rgba(255,190,82,0.28)');
    grad.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Crisp 4-pointed golden Christmas star flare
    ctx.fillStyle = 'rgba(255,253,238,0.92)';
    ctx.beginPath();
    ctx.moveTo(c, 3);
    ctx.quadraticCurveTo(c + 2.5, c - 2.5, size - 3, c);
    ctx.quadraticCurveTo(c + 2.5, c + 2.5, c, size - 3);
    ctx.quadraticCurveTo(c - 2.5, c + 2.5, 3, c);
    ctx.quadraticCurveTo(c - 2.5, c - 2.5, c, 3);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createLanternMesh(
  goldMat: THREE.Material,
  glassMat: THREE.Material,
): THREE.Group {
  const lantern = new THREE.Group();

  // Top hook & cap
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.16, 6), goldMat);
  cap.position.y = 0.24;
  lantern.add(cap);

  // Glowing glass core
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.09, 0.28, 6),
    glassMat,
  );
  glass.position.y = 0.04;
  lantern.add(glass);

  // Bottom gold base
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.06, 0.09, 6),
    goldMat,
  );
  base.position.y = -0.13;
  lantern.add(base);

  return lantern;
}

function createGiftBox(
  w: number,
  h: number,
  d: number,
  boxColor: number,
  ribbonColor: number,
): THREE.Group {
  const gift = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: 0.45,
    metalness: 0.12,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.28,
    metalness: 0.65,
    emissive: ribbonColor,
    emissiveIntensity: 0.14,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
  gift.add(box);

  const rib1 = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.025, h + 0.025, Math.min(w, d) * 0.2),
    ribMat,
  );
  gift.add(rib1);

  const rib2 = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w, d) * 0.2, h + 0.025, d + 0.025),
    ribMat,
  );
  gift.add(rib2);

  // Cute bow loops on top
  const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.024, 6, 12), ribMat);
  bowL.position.set(-0.07, h * 0.5 + 0.05, 0);
  bowL.rotation.z = 0.35;
  gift.add(bowL);

  const bowR = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.024, 6, 12), ribMat);
  bowR.position.set(0.07, h * 0.5 + 0.05, 0);
  bowR.rotation.z = -0.35;
  gift.add(bowR);

  return gift;
}

/**
 * Builds the ornate wooden-and-gold Christmas sleigh, hooded rider, hanging lanterns,
 * luminous golden ribbon reins, flowing stardust ribbon trail, and Starburst Blessing wave.
 */
export function createSleighSystem(): SleighSystem {
  const group = new THREE.Group();
  const modelRoot = new THREE.Group();
  group.add(modelRoot);

  // Shared hero materials
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c2c16,
    roughness: 0.38,
    metalness: 0.18,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b1a0c,
    roughness: 0.48,
    metalness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c45a,
    roughness: 0.24,
    metalness: 0.85,
    emissive: 0xc98a22,
    emissiveIntensity: 0.26,
  });
  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0x7e1b26,
    roughness: 0.72,
    metalness: 0.05,
  });
  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x4b2e1e,
    roughness: 0.85,
    metalness: 0.04,
  });
  const furTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdcc8ae,
    roughness: 0.92,
    metalness: 0.0,
  });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xfff2c2,
    emissive: 0xffb84d,
    emissiveIntensity: 2.35,
    roughness: 0.15,
    metalness: 0.0,
  });
  const reinMat = new THREE.MeshBasicMaterial({
    color: 0xffe69c,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 1. Curved Ornate Sleigh Side Panels (Extruded silhouette facing -Z)
  const sideShape = new THREE.Shape();
  // Local 2D: X = along sleigh (-Z is forward, so X maps to +Z/-Z after rotation), Y = height
  sideShape.moveTo(-1.75, 0.05);
  sideShape.lineTo(1.55, 0.05);
  // Sweeping upturned prow at the front (+X before rotation -> becomes -Z)
  sideShape.bezierCurveTo(2.05, 0.15, 2.25, 0.85, 1.92, 1.12);
  sideShape.bezierCurveTo(1.65, 1.18, 1.52, 0.78, 1.15, 0.72);
  // Graceful dipped waist
  sideShape.bezierCurveTo(0.45, 0.65, -0.35, 0.72, -1.05, 1.05);
  // Sweeping high royal backrest at the rear
  sideShape.bezierCurveTo(-1.55, 1.28, -2.05, 1.48, -2.12, 1.18);
  sideShape.bezierCurveTo(-2.15, 0.85, -1.92, 0.32, -1.75, 0.05);

  const sideGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 18,
  });
  // Rotate so shape's +X faces -Z (forward)
  sideGeo.rotateY(Math.PI * 0.5);

  const leftSide = new THREE.Mesh(sideGeo, woodMat);
  leftSide.position.set(-0.88, 0.56, 0);
  modelRoot.add(leftSide);

  const rightSide = new THREE.Mesh(sideGeo, woodMat);
  rightSide.position.set(0.77, 0.56, 0);
  modelRoot.add(rightSide);

  // Ornate gold top trim rails hugging both curved side silhouettes
  const railCurvePts = [
    new THREE.Vector3(0, 1.75, 2.02),
    new THREE.Vector3(0, 1.62, 1.18),
    new THREE.Vector3(0, 1.32, 0.12),
    new THREE.Vector3(0, 1.3, -1.08),
    new THREE.Vector3(0, 1.68, -1.9),
  ];
  const railCurve = new THREE.CatmullRomCurve3(railCurvePts);
  const railGeo = new THREE.TubeGeometry(railCurve, 24, 0.055, 8, false);
  const leftRail = new THREE.Mesh(railGeo, goldMat);
  leftRail.position.x = -0.84;
  modelRoot.add(leftRail);
  const rightRail = new THREE.Mesh(railGeo, goldMat);
  rightRail.position.x = 0.84;
  modelRoot.add(rightRail);

  // Decorative gold filigree scroll medallions on outer sides
  const scrollGeo = new THREE.TorusGeometry(0.24, 0.032, 6, 16, Math.PI * 1.55);
  for (const sx of [-0.94, 0.94]) {
    const sc1 = new THREE.Mesh(scrollGeo, goldMat);
    sc1.position.set(sx, 1.05, 0.45);
    sc1.rotation.y = Math.PI * 0.5;
    modelRoot.add(sc1);

    const sc2 = new THREE.Mesh(scrollGeo, goldMat);
    sc2.position.set(sx, 0.98, -0.45);
    sc2.rotation.y = Math.PI * 0.5;
    sc2.rotation.z = Math.PI;
    sc2.scale.setScalar(0.8);
    modelRoot.add(sc2);
  }

  // Floorboard, curved front dashboard, rear backrest, and crimson velvet seat
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 3.25), darkWoodMat);
  floor.position.set(0, 0.64, 0.1);
  modelRoot.add(floor);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.88, 0.14), woodMat);
  dash.position.set(0, 1.14, -1.68);
  dash.rotation.x = 0.34;
  modelRoot.add(dash);

  const dashTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.78, 8), goldMat);
  dashTrim.rotation.z = Math.PI * 0.5;
  dashTrim.position.set(0, 1.56, -1.85);
  modelRoot.add(dashTrim);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.05, 0.16), woodMat);
  backrest.position.set(0, 1.24, 1.76);
  backrest.rotation.x = -0.28;
  modelRoot.add(backrest);

  const backTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.82, 8), goldMat);
  backTrim.rotation.z = Math.PI * 0.5;
  backTrim.position.set(0, 1.74, 1.94);
  modelRoot.add(backTrim);

  const seatCushion = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.24, 0.88),
    velvetMat,
  );
  seatCushion.position.set(0, 0.84, -0.05);
  modelRoot.add(seatCushion);

  // 2. Sweeping Golden Runners & Struts
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.26, 2.25),
    new THREE.Vector3(0, 0.06, 1.35),
    new THREE.Vector3(0, 0.04, 0.0),
    new THREE.Vector3(0, 0.08, -1.45),
    new THREE.Vector3(0, 0.52, -2.35),
    new THREE.Vector3(0, 0.96, -2.42),
    new THREE.Vector3(0, 0.98, -2.08),
  ]);
  const runnerGeo = new THREE.TubeGeometry(runnerCurve, 30, 0.062, 8, false);
  const strutGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.62, 8);

  for (const rx of [-0.84, 0.84]) {
    const runner = new THREE.Mesh(runnerGeo, goldMat);
    runner.position.x = rx;
    modelRoot.add(runner);

    for (const sz of [-1.15, 0.05, 1.2]) {
      const strut = new THREE.Mesh(strutGeo, goldMat);
      strut.position.set(rx, 0.36, sz);
      strut.rotation.x = sz < 0 ? 0.16 : -0.14;
      modelRoot.add(strut);
    }
  }

  // 3. Festive Wrapped Gifts nestled in the back of the sleigh
  const gift1 = createGiftBox(0.62, 0.56, 0.58, 0xb81d2b, 0xf7cf66);
  gift1.position.set(-0.32, 1.1, 1.05);
  gift1.rotation.y = 0.22;
  modelRoot.add(gift1);

  const gift2 = createGiftBox(0.54, 0.48, 0.54, 0x1e6b43, 0xffe49c);
  gift2.position.set(0.34, 1.06, 1.12);
  gift2.rotation.y = -0.34;
  modelRoot.add(gift2);

  const gift3 = createGiftBox(0.42, 0.36, 0.42, 0xd99b26, 0x991b2b);
  gift3.position.set(0.02, 1.46, 1.18);
  gift3.rotation.y = 0.5;
  modelRoot.add(gift3);

  // 4. Hooded Winter Sleigh Rider Silhouette
  const rider = new THREE.Group();
  rider.position.set(0, 0.96, -0.12);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.48, 0.92, 10),
    cloakMat,
  );
  torso.position.y = 0.42;
  torso.rotation.x = -0.14;
  rider.add(torso);

  const shoulderCape = new THREE.Mesh(
    new THREE.ConeGeometry(0.52, 0.36, 10),
    cloakMat,
  );
  shoulderCape.position.set(0, 0.78, 0.02);
  rider.add(shoulderCape);

  const furCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.085, 8, 14),
    furTrimMat,
  );
  furCollar.rotation.x = Math.PI * 0.5;
  furCollar.position.set(0, 0.88, -0.02);
  rider.add(furCollar);

  const hood = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.58, 10),
    cloakMat,
  );
  hood.position.set(0, 1.18, 0.04);
  hood.rotation.x = -0.38;
  rider.add(hood);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), cloakMat);
  head.position.set(0, 1.08, -0.04);
  rider.add(head);

  // Arms gently holding the golden ribbon reins forward
  const armGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.55, 8);
  for (const ax of [-0.34, 0.34]) {
    const arm = new THREE.Mesh(armGeo, cloakMat);
    arm.position.set(ax, 0.68, -0.34);
    arm.rotation.x = Math.PI * 0.42;
    arm.rotation.z = ax < 0 ? -0.18 : 0.18;
    rider.add(arm);
  }
  modelRoot.add(rider);

  // 5. Swaying Warm Glass Lanterns + Cozy Hero PointLight
  const leftLantern = createLanternMesh(goldMat, lanternGlassMat);
  leftLantern.position.set(-1.05, 1.38, 0.95);
  modelRoot.add(leftLantern);

  const rightLantern = createLanternMesh(goldMat, lanternGlassMat);
  rightLantern.position.set(1.05, 1.36, -0.95);
  modelRoot.add(rightLantern);

  const rearLantern = createLanternMesh(goldMat, lanternGlassMat);
  rearLantern.position.set(0, 1.56, 2.08);
  modelRoot.add(rearLantern);

  const sleighLight = new THREE.PointLight(0xffb85c, 4.8, 34, 1.5);
  sleighLight.position.set(0, 1.8, 0.4);
  modelRoot.add(sleighLight);

  // 6. Luminous Golden Magical Ribbon Reins curving gracefully forward
  const REIN_SEGMENTS = 18;
  const reinGeos: THREE.BufferGeometry[] = [];
  const reinLines: THREE.Line[] = [];
  for (let r = 0; r < 2; r++) {
    const pts = new Float32Array(REIN_SEGMENTS * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const line = new THREE.Line(geo, reinMat);
    modelRoot.add(line);
    reinGeos.push(geo);
    reinLines.push(line);
  }

  // 7. World-Space Flowing Golden Stardust Ribbon Trail + Sparkles + Starburst Wave
  const trailGroup = new THREE.Group();

  const TRAIL_SAMPLES = 44;
  const trailHistory: THREE.Vector3[] = [];
  for (let i = 0; i < TRAIL_SAMPLES; i++) {
    trailHistory.push(new THREE.Vector3(0, 7.4, i * 0.6));
  }

  const ribbonPositions = new Float32Array(TRAIL_SAMPLES * 2 * 3);
  const ribbonUvs = new Float32Array(TRAIL_SAMPLES * 2 * 2);
  const ribbonIndices: number[] = [];
  for (let i = 0; i < TRAIL_SAMPLES; i++) {
    const u = i / (TRAIL_SAMPLES - 1);
    ribbonUvs[i * 4] = u;
    ribbonUvs[i * 4 + 1] = 0;
    ribbonUvs[i * 4 + 2] = u;
    ribbonUvs[i * 4 + 3] = 1;
    if (i < TRAIL_SAMPLES - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      ribbonIndices.push(a, b, c, b, d, c);
    }
  }
  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(ribbonPositions, 3),
  );
  ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(ribbonUvs, 2));
  ribbonGeo.setIndex(ribbonIndices);

  const ribbonUniforms = {
    uTime: { value: 0 },
    uGlow: { value: 0.4 },
  };
  const ribbonMat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    uniforms: ribbonUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.frustumCulled = false;
  trailGroup.add(ribbonMesh);

  // Sparkling Golden Stardust Particles trailing behind sleigh & forward reins
  const SPARKLE_COUNT = 220;
  const spPos = new Float32Array(SPARKLE_COUNT * 3);
  const spCol = new Float32Array(SPARKLE_COUNT * 3);
  const spVel = new Float32Array(SPARKLE_COUNT * 3);
  const spAge = new Float32Array(SPARKLE_COUNT);
  const spLife = new Float32Array(SPARKLE_COUNT);

  for (let i = 0; i < SPARKLE_COUNT; i++) {
    spAge[i] = Math.random() * 2.5;
    spLife[i] = 1.2 + Math.random() * 1.4;
    spPos[i * 3 + 1] = -999;
  }

  const sparkleTex = createSparkleTexture();
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));

  const spMat = new THREE.PointsMaterial({
    size: 1.05,
    map: sparkleTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparklePoints = new THREE.Points(spGeo, spMat);
  sparklePoints.frustumCulled = false;
  trailGroup.add(sparklePoints);

  // Expanding Golden Starburst Blessing Shockwave Ring
  const waveGeo = new THREE.RingGeometry(0.85, 1.25, 48);
  waveGeo.rotateX(-Math.PI * 0.5);
  const waveMat = new THREE.MeshBasicMaterial({
    color: 0xffe49c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const blessingWave = new THREE.Mesh(waveGeo, waveMat);
  blessingWave.visible = false;
  trailGroup.add(blessingWave);

  let waveAge = -1;
  const WAVE_DURATION = 1.65;

  function triggerBlessingWave(): void {
    waveAge = 0;
    blessingWave.visible = true;
    blessingWave.position.copy(group.position);
    blessingWave.position.y -= 0.4;
    blessingWave.scale.setScalar(1);
    waveMat.opacity = 0.85;

    // Also burst a batch of stardust outward in a joyful halo
    const base = group.position;
    for (let i = 0; i < 48; i++) {
      const idx = i % SPARKLE_COUNT;
      const angle = (i / 48) * Math.PI * 2;
      const spd = 7 + Math.random() * 9;
      spPos[idx * 3] = base.x + Math.cos(angle) * 1.1;
      spPos[idx * 3 + 1] = base.y + 0.5 + (Math.random() - 0.5) * 1.2;
      spPos[idx * 3 + 2] = base.z + Math.sin(angle) * 1.1;
      spVel[idx * 3] = Math.cos(angle) * spd;
      spVel[idx * 3 + 1] = 2.5 + Math.random() * 4.5;
      spVel[idx * 3 + 2] = Math.sin(angle) * spd * 0.6;
      spAge[idx] = 0;
      spLife[idx] = 1.5 + Math.random() * 0.9;
    }
  }

  function reset(x: number, y: number): void {
    group.position.set(x, y, 0);
    modelRoot.rotation.set(0, 0, 0);
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      trailHistory[i].set(x, y + 0.35, 1.8 + i * 0.55);
    }
    waveAge = -1;
    blessingWave.visible = false;
  }

  let emitCursor = 0;
  let emitAcc = 0;

  function update(
    time: number,
    dt: number,
    targetX: number,
    targetY: number,
    bankAngle: number,
    forwardSpeed: number,
    magicGlowNorm: number,
    blessingPulse: number,
  ): void {
    // Cozy gentle floating bob
    const bobY = Math.sin(time * 1.85) * 0.24 + Math.cos(time * 1.1) * 0.1;
    const pitchBob = Math.cos(time * 1.85) * 0.032;

    group.position.x = targetX;
    group.position.y = targetY + bobY;
    group.position.z = 0;

    modelRoot.rotation.z = bankAngle;
    modelRoot.rotation.y = -bankAngle * 0.45;
    modelRoot.rotation.x = pitchBob + 0.04;

    // Gentle lantern sway & warm flickering glow
    const sway = Math.sin(time * 2.6) * 0.09 - bankAngle * 0.45;
    leftLantern.rotation.z = sway;
    rightLantern.rotation.z = sway * 0.9;
    rearLantern.rotation.z = sway * 1.1;

    const flicker = 0.94 + 0.06 * Math.sin(time * 9.5) + 0.04 * Math.cos(time * 15.3);
    lanternGlassMat.emissiveIntensity = (2.2 + magicGlowNorm * 0.9 + blessingPulse * 1.4) * flicker;
    sleighLight.intensity = (4.6 + magicGlowNorm * 2.2 + blessingPulse * 4.5) * flicker;

    // Animate golden magical ribbon reins fluttering gracefully ahead
    for (let r = 0; r < 2; r++) {
      const side = r === 0 ? -0.34 : 0.34;
      const attr = reinGeos[r].attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < REIN_SEGMENTS; i++) {
        const t = i / (REIN_SEGMENTS - 1);
        const x =
          side * (1 + t * 2.6) +
          Math.sin(t * 5.2 - time * 3.1 + r * 1.4) * 0.48 * t;
        const y =
          1.52 +
          Math.sin(t * 3.2 - time * 2.4 + r * 0.7) * 0.42 * t +
          t * t * 0.85;
        const z = -0.62 - t * 6.8;
        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = z;
      }
      attr.needsUpdate = true;
    }

    // Update flowing golden stardust ribbon history
    const dz = Math.max(2.5, forwardSpeed) * dt;
    for (let i = TRAIL_SAMPLES - 1; i > 0; i--) {
      trailHistory[i].copy(trailHistory[i - 1]);
      trailHistory[i].z += dz;
      // Gentle magical curl drift as the ribbon trails behind
      trailHistory[i].x += Math.sin(time * 2.1 - i * 0.24) * 0.045;
      trailHistory[i].y += Math.cos(time * 1.7 - i * 0.19) * 0.028 - 0.015;
    }
    trailHistory[0].set(group.position.x, group.position.y + 0.38, 1.85);

    const ribPosAttr = ribbonGeo.attributes.position as THREE.BufferAttribute;
    const ribArr = ribPosAttr.array as Float32Array;
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      const u = i / (TRAIL_SAMPLES - 1);
      const p = trailHistory[i];
      const halfWidth = (0.48 + u * 1.55) * (0.9 + magicGlowNorm * 0.35 + blessingPulse * 0.4);
      const twist = Math.sin(time * 1.5 + u * 3.2) * 0.25;
      const wx = Math.cos(twist) * halfWidth;
      const wy = Math.sin(twist) * halfWidth * 0.45;

      const idx = i * 6;
      ribArr[idx] = p.x - wx;
      ribArr[idx + 1] = p.y - wy;
      ribArr[idx + 2] = p.z;
      ribArr[idx + 3] = p.x + wx;
      ribArr[idx + 4] = p.y + wy;
      ribArr[idx + 5] = p.z;
    }
    ribPosAttr.needsUpdate = true;
    ribbonUniforms.uTime.value = time;
    ribbonUniforms.uGlow.value = magicGlowNorm + blessingPulse * 0.85;

    // Emit gentle golden stardust sparkles off the runners & forward reins
    const emitRate = 42 + magicGlowNorm * 38 + blessingPulse * 55;
    emitAcc += dt * emitRate;
    while (emitAcc >= 1) {
      emitAcc -= 1;
      const i = emitCursor;
      emitCursor = (emitCursor + 1) % SPARKLE_COUNT;

      const fromRein = Math.random() < 0.22;
      if (fromRein) {
        const s = Math.random() < 0.5 ? -1 : 1;
        const along = 0.35 + Math.random() * 0.65;
        spPos[i * 3] = group.position.x + s * (0.5 + along * 1.2) + (Math.random() - 0.5) * 0.5;
        spPos[i * 3 + 1] = group.position.y + 1.55 + along * 0.7;
        spPos[i * 3 + 2] = -1.2 - along * 5.2;
        spVel[i * 3] = (Math.random() - 0.5) * 0.8;
        spVel[i * 3 + 1] = 0.5 + Math.random() * 0.9;
        spVel[i * 3 + 2] = 0.4;
      } else {
        spPos[i * 3] = group.position.x + (Math.random() - 0.5) * 2.1;
        spPos[i * 3 + 1] = group.position.y + 0.15 + Math.random() * 1.1;
        spPos[i * 3 + 2] = 1.6 + Math.random() * 0.8;
        spVel[i * 3] = (Math.random() - 0.5) * 1.4;
        spVel[i * 3 + 1] = (Math.random() - 0.35) * 1.1;
        spVel[i * 3 + 2] = Math.random() * 1.2;
      }
      spAge[i] = 0;
      spLife[i] = 1.1 + Math.random() * 1.15;
    }

    const spPosAttr = spGeo.attributes.position as THREE.BufferAttribute;
    const spColAttr = spGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      spAge[i] += dt;
      if (spAge[i] >= spLife[i]) {
        spPos[i * 3 + 1] = -999;
        spCol[i * 3] = 0;
        spCol[i * 3 + 1] = 0;
        spCol[i * 3 + 2] = 0;
        continue;
      }
      const idx = i * 3;
      spPos[idx] += spVel[idx] * dt;
      spPos[idx + 1] += spVel[idx + 1] * dt;
      spPos[idx + 2] += (spVel[idx + 2] + dz / Math.max(dt, 0.001) * 0.75) * dt;

      const t = spAge[i] / spLife[i];
      const twinkle = 0.68 + 0.32 * Math.sin(time * 14 + i * 2.3);
      const fade = Math.sin(t * Math.PI) * twinkle;
      // Champagne gold to warm star-white
      spCol[idx] = 1.0 * fade;
      spCol[idx + 1] = (0.86 + 0.12 * (1 - t)) * fade;
      spCol[idx + 2] = (0.45 + 0.45 * (1 - t)) * fade;
    }
    spPosAttr.needsUpdate = true;
    spColAttr.needsUpdate = true;

    // Update Starburst Blessing expanding halo ring
    if (waveAge >= 0) {
      waveAge += dt;
      if (waveAge >= WAVE_DURATION) {
        waveAge = -1;
        blessingWave.visible = false;
      } else {
        const u = waveAge / WAVE_DURATION;
        const eased = 1 - Math.pow(1 - u, 3);
        blessingWave.position.x = group.position.x;
        blessingWave.position.y = group.position.y - 0.5;
        blessingWave.position.z = group.position.z;
        blessingWave.scale.setScalar(1 + eased * 44);
        waveMat.opacity = (1 - u) * 0.8;
      }
    }
  }

  function getWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(group.position);
  }

  function dispose(): void {
    woodMat.dispose();
    darkWoodMat.dispose();
    goldMat.dispose();
    velvetMat.dispose();
    cloakMat.dispose();
    furTrimMat.dispose();
    lanternGlassMat.dispose();
    reinMat.dispose();
    sideGeo.dispose();
    railGeo.dispose();
    scrollGeo.dispose();
    runnerGeo.dispose();
    strutGeo.dispose();
    armGeo.dispose();
    for (const g of reinGeos) g.dispose();
    ribbonGeo.dispose();
    ribbonMat.dispose();
    spGeo.dispose();
    spMat.dispose();
    sparkleTex.dispose();
    waveGeo.dispose();
    waveMat.dispose();

    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  return {
    group,
    trailGroup,
    getWorldPosition,
    update,
    triggerBlessingWave,
    reset,
    dispose,
  };
}
