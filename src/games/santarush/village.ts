import * as THREE from 'three';
import {
  ROAD_SEGMENT_COUNT,
  ROAD_SEGMENT_LENGTH,
  STREET_HALF_WIDTH,
  clamp,
  damp,
} from './constants';
import type { SantaRushTextures } from './textures';

interface ElfEntity {
  root: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  side: -1 | 1;
  baseZ: number;
  tossAnim: number;
  phase: number;
}

export interface VillageSystem {
  group: THREE.Group;
  update: (
    dt: number,
    speedMps: number,
    phase: 'rush' | 'safe',
    phaseRemainingSec: number,
  ) => void;
  /** Returns the current Z of the Safe Zone archway (useful for stopping kids behind it) */
  getSafeArchZ: () => number;
  /** Triggers a random sidewalk elf to toss a gift and returns their hand world position */
  triggerElfToss: (out: THREE.Vector3) => THREE.Vector3;
  reset: () => void;
  dispose: () => void;
}

export function createVillageSystem(textures: SantaRushTextures): VillageSystem {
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

  // =========================================================================
  // 1. TWILIGHT STARRY SKY DOME & DISTANT ALPINE RIDGE
  // =========================================================================
  const skyGeo = regGeo(new THREE.SphereGeometry(220, 24, 16));
  const skyMat = regMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x0f1d3d) },
        uMid: { value: new THREE.Color(0x233b69) },
        uHorizon: { value: new THREE.Color(0x526b96) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uTop, smoothstep(0.24, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // Subtle twinkling night stars in upper twilight sky
  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = 0.18 + Math.random() * 0.95;
    const r = 185;
    starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    starPos[i * 3 + 1] = Math.sin(phi) * r;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = regGeo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = regMat(
    new THREE.PointsMaterial({
      color: 0xfff7dd,
      size: 1.4,
      map: textures.softParticle,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  group.add(new THREE.Points(starGeo, starMat));

  // Distant snowy mountain silhouette far ahead along -Z
  const mountainMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x3b537d, roughness: 0.95, metalness: 0.0 }),
  );
  const ridgePeaks: Array<[number, number, number, number]> = [
    [-46, -155, 42, 34],
    [-12, -172, 52, 40],
    [24, -162, 46, 36],
    [58, -152, 40, 31],
  ];
  for (const [mx, mz, mr, mh] of ridgePeaks) {
    const peak = new THREE.Mesh(regGeo(new THREE.ConeGeometry(mr, mh, 6)), mountainMat);
    peak.position.set(mx, mh * 0.42 - 3, mz);
    group.add(peak);
  }

  // =========================================================================
  // 2. ENDLESS SNOWY COBBLESTONE STREET + SNOWY SIDEWALKS
  // =========================================================================
  const totalRoadLen = ROAD_SEGMENT_LENGTH * ROAD_SEGMENT_COUNT;
  const roadMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.snowRoad,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  textures.snowRoad.repeat.set(1, 14);
  const roadMesh = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(STREET_HALF_WIDTH * 2.18, totalRoadLen)),
    roadMat,
  );
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, -totalRoadLen * 0.36);
  group.add(roadMesh);

  // Raised snowy sidewalks & snowfields flanking both sides
  const snowGroundMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xe6f0fc, roughness: 0.9, metalness: 0.02 }),
  );
  const sidewalkGeo = regGeo(new THREE.BoxGeometry(22, 0.24, totalRoadLen));
  const sidewalkL = new THREE.Mesh(sidewalkGeo, snowGroundMat);
  sidewalkL.position.set(-(STREET_HALF_WIDTH + 11.1), 0.04, -totalRoadLen * 0.36);
  const sidewalkR = new THREE.Mesh(sidewalkGeo, snowGroundMat);
  sidewalkR.position.set(STREET_HALF_WIDTH + 11.1, 0.04, -totalRoadLen * 0.36);
  group.add(sidewalkL, sidewalkR);

  // =========================================================================
  // 3. SHARED MATERIALS & GEOMETRIES FOR CHALETS, LAMPPOSTS & PINES
  // =========================================================================
  const chaletMats = [
    regMat(new THREE.MeshStandardMaterial({ map: textures.chaletCream, roughness: 0.82 })),
    regMat(new THREE.MeshStandardMaterial({ map: textures.chaletWarm, roughness: 0.82 })),
    regMat(new THREE.MeshStandardMaterial({ map: textures.chaletFrost, roughness: 0.82 })),
  ];
  const darkWoodMat = regMat(new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.85 }));
  const shutterGreenMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x1e5c3a, roughness: 0.78 }),
  );
  const roofSnowMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xf0f6ff, roughness: 0.88, metalness: 0.02 }),
  );
  const windowMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.warmWindow,
      emissiveMap: textures.warmWindow,
      emissive: new THREE.Color(0xffbd52),
      emissiveIntensity: 1.45,
      roughness: 0.3,
    }),
  );
  const awningMat = regMat(
    new THREE.MeshStandardMaterial({ map: textures.awningStripe, roughness: 0.75 }),
  );
  const pineGreenMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x1e5b38, roughness: 0.88 }),
  );
  const wreathRedMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0xd92530, roughness: 0.55 }),
  );
  const candyPostMat = regMat(
    new THREE.MeshStandardMaterial({ map: textures.candyCane, roughness: 0.38, metalness: 0.12 }),
  );
  const ironMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x222936, roughness: 0.52, metalness: 0.65 }),
  );
  const lanternGlowMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5cc,
      emissive: 0xffc857,
      emissiveIntensity: 2.35,
      roughness: 0.2,
    }),
  );
  const garlandBulbMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe8a3,
      emissive: 0xffbc42,
      emissiveIntensity: 2.1,
      roughness: 0.25,
    }),
  );

  // Shared sub-geometries
  const windowGeo = regGeo(new THREE.PlaneGeometry(1.3, 1.55));
  const shutterGeo = regGeo(new THREE.BoxGeometry(0.32, 1.55, 0.08));
  const wreathGeo = regGeo(new THREE.TorusGeometry(0.42, 0.12, 7, 14));
  const bowDotGeo = regGeo(new THREE.SphereGeometry(0.14, 8, 8));
  const poleBaseGeo = regGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 10));
  const poleShaftGeo = regGeo(new THREE.CylinderGeometry(0.085, 0.095, 3.3, 10));
  const lanternGlassGeo = regGeo(new THREE.CylinderGeometry(0.24, 0.16, 0.52, 6));
  const lanternCapGeo = regGeo(new THREE.ConeGeometry(0.32, 0.28, 6));
  const pineCone1Geo = regGeo(new THREE.ConeGeometry(1.15, 1.85, 8));
  const pineCone2Geo = regGeo(new THREE.ConeGeometry(0.88, 1.55, 8));
  const pineCone3Geo = regGeo(new THREE.ConeGeometry(0.58, 1.2, 8));
  const pineCapGeo = regGeo(new THREE.ConeGeometry(0.6, 0.52, 8));
  const trunkGeo = regGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.8, 8));
  const snowDriftGeo = regGeo(new THREE.SphereGeometry(1.0, 10, 8));
  const bulbSmallGeo = regGeo(new THREE.SphereGeometry(0.085, 6, 6));

  const buildLamppost = (): THREE.Group => {
    const post = new THREE.Group();
    const base = new THREE.Mesh(poleBaseGeo, ironMat);
    base.position.y = 0.45;
    const shaft = new THREE.Mesh(poleShaftGeo, candyPostMat);
    shaft.position.y = 2.45;
    const glass = new THREE.Mesh(lanternGlassGeo, lanternGlowMat);
    glass.position.y = 4.32;
    const cap = new THREE.Mesh(lanternCapGeo, ironMat);
    cap.position.y = 4.72;
    const bow = new THREE.Mesh(bowDotGeo, wreathRedMat);
    bow.scale.set(1.8, 1.0, 1.1);
    bow.position.y = 3.72;
    post.add(base, shaft, glass, cap, bow);
    return post;
  };

  const buildFrostedPine = (scale: number): THREE.Group => {
    const tree = new THREE.Group();
    tree.scale.setScalar(scale);
    const trunk = new THREE.Mesh(trunkGeo, darkWoodMat);
    trunk.position.y = 0.4;
    const c1 = new THREE.Mesh(pineCone1Geo, pineGreenMat);
    c1.position.y = 1.55;
    const c2 = new THREE.Mesh(pineCone2Geo, pineGreenMat);
    c2.position.y = 2.55;
    const c3 = new THREE.Mesh(pineCone3Geo, pineGreenMat);
    c3.position.y = 3.45;
    const snowCap = new THREE.Mesh(pineCapGeo, roofSnowMat);
    snowCap.position.y = 3.85;
    tree.add(trunk, c1, c2, c3, snowCap);

    // 4 festive fairy bulbs on tree
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const b = new THREE.Mesh(bulbSmallGeo, i % 2 === 0 ? garlandBulbMat : wreathRedMat);
      b.position.set(Math.cos(a) * 0.72, 1.65 + (i % 2) * 0.85, Math.sin(a) * 0.72);
      tree.add(b);
    }
    return tree;
  };

  const buildChalet = (variant: number, side: -1 | 1): THREE.Group => {
    const chalet = new THREE.Group();
    const w = 6.2 + (variant % 3) * 0.9;
    const h = 5.4 + (variant % 2) * 1.15;
    const d = 8.4 + ((variant + 1) % 3) * 1.1;

    const wallGeo = regGeo(new THREE.BoxGeometry(w, h, d));
    const wall = new THREE.Mesh(wallGeo, chaletMats[variant % chaletMats.length]);
    wall.position.y = h / 2;
    chalet.add(wall);

    // Steep snowy pitched roof
    const roofH = 2.9;
    const roofGeo = regGeo(new THREE.ConeGeometry(Math.max(w, d) * 0.74, roofH, 4));
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofSnowMat);
    roof.scale.set(w / Math.max(w, d) + 0.14, 1, d / Math.max(w, d) + 0.12);
    roof.position.y = h + roofH * 0.46;
    chalet.add(roof);

    // Chimney
    const chim = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.85, 1.8, 0.85)), darkWoodMat);
    chim.position.set(side * 0.9, h + roofH * 0.62, -1.2);
    chalet.add(chim);

    // Street-facing wall X (facing inward toward x = 0)
    const faceX = -side * (w / 2 + 0.04);
    const faceRotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;

    // Warm glowing upper & lower windows with green shutters
    const winPositions: Array<[number, number]> = [
      [1.7, -2.0],
      [1.7, 2.0],
      [h - 1.5, -1.8],
      [h - 1.5, 1.8],
    ];
    for (const [wy, wz] of winPositions) {
      const win = new THREE.Mesh(windowGeo, windowMat);
      win.position.set(faceX, wy, wz);
      win.rotation.y = faceRotY;
      chalet.add(win);

      const s1 = new THREE.Mesh(shutterGeo, shutterGreenMat);
      s1.position.set(faceX, wy, wz - 0.82);
      s1.rotation.y = faceRotY;
      const s2 = new THREE.Mesh(shutterGeo, shutterGreenMat);
      s2.position.set(faceX, wy, wz + 0.82);
      s2.rotation.y = faceRotY;
      chalet.add(s1, s2);
    }

    // Cozy front door + red-and-white striped shop awning
    const door = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.14, 2.15, 1.25)), darkWoodMat);
    door.position.set(faceX, 1.08, 0);
    chalet.add(door);

    const awning = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.15, 0.14, 3.6)), awningMat);
    awning.position.set(faceX - side * 0.55, 2.75, 0);
    awning.rotation.z = side * 0.34;
    chalet.add(awning);

    // Pine Christmas wreath with red bow on upper facade
    const wreath = new THREE.Mesh(wreathGeo, pineGreenMat);
    wreath.position.set(faceX - side * 0.08, h - 0.7, 0);
    wreath.rotation.y = faceRotY;
    const wBow = new THREE.Mesh(bowDotGeo, wreathRedMat);
    wBow.position.set(faceX - side * 0.14, h - 1.08, 0);
    chalet.add(wreath, wBow);

    // Warm glowing fairy light garland along the eave
    for (let i = -3; i <= 3; i++) {
      const bulb = new THREE.Mesh(bulbSmallGeo, garlandBulbMat);
      bulb.position.set(faceX - side * 0.15, h - 0.15 - Math.abs(i) * 0.05, i * (d * 0.13));
      chalet.add(bulb);
    }

    return chalet;
  };

  // Build endless recycling street segments
  const segments: THREE.Group[] = [];
  for (let s = 0; s < ROAD_SEGMENT_COUNT; s++) {
    const seg = new THREE.Group();
    const zBase = 36 - s * ROAD_SEGMENT_LENGTH;
    seg.position.z = zBase;

    // 2 Chalets per side per 26m segment
    for (const side of [-1, 1] as const) {
      const c1 = buildChalet(s * 2 + (side === 1 ? 1 : 0), side);
      c1.position.set(side * (STREET_HALF_WIDTH + 5.1), 0.14, -6.4);
      seg.add(c1);

      const c2 = buildChalet(s * 2 + 2 + (side === 1 ? 1 : 0), side);
      c2.position.set(side * (STREET_HALF_WIDTH + 5.3), 0.14, 6.4);
      seg.add(c2);

      // Candy-cane lampposts lining the sidewalk
      const lamp1 = buildLamppost();
      lamp1.position.set(side * (STREET_HALF_WIDTH + 0.65), 0.12, -11.5);
      seg.add(lamp1);

      const lamp2 = buildLamppost();
      lamp2.position.set(side * (STREET_HALF_WIDTH + 0.65), 0.12, 1.5);
      seg.add(lamp2);

      // Frosted Christmas pine trees between buildings
      const pine = buildFrostedPine(0.85 + ((s + (side > 0 ? 1 : 0)) % 3) * 0.16);
      pine.position.set(side * (STREET_HALF_WIDTH + 1.85), 0.12, -0.3 + side * 0.8);
      seg.add(pine);

      // Soft snowdrift bank along the curb
      const drift = new THREE.Mesh(snowDriftGeo, roofSnowMat);
      drift.scale.set(1.3, 0.36, 2.6);
      drift.position.set(side * (STREET_HALF_WIDTH + 0.55), 0.08, 7.8);
      seg.add(drift);
    }

    group.add(seg);
    segments.push(seg);
  }

  // =========================================================================
  // 4. GIANT ILLUMINATED SAFE ZONE ARCHWAY ("ZONE SÛRE · RAVITAILLEMENT LUTINS")
  // =========================================================================
  const safeArchGroup = new THREE.Group();
  const archSpanX = STREET_HALF_WIDTH + 0.35;
  const archHeight = 5.4;

  const pillarGeo = regGeo(new THREE.CylinderGeometry(0.42, 0.48, archHeight, 14));
  const pillarL = new THREE.Mesh(pillarGeo, candyPostMat);
  pillarL.position.set(-archSpanX, archHeight / 2, 0);
  const pillarR = new THREE.Mesh(pillarGeo, candyPostMat);
  pillarR.position.set(archSpanX, archHeight / 2, 0);
  safeArchGroup.add(pillarL, pillarR);

  // Pine garland rings wrapped around pillars
  const ringGeo = regGeo(new THREE.TorusGeometry(0.5, 0.13, 8, 16));
  for (let h = 1.2; h <= 4.4; h += 1.05) {
    const rL = new THREE.Mesh(ringGeo, pineGreenMat);
    rL.rotation.x = Math.PI / 2;
    rL.position.set(-archSpanX, h, 0);
    const rR = rL.clone();
    rR.position.x = archSpanX;
    safeArchGroup.add(rL, rR);
  }

  // Glowing archway top sign (visible from BOTH front and rear!)
  const archBannerMat = regMat(
    new THREE.MeshStandardMaterial({
      map: textures.safeArchBanner,
      emissiveMap: textures.safeArchBanner,
      emissive: new THREE.Color(0x9effc2),
      emissiveIntensity: 0.72,
      roughness: 0.35,
    }),
  );
  const archBoardW = archSpanX * 2 + 1.2;
  const archBoardH = 2.4;
  const archBacking = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(archBoardW + 0.25, archBoardH + 0.25, 0.35)),
    pineGreenMat,
  );
  archBacking.position.set(0, archHeight + 0.85, 0);
  safeArchGroup.add(archBacking);

  const bannerFront = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(archBoardW, archBoardH)),
    archBannerMat,
  );
  bannerFront.position.set(0, archHeight + 0.85, 0.19);
  const bannerBack = bannerFront.clone();
  bannerBack.position.z = -0.19;
  bannerBack.rotation.y = Math.PI;
  safeArchGroup.add(bannerFront, bannerBack);

  // Twinkling emerald/gold arch light
  const archLight = new THREE.PointLight(0x6dffaa, 2.4, 16, 1.5);
  archLight.position.set(0, archHeight - 0.3, 0.8);
  safeArchGroup.add(archLight);

  safeArchGroup.position.set(0, 0, -140);
  safeArchGroup.visible = false;
  group.add(safeArchGroup);

  // =========================================================================
  // 5. ANIMATED 3D SIDEWALK ELVES (ACTIVE DURING SAFE ZONE REFILL!)
  // =========================================================================
  const elvesGroup = new THREE.Group();
  const elfGreenMat = regMat(
    new THREE.MeshStandardMaterial({ color: 0x1ea84c, roughness: 0.72 }),
  );
  const elfRedMat = regMat(new THREE.MeshStandardMaterial({ color: 0xd92632, roughness: 0.65 }));
  const elfSkinMat = regMat(new THREE.MeshStandardMaterial({ color: 0xffd0b5, roughness: 0.7 }));
  const elfBellMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd857,
      emissive: 0xffb822,
      emissiveIntensity: 0.6,
      metalness: 0.7,
      roughness: 0.25,
    }),
  );

  const elfBodyGeo = regGeo(new THREE.ConeGeometry(0.32, 0.85, 10));
  const elfHeadGeo = regGeo(new THREE.SphereGeometry(0.21, 10, 10));
  const elfHatGeo = regGeo(new THREE.ConeGeometry(0.22, 0.56, 10));
  const elfArmGeo = regGeo(new THREE.CapsuleGeometry(0.06, 0.28, 4, 8));
  const elfBellGeo = regGeo(new THREE.SphereGeometry(0.065, 8, 8));

  const elves: ElfEntity[] = [];
  const elfOffsets: Array<[-1 | 1, number]> = [
    [-1, -5.0],
    [1, -4.2],
    [-1, -1.6],
    [1, -0.8],
    [-1, 1.9],
    [1, 2.4],
  ];

  for (let i = 0; i < elfOffsets.length; i++) {
    const [side, bz] = elfOffsets[i];
    const root = new THREE.Group();

    const body = new THREE.Mesh(elfBodyGeo, elfGreenMat);
    body.position.y = 0.62;
    root.add(body);

    const collar = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.18, 0.055, 6, 12)),
      elfRedMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.96;
    root.add(collar);

    const head = new THREE.Mesh(elfHeadGeo, elfSkinMat);
    head.position.y = 1.18;
    root.add(head);

    const hat = new THREE.Mesh(elfHatGeo, elfGreenMat);
    hat.position.set(0, 1.54, 0.03);
    hat.rotation.x = -0.18;
    root.add(hat);

    const bell = new THREE.Mesh(elfBellGeo, elfBellMat);
    bell.position.set(0, 1.82, 0.08);
    root.add(bell);

    const makeElfArm = (armSide: -1 | 1) => {
      const pivot = new THREE.Group();
      pivot.position.set(armSide * 0.25, 0.92, 0);
      const limb = new THREE.Mesh(elfArmGeo, elfGreenMat);
      limb.position.y = -0.16;
      pivot.add(limb);
      root.add(pivot);
      return pivot;
    };
    const armL = makeElfArm(-1);
    const armR = makeElfArm(1);

    // Face inward toward Santa on the street!
    root.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    root.position.set(side * (STREET_HALF_WIDTH + 0.15), 0.14, bz);
    elvesGroup.add(root);

    elves.push({
      root,
      armL,
      armR,
      side,
      baseZ: bz,
      tossAnim: 0,
      phase: i * 1.1,
    });
  }
  elvesGroup.visible = false;
  group.add(elvesGroup);

  // =========================================================================
  // 6. FALLING 3D SNOWFLAKES SYSTEM
  // =========================================================================
  const snowCount = 900;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowDrifts = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 44;
    snowPositions[i * 3 + 1] = Math.random() * 22;
    snowPositions[i * 3 + 2] = Math.random() * 64 - 44;
    snowDrifts[i] = Math.random() * Math.PI * 2;
  }
  const snowGeo = regGeo(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = regMat(
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.28,
      map: textures.softParticle,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  group.add(snowPoints);

  // Dynamic state
  let elapsed = 0;
  let safeArchZ = -140;
  let elvesVisibility = 0;
  let lastElfIdx = 0;

  return {
    group,
    update: (dt, speedMps, phase, phaseRemainingSec) => {
      elapsed += dt;

      // Scroll road UV seamlessly with Santa's speed
      const scrollDist = speedMps * dt;
      textures.snowRoad.offset.y = (textures.snowRoad.offset.y + scrollDist * 0.088) % 1;

      // Recycle street segments far behind the rear chase camera so houses never pop on screen
      const wrapBehindZ = 46;
      const totalSpan = ROAD_SEGMENT_LENGTH * ROAD_SEGMENT_COUNT;
      for (const seg of segments) {
        seg.position.z += scrollDist;
        if (seg.position.z > wrapBehindZ) {
          seg.position.z -= totalSpan;
        }
      }

      // Position Safe Zone Archway smoothly!
      if (phase === 'rush' && phaseRemainingSec <= 8.5) {
        // Approach ahead down the street, landing right at z = 0 when phaseRemainingSec hits 0!
        safeArchGroup.visible = true;
        const targetZ = -(phaseRemainingSec * Math.max(8.5, speedMps * 0.95));
        safeArchZ = damp(safeArchZ, targetZ, 7.0, dt);
        safeArchGroup.position.z = safeArchZ;
      } else if (phase === 'safe') {
        safeArchGroup.visible = true;
        // Archway settles cleanly behind Santa (z = +4.8) so kids celebrate right behind it!
        safeArchZ = damp(safeArchZ, 4.8, 3.2, dt);
        safeArchGroup.position.z = safeArchZ;
      } else {
        // Drift away behind camera when transitioning back to Rush
        if (safeArchGroup.visible) {
          safeArchZ += Math.max(10, speedMps) * dt;
          safeArchGroup.position.z = safeArchZ;
          if (safeArchZ > 42) {
            safeArchGroup.visible = false;
            safeArchZ = -140;
          }
        }
      }

      // Pulse Safe Arch banner glow gently
      if (safeArchGroup.visible) {
        archBannerMat.emissiveIntensity = 0.65 + Math.sin(elapsed * 5.0) * 0.18;
      }

      // Animate Safe Zone Elves!
      elvesVisibility = damp(elvesVisibility, phase === 'safe' ? 1 : 0, 5.5, dt);
      elvesGroup.visible = elvesVisibility > 0.03;
      if (elvesGroup.visible) {
        for (const elf of elves) {
          const hop = Math.abs(Math.sin(elapsed * 6.5 + elf.phase)) * 0.16;
          elf.root.position.y = 0.14 + hop - (1 - elvesVisibility) * 1.4;
          elf.root.position.x =
            elf.side * (STREET_HALF_WIDTH + 0.15 + (1 - elvesVisibility) * 1.5);

          if (elf.tossAnim > 0) {
            elf.tossAnim = Math.max(0, elf.tossAnim - dt * 2.8);
            const swing = Math.sin(elf.tossAnim * Math.PI) * 2.1;
            elf.armL.rotation.x = -swing;
            elf.armR.rotation.x = -swing;
          } else {
            // Cheerful waving!
            elf.armL.rotation.x = -2.1 + Math.sin(elapsed * 9 + elf.phase) * 0.45;
            elf.armR.rotation.x = -2.1 - Math.sin(elapsed * 9 + elf.phase) * 0.45;
          }
        }
      }

      // Update swirling 3D snowflakes
      const posAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const snowWindZ = clamp(speedMps * 0.65, 2.0, 12.0);
      for (let i = 0; i < snowCount; i++) {
        const idx = i * 3;
        arr[idx] += Math.sin(elapsed * 1.4 + snowDrifts[i]) * 0.55 * dt;
        arr[idx + 1] -= (2.2 + (i % 4) * 0.45) * dt;
        arr[idx + 2] += snowWindZ * dt;

        if (arr[idx + 1] < 0) {
          arr[idx + 1] = 20 + Math.random() * 3;
          arr[idx] = (Math.random() - 0.5) * 42;
        }
        if (arr[idx + 2] > 20) {
          arr[idx + 2] -= 64;
        }
      }
      posAttr.needsUpdate = true;
    },

    getSafeArchZ: () => (safeArchGroup.visible ? safeArchZ : 5.0),

    triggerElfToss: (out) => {
      lastElfIdx = (lastElfIdx + 1) % elves.length;
      const elf = elves[lastElfIdx];
      elf.tossAnim = 1.0;
      out.set(elf.root.position.x - elf.side * 0.4, elf.root.position.y + 1.25, elf.baseZ);
      return out;
    },

    reset: () => {
      safeArchZ = -140;
      safeArchGroup.visible = false;
      safeArchGroup.position.z = -140;
      elvesVisibility = 0;
      elvesGroup.visible = false;
      for (let s = 0; s < segments.length; s++) {
        segments[s].position.z = 36 - s * ROAD_SEGMENT_LENGTH;
      }
    },

    dispose: () => {
      for (const g of geoms) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
