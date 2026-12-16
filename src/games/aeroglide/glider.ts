import * as THREE from 'three';

const TRAIL_SEGMENTS = 36;

interface RibbonTrail {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  points: THREE.Vector3[];
  initialized: boolean;
  baseWidth: number;
}

const TRAIL_VERTEX_SHADER = /* glsl */ `
  attribute float aAlpha;
  varying float vAlpha;
  varying float vSide;
  void main() {
    vAlpha = aAlpha;
    vSide = uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRAIL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  varying float vSide;
  void main() {
    // Soft feathered edges across ribbon width
    float edge = 1.0 - abs(vSide * 2.0 - 1.0);
    edge = smoothstep(0.0, 0.7, edge);
    float alpha = vAlpha * vAlpha * edge * uOpacity;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export interface GliderSystem {
  root: THREE.Group;
  trailGroup: THREE.Group;
  update: (params: {
    dt: number;
    elapsed: number;
    climbRate: number;
    bankAngle: number;
    speedRatio: number;
    boostAmount: number;
    cadenceBoost: boolean;
  }) => void;
  resetTrails: () => void;
  dispose: () => void;
}

export function createGliderSystem(): GliderSystem {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared materials matching aeroglide.jpg
  const mahoganyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c4324,
      roughness: 0.56,
      metalness: 0.08,
      flatShading: true,
    }),
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x522914,
      roughness: 0.62,
      metalness: 0.1,
      flatShading: true,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0c25c,
      emissive: 0x553308,
      emissiveIntensity: 0.25,
      roughness: 0.26,
      metalness: 0.84,
      flatShading: true,
    }),
  );
  const canvasMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7e7c8,
      emissive: 0x6b451c,
      emissiveIntensity: 0.14,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4d2a1b,
      roughness: 0.78,
      metalness: 0.05,
      flatShading: true,
    }),
  );
  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6c422c,
      roughness: 0.8,
      metalness: 0.04,
      flatShading: true,
    }),
  );
  const scarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7dfba,
      emissive: 0x5c3a18,
      emissiveIntensity: 0.15,
      roughness: 0.7,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      roughness: 0.12,
      metalness: 0.3,
      transparent: true,
      opacity: 0.45,
    }),
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261d1a,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );

  // =========================================================================
  // 1. SCULPTED MAHOGANY & BRASS FUSELAGE (Nose at -Z, Tail at +Z)
  // =========================================================================
  const hullProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -2.55), // nose tip
    new THREE.Vector2(0.28, -2.3),
    new THREE.Vector2(0.5, -1.75),
    new THREE.Vector2(0.62, -1.0),
    new THREE.Vector2(0.64, -0.15), // cockpit widest
    new THREE.Vector2(0.55, 0.75),
    new THREE.Vector2(0.4, 1.55),
    new THREE.Vector2(0.24, 2.35),
    new THREE.Vector2(0.11, 3.0),
    new THREE.Vector2(0.02, 3.25), // tail tip
  ];
  const hullGeo = trackGeo(new THREE.LatheGeometry(hullProfile, 10));
  // Lathe revolves around Y; rotate so -Y becomes -Z (nose forward)
  hullGeo.rotateX(Math.PI / 2);
  // Slight oval boat cross-section
  hullGeo.scale(0.95, 0.84, 1.0);
  const hullMesh = new THREE.Mesh(hullGeo, mahoganyMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyTilt.add(hullMesh);

  // Brass nose cap
  const noseCapGeo = trackGeo(new THREE.ConeGeometry(0.29, 0.48, 10));
  noseCapGeo.rotateX(-Math.PI / 2);
  const noseCap = new THREE.Mesh(noseCapGeo, brassMat);
  noseCap.position.set(0, 0, -2.42);
  bodyTilt.add(noseCap);

  // Golden brass structural ribs around the fuselage
  const ribPositions: Array<[number, number]> = [
    [-1.65, 0.51],
    [-0.95, 0.62],
    [0.55, 0.57],
    [1.35, 0.43],
    [2.15, 0.27],
  ];
  for (const [zPos, radius] of ribPositions) {
    const ribGeo = trackGeo(new THREE.TorusGeometry(radius, 0.042, 6, 12));
    ribGeo.scale(0.96, 0.85, 1.0);
    const rib = new THREE.Mesh(ribGeo, brassMat);
    rib.position.set(0, 0, zPos);
    bodyTilt.add(rib);
  }

  // Dorsal mahogany & brass spine ridge running to the tail
  const spineGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.14, 2.5));
  const spine = new THREE.Mesh(spineGeo, brassMat);
  spine.position.set(0, 0.34, 1.75);
  spine.rotation.x = -0.14;
  bodyTilt.add(spine);

  // Open cockpit dark recess + brass coaming rim
  const cockpitWellGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.42, 0.28, 10));
  cockpitWellGeo.scale(0.88, 1, 1.45);
  const cockpitWell = new THREE.Mesh(cockpitWellGeo, leatherMat);
  cockpitWell.position.set(0, 0.43, -0.35);
  bodyTilt.add(cockpitWell);

  const coamingGeo = trackGeo(new THREE.TorusGeometry(0.45, 0.055, 7, 14));
  coamingGeo.rotateX(Math.PI / 2);
  coamingGeo.scale(0.9, 1.0, 1.46);
  const coaming = new THREE.Mesh(coamingGeo, brassMat);
  coaming.position.set(0, 0.52, -0.35);
  bodyTilt.add(coaming);

  // Curved brass-framed windshield
  const shieldGeo = trackGeo(
    new THREE.CylinderGeometry(0.36, 0.4, 0.34, 8, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
  );
  shieldGeo.rotateY(Math.PI);
  const shield = new THREE.Mesh(shieldGeo, glassMat);
  shield.position.set(0, 0.66, -0.82);
  shield.rotation.x = 0.25;
  bodyTilt.add(shield);

  // =========================================================================
  // 2. AVIATOR PILOT & ANIMATED FLUTTERING SCARF
  // =========================================================================
  const pilotGroup = new THREE.Group();
  pilotGroup.position.set(0, 0.55, -0.35);
  bodyTilt.add(pilotGroup);

  // Torso
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 8));
  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.position.set(0, 0.22, 0.04);
  torso.rotation.x = -0.16;
  torso.castShadow = true;
  pilotGroup.add(torso);

  // Shoulders & arms reaching forward
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.065, 0.45, 6));
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, jacketMat);
    arm.position.set(side * 0.22, 0.28, -0.14);
    arm.rotation.x = Math.PI * 0.36;
    arm.rotation.z = side * 0.16;
    pilotGroup.add(arm);
  }

  // Head & Aviator Helmet
  const headGeo = trackGeo(new THREE.IcosahedronGeometry(0.21, 1));
  const head = new THREE.Mesh(headGeo, leatherMat);
  head.position.set(0, 0.6, -0.02);
  head.castShadow = true;
  pilotGroup.add(head);

  // Brass aviator goggles band & lenses
  const gogglesBandGeo = trackGeo(new THREE.TorusGeometry(0.205, 0.028, 6, 12));
  gogglesBandGeo.rotateX(Math.PI / 2);
  const gogglesBand = new THREE.Mesh(gogglesBandGeo, brassMat);
  gogglesBand.position.set(0, 0.64, -0.02);
  pilotGroup.add(gogglesBand);

  // Collar + 5-segment fluttering scarf!
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.16, 0.055, 6, 10));
  collarGeo.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, scarfMat);
  collar.position.set(0, 0.43, 0.0);
  pilotGroup.add(collar);

  const scarfSegments: THREE.Mesh[] = [];
  let scarfParent: THREE.Object3D = pilotGroup;
  for (let i = 0; i < 5; i++) {
    const segLen = 0.22 - i * 0.014;
    const segWidth = 0.16 - i * 0.015;
    const segGeo = trackGeo(new THREE.BoxGeometry(segWidth, 0.026, segLen));
    segGeo.translate(0, 0, segLen * 0.5);
    const seg = new THREE.Mesh(segGeo, scarfMat);
    if (i === 0) {
      seg.position.set(0.05, 0.44, 0.14);
    } else {
      seg.position.set(0, 0, 0.22 - (i - 1) * 0.014);
    }
    scarfParent.add(seg);
    scarfSegments.push(seg);
    scarfParent = seg;
  }

  // =========================================================================
  // 3. ARTICULATED SWEEPING DA-VINCI WINGS (LEFT & RIGHT)
  // =========================================================================
  const wingGroups: THREE.Group[] = [];
  const outerWingGroups: THREE.Group[] = [];
  const wingTipMarkers: THREE.Object3D[] = [];

  function buildWing(side: -1 | 1): void {
    const innerGroup = new THREE.Group();
    innerGroup.position.set(side * 0.55, 0.22, -0.82);
    bodyTilt.add(innerGroup);
    wingGroups.push(innerGroup);

    // Inner brass shoulder medallion hinge
    const hubGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.11, 10));
    const hub = new THREE.Mesh(hubGeo, brassMat);
    hub.position.set(0, 0.04, 0);
    innerGroup.add(hub);

    // Inner main leading spar (mahogany)
    const innerSpan = 2.65;
    const innerSparGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.095, innerSpan, 7));
    innerSparGeo.rotateZ(-side * Math.PI * 0.5);
    innerSparGeo.translate(side * innerSpan * 0.5, 0.06, 0.08);
    const innerSpar = new THREE.Mesh(innerSparGeo, darkWoodMat);
    innerSpar.castShadow = true;
    innerGroup.add(innerSpar);

    // Brass trim strips along inner spar
    const innerTrimGeo = trackGeo(new THREE.BoxGeometry(innerSpan * 0.94, 0.04, 0.08));
    const innerTrim = new THREE.Mesh(innerTrimGeo, brassMat);
    innerTrim.position.set(side * innerSpan * 0.5, 0.11, 0.08);
    innerGroup.add(innerTrim);

    // Inner canvas panel (custom quad with curved/scalloped trailing edge)
    const innerCanvasGeo = buildScallopedPanelGeo(side, [
      [0.0, 0.06, 0.06],
      [innerSpan, 0.08, 0.12],
      [innerSpan, 0.01, 1.62],
      [innerSpan * 0.5, -0.02, 1.48],
      [0.0, 0.0, 1.68],
    ]);
    trackGeo(innerCanvasGeo);
    const innerCanvas = new THREE.Mesh(innerCanvasGeo, canvasMat);
    innerCanvas.castShadow = true;
    innerCanvas.receiveShadow = true;
    innerGroup.add(innerCanvas);

    // Inner ribs
    for (const frac of [0.35, 0.72]) {
      const rib = createWingRib(
        trackGeo,
        darkWoodMat,
        brassMat,
        new THREE.Vector3(side * innerSpan * frac, 0.07, 0.09),
        new THREE.Vector3(side * innerSpan * frac, -0.01, 1.56),
      );
      innerGroup.add(rib);
    }

    // Diagonal under-wing bracing strut
    const strut = createStrut(
      trackGeo,
      darkWoodMat,
      new THREE.Vector3(0, -0.52, 0.25),
      new THREE.Vector3(side * 1.8, 0.04, 0.25),
      0.045,
    );
    innerGroup.add(strut);

    // Outer hinged sweeping wing section
    const outerGroup = new THREE.Group();
    outerGroup.position.set(side * innerSpan, 0.08, 0.12);
    // Slight graceful gull-wing droop + sweep back matching aeroglide.jpg
    outerGroup.rotation.z = -side * 0.14;
    outerGroup.rotation.y = -side * 0.12;
    innerGroup.add(outerGroup);
    outerWingGroups.push(outerGroup);

    // Prominent brass elbow hinge medallion (signature detail in aeroglide.jpg!)
    const elbowGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12));
    const elbow = new THREE.Mesh(elbowGeo, brassMat);
    elbow.position.set(0, 0.02, 0);
    outerGroup.add(elbow);

    const elbowCapGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.15, 10));
    const elbowCap = new THREE.Mesh(elbowCapGeo, darkWoodMat);
    elbowCap.position.set(0, 0.02, 0);
    outerGroup.add(elbowCap);

    // Outer sweeping spar (curved 2-segment leading edge)
    const midX = side * 1.95;
    const tipX = side * 3.85;
    const midZ = 0.28;
    const tipZ = 0.85;
    const midY = -0.08;
    const tipY = -0.32;

    outerGroup.add(
      createStrut(
        trackGeo,
        darkWoodMat,
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(midX, midY, midZ),
        0.075,
      ),
    );
    outerGroup.add(
      createStrut(
        trackGeo,
        darkWoodMat,
        new THREE.Vector3(midX, midY, midZ),
        new THREE.Vector3(tipX, tipY, tipZ),
        0.055,
      ),
    );

    // Brass tip cap
    const brassTip = createStrut(
      trackGeo,
      brassMat,
      new THREE.Vector3(midX, midY + 0.03, midZ),
      new THREE.Vector3(tipX, tipY + 0.02, tipZ),
      0.03,
    );
    outerGroup.add(brassTip);

    // Outer scalloped bat-like canvas panels (3 fan bays radiating from elbow)
    const ribTips: Array<[number, number, number]> = [
      [0.0, -0.04, 1.5],
      [side * 1.25, -0.1, 1.65],
      [side * 2.55, -0.18, 1.52],
      [tipX, tipY, tipZ],
    ];

    const leadPoints: Array<[number, number, number]> = [
      [0, 0, 0],
      [side * 1.25, -0.05, 0.18],
      [side * 2.55, -0.15, 0.46],
      [tipX, tipY, tipZ],
    ];

    for (let b = 0; b < 3; b++) {
      const p0 = leadPoints[b];
      const p1 = leadPoints[b + 1];
      const t1 = ribTips[b + 1];
      const t0 = ribTips[b];
      const midTrail: [number, number, number] = [
        (t0[0] + t1[0]) * 0.5,
        (t0[1] + t1[1]) * 0.5 - 0.04,
        (t0[2] + t1[2]) * 0.5 - 0.22, // inward scallop!
      ];
      const bayGeo = buildScallopedPanelGeo(side, [p0, p1, t1, midTrail, t0]);
      trackGeo(bayGeo);
      const bayMesh = new THREE.Mesh(bayGeo, canvasMat);
      bayMesh.castShadow = true;
      bayMesh.receiveShadow = true;
      outerGroup.add(bayMesh);

      if (b < 2) {
        outerGroup.add(
          createWingRib(
            trackGeo,
            darkWoodMat,
            brassMat,
            new THREE.Vector3(p1[0], p1[1], p1[2]),
            new THREE.Vector3(t1[0], t1[1], t1[2]),
          ),
        );
      }
    }

    // Wingtip contrail anchor
    const tipMarker = new THREE.Object3D();
    tipMarker.position.set(tipX, tipY, tipZ);
    outerGroup.add(tipMarker);
    wingTipMarkers.push(tipMarker);
  }

  buildWing(-1);
  buildWing(1);

  // =========================================================================
  // 4. ORNATE TAIL ASSEMBLY (HORIZONTAL WINGS + VERTICAL RUDDER)
  // =========================================================================
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.08, 2.38);
  bodyTilt.add(tailGroup);

  const tailTipMarkers: THREE.Object3D[] = [];

  for (const side of [-1, 1] as const) {
    // Horizontal stabilizer spar
    tailGroup.add(
      createStrut(
        trackGeo,
        darkWoodMat,
        new THREE.Vector3(side * 0.15, 0.02, -0.25),
        new THREE.Vector3(side * 1.85, -0.06, 0.45),
        0.052,
      ),
    );

    const hTailGeo = buildScallopedPanelGeo(side, [
      [side * 0.12, 0.02, -0.25],
      [side * 1.85, -0.06, 0.45],
      [side * 1.42, -0.08, 1.18],
      [side * 0.72, -0.04, 0.92],
      [side * 0.1, 0.0, 1.02],
    ]);
    trackGeo(hTailGeo);
    const hTail = new THREE.Mesh(hTailGeo, canvasMat);
    hTail.castShadow = true;
    tailGroup.add(hTail);

    // Secondary tail rib
    tailGroup.add(
      createWingRib(
        trackGeo,
        darkWoodMat,
        brassMat,
        new THREE.Vector3(side * 0.85, -0.01, 0.05),
        new THREE.Vector3(side * 0.75, -0.04, 0.96),
      ),
    );

    // Tail brass hinge
    const tailHubGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8));
    const tailHub = new THREE.Mesh(tailHubGeo, brassMat);
    tailHub.position.set(side * 0.24, 0.03, -0.15);
    tailGroup.add(tailHub);

    // Tail contrail marker
    const tMark = new THREE.Object3D();
    tMark.position.set(side * 1.65, -0.07, 0.95);
    tailGroup.add(tMark);
    tailTipMarkers.push(tMark);
  }

  // Swept vertical tail fin with golden brass leading curve
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.35, 0);
  finShape.quadraticCurveTo(0.05, 0.95, 0.55, 1.18);
  finShape.quadraticCurveTo(0.68, 0.6, 0.92, 0.05);
  finShape.lineTo(-0.35, 0);
  const finGeo = trackGeo(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    }),
  );
  finGeo.translate(0, 0, -0.03);
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, canvasMat);
  finMesh.position.set(0, 0.05, 0.05);
  finMesh.castShadow = true;
  tailGroup.add(finMesh);

  // Brass leading trim on vertical fin
  const finTrim = createStrut(
    trackGeo,
    brassMat,
    new THREE.Vector3(0, 0.1, -0.3),
    new THREE.Vector3(0, 1.2, 0.58),
    0.048,
  );
  tailGroup.add(finTrim);

  // =========================================================================
  // 5. VINTAGE SPOKED LANDING WHEEL UNDERNEATH
  // =========================================================================
  const gearGroup = new THREE.Group();
  gearGroup.position.set(0, -0.45, -0.68);
  bodyTilt.add(gearGroup);

  for (const side of [-1, 1]) {
    gearGroup.add(
      createStrut(
        trackGeo,
        brassMat,
        new THREE.Vector3(side * 0.16, 0.05, 0.05),
        new THREE.Vector3(side * 0.1, -0.58, 0.0),
        0.035,
      ),
    );
  }

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, -0.58, 0);
  gearGroup.add(wheelGroup);

  const tireGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.068, 8, 16));
  tireGeo.rotateY(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  wheelGroup.add(tire);

  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 10));
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, brassMat);
  wheelGroup.add(rim);

  // =========================================================================
  // 6. WORLD-SPACE SILKY CONTRAIL RIBBONS (2 WINGTIPS + 2 TAILTIPS)
  // =========================================================================
  const trailGroup = new THREE.Group();
  const trails: RibbonTrail[] = [];
  const allMarkers = [...wingTipMarkers, ...tailTipMarkers];

  allMarkers.forEach((_, idx) => {
    const isMainWing = idx < 2;
    const trail = createRibbonTrail(isMainWing ? 0.34 : 0.16);
    trails.push(trail);
    trailGroup.add(trail.mesh);
  });

  const tmpWorldPos = new THREE.Vector3();
  const tmpForward = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const baseTrailColor = new THREE.Color(0xfff4df);
  const boostTrailColor = new THREE.Color(0xffd268);

  let flexSmooth = 0;

  function resetTrails(): void {
    for (const trail of trails) {
      trail.initialized = false;
    }
  }

  function update(params: {
    dt: number;
    elapsed: number;
    climbRate: number;
    bankAngle: number;
    speedRatio: number;
    boostAmount: number;
    cadenceBoost: boolean;
  }): void {
    const { dt, elapsed, climbRate, bankAngle, speedRatio, boostAmount, cadenceBoost } =
      params;

    // Responsive pitch & roll on inner bodyTilt group
    const targetPitch = THREE.MathUtils.clamp(climbRate * 0.022, -0.34, 0.36);
    bodyTilt.rotation.x = THREE.MathUtils.lerp(
      bodyTilt.rotation.x,
      targetPitch,
      Math.min(1, dt * 8),
    );
    bodyTilt.rotation.z = THREE.MathUtils.lerp(
      bodyTilt.rotation.z,
      bankAngle,
      Math.min(1, dt * 7),
    );

    // Subtle organic aerodynamic hover breathe
    bodyTilt.position.y = Math.sin(elapsed * 2.6) * 0.08;

    // Wing flex: climbing pushes wings slightly downward (loaded), diving arches up slightly + gentle flutter
    const targetFlex = THREE.MathUtils.clamp(-climbRate * 0.0085, -0.12, 0.12);
    flexSmooth = THREE.MathUtils.lerp(flexSmooth, targetFlex, Math.min(1, dt * 6));
    const flutter = Math.sin(elapsed * (7.5 + speedRatio * 5)) * 0.014;

    wingGroups[0].rotation.z = -(flexSmooth + flutter);
    wingGroups[1].rotation.z = flexSmooth + flutter;
    outerWingGroups[0].rotation.z = 0.14 - (flexSmooth * 1.45 + flutter * 1.8);
    outerWingGroups[1].rotation.z = -0.14 + (flexSmooth * 1.45 + flutter * 1.8);

    // Landing wheel slowly spins in the slipstream
    wheelGroup.rotation.x -= dt * (4 + speedRatio * 6);

    // Fluttering aviator scarf wave!
    const waveFreq = 12 + speedRatio * 10 + boostAmount * 6;
    for (let i = 0; i < scarfSegments.length; i++) {
      const seg = scarfSegments[i];
      const phase = elapsed * waveFreq - i * 0.85;
      seg.rotation.y = Math.sin(phase) * (0.18 + i * 0.065) - bankAngle * 0.25;
      seg.rotation.x = 0.08 + Math.cos(phase * 1.3) * (0.1 + i * 0.035);
    }

    // Update world matrices so contrail tips read fresh world coordinates
    root.updateMatrixWorld(true);

    const glowFactor = Math.max(boostAmount, cadenceBoost ? 0.65 : 0);
    for (let i = 0; i < trails.length; i++) {
      const trail = trails[i];
      allMarkers[i].getWorldPosition(tmpWorldPos);
      updateRibbonTrail(
        trail,
        tmpWorldPos,
        tmpForward,
        tmpRight,
        tmpUp,
        glowFactor,
        baseTrailColor,
        boostTrailColor,
      );
    }
  }

  function dispose(): void {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of trails) {
      t.geometry.dispose();
      t.material.dispose();
    }
  }

  return { root, trailGroup, update, resetTrails, dispose };
}

/** Build a custom double-sided scalloped polygon panel (5 vertices -> 3 triangles fan) */
function buildScallopedPanelGeo(
  side: -1 | 1,
  pts: Array<[number, number, number]>,
): THREE.BufferGeometry {
  const positions = new Float32Array(pts.length * 3);
  for (let i = 0; i < pts.length; i++) {
    positions[i * 3] = pts[i][0];
    positions[i * 3 + 1] = pts[i][1];
    positions[i * 3 + 2] = pts[i][2];
  }
  const indices =
    side === 1 ? [0, 1, 3, 1, 2, 3, 0, 3, 4] : [0, 3, 1, 1, 3, 2, 0, 4, 3];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Helper to connect two 3D points with a cylindrical strut */
function createStrut(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  material: THREE.Material,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(end, start);
  const length = dir.length();
  const geo = trackGeo(new THREE.CylinderGeometry(radius * 0.85, radius, length, 6));
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(start).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

/** Helper to create a wooden wing rib with brass tip ferrule */
function createWingRib(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  woodMat: THREE.Material,
  brassMat: THREE.Material,
  start: THREE.Vector3,
  end: THREE.Vector3,
): THREE.Group {
  const grp = new THREE.Group();
  grp.add(createStrut(trackGeo, woodMat, start, end, 0.036));
  const ferruleGeo = trackGeo(new THREE.SphereGeometry(0.052, 6, 5));
  const ferrule = new THREE.Mesh(ferruleGeo, brassMat);
  ferrule.position.copy(end);
  grp.add(ferrule);
  return grp;
}

function createRibbonTrail(baseWidth: number): RibbonTrail {
  const vertexCount = TRAIL_SEGMENTS * 2;
  const positions = new Float32Array(vertexCount * 3);
  const alphas = new Float32Array(vertexCount);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    const t = i / (TRAIL_SEGMENTS - 1);
    alphas[i * 2] = 1 - t;
    alphas[i * 2 + 1] = 1 - t;
    uvs[i * 2 * 2] = t;
    uvs[i * 2 * 2 + 1] = 0;
    uvs[(i * 2 + 1) * 2] = t;
    uvs[(i * 2 + 1) * 2 + 1] = 1;

    if (i < TRAIL_SEGMENTS - 1) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    vertexShader: TRAIL_VERTEX_SHADER,
    fragmentShader: TRAIL_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(0xfff4df) },
      uOpacity: { value: 0.42 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;

  const points: THREE.Vector3[] = [];
  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    points.push(new THREE.Vector3());
  }

  return { mesh, geometry, material, points, initialized: false, baseWidth };
}

function updateRibbonTrail(
  trail: RibbonTrail,
  headPos: THREE.Vector3,
  tmpForward: THREE.Vector3,
  tmpRight: THREE.Vector3,
  tmpUp: THREE.Vector3,
  glowFactor: number,
  baseColor: THREE.Color,
  boostColor: THREE.Color,
): void {
  if (!trail.initialized) {
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      trail.points[i].copy(headPos);
    }
    trail.initialized = true;
  } else {
    // Shift history back by one slot
    for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
      trail.points[i].copy(trail.points[i - 1]);
    }
    trail.points[0].copy(headPos);
  }

  const posAttr = trail.geometry.getAttribute('position') as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;

  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    const curr = trail.points[i];
    const next = trail.points[Math.min(i + 1, TRAIL_SEGMENTS - 1)];
    const prev = trail.points[Math.max(i - 1, 0)];
    tmpForward.subVectors(prev, next);
    if (tmpForward.lengthSq() < 0.0001) {
      tmpForward.set(0, 0, -1);
    } else {
      tmpForward.normalize();
    }
    tmpRight.crossVectors(tmpForward, tmpUp);
    if (tmpRight.lengthSq() < 0.0001) {
      tmpRight.set(1, 0, 0);
    } else {
      tmpRight.normalize();
    }

    const t = i / (TRAIL_SEGMENTS - 1);
    const halfW = trail.baseWidth * (0.45 + t * 1.4) * (1 + glowFactor * 0.45);

    const v0 = i * 2 * 3;
    const v1 = (i * 2 + 1) * 3;
    arr[v0] = curr.x - tmpRight.x * halfW;
    arr[v0 + 1] = curr.y - tmpRight.y * halfW;
    arr[v0 + 2] = curr.z - tmpRight.z * halfW;

    arr[v1] = curr.x + tmpRight.x * halfW;
    arr[v1 + 1] = curr.y + tmpRight.y * halfW;
    arr[v1 + 2] = curr.z + tmpRight.z * halfW;
  }

  posAttr.needsUpdate = true;
  trail.material.uniforms.uColor.value.copy(baseColor).lerp(boostColor, glowFactor);
  trail.material.uniforms.uOpacity.value = 0.36 + glowFactor * 0.32;
}
