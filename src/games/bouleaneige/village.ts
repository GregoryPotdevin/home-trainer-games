import * as THREE from 'three';
import {
  COZY_PALETTE,
  TOTAL_STRUCTURES,
  VILLAGE_MILESTONES,
  getTerrainHeight,
} from './constants';
import type { BouleTextures } from './textures';

export interface VillageSystem {
  group: THREE.Group;
  getUnlockedCount: () => number;
  unlockNext: () => { index: number; milestone: (typeof VILLAGE_MILESTONES)[number] } | null;
  reset: () => void;
  update: (
    dt: number,
    time: number,
    cadenceRpm: number,
    isPedaling: boolean,
    swirlBoost: number,
  ) => void;
  dispose: () => void;
}

interface MilestoneNode {
  group: THREE.Group;
  unlocked: boolean;
  animProgress: number; // 0..1 elastic pop-in
  baseY: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  age: number;
  maxAge: number;
  driftX: number;
  driftZ: number;
  activeFn: () => boolean;
}

interface SkaterActor {
  group: THREE.Group;
  phase: number;
  speed: number;
  rx: number;
  rz: number;
  figureEight: boolean;
}

interface TwinkleLight {
  mesh: THREE.Mesh;
  phase: number;
  baseScale: number;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function createVillageSystem(textures: BouleTextures): VillageSystem {
  const group = new THREE.Group();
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

  // =========================================================================
  // SHARED HANDCRAFTED MATERIALS
  // =========================================================================
  const snowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: COZY_PALETTE.snowWhite,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const snowRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7faff,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stone,
      color: 0xb9aea2,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.walnut,
      color: 0x6a4026,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const warmWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b5633,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );
  const chaletWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.chaletWall,
      emissive: 0xffb84d,
      emissiveMap: textures.chaletEmissive,
      emissiveIntensity: 1.55,
      roughness: 0.78,
    }),
  );
  const pineDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: COZY_PALETTE.pineDark,
      roughness: 0.85,
    }),
  );
  const pineMidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: COZY_PALETTE.pineMid,
      roughness: 0.82,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.brass,
      color: 0xeac16d,
      roughness: 0.28,
      metalness: 0.82,
    }),
  );
  const ironMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22262b,
      roughness: 0.48,
      metalness: 0.72,
    }),
  );
  const trainRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb52422,
      roughness: 0.36,
      metalness: 0.22,
    }),
  );
  const warmGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffc663,
      emissiveIntensity: 2.6,
      roughness: 0.2,
    }),
  );
  const starGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff6c9,
      emissive: 0xffcf54,
      emissiveIntensity: 3.1,
      roughness: 0.18,
      metalness: 0.4,
    }),
  );
  const redOrnamentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd42c2a,
      emissive: 0x6b0c0c,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.55,
    }),
  );
  const goldOrnamentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7cf68,
      emissive: 0x996515,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.78,
    }),
  );
  const blueGiftMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2d6aa3,
      roughness: 0.5,
    }),
  );
  const greenGiftMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2d7a47,
      roughness: 0.5,
    }),
  );
  const iceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.iceRink,
      color: 0xdbf1ff,
      roughness: 0.14,
      metalness: 0.16,
    }),
  );
  const awningRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.awningRed,
      roughness: 0.72,
    }),
  );
  const awningGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.awningGreen,
      roughness: 0.72,
    }),
  );
  const smokeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f7fc,
      transparent: true,
      opacity: 0.48,
      roughness: 1.0,
      depthWrite: false,
    }),
  );

  // Shared basic geometries
  const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
  const unitCone = trackGeo(new THREE.ConeGeometry(0.5, 1, 8));
  const unitSphere = trackGeo(new THREE.SphereGeometry(0.5, 10, 10));
  const tinyBulbGeo = trackGeo(new THREE.SphereGeometry(0.045, 7, 7));

  const twinkleLights: TwinkleLight[] = [];
  const smokePuffs: SmokePuff[] = [];
  const skaters: SkaterActor[] = [];

  // =========================================================================
  // 1. PERMANENT SNOWY VILLAGE FOUNDATION TERRAIN & TOWN SQUARE
  // =========================================================================
  const buildTerrain = () => {
    const radialSegs = 48;
    const ringSegs = 28;
    const maxTerrainR = 4.1;

    // Create sculpted circular snow terrain disk + skirt cleanly recessed inside the crystal sphere
    const terrainGeo = trackGeo(new THREE.CylinderGeometry(maxTerrainR, 3.52, 0.9, radialSegs, ringSegs, false));
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const finalY =
        vy > 0.44
          ? getTerrainHeight(vx, vz)
          : 1.14 + ((vy + 0.45) / 0.9) * (getTerrainHeight(vx, vz) - 1.14);

      // Guarantee every terrain vertex stays strictly inside the glass dome curvature
      const dy = Math.abs(4.35 - finalY);
      const sphereRAtY = Math.sqrt(Math.max(1.0, 4.82 * 4.82 - dy * dy));
      const r = Math.hypot(vx, vz);
      if (r > sphereRAtY && r > 0.001) {
        const s = sphereRAtY / r;
        pos.setX(i, vx * s);
        pos.setZ(i, vz * s);
      }
      pos.setY(i, finalY);
    }
    terrainGeo.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(terrainGeo, snowMat);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // Central circular stone-rimmed Town Square paving (raised slightly above snow to avoid z-fighting)
    stoneMat.polygonOffset = true;
    stoneMat.polygonOffsetFactor = -1;
    stoneMat.polygonOffsetUnits = -1;
    const plazaGeo = trackGeo(new THREE.CylinderGeometry(1.16, 1.22, 0.07, 32));
    const plazaMesh = new THREE.Mesh(plazaGeo, stoneMat);
    plazaMesh.position.set(0, 2.13, -0.15);
    plazaMesh.receiveShadow = true;
    group.add(plazaMesh);

    // Snow-dusted cobblestone curb around town square
    const curbGeo = trackGeo(new THREE.TorusGeometry(1.19, 0.055, 8, 36));
    const curb = new THREE.Mesh(curbGeo, snowRoofMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.set(0, 2.16, -0.15);
    group.add(curb);

    // Two welcoming starter miniature snow pines on the outer slope so frame 1 looks alive
    const starter1 = buildSnowPine(0.42);
    starter1.position.set(-2.95, getTerrainHeight(-2.95, 2.15), 2.15);
    group.add(starter1);

    const starter2 = buildSnowPine(0.36);
    starter2.position.set(2.95, getTerrainHeight(2.95, -2.05), -2.05);
    group.add(starter2);
  };

  // =========================================================================
  // 2. REUSABLE HANDCRAFTED MINIATURE BUILDERS
  // =========================================================================
  const addSmokeEmitter = (origin: THREE.Vector3, activeFn: () => boolean, count = 4) => {
    for (let i = 0; i < count; i++) {
      const puff = new THREE.Mesh(unitSphere, smokeMat);
      puff.visible = false;
      puff.renderOrder = 12;
      group.add(puff);
      smokePuffs.push({
        mesh: puff,
        origin: origin.clone(),
        age: (i / count) * 2.6,
        maxAge: 2.3 + (i % 3) * 0.35,
        driftX: (Math.random() - 0.5) * 0.14,
        driftZ: (Math.random() - 0.5) * 0.14,
        activeFn,
      });
    }
  };

  const buildSnowPine = (scale = 1): THREE.Group => {
    const pine = new THREE.Group();
    pine.scale.setScalar(scale);

    const trunk = new THREE.Mesh(unitCyl, darkWoodMat);
    trunk.scale.set(0.18, 0.36, 0.18);
    trunk.position.y = 0.18;
    pine.add(trunk);

    const tiers = [
      { y: 0.55, r: 0.72, h: 0.62 },
      { y: 0.92, r: 0.58, h: 0.56 },
      { y: 1.24, r: 0.42, h: 0.5 },
      { y: 1.5, r: 0.25, h: 0.4 },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      const foliage = new THREE.Mesh(unitCone, i % 2 === 0 ? pineDarkMat : pineMidMat);
      foliage.scale.set(t.r, t.h, t.r);
      foliage.position.y = t.y;
      foliage.castShadow = true;
      pine.add(foliage);

      // Snow-frosted crown cap on each branch tier
      const cap = new THREE.Mesh(unitCone, snowRoofMat);
      cap.scale.set(t.r * 0.86, t.h * 0.52, t.r * 0.86);
      cap.position.y = t.y + t.h * 0.16;
      pine.add(cap);
    }

    return pine;
  };

  const buildGiantChristmasTree = (): THREE.Group => {
    const tree = new THREE.Group();

    // Wooden trunk
    const trunk = new THREE.Mesh(unitCyl, darkWoodMat);
    trunk.scale.set(0.28, 0.48, 0.28);
    trunk.position.y = 0.22;
    tree.add(trunk);

    // 5 lush evergreen layers with snowy tips
    const layers = [
      { y: 0.72, r: 1.48, h: 0.88 },
      { y: 1.22, r: 1.22, h: 0.82 },
      { y: 1.68, r: 0.95, h: 0.74 },
      { y: 2.08, r: 0.68, h: 0.64 },
      { y: 2.42, r: 0.42, h: 0.52 },
    ];

    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const cone = new THREE.Mesh(unitCone, i % 2 === 0 ? pineDarkMat : pineMidMat);
      cone.scale.set(l.r, l.h, l.r);
      cone.position.y = l.y;
      cone.rotation.y = i * 0.4;
      cone.castShadow = true;
      tree.add(cone);

      // Subtle snow dusting rim
      const snowCap = new THREE.Mesh(unitCone, snowRoofMat);
      snowCap.scale.set(l.r * 0.74, l.h * 0.36, l.r * 0.74);
      snowCap.position.y = l.y + l.h * 0.26;
      snowCap.rotation.y = i * 0.4 + 0.2;
      tree.add(snowCap);
    }

    // Spiraling warm fairy-light bulbs & crimson/gold ornaments
    const spiralCount = 46;
    for (let i = 0; i < spiralCount; i++) {
      const t = i / (spiralCount - 1);
      const angle = t * Math.PI * 10.5;
      const y = 0.46 + t * 2.06;
      const radius = (0.76 - t * 0.58) * 0.98;
      const ox = Math.cos(angle) * radius;
      const oz = Math.sin(angle) * radius;

      if (i % 2 === 0) {
        const bulb = new THREE.Mesh(tinyBulbGeo, warmGlowMat);
        bulb.position.set(ox, y, oz);
        tree.add(bulb);
        twinkleLights.push({ mesh: bulb, phase: i * 0.7, baseScale: 1.0 });
      } else {
        const orn = new THREE.Mesh(
          unitSphere,
          i % 4 === 1 ? redOrnamentMat : goldOrnamentMat,
        );
        orn.scale.setScalar(0.11);
        orn.position.set(ox * 1.02, y - 0.02, oz * 1.02);
        tree.add(orn);
      }
    }

    // Glowing 5-pointed golden Star Topper
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const rad = i % 2 === 0 ? 0.24 : 0.1;
      const sx = Math.cos(a) * rad;
      const sy = Math.sin(a) * rad;
      if (i === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();
    const starGeo = trackGeo(
      new THREE.ExtrudeGeometry(starShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 1,
      }),
    );
    starGeo.center();
    const starMesh = new THREE.Mesh(starGeo, starGoldMat);
    starMesh.position.y = 2.82;
    tree.add(starMesh);

    // Crossed second star plane so it shines from every orbit angle
    const starMesh2 = new THREE.Mesh(starGeo, starGoldMat);
    starMesh2.position.y = 2.82;
    starMesh2.rotation.y = Math.PI / 2;
    tree.add(starMesh2);

    return tree;
  };

  const buildChalet = (
    w: number,
    h: number,
    d: number,
    hasAwning: boolean,
    worldPos: THREE.Vector3,
    rotY: number,
    activeFn: () => boolean,
  ): THREE.Group => {
    const chalet = new THREE.Group();

    // Stone foundation plinth
    const plinth = new THREE.Mesh(unitBox, stoneMat);
    plinth.scale.set(w + 0.06, 0.2, d + 0.06);
    plinth.position.y = 0.06;
    chalet.add(plinth);

    // Half-timbered cottage walls with warm glowing amber windows
    const walls = new THREE.Mesh(unitBox, chaletWallMat);
    walls.scale.set(w, h, d);
    walls.position.y = 0.15 + h * 0.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    chalet.add(walls);

    // Steep pitched snow-blanketed gable roof (2 slanted slabs + gable end triangles)
    const roofPeakH = w * 0.52;
    const slopeLen = Math.hypot(w * 0.58, roofPeakH);
    const roofAngle = Math.atan2(roofPeakH, w * 0.58);
    const roofBaseY = 0.15 + h;

    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(unitBox, snowRoofMat);
      slab.scale.set(slopeLen, 0.11, d + 0.22);
      slab.position.set(
        side * (w * 0.29),
        roofBaseY + roofPeakH * 0.48,
        0,
      );
      slab.rotation.z = -side * roofAngle;
      slab.castShadow = true;
      chalet.add(slab);

      // Dark wood fascia eaves beneath snow slab
      const fascia = new THREE.Mesh(unitBox, darkWoodMat);
      fascia.scale.set(slopeLen * 0.96, 0.05, d + 0.16);
      fascia.position.set(
        side * (w * 0.29),
        roofBaseY + roofPeakH * 0.43,
        0,
      );
      fascia.rotation.z = -side * roofAngle;
      chalet.add(fascia);
    }

    // Gable end fill neatly tucked beneath snow roof slabs
    const gableGeo = trackGeo(new THREE.ConeGeometry(w * 0.46, roofPeakH * 0.88, 4));
    const gable = new THREE.Mesh(gableGeo, darkWoodMat);
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(1.0, 1.0, (d / w) * 0.92);
    gable.position.y = roofBaseY + roofPeakH * 0.42;
    chalet.add(gable);

    // Cozy front dormer window
    const dormer = new THREE.Mesh(unitBox, chaletWallMat);
    dormer.scale.set(0.24, 0.22, 0.26);
    dormer.position.set(0, roofBaseY + roofPeakH * 0.42, d * 0.34);
    chalet.add(dormer);

    const dormerRoof = new THREE.Mesh(unitCone, snowRoofMat);
    dormerRoof.scale.set(0.36, 0.18, 0.36);
    dormerRoof.rotation.y = Math.PI / 4;
    dormerRoof.position.set(0, roofBaseY + roofPeakH * 0.58, d * 0.34);
    chalet.add(dormerRoof);

    // Optional striped shop awning on front wall
    if (hasAwning) {
      const awning = new THREE.Mesh(unitBox, awningRedMat);
      awning.scale.set(w * 0.68, 0.05, 0.28);
      awning.position.set(0, 0.46, d * 0.5 + 0.11);
      awning.rotation.x = 0.32;
      chalet.add(awning);
    }

    // Warm fairy-light beads along the front eaves
    for (let i = -2; i <= 2; i++) {
      const bulb = new THREE.Mesh(tinyBulbGeo, warmGlowMat);
      bulb.scale.setScalar(0.68);
      bulb.position.set(i * (w * 0.21), roofBaseY - 0.02, d * 0.5 + 0.05);
      chalet.add(bulb);
      twinkleLights.push({ mesh: bulb, phase: i * 1.1 + worldPos.x, baseScale: 0.68 });
    }

    // Brick chimney + rising wispy smoke emitter
    const chimX = w * 0.26;
    const chimY = roofBaseY + roofPeakH * 0.72;
    const chimZ = -d * 0.18;
    const chimney = new THREE.Mesh(unitBox, stoneMat);
    chimney.scale.set(0.18, 0.44, 0.18);
    chimney.position.set(chimX, chimY, chimZ);
    chalet.add(chimney);

    const chimSnow = new THREE.Mesh(unitBox, snowRoofMat);
    chimSnow.scale.set(0.22, 0.06, 0.22);
    chimSnow.position.set(chimX, chimY + 0.23, chimZ);
    chalet.add(chimSnow);

    // Compute world-space chimney tip for rising smoke puffs
    const localTip = new THREE.Vector3(chimX, chimY + 0.28, chimZ);
    localTip.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    localTip.add(worldPos);
    addSmokeEmitter(localTip, activeFn, 3);

    return chalet;
  };

  const buildStreetLamp = (): THREE.Group => {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(unitCyl, ironMat);
    pole.scale.set(0.05, 0.64, 0.05);
    pole.position.y = 0.32;
    lamp.add(pole);

    const base = new THREE.Mesh(unitCone, ironMat);
    base.scale.set(0.14, 0.14, 0.14);
    base.position.y = 0.07;
    lamp.add(base);

    const lantern = new THREE.Mesh(unitSphere, warmGlowMat);
    lantern.scale.set(0.13, 0.17, 0.13);
    lantern.position.y = 0.68;
    lamp.add(lantern);
    twinkleLights.push({ mesh: lantern, phase: Math.random() * 6, baseScale: 0.13 });

    const cap = new THREE.Mesh(unitCone, ironMat);
    cap.scale.set(0.16, 0.1, 0.16);
    cap.position.y = 0.78;
    lamp.add(cap);

    return lamp;
  };

  const buildSnowman = (scale = 1): THREE.Group => {
    const sm = new THREE.Group();
    sm.scale.setScalar(scale);

    const b1 = new THREE.Mesh(unitSphere, snowRoofMat);
    b1.scale.setScalar(0.32);
    b1.position.y = 0.14;
    sm.add(b1);

    const b2 = new THREE.Mesh(unitSphere, snowRoofMat);
    b2.scale.setScalar(0.23);
    b2.position.y = 0.36;
    sm.add(b2);

    const head = new THREE.Mesh(unitSphere, snowRoofMat);
    head.scale.setScalar(0.17);
    head.position.y = 0.52;
    sm.add(head);

    // Festive red scarf
    const scarf = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.085, 0.025, 6, 14)),
      trainRedMat,
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.44;
    sm.add(scarf);

    // Tiny top hat
    const brim = new THREE.Mesh(unitCyl, ironMat);
    brim.scale.set(0.18, 0.025, 0.18);
    brim.position.y = 0.6;
    sm.add(brim);

    const crown = new THREE.Mesh(unitCyl, ironMat);
    crown.scale.set(0.11, 0.12, 0.11);
    crown.position.y = 0.66;
    sm.add(crown);

    // Carrot nose
    const nose = new THREE.Mesh(unitCone, warmGlowMat);
    nose.scale.set(0.04, 0.11, 0.04);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.52, 0.1);
    sm.add(nose);

    return sm;
  };

  const buildMarketStall = (greenAwning: boolean): THREE.Group => {
    const stall = new THREE.Group();

    // Wooden counter base
    const counter = new THREE.Mesh(unitBox, warmWoodMat);
    counter.scale.set(0.68, 0.28, 0.44);
    counter.position.y = 0.14;
    stall.add(counter);

    // Four corner timber posts
    for (const sx of [-0.3, 0.3]) {
      for (const sz of [-0.18, 0.18]) {
        const post = new THREE.Mesh(unitCyl, darkWoodMat);
        post.scale.set(0.045, 0.52, 0.045);
        post.position.set(sx, 0.4, sz);
        stall.add(post);
      }
    }

    // Striped festive canopy roof
    const canopy = new THREE.Mesh(unitBox, greenAwning ? awningGreenMat : awningRedMat);
    canopy.scale.set(0.82, 0.06, 0.58);
    canopy.position.set(0, 0.67, 0);
    canopy.rotation.x = 0.16;
    stall.add(canopy);

    // Snow cap on canopy
    const snowCap = new THREE.Mesh(unitBox, snowRoofMat);
    snowCap.scale.set(0.8, 0.045, 0.52);
    snowCap.position.set(0, 0.71, -0.02);
    snowCap.rotation.x = 0.16;
    stall.add(snowCap);

    // Warm hanging lantern inside stall
    const lantern = new THREE.Mesh(tinyBulbGeo, warmGlowMat);
    lantern.scale.setScalar(1.3);
    lantern.position.set(0, 0.54, 0.08);
    stall.add(lantern);

    // Tiny treats / barrels on counter
    for (let i = -1; i <= 1; i++) {
      const box = new THREE.Mesh(unitBox, i === 0 ? goldOrnamentMat : redOrnamentMat);
      box.scale.set(0.11, 0.09, 0.11);
      box.position.set(i * 0.16, 0.32, 0.04);
      stall.add(box);
    }

    return stall;
  };

  const buildFairyGarland = (start: THREE.Vector3, end: THREE.Vector3, sag: number, bulbs: number): THREE.Group => {
    const g = new THREE.Group();
    const curvePts: THREE.Vector3[] = [];
    for (let i = 0; i <= bulbs; i++) {
      const t = i / bulbs;
      const pt = new THREE.Vector3().lerpVectors(start, end, t);
      pt.y -= Math.sin(t * Math.PI) * sag;
      curvePts.push(pt);
    }

    const curve = new THREE.CatmullRomCurve3(curvePts);
    const wireGeo = trackGeo(new THREE.TubeGeometry(curve, 16, 0.012, 5, false));
    const wire = new THREE.Mesh(wireGeo, darkWoodMat);
    g.add(wire);

    for (let i = 1; i < bulbs; i++) {
      const bulb = new THREE.Mesh(tinyBulbGeo, warmGlowMat);
      bulb.scale.setScalar(0.85);
      bulb.position.copy(curvePts[i]);
      g.add(bulb);
      twinkleLights.push({ mesh: bulb, phase: i * 0.85 + start.x, baseScale: 0.85 });
    }

    return g;
  };

  // =========================================================================
  // 3. CURVED RAILWAY LOOP CURVE (SHARED BY VIADUCT, TRACK & CHRISTMAS TRAIN)
  // =========================================================================
  const trackCurvePoints: THREE.Vector3[] = [];
  const trackSamples = 32;
  const trackRadius = 3.42;
  for (let i = 0; i < trackSamples; i++) {
    const angle = (i / trackSamples) * Math.PI * 2;
    const x = Math.cos(angle) * trackRadius;
    const z = Math.sin(angle) * trackRadius;
    // Level across front viaduct (y = 2.16), gently rising over back snowy terrace (y = 2.48)
    const backBlend = Math.max(0, Math.min(1, (-z + 0.5) / 3.8));
    const y = 2.16 + backBlend * 0.34;
    trackCurvePoints.push(new THREE.Vector3(x, y, z));
  }
  const railwayCurve = new THREE.CatmullRomCurve3(trackCurvePoints, true);

  // Train state references
  const trainCars: THREE.Group[] = [];
  let trainProgress = 0.14; // Starts crossing the front-right stone viaduct!
  let trainSteamOrigin = new THREE.Vector3(2.4, 2.55, 2.0);
  let polarHaloGroup: THREE.Group | null = null;

  // =========================================================================
  // 4. BUILD ALL 30 HANDCRAFTED VILLAGE MILESTONES
  // =========================================================================
  buildTerrain();

  const milestoneNodes: MilestoneNode[] = [];

  const registerMilestone = (idx: number, builder: (isActiveFn: () => boolean) => THREE.Group) => {
    let unlockedRef = false;
    const activeFn = () => unlockedRef;
    const nodeGroup = builder(activeFn);
    nodeGroup.visible = false;
    nodeGroup.scale.setScalar(0.001);
    group.add(nodeGroup);

    const node: MilestoneNode = {
      group: nodeGroup,
      unlocked: false,
      animProgress: 0,
      baseY: nodeGroup.position.y,
    };

    // Keep closure in sync when unlocked
    Object.defineProperty(node, 'unlocked', {
      get: () => unlockedRef,
      set: (v: boolean) => {
        unlockedRef = v;
      },
      enumerable: true,
    });

    milestoneNodes[idx] = node;
  };

  // --- 0: Grand Sapin de Noël ---
  registerMilestone(0, () => {
    const tree = buildGiantChristmasTree();
    tree.position.set(0, 2.08, -0.15);
    return tree;
  });

  // --- 1: Cadeaux au Pied du Sapin ---
  registerMilestone(1, () => {
    const g = new THREE.Group();
    g.position.set(0, 2.08, -0.15);
    const giftSpecs = [
      { x: 0.45, z: 0.45, sx: 0.24, sy: 0.22, sz: 0.24, mat: trainRedMat },
      { x: -0.46, z: 0.42, sx: 0.26, sy: 0.18, sz: 0.2, mat: greenGiftMat },
      { x: 0.12, z: 0.62, sx: 0.2, sy: 0.2, sz: 0.2, mat: goldOrnamentMat },
      { x: -0.22, z: 0.58, sx: 0.18, sy: 0.24, sz: 0.18, mat: blueGiftMat },
      { x: 0.56, z: 0.08, sx: 0.22, sy: 0.18, sz: 0.22, mat: greenGiftMat },
      { x: -0.54, z: -0.05, sx: 0.2, sy: 0.22, sz: 0.24, mat: trainRedMat },
      { x: 0.34, z: -0.46, sx: 0.22, sy: 0.2, sz: 0.2, mat: blueGiftMat },
      { x: -0.32, z: -0.48, sx: 0.24, sy: 0.18, sz: 0.22, mat: goldOrnamentMat },
    ];
    for (const s of giftSpecs) {
      const box = new THREE.Mesh(unitBox, s.mat);
      box.scale.set(s.sx, s.sy, s.sz);
      box.position.set(s.x, s.sy * 0.5 + 0.02, s.z);
      box.rotation.y = s.x * 2.1;
      g.add(box);

      // Golden ribbon cross
      const rib1 = new THREE.Mesh(unitBox, brassMat);
      rib1.scale.set(s.sx + 0.02, s.sy + 0.02, 0.035);
      rib1.position.copy(box.position);
      rib1.rotation.y = box.rotation.y;
      g.add(rib1);
    }
    return g;
  });

  // --- 2: Chalet du Boulanger (back-left) ---
  registerMilestone(2, (activeFn) => {
    const pos = new THREE.Vector3(-1.45, getTerrainHeight(-1.45, -1.95) - 0.05, -1.95);
    const rotY = 0.52;
    const c = buildChalet(0.95, 0.72, 0.82, true, pos, rotY, activeFn);
    c.position.copy(pos);
    c.rotation.y = rotY;
    return c;
  });

  // --- 3: Réverbères de la Place ---
  registerMilestone(3, () => {
    const g = new THREE.Group();
    const spots = [
      { x: -0.95, z: 0.72 },
      { x: 0.85, z: 0.52 },
      { x: -1.12, z: -0.68 },
      { x: 1.05, z: -0.78 },
      { x: -0.35, z: 1.55 },
    ];
    for (const s of spots) {
      const lamp = buildStreetLamp();
      lamp.position.set(s.x, getTerrainHeight(s.x, s.z), s.z);
      g.add(lamp);
    }
    return g;
  });

  // --- 4: Sapins Enneigés du Nord ---
  registerMilestone(4, () => {
    const g = new THREE.Group();
    const spots = [
      { x: -0.85, z: -2.75, s: 0.62 },
      { x: 0.78, z: -2.72, s: 0.68 },
      { x: -2.25, z: -2.25, s: 0.58 },
      { x: 2.3, z: -2.18, s: 0.55 },
      { x: 0.05, z: -3.02, s: 0.52 },
    ];
    for (const sp of spots) {
      const p = buildSnowPine(sp.s);
      p.position.set(sp.x, getTerrainHeight(sp.x, sp.z) - 0.04, sp.z);
      g.add(p);
    }
    return g;
  });

  // --- 5: Chalet de l'Horloger (back-right) ---
  registerMilestone(5, (activeFn) => {
    const pos = new THREE.Vector3(1.52, getTerrainHeight(1.52, -1.78) - 0.05, -1.78);
    const rotY = -0.56;
    const c = buildChalet(0.98, 0.78, 0.84, true, pos, rotY, activeFn);
    c.position.copy(pos);
    c.rotation.y = rotY;
    return c;
  });

  // --- 6: Patinoire Gelée (front-right oval skating pond) ---
  registerMilestone(6, () => {
    const g = new THREE.Group();
    g.position.set(1.1, 1.98, 1.35);

    const iceGeo = trackGeo(new THREE.CylinderGeometry(0.92, 0.94, 0.06, 32));
    const ice = new THREE.Mesh(iceGeo, iceMat);
    ice.scale.set(1.0, 1.0, 0.72);
    ice.position.y = 0.02;
    ice.receiveShadow = true;
    g.add(ice);

    // Snow-dusted wooden rail fence posts circling the rink
    const postCount = 18;
    for (let i = 0; i < postCount; i++) {
      const a = (i / postCount) * Math.PI * 2;
      const px = Math.cos(a) * 0.95;
      const pz = Math.sin(a) * 0.68;
      const post = new THREE.Mesh(unitCyl, warmWoodMat);
      post.scale.set(0.045, 0.22, 0.045);
      post.position.set(px, 0.11, pz);
      g.add(post);

      // Next post rail segment
      const na = ((i + 1) / postCount) * Math.PI * 2;
      const nx = Math.cos(na) * 0.95;
      const nz = Math.sin(na) * 0.68;
      const dist = Math.hypot(nx - px, nz - pz);
      const rail = new THREE.Mesh(unitBox, snowRoofMat);
      rail.scale.set(dist, 0.032, 0.032);
      rail.position.set((px + nx) * 0.5, 0.19, (pz + nz) * 0.5);
      rail.rotation.y = -Math.atan2(nz - pz, nx - px);
      g.add(rail);
    }
    return g;
  });

  // --- 7: Patineurs sur Glace (3 graceful skaters gliding on rink) ---
  registerMilestone(7, () => {
    const g = new THREE.Group();
    g.position.set(1.1, 2.02, 1.35);

    const coatMats = [trainRedMat, blueGiftMat, greenGiftMat];
    for (let i = 0; i < 3; i++) {
      const skater = new THREE.Group();

      const coat = new THREE.Mesh(unitCone, coatMats[i]);
      coat.scale.set(0.14, 0.24, 0.14);
      coat.position.y = 0.14;
      skater.add(coat);

      const head = new THREE.Mesh(unitSphere, snowRoofMat);
      head.scale.setScalar(0.09);
      head.position.y = 0.29;
      skater.add(head);

      const hat = new THREE.Mesh(unitCone, i === 0 ? goldOrnamentMat : trainRedMat);
      hat.scale.set(0.09, 0.09, 0.09);
      hat.position.y = 0.35;
      skater.add(hat);

      g.add(skater);
      skaters.push({
        group: skater,
        phase: i * 2.1,
        speed: 0.85 + i * 0.14,
        rx: 0.58 - i * 0.08,
        rz: 0.38 - i * 0.05,
        figureEight: i === 0,
      });
    }
    return g;
  });

  // --- 8: Chalet aux Lanternes (mid-left) ---
  registerMilestone(8, (activeFn) => {
    const pos = new THREE.Vector3(-2.48, getTerrainHeight(-2.48, -0.58) - 0.05, -0.58);
    const rotY = 1.32;
    const c = buildChalet(0.92, 0.72, 0.8, false, pos, rotY, activeFn);
    c.position.copy(pos);
    c.rotation.y = rotY;
    return c;
  });

  // --- 9: Viaduc en Pierre (curved multi-arch masonry bridge along front-right) ---
  registerMilestone(9, () => {
    const g = new THREE.Group();
    const archStart = 0.04;
    const archEnd = 1.92;
    const pierCount = 8;
    const deckY = 2.12;

    for (let i = 0; i < pierCount; i++) {
      const t = i / (pierCount - 1);
      const angle = archStart + t * (archEnd - archStart);
      const px = Math.cos(angle) * trackRadius;
      const pz = Math.sin(angle) * trackRadius;
      const groundY = Math.min(deckY - 0.25, getTerrainHeight(px, pz) - 0.25);
      const pierH = Math.max(0.35, deckY - groundY);

      const pier = new THREE.Mesh(unitBox, stoneMat);
      pier.scale.set(0.24, pierH, 0.42);
      pier.position.set(px, groundY + pierH * 0.5, pz);
      pier.rotation.y = -angle;
      pier.castShadow = true;
      g.add(pier);

      // Curved masonry deck segment + arch spandrel connecting to next pier
      if (i < pierCount - 1) {
        const nextAngle = archStart + ((i + 1) / (pierCount - 1)) * (archEnd - archStart);
        const midAngle = (angle + nextAngle) * 0.5;
        const mx = Math.cos(midAngle) * trackRadius;
        const mz = Math.sin(midAngle) * trackRadius;
        const spanLen = trackRadius * (nextAngle - angle) * 1.06;

        const deck = new THREE.Mesh(unitBox, stoneMat);
        deck.scale.set(0.46, 0.16, spanLen);
        deck.position.set(mx, deckY - 0.04, mz);
        deck.rotation.y = -midAngle;
        g.add(deck);

        // Snow-dusted parapet ledges
        for (const offset of [-0.21, 0.21]) {
          const parapet = new THREE.Mesh(unitBox, snowRoofMat);
          parapet.scale.set(0.07, 0.08, spanLen);
          parapet.position.set(
            Math.cos(midAngle) * (trackRadius + offset),
            deckY + 0.07,
            Math.sin(midAngle) * (trackRadius + offset),
          );
          parapet.rotation.y = -midAngle;
          g.add(parapet);
        }
      }
    }
    return g;
  });

  // --- 10: Voie Ferrée de Noël (circular miniature railway track) ---
  registerMilestone(10, () => {
    const g = new THREE.Group();
    const tieCount = 68;
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < tieCount; i++) {
      const u = i / tieCount;
      const pt = railwayCurve.getPointAt(u);
      const tangent = railwayCurve.getTangentAt(u).normalize();
      const right = new THREE.Vector3().crossVectors(up, tangent).normalize();

      const tie = new THREE.Mesh(unitBox, darkWoodMat);
      tie.scale.set(0.32, 0.032, 0.075);
      tie.position.copy(pt).add(new THREE.Vector3(0, 0.02, 0));
      tie.rotation.y = Math.atan2(tangent.x, tangent.z);
      g.add(tie);

      // Twin steel rail segments
      if (i % 2 === 0) {
        for (const side of [-0.11, 0.11]) {
          const rail = new THREE.Mesh(unitBox, ironMat);
          rail.scale.set(0.028, 0.032, 0.66);
          rail.position
            .copy(pt)
            .addScaledVector(right, side)
            .add(new THREE.Vector3(0, 0.048, 0));
          rail.rotation.y = Math.atan2(tangent.x, tangent.z);
          g.add(rail);
        }
      }
    }
    return g;
  });

  // --- 11: Petit Train de Noël (red-and-gold steam locomotive + 2 glowing carriages) ---
  registerMilestone(11, (activeFn) => {
    const g = new THREE.Group();

    // Locomotive
    const loco = new THREE.Group();
    const chassis = new THREE.Mesh(unitBox, ironMat);
    chassis.scale.set(0.24, 0.09, 0.64);
    chassis.position.y = 0.1;
    loco.add(chassis);

    const boiler = new THREE.Mesh(unitCyl, ironMat);
    boiler.rotation.x = Math.PI / 2;
    boiler.scale.set(0.21, 0.42, 0.21);
    boiler.position.set(0, 0.23, 0.1);
    loco.add(boiler);

    // Red & brass trim bands on boiler
    const redBand = new THREE.Mesh(unitCyl, trainRedMat);
    redBand.rotation.x = Math.PI / 2;
    redBand.scale.set(0.225, 0.18, 0.225);
    redBand.position.set(0, 0.23, 0.05);
    loco.add(redBand);

    const brassDome = new THREE.Mesh(unitSphere, brassMat);
    brassDome.scale.setScalar(0.11);
    brassDome.position.set(0, 0.34, 0.06);
    loco.add(brassDome);

    // Smokestack
    const stack = new THREE.Mesh(unitCyl, ironMat);
    stack.scale.set(0.085, 0.2, 0.085);
    stack.position.set(0, 0.39, 0.22);
    loco.add(stack);

    const stackRim = new THREE.Mesh(unitCyl, brassMat);
    stackRim.scale.set(0.11, 0.035, 0.11);
    stackRim.position.set(0, 0.49, 0.22);
    loco.add(stackRim);

    // Red locomotive cab
    const cab = new THREE.Mesh(unitBox, trainRedMat);
    cab.scale.set(0.26, 0.28, 0.24);
    cab.position.set(0, 0.26, -0.18);
    loco.add(cab);

    const cabRoof = new THREE.Mesh(unitBox, snowRoofMat);
    cabRoof.scale.set(0.3, 0.05, 0.28);
    cabRoof.position.set(0, 0.42, -0.18);
    loco.add(cabRoof);

    // Glowing headlamp
    const headlamp = new THREE.Mesh(tinyBulbGeo, warmGlowMat);
    headlamp.scale.setScalar(1.25);
    headlamp.position.set(0, 0.26, 0.33);
    loco.add(headlamp);

    // Wheels
    for (const wz of [-0.2, 0.02, 0.22]) {
      for (const wx of [-0.13, 0.13]) {
        const wheel = new THREE.Mesh(unitCyl, brassMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.scale.set(0.11, 0.03, 0.11);
        wheel.position.set(wx, 0.06, wz);
        loco.add(wheel);
      }
    }

    g.add(loco);
    trainCars.push(loco);

    // 2 Cozy Lit Passenger Carriages
    for (let c = 0; c < 2; c++) {
      const car = new THREE.Group();
      const carChassis = new THREE.Mesh(unitBox, ironMat);
      carChassis.scale.set(0.24, 0.07, 0.56);
      carChassis.position.y = 0.09;
      car.add(carChassis);

      const body = new THREE.Mesh(unitBox, c === 0 ? trainRedMat : greenGiftMat);
      body.scale.set(0.25, 0.24, 0.52);
      body.position.y = 0.23;
      car.add(body);

      // Glowing warm side window strip
      const winGlow = new THREE.Mesh(unitBox, warmGlowMat);
      winGlow.scale.set(0.265, 0.09, 0.38);
      winGlow.position.y = 0.25;
      car.add(winGlow);

      // Snow-dusted gold-trimmed carriage roof
      const roof = new THREE.Mesh(unitBox, snowRoofMat);
      roof.scale.set(0.28, 0.055, 0.56);
      roof.position.y = 0.37;
      car.add(roof);

      g.add(car);
      trainCars.push(car);
    }

    // Dynamic locomotive steam puffs following trainSteamOrigin
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(unitSphere, smokeMat);
      puff.visible = false;
      puff.renderOrder = 13;
      group.add(puff);
      smokePuffs.push({
        mesh: puff,
        origin: trainSteamOrigin, // live Vector3 reference updated every frame!
        age: (i / 4) * 1.4,
        maxAge: 1.35,
        driftX: (Math.random() - 0.5) * 0.08,
        driftZ: (Math.random() - 0.5) * 0.08,
        activeFn,
      });
    }

    return g;
  });

  // --- 12: Chalet du Luthier (mid-right) ---
  registerMilestone(12, (activeFn) => {
    const pos = new THREE.Vector3(2.42, getTerrainHeight(2.42, -0.35) - 0.05, -0.35);
    const rotY = -1.35;
    const c = buildChalet(0.92, 0.74, 0.82, true, pos, rotY, activeFn);
    c.position.copy(pos);
    c.rotation.y = rotY;
    return c;
  });

  // --- 13: Étal du Marché de Noël (red striped stall) ---
  registerMilestone(13, () => {
    const stall = buildMarketStall(false);
    stall.position.set(-1.35, getTerrainHeight(-1.35, 0.85), 0.85);
    stall.rotation.y = 0.72;
    return stall;
  });

  // --- 14: Bonhomme de Neige Joyeux ---
  registerMilestone(14, () => {
    const sm = buildSnowman(0.95);
    sm.position.set(-0.65, getTerrainHeight(-0.65, 1.85), 1.85);
    sm.rotation.y = 0.45;
    return sm;
  });

  // --- 15: Chalet de la Forêt (front-left foreground cottage, iconic in bouleaneige.jpg) ---
  registerMilestone(15, (activeFn) => {
    const pos = new THREE.Vector3(-1.82, getTerrainHeight(-1.82, 1.88) - 0.05, 1.88);
    const rotY = 0.72;
    const c = buildChalet(0.96, 0.74, 0.84, false, pos, rotY, activeFn);
    c.position.copy(pos);
    c.rotation.y = rotY;
    return c;
  });

  // --- 16: Guirlandes Féeriques Est ---
  registerMilestone(16, () => {
    const g = new THREE.Group();
    g.add(
      buildFairyGarland(
        new THREE.Vector3(1.5, 3.05, -1.65),
        new THREE.Vector3(2.3, 2.95, -0.35),
        0.25,
        8,
      ),
    );
    g.add(
      buildFairyGarland(
        new THREE.Vector3(1.5, 3.0, -1.6),
        new THREE.Vector3(0.45, 3.35, -0.2),
        0.22,
        7,
      ),
    );
    return g;
  });

  // --- 17: Bosquet de Sapins Blancs (left pine grove) ---
  registerMilestone(17, () => {
    const g = new THREE.Group();
    const spots = [
      { x: -2.95, z: 0.85, s: 0.65 },
      { x: -2.65, z: 1.48, s: 0.56 },
      { x: -1.12, z: 2.55, s: 0.52 },
      { x: -2.85, z: -1.45, s: 0.54 },
      { x: 0.35, z: 2.68, s: 0.44 },
    ];
    for (const sp of spots) {
      const p = buildSnowPine(sp.s);
      p.position.set(sp.x, getTerrainHeight(sp.x, sp.z) - 0.04, sp.z);
      g.add(p);
    }
    return g;
  });

  // --- 18: Chalet du Pain d'Épices (upper center-back ridge chalet) ---
  registerMilestone(18, (activeFn) => {
    const pos = new THREE.Vector3(-0.02, getTerrainHeight(-0.02, -2.42) - 0.05, -2.42);
    const rotY = 0.04;
    const c = buildChalet(0.96, 0.78, 0.8, true, pos, rotY, activeFn);
    c.position.copy(pos);
    c.rotation.y = rotY;
    return c;
  });

  // --- 19: Étal de Vin Chaud (green striped stall) ---
  registerMilestone(19, () => {
    const stall = buildMarketStall(true);
    stall.position.set(1.65, getTerrainHeight(1.65, -0.82), -0.82);
    stall.rotation.y = -0.82;
    return stall;
  });

  // --- 20: Bancs et Barrières de Bois ---
  registerMilestone(20, () => {
    const g = new THREE.Group();
    const benchSpots = [
      { x: -0.78, z: -1.15, r: 0.45 },
      { x: 0.85, z: -1.12, r: -0.52 },
      { x: -0.05, z: 1.25, r: 0.08 },
    ];
    for (const b of benchSpots) {
      const bench = new THREE.Group();
      bench.position.set(b.x, getTerrainHeight(b.x, b.z), b.z);
      bench.rotation.y = b.r;

      const seat = new THREE.Mesh(unitBox, warmWoodMat);
      seat.scale.set(0.42, 0.045, 0.16);
      seat.position.y = 0.12;
      bench.add(seat);

      const back = new THREE.Mesh(unitBox, warmWoodMat);
      back.scale.set(0.42, 0.14, 0.04);
      back.position.set(0, 0.21, -0.07);
      bench.add(back);

      const snowCap = new THREE.Mesh(unitBox, snowRoofMat);
      snowCap.scale.set(0.4, 0.03, 0.12);
      snowCap.position.y = 0.155;
      bench.add(snowCap);

      g.add(bench);
    }

    // Rustic snow fence segment near left foreground
    for (let i = 0; i < 6; i++) {
      const fx = -2.35 + i * 0.22;
      const fz = 1.05 + i * 0.08;
      const picket = new THREE.Mesh(unitBox, snowRoofMat);
      picket.scale.set(0.04, 0.2, 0.04);
      picket.position.set(fx, getTerrainHeight(fx, fz) + 0.09, fz);
      g.add(picket);
    }
    return g;
  });

  // --- 21: Escalier de Pierre ---
  registerMilestone(21, () => {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const step = new THREE.Mesh(unitBox, stoneMat);
      step.scale.set(0.55, 0.08, 0.18);
      const sx = -1.15 - i * 0.06;
      const sz = -0.95 - i * 0.14;
      step.position.set(sx, getTerrainHeight(sx, sz) + 0.02 + i * 0.02, sz);
      step.rotation.y = 0.42;
      g.add(step);
    }
    return g;
  });

  // --- 22: Guirlandes Féeriques Ouest ---
  registerMilestone(22, () => {
    const g = new THREE.Group();
    g.add(
      buildFairyGarland(
        new THREE.Vector3(-1.42, 3.08, -1.85),
        new THREE.Vector3(-2.32, 2.95, -0.58),
        0.24,
        8,
      ),
    );
    g.add(
      buildFairyGarland(
        new THREE.Vector3(-2.3, 2.9, -0.45),
        new THREE.Vector3(-1.75, 2.85, 1.75),
        0.26,
        9,
      ),
    );
    return g;
  });

  // --- 23: Famille de Bonshommes ---
  registerMilestone(23, () => {
    const g = new THREE.Group();
    const s1 = buildSnowman(0.86);
    s1.position.set(0.08, getTerrainHeight(0.08, 2.28), 2.28);
    s1.rotation.y = -0.25;
    g.add(s1);

    const s2 = buildSnowman(0.62);
    s2.position.set(0.45, getTerrainHeight(0.45, 2.38), 2.38);
    s2.rotation.y = 0.35;
    g.add(s2);
    return g;
  });

  // --- 24: Pont de Bois Enneigé ---
  registerMilestone(24, () => {
    const g = new THREE.Group();
    g.position.set(-0.68, getTerrainHeight(-0.68, 2.58), 2.58);
    g.rotation.y = 0.28;

    // Arched bridge planks
    for (let i = -3; i <= 3; i++) {
      const archY = Math.cos((i / 3.5) * (Math.PI * 0.5)) * 0.18;
      const plank = new THREE.Mesh(unitBox, warmWoodMat);
      plank.scale.set(0.14, 0.045, 0.44);
      plank.position.set(i * 0.13, archY + 0.05, 0);
      g.add(plank);
    }

    // Side rails & lantern posts
    for (const sz of [-0.2, 0.2]) {
      const rail = new THREE.Mesh(unitBox, snowRoofMat);
      rail.scale.set(0.88, 0.045, 0.045);
      rail.position.set(0, 0.32, sz);
      g.add(rail);
      for (const sx of [-0.4, 0.4]) {
        const post = new THREE.Mesh(unitCyl, darkWoodMat);
        post.scale.set(0.045, 0.28, 0.045);
        post.position.set(sx, 0.18, sz);
        g.add(post);
      }
    }
    return g;
  });

  // --- 25: Kiosque à Musique (ornate hexagonal bandstand) ---
  registerMilestone(25, () => {
    const g = new THREE.Group();
    g.position.set(2.45, getTerrainHeight(2.45, 0.92), 0.92);

    const floor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.44, 0.48, 0.12, 6)), stoneMat);
    floor.position.y = 0.06;
    g.add(floor);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(unitCyl, brassMat);
      col.scale.set(0.04, 0.54, 0.04);
      col.position.set(Math.cos(a) * 0.36, 0.36, Math.sin(a) * 0.36);
      g.add(col);
    }

    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.55, 0.38, 6)), snowRoofMat);
    roof.position.y = 0.8;
    g.add(roof);

    const finial = new THREE.Mesh(tinyBulbGeo, starGoldMat);
    finial.scale.setScalar(1.5);
    finial.position.y = 1.02;
    g.add(finial);

    const centerGlow = new THREE.Mesh(tinyBulbGeo, warmGlowMat);
    centerGlow.scale.setScalar(1.4);
    centerGlow.position.y = 0.52;
    g.add(centerGlow);

    return g;
  });

  // --- 26: Traîneau et Sapins d'Or ---
  registerMilestone(26, () => {
    const g = new THREE.Group();
    g.position.set(0.58, getTerrainHeight(0.58, -1.08), -1.08);
    g.rotation.y = -0.65;

    // Red wooden sleigh body
    const body = new THREE.Mesh(unitBox, trainRedMat);
    body.scale.set(0.44, 0.16, 0.26);
    body.position.y = 0.14;
    g.add(body);

    // Golden runners
    for (const sz of [-0.12, 0.12]) {
      const runner = new THREE.Mesh(unitBox, brassMat);
      runner.scale.set(0.54, 0.03, 0.03);
      runner.position.set(0.02, 0.03, sz);
      g.add(runner);
    }

    // Mini gifts loaded in sleigh
    const gift1 = new THREE.Mesh(unitBox, goldOrnamentMat);
    gift1.scale.set(0.14, 0.14, 0.14);
    gift1.position.set(-0.08, 0.26, 0);
    g.add(gift1);

    const gift2 = new THREE.Mesh(unitBox, greenGiftMat);
    gift2.scale.set(0.12, 0.12, 0.12);
    gift2.position.set(0.08, 0.25, 0.02);
    g.add(gift2);

    // Pair of golden-ornamented mini pines flanking the sleigh
    const p1 = buildSnowPine(0.38);
    p1.position.set(-0.45, 0, -0.35);
    g.add(p1);
    return g;
  });

  // --- 27: Clocher de la Chapelle (charming alpine chapel with bell tower) ---
  registerMilestone(27, () => {
    const g = new THREE.Group();
    const cx = -2.35;
    const cz = -1.78;
    g.position.set(cx, getTerrainHeight(cx, cz) - 0.05, cz);
    g.rotation.y = 0.85;

    const nave = new THREE.Mesh(unitBox, chaletWallMat);
    nave.scale.set(0.68, 0.56, 0.86);
    nave.position.y = 0.28;
    g.add(nave);

    const naveRoof = new THREE.Mesh(unitCone, snowRoofMat);
    naveRoof.scale.set(0.95, 0.42, 1.05);
    naveRoof.rotation.y = Math.PI / 4;
    naveRoof.position.y = 0.75;
    g.add(naveRoof);

    // Tall slender bell tower
    const tower = new THREE.Mesh(unitBox, chaletWallMat);
    tower.scale.set(0.34, 1.02, 0.34);
    tower.position.set(0, 0.55, 0.26);
    g.add(tower);

    const spire = new THREE.Mesh(unitCone, snowRoofMat);
    spire.scale.set(0.46, 0.62, 0.46);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 1.35, 0.26);
    g.add(spire);

    const glowCross = new THREE.Mesh(tinyBulbGeo, starGoldMat);
    glowCross.scale.setScalar(1.3);
    glowCross.position.set(0, 1.72, 0.26);
    g.add(glowCross);

    return g;
  });

  // --- 28: Grande Guirlande du Village (radiant canopy from central tree to rooftops) ---
  registerMilestone(28, () => {
    const g = new THREE.Group();
    const treeTop = new THREE.Vector3(0, 4.32, -0.15);
    const anchors = [
      new THREE.Vector3(-1.45, 3.22, -1.9),
      new THREE.Vector3(1.52, 3.22, -1.75),
      new THREE.Vector3(2.38, 3.05, -0.35),
      new THREE.Vector3(-2.4, 3.05, -0.55),
      new THREE.Vector3(-1.75, 2.95, 1.85),
      new THREE.Vector3(2.4, 3.0, 0.92),
    ];
    for (const a of anchors) {
      g.add(buildFairyGarland(treeTop, a, 0.24, 7));
    }
    return g;
  });

  // --- 29: Étoile Polaire du Dôme (floating golden constellation crown) ---
  registerMilestone(29, () => {
    const g = new THREE.Group();
    g.position.set(0, 5.55, -0.15);

    const haloRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.95, 0.022, 8, 40)),
      starGoldMat,
    );
    haloRing.rotation.x = Math.PI / 2;
    g.add(haloRing);

    const innerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.55, 0.018, 8, 32)),
      brassMat,
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.22;
    g.add(innerRing);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const starlet = new THREE.Mesh(tinyBulbGeo, starGoldMat);
      starlet.scale.setScalar(i % 2 === 0 ? 1.45 : 0.95);
      starlet.position.set(Math.cos(a) * 0.95, Math.sin(a * 3) * 0.14, Math.sin(a) * 0.95);
      g.add(starlet);
      twinkleLights.push({ mesh: starlet, phase: i * 0.6, baseScale: i % 2 === 0 ? 1.45 : 0.95 });
    }

    polarHaloGroup = g;
    return g;
  });

  // =========================================================================
  // 5. PROGRESSION & LIVE ANIMATION LOOP
  // =========================================================================
  let unlockedCount = 0;
  const tempPos = new THREE.Vector3();
  const tempTan = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  const updateTrainPlacement = () => {
    if (trainCars.length === 0) return;
    const carSpacing = 0.032;
    for (let i = 0; i < trainCars.length; i++) {
      const u = ((trainProgress - i * carSpacing) % 1 + 1) % 1;
      railwayCurve.getPointAt(u, tempPos);
      railwayCurve.getTangentAt(u, tempTan);
      const car = trainCars[i];
      car.position.copy(tempPos).add(new THREE.Vector3(0, 0.04, 0));
      lookTarget.copy(car.position).add(tempTan);
      car.lookAt(lookTarget);

      // Update live locomotive smokestack world position for rising white steam puffs
      if (i === 0) {
        trainSteamOrigin
          .copy(car.position)
          .addScaledVector(tempTan, 0.22)
          .add(new THREE.Vector3(0, 0.5, 0));
      }
    }
  };
  updateTrainPlacement();

  return {
    group,

    getUnlockedCount() {
      return unlockedCount;
    },

    unlockNext() {
      if (unlockedCount >= TOTAL_STRUCTURES) return null;
      const index = unlockedCount;
      const node = milestoneNodes[index];
      if (!node) return null;

      node.unlocked = true;
      node.animProgress = 0;
      node.group.visible = true;
      node.group.scale.setScalar(0.001);
      unlockedCount++;

      return { index, milestone: VILLAGE_MILESTONES[index] };
    },

    reset() {
      unlockedCount = 0;
      trainProgress = 0.14;
      for (const node of milestoneNodes) {
        if (!node) continue;
        node.unlocked = false;
        node.animProgress = 0;
        node.group.visible = false;
        node.group.scale.setScalar(0.001);
        node.group.position.y = node.baseY;
      }
      for (const puff of smokePuffs) {
        puff.mesh.visible = false;
      }
    },

    update(dt, time, cadenceRpm, isPedaling, swirlBoost) {
      // 1. Elastic bounce-in pop animation for newly built structures
      for (const node of milestoneNodes) {
        if (!node || !node.unlocked) continue;
        if (node.animProgress < 1) {
          node.animProgress = Math.min(1, node.animProgress + dt * 1.35);
          const s = Math.max(0.001, easeOutBack(node.animProgress));
          node.group.scale.setScalar(s);
          const lift = (1 - node.animProgress) * 0.22;
          node.group.position.y = node.baseY + lift;
        }
      }

      // 2. Warm breathing chalet window glow & festive twinkle bulbs
      chaletWallMat.emissiveIntensity =
        1.48 + Math.sin(time * 2.1) * 0.14 + swirlBoost * 0.55;
      warmGlowMat.emissiveIntensity =
        2.35 + Math.sin(time * 3.8) * 0.25 + swirlBoost * 1.1;
      starGoldMat.emissiveIntensity =
        2.95 + Math.sin(time * 3.1) * 0.35 + swirlBoost * 1.25;

      for (let i = 0; i < twinkleLights.length; i++) {
        const tl = twinkleLights[i];
        const pulse = 0.84 + 0.24 * Math.sin(time * (3.2 + swirlBoost * 3.0) + tl.phase);
        tl.mesh.scale.setScalar(tl.baseScale * pulse);
      }

      // 3. Gliding skaters in graceful figure-eights & ovals
      if (milestoneNodes[7]?.unlocked) {
        for (const sk of skaters) {
          const t = time * sk.speed + sk.phase;
          const nx = sk.figureEight ? Math.sin(t) * sk.rx : Math.cos(t) * sk.rx;
          const nz = sk.figureEight
            ? Math.sin(t * 2) * sk.rz * 0.65
            : Math.sin(t) * sk.rz;
          const dx = nx - sk.group.position.x;
          const dz = nz - sk.group.position.z;
          sk.group.position.set(nx, Math.abs(Math.sin(t * 3.5)) * 0.025, nz);
          if (Math.hypot(dx, dz) > 0.0005) {
            sk.group.rotation.y = Math.atan2(dx, dz);
          }
        }
      }

      // 4. Miniature Christmas steam train chugging smoothly along the track
      if (milestoneNodes[11]?.unlocked) {
        const cadenceFactor = isPedaling
          ? 0.032 + (Math.min(115, Math.max(20, cadenceRpm)) / 85) * 0.042
          : 0.018; // keeps gliding gently even during a cozy coast
        trainProgress = (trainProgress + dt * cadenceFactor * (1 + swirlBoost * 0.55)) % 1;
        updateTrainPlacement();
      }

      // 5. Rising translucent chimney & locomotive steam puffs
      for (const puff of smokePuffs) {
        if (!puff.activeFn()) {
          puff.mesh.visible = false;
          continue;
        }
        puff.age += dt;
        if (puff.age >= puff.maxAge) {
          puff.age = 0;
        }
        const frac = puff.age / puff.maxAge;
        puff.mesh.visible = true;
        puff.mesh.position.set(
          puff.origin.x + puff.driftX * frac + Math.sin(time * 1.4 + frac * 4) * 0.05,
          puff.origin.y + frac * 0.85,
          puff.origin.z + puff.driftZ * frac,
        );
        const envelope = Math.sin(frac * Math.PI);
        const s = (0.09 + frac * 0.19) * envelope;
        puff.mesh.scale.setScalar(Math.max(0.001, s));
      }

      // 6. Polar Starlight Halo rotation at level 10
      if (polarHaloGroup && milestoneNodes[29]?.unlocked) {
        polarHaloGroup.rotation.y = time * 0.35;
        polarHaloGroup.position.y = 5.55 + Math.sin(time * 1.2) * 0.1;
      }
    },

    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
