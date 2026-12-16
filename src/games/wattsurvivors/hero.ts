import * as THREE from 'three';

export interface OrbWorldPos {
  x: number;
  z: number;
}

export interface BladeWorldPos {
  x: number;
  z: number;
  angle: number;
}

export interface ArcaneBoltData {
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  life: number;
  mesh: THREE.Group;
}

export interface HeroSystem {
  root: THREE.Group;
  worldGroup: THREE.Group;
  orbPositions: OrbWorldPos[];
  bladePositions: BladeWorldPos[];
  bolts: ArcaneBoltData[];
  updateVisuals: (params: {
    dt: number;
    timeSec: number;
    heroX: number;
    heroZ: number;
    velX: number;
    velZ: number;
    ftpRatio: number;
    cadenceRpm: number;
    orbCount: number;
    bladeCount: number;
    orbRadius: number;
    bladeRadius: number;
    orbAngle: number;
    bladeAngle: number;
    bladePulse: number;
    hitFlash: number;
    shieldActive: boolean;
    agileDodge: boolean;
  }) => void;
  spawnChainArc: (x0: number, z0: number, x1: number, z1: number, colorHex?: number) => void;
  triggerFrostWave: (x: number, z: number, maxRadius: number) => void;
  triggerLightningNova: (x: number, z: number) => void;
  spawnArcaneBolt: (
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number,
    damage: number,
  ) => void;
  reset: () => void;
  dispose: () => void;
}

const MAX_ORBS = 8;
const MAX_BLADES = 8;
const MAX_CHAIN_ARCS = 18;
const ARC_SEGMENTS = 9;
const MAX_BOLTS = 28;

function createRuneCircleTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft warm golden glow backdrop
  const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 245);
  glow.addColorStop(0, 'rgba(255, 210, 110, 0.16)');
  glow.addColorStop(0.68, 'rgba(255, 185, 70, 0.14)');
  glow.addColorStop(0.86, 'rgba(255, 200, 90, 0.22)');
  glow.addColorStop(1, 'rgba(255, 180, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 245, 0, Math.PI * 2);
  ctx.fill();

  // Concentric etched golden circles
  const drawCircle = (r: number, lw: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  };

  drawCircle(232, 4.5, 'rgba(255, 224, 130, 0.95)');
  drawCircle(222, 2.0, 'rgba(255, 190, 80, 0.72)');
  drawCircle(180, 3.8, 'rgba(255, 218, 120, 0.92)');
  drawCircle(132, 2.2, 'rgba(255, 198, 92, 0.65)');
  drawCircle(72, 2.6, 'rgba(130, 232, 255, 0.75)');

  // Inner 8-pointed arcane star
  ctx.strokeStyle = 'rgba(255, 215, 125, 0.65)';
  ctx.lineWidth = 2.2;
  for (let pass = 0; pass < 2; pass++) {
    const rot = (pass * Math.PI) / 4;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      const x = cx + Math.cos(a) * 176;
      const y = cy + Math.sin(a) * 176;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Stylized geometric runes etched in the outer band (r = 186..218)
  const runeCount = 24;
  ctx.strokeStyle = 'rgba(255, 234, 162, 0.95)';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < runeCount; i++) {
    const a = (i / runeCount) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 201, cy + Math.sin(a) * 201);
    ctx.rotate(a + Math.PI / 2);

    const glyph = i % 6;
    ctx.beginPath();
    if (glyph === 0) {
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.moveTo(-6, -4);
      ctx.lineTo(6, -10);
      ctx.moveTo(-5, 4);
      ctx.lineTo(5, 0);
    } else if (glyph === 1) {
      ctx.moveTo(-6, 10);
      ctx.lineTo(0, -10);
      ctx.lineTo(6, 10);
      ctx.moveTo(-4, 2);
      ctx.lineTo(4, 2);
    } else if (glyph === 2) {
      ctx.moveTo(-5, -9);
      ctx.lineTo(5, -9);
      ctx.lineTo(-5, 9);
      ctx.lineTo(5, 9);
    } else if (glyph === 3) {
      ctx.moveTo(0, -10);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-6, 0);
      ctx.closePath();
    } else if (glyph === 4) {
      ctx.moveTo(-5, -10);
      ctx.lineTo(-5, 10);
      ctx.moveTo(-5, -2);
      ctx.lineTo(5, -8);
      ctx.moveTo(-5, 2);
      ctx.lineTo(5, 9);
    } else {
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.moveTo(-6, -6);
      ctx.lineTo(6, 6);
      ctx.moveTo(6, -6);
      ctx.lineTo(-6, 6);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Cardinal glowing diamonds on outer edge
  ctx.fillStyle = 'rgba(255, 240, 180, 0.95)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 0);
    ctx.lineTo(0, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function writeJaggedLine(
  attr: THREE.BufferAttribute,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  jitter: number,
  timeSeed: number,
) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const perpX = -dz / len;
  const perpZ = dx / len;

  for (let s = 0; s < ARC_SEGMENTS; s++) {
    const t = s / (ARC_SEGMENTS - 1);
    const env = Math.sin(t * Math.PI);
    const n1 = Math.sin(t * 21.3 + timeSeed * 19.7) * Math.cos(t * 9.1 - timeSeed * 13.1);
    const n2 = Math.cos(t * 17.7 + timeSeed * 25.3);
    const offset = n1 * jitter * env;
    const yOff = n2 * jitter * 0.45 * env;
    attr.setXYZ(
      s,
      x0 + dx * t + perpX * offset,
      y0 + (y1 - y0) * t + yOff,
      z0 + dz * t + perpZ * offset,
    );
  }
  attr.needsUpdate = true;
}

interface ChainArcSlot {
  line: THREE.Line;
  attr: THREE.BufferAttribute;
  mat: THREE.LineBasicMaterial;
  life: number;
  maxLife: number;
}

export function createHeroSystem(): HeroSystem {
  const root = new THREE.Group();
  const worldGroup = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // =========================================================================
  // 1. STYLIZED KNIGHT-MAGE HERO (Silver-Gold Armor, Luminous Cape, Cyan Sword)
  // =========================================================================
  const heroRig = new THREE.Group();
  root.add(heroRig);

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0xdce7f7,
    roughness: 0.34,
    metalness: 0.72,
    emissive: 0x1b3358,
    emissiveIntensity: 0.25,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffc857,
    roughness: 0.28,
    metalness: 0.85,
    emissive: 0x8f5408,
    emissiveIntensity: 0.45,
  });
  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: 0x1e2b45,
    roughness: 0.72,
    metalness: 0.3,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0xe2f7ff,
    emissive: 0x4cc9ff,
    emissiveIntensity: 0.75,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  const swordBladeMat = new THREE.MeshStandardMaterial({
    color: 0x9cf7ff,
    emissive: 0x38d9ff,
    emissiveIntensity: 2.1,
    roughness: 0.15,
    metalness: 0.4,
  });
  const visorMat = new THREE.MeshBasicMaterial({ color: 0x96f6ff });
  disposables.push(armorMat, goldTrimMat, darkUnderMat, capeMat, swordBladeMat, visorMat);

  // Legs (articulated stride)
  const legGeo = new THREE.BoxGeometry(0.24, 0.62, 0.28);
  const bootGeo = new THREE.BoxGeometry(0.27, 0.22, 0.36);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.2, 0.62, 0);
  const leftShin = new THREE.Mesh(legGeo, armorMat);
  leftShin.position.y = -0.3;
  leftShin.castShadow = true;
  leftLeg.add(leftShin);
  const leftBoot = new THREE.Mesh(bootGeo, goldTrimMat);
  leftBoot.position.set(0, -0.54, 0.04);
  leftLeg.add(leftBoot);
  heroRig.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.2, 0.62, 0);
  const rightShin = new THREE.Mesh(legGeo, armorMat);
  rightShin.position.y = -0.3;
  rightShin.castShadow = true;
  rightLeg.add(rightShin);
  const rightBoot = new THREE.Mesh(bootGeo, goldTrimMat);
  rightBoot.position.set(0, -0.54, 0.04);
  rightLeg.add(rightBoot);
  heroRig.add(rightLeg);
  disposables.push(legGeo, bootGeo);

  // Torso & Chestplate
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.05;
  heroRig.add(torsoGroup);

  const torsoGeo = new THREE.CylinderGeometry(0.36, 0.27, 0.72, 7);
  const torso = new THREE.Mesh(torsoGeo, armorMat);
  torso.castShadow = true;
  torsoGroup.add(torso);

  const chestCrestGeo = new THREE.OctahedronGeometry(0.16, 0);
  const chestCrest = new THREE.Mesh(chestCrestGeo, goldTrimMat);
  chestCrest.position.set(0, 0.08, 0.3);
  chestCrest.scale.set(1.2, 1.35, 0.55);
  torsoGroup.add(chestCrest);

  const beltGeo = new THREE.CylinderGeometry(0.3, 0.31, 0.14, 8);
  const belt = new THREE.Mesh(beltGeo, goldTrimMat);
  belt.position.y = -0.28;
  torsoGroup.add(belt);

  // Sculpted shoulder pauldrons
  const pauldronGeo = new THREE.SphereGeometry(0.24, 8, 6);
  const leftPauldron = new THREE.Mesh(pauldronGeo, goldTrimMat);
  leftPauldron.position.set(-0.44, 0.24, 0);
  leftPauldron.scale.set(1.15, 0.82, 1.05);
  torsoGroup.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, goldTrimMat);
  rightPauldron.position.set(0.44, 0.24, 0);
  rightPauldron.scale.set(1.15, 0.82, 1.05);
  torsoGroup.add(rightPauldron);
  disposables.push(torsoGeo, chestCrestGeo, beltGeo, pauldronGeo);

  // Armored Knight-Mage Helmet with Glowing Visor & Crest
  const helmGeo = new THREE.SphereGeometry(0.28, 10, 8);
  const helm = new THREE.Mesh(helmGeo, armorMat);
  helm.position.set(0, 0.58, 0);
  helm.castShadow = true;
  torsoGroup.add(helm);

  const visorGeo = new THREE.BoxGeometry(0.32, 0.09, 0.16);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.57, 0.21);
  torsoGroup.add(visor);

  const crestGeo = new THREE.BoxGeometry(0.08, 0.22, 0.42);
  const crest = new THREE.Mesh(crestGeo, goldTrimMat);
  crest.position.set(0, 0.82, -0.02);
  crest.rotation.x = -0.2;
  torsoGroup.add(crest);
  disposables.push(helmGeo, visorGeo, crestGeo);

  // Flowing Luminous Cape (3 articulated segments)
  const capeRoot = new THREE.Group();
  capeRoot.position.set(0, 0.32, -0.26);
  torsoGroup.add(capeRoot);

  const capeUpperGeo = new THREE.PlaneGeometry(0.66, 0.62);
  const capeUpper = new THREE.Mesh(capeUpperGeo, capeMat);
  capeUpper.position.set(0, -0.31, -0.06);
  capeUpper.rotation.x = 0.25;
  capeRoot.add(capeUpper);

  const capeLowerGroup = new THREE.Group();
  capeLowerGroup.position.set(0, -0.58, -0.18);
  capeRoot.add(capeLowerGroup);

  const capeLowerGeo = new THREE.PlaneGeometry(0.84, 0.65);
  const capeLower = new THREE.Mesh(capeLowerGeo, capeMat);
  capeLower.position.set(0, -0.3, -0.08);
  capeLower.rotation.x = 0.38;
  capeLowerGroup.add(capeLower);
  disposables.push(capeUpperGeo, capeLowerGeo);

  // Right Sword Arm + Radiant Cyan-Gold Broadsword
  const swordArm = new THREE.Group();
  swordArm.position.set(0.46, 0.16, 0.06);
  torsoGroup.add(swordArm);

  const armGeo = new THREE.BoxGeometry(0.2, 0.46, 0.2);
  const rightArmMesh = new THREE.Mesh(armGeo, darkUnderMat);
  rightArmMesh.position.set(0.06, -0.16, 0.14);
  rightArmMesh.rotation.x = -0.9;
  swordArm.add(rightArmMesh);

  const leftArmMesh = new THREE.Mesh(armGeo, darkUnderMat);
  leftArmMesh.position.set(-0.46, -0.05, 0.1);
  leftArmMesh.rotation.set(-0.4, 0, 0.22);
  torsoGroup.add(leftArmMesh);
  disposables.push(armGeo);

  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.14, -0.12, 0.36);
  swordGroup.rotation.set(-0.55, 0.25, -0.42);
  swordArm.add(swordGroup);

  const hiltGeo = new THREE.CylinderGeometry(0.04, 0.045, 0.38, 6);
  const hilt = new THREE.Mesh(hiltGeo, goldTrimMat);
  swordGroup.add(hilt);

  const guardGeo = new THREE.BoxGeometry(0.56, 0.1, 0.12);
  const guard = new THREE.Mesh(guardGeo, goldTrimMat);
  guard.position.y = 0.2;
  swordGroup.add(guard);

  const heroBladeGeo = new THREE.BoxGeometry(0.2, 1.55, 0.055);
  const heroBlade = new THREE.Mesh(heroBladeGeo, swordBladeMat);
  heroBlade.position.y = 1.02;
  swordGroup.add(heroBlade);

  const heroBladeTipGeo = new THREE.ConeGeometry(0.135, 0.36, 4);
  const heroBladeTip = new THREE.Mesh(heroBladeTipGeo, swordBladeMat);
  heroBladeTip.position.y = 1.96;
  heroBladeTip.rotation.y = Math.PI / 4;
  swordGroup.add(heroBladeTip);
  disposables.push(hiltGeo, guardGeo, heroBladeGeo, heroBladeTipGeo);

  // Hero cool-gold aura light
  const heroLight = new THREE.PointLight(0x74d8ff, 14, 12, 1.45);
  heroLight.position.set(0, 2.1, 0);
  root.add(heroLight);

  // =========================================================================
  // 2. GOLDEN ARCANE RUNE CIRCLE ON THE FLOOR BENEATH HERO
  // =========================================================================
  const runeTex = createRuneCircleTexture();
  const runeGeo = new THREE.PlaneGeometry(5.6, 5.6);
  const runeMat = new THREE.MeshBasicMaterial({
    map: runeTex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const runeCircle = new THREE.Mesh(runeGeo, runeMat);
  runeCircle.rotation.x = -Math.PI / 2;
  runeCircle.position.y = 0.04;
  root.add(runeCircle);
  disposables.push(runeTex, runeGeo, runeMat);

  // Agile Dodge outer cyan wind ring (lights up at 90+ RPM!)
  const dodgeRingGeo = new THREE.RingGeometry(2.65, 2.9, 48);
  const dodgeRingMat = new THREE.MeshBasicMaterial({
    color: 0x38f2ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dodgeRing = new THREE.Mesh(dodgeRingGeo, dodgeRingMat);
  dodgeRing.rotation.x = -Math.PI / 2;
  dodgeRing.position.y = 0.06;
  root.add(dodgeRing);
  disposables.push(dodgeRingGeo, dodgeRingMat);

  // Aegis Shield translucent aura dome (visible when aegis_magnet > 0)
  const shieldGeo = new THREE.SphereGeometry(1.45, 20, 14);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldDome = new THREE.Mesh(shieldGeo, shieldMat);
  shieldDome.position.y = 1.05;
  root.add(shieldDome);
  disposables.push(shieldGeo, shieldMat);

  // =========================================================================
  // 3. ORBITING LIGHTNING ORBS + DYNAMIC JAGGED ELECTRIC RING ARCS
  // =========================================================================
  const orbCoreGeo = new THREE.SphereGeometry(0.32, 12, 10);
  const orbShellGeo = new THREE.SphereGeometry(0.56, 14, 12);
  const orbHaloGeo = new THREE.RingGeometry(0.52, 0.78, 24);
  const orbCoreMat = new THREE.MeshBasicMaterial({ color: 0xebfcff });
  const orbShellMat = new THREE.MeshBasicMaterial({
    color: 0x7b6dff,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbHaloMat = new THREE.MeshBasicMaterial({
    color: 0x52c8ff,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(orbCoreGeo, orbShellGeo, orbHaloGeo, orbCoreMat, orbShellMat, orbHaloMat);

  const orbGroups: THREE.Group[] = [];
  const orbPositions: OrbWorldPos[] = [];
  for (let i = 0; i < MAX_ORBS; i++) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(orbCoreGeo, orbCoreMat);
    const shell = new THREE.Mesh(orbShellGeo, orbShellMat);
    const halo = new THREE.Mesh(orbHaloGeo, orbHaloMat);
    halo.rotation.x = -Math.PI / 2;
    g.add(core, shell, halo);
    g.visible = false;
    worldGroup.add(g);
    orbGroups.push(g);
  }

  // Ring lightning arcs connecting adjacent orbs
  const ringArcs: { line: THREE.Line; attr: THREE.BufferAttribute }[] = [];
  const ringArcMat = new THREE.LineBasicMaterial({
    color: 0x9aa8ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(ringArcMat);

  for (let i = 0; i < MAX_ORBS; i++) {
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(ARC_SEGMENTS * 3);
    const attr = new THREE.BufferAttribute(arr, 3);
    geo.setAttribute('position', attr);
    const line = new THREE.Line(geo, ringArcMat);
    line.frustumCulled = false;
    line.visible = false;
    worldGroup.add(line);
    ringArcs.push({ line, attr });
    disposables.push(geo);
  }

  // Chain lightning arcs zapping out to enemies
  const chainArcs: ChainArcSlot[] = [];
  for (let i = 0; i < MAX_CHAIN_ARCS; i++) {
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(ARC_SEGMENTS * 3);
    const attr = new THREE.BufferAttribute(arr, 3);
    geo.setAttribute('position', attr);
    const mat = new THREE.LineBasicMaterial({
      color: 0x7ce6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    line.visible = false;
    worldGroup.add(line);
    chainArcs.push({ line, attr, mat, life: 0, maxLife: 0.16 });
    disposables.push(geo, mat);
  }

  // =========================================================================
  // 4. ORBITING RADIANT SPIRIT BLADES (pointing radially outward!)
  // =========================================================================
  const spiritBladeMat = new THREE.MeshStandardMaterial({
    color: 0xc8fbff,
    emissive: 0x45dfff,
    emissiveIntensity: 2.0,
    roughness: 0.15,
    metalness: 0.45,
  });
  const spiritGuardMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0x9b5c08,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.8,
  });
  const sbBladeGeo = new THREE.BoxGeometry(0.18, 0.05, 1.32);
  const sbTipGeo = new THREE.ConeGeometry(0.125, 0.34, 4);
  const sbGuardGeo = new THREE.BoxGeometry(0.46, 0.09, 0.1);
  const sbHiltGeo = new THREE.BoxGeometry(0.08, 0.08, 0.32);
  disposables.push(spiritBladeMat, spiritGuardMat, sbBladeGeo, sbTipGeo, sbGuardGeo, sbHiltGeo);

  const bladeGroups: THREE.Group[] = [];
  const bladePositions: BladeWorldPos[] = [];
  for (let i = 0; i < MAX_BLADES; i++) {
    const bg = new THREE.Group();
    const blade = new THREE.Mesh(sbBladeGeo, spiritBladeMat);
    blade.position.z = 0.68;
    const tip = new THREE.Mesh(sbTipGeo, spiritBladeMat);
    tip.rotation.x = Math.PI / 2;
    tip.rotation.y = Math.PI / 4;
    tip.position.z = 1.5;
    const gMesh = new THREE.Mesh(sbGuardGeo, spiritGuardMat);
    gMesh.position.z = 0.02;
    const hiltMesh = new THREE.Mesh(sbHiltGeo, spiritGuardMat);
    hiltMesh.position.z = -0.18;
    bg.add(blade, tip, gMesh, hiltMesh);
    bg.visible = false;
    worldGroup.add(bg);
    bladeGroups.push(bg);
  }

  // =========================================================================
  // 5. FROST WAVE, LIGHTNING NOVA SHOCKWAVE & ARCANE BOLT POOL
  // =========================================================================
  const frostWaveGeo = new THREE.RingGeometry(0.75, 1.0, 36);
  const frostWaveMat = new THREE.MeshBasicMaterial({
    color: 0x48f0ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const frostWaveMesh = new THREE.Mesh(frostWaveGeo, frostWaveMat);
  frostWaveMesh.rotation.x = -Math.PI / 2;
  frostWaveMesh.position.y = 0.12;
  frostWaveMesh.visible = false;
  worldGroup.add(frostWaveMesh);
  disposables.push(frostWaveGeo, frostWaveMat);
  let frostTimer = 0;
  let frostMaxRadius = 6;

  // Lightning Nova expanding shockwave ring + hemisphere dome
  const novaRingGeo = new THREE.RingGeometry(0.65, 1.0, 48);
  const novaRingMat = new THREE.MeshBasicMaterial({
    color: 0xa5b4ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const novaRingMesh = new THREE.Mesh(novaRingGeo, novaRingMat);
  novaRingMesh.rotation.x = -Math.PI / 2;
  novaRingMesh.position.y = 0.16;
  novaRingMesh.visible = false;
  worldGroup.add(novaRingMesh);

  const novaDomeGeo = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const novaDomeMat = new THREE.MeshBasicMaterial({
    color: 0x72d8ff,
    transparent: true,
    opacity: 0,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const novaDomeMesh = new THREE.Mesh(novaDomeGeo, novaDomeMat);
  novaDomeMesh.visible = false;
  worldGroup.add(novaDomeMesh);
  disposables.push(novaRingGeo, novaRingMat, novaDomeGeo, novaDomeMat);
  let novaTimer = 0;

  // Arcane Bolt Pool
  const boltCoreGeo = new THREE.OctahedronGeometry(0.24, 0);
  const boltTailGeo = new THREE.ConeGeometry(0.14, 0.72, 5);
  const boltCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const boltTailMat = new THREE.MeshBasicMaterial({
    color: 0x38e2ff,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(boltCoreGeo, boltTailGeo, boltCoreMat, boltTailMat);

  const bolts: ArcaneBoltData[] = [];
  for (let i = 0; i < MAX_BOLTS; i++) {
    const bg = new THREE.Group();
    const core = new THREE.Mesh(boltCoreGeo, boltCoreMat);
    const tail = new THREE.Mesh(boltTailGeo, boltTailMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.36;
    bg.add(core, tail);
    bg.visible = false;
    worldGroup.add(bg);
    bolts.push({
      active: false,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      damage: 0,
      life: 0,
      mesh: bg,
    });
  }

  let facingYaw = 0.3;
  let chainCursor = 0;

  const spawnChainArc = (x0: number, z0: number, x1: number, z1: number, colorHex = 0x7ce6ff) => {
    const slot = chainArcs[chainCursor];
    chainCursor = (chainCursor + 1) % MAX_CHAIN_ARCS;
    slot.life = 0.16;
    slot.maxLife = 0.16;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 1;
    slot.line.visible = true;
    writeJaggedLine(slot.attr, x0, 1.05, z0, x1, 0.95, z1, 0.42, performance.now() * 0.01 + chainCursor);
  };

  const triggerFrostWave = (x: number, z: number, maxRadius: number) => {
    frostTimer = 0.52;
    frostMaxRadius = maxRadius;
    frostWaveMesh.position.set(x, 0.12, z);
    frostWaveMesh.scale.setScalar(0.5);
    frostWaveMesh.visible = true;
  };

  const triggerLightningNova = (x: number, z: number) => {
    novaTimer = 0.72;
    novaRingMesh.position.set(x, 0.16, z);
    novaDomeMesh.position.set(x, 0.05, z);
    novaRingMesh.scale.setScalar(0.6);
    novaDomeMesh.scale.setScalar(0.6);
    novaRingMesh.visible = true;
    novaDomeMesh.visible = true;
  };

  const spawnArcaneBolt = (
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number,
    damage: number,
  ) => {
    for (let i = 0; i < MAX_BOLTS; i++) {
      const b = bolts[i];
      if (!b.active) {
        b.active = true;
        b.x = x;
        b.z = z;
        b.vx = dirX * speed;
        b.vz = dirZ * speed;
        b.damage = damage;
        b.life = 1.65;
        b.mesh.position.set(x, 1.05, z);
        b.mesh.rotation.y = Math.atan2(dirX, dirZ);
        b.mesh.visible = true;
        return;
      }
    }
  };

  const updateVisuals: HeroSystem['updateVisuals'] = ({
    dt,
    timeSec,
    heroX,
    heroZ,
    velX,
    velZ,
    ftpRatio,
    cadenceRpm,
    orbCount,
    bladeCount,
    orbRadius,
    bladeRadius,
    orbAngle,
    bladeAngle,
    bladePulse,
    hitFlash,
    shieldActive,
    agileDodge,
  }) => {
    root.position.set(heroX, 0, heroZ);

    // Smooth hero facing toward movement velocity
    const speed = Math.hypot(velX, velZ);
    if (speed > 0.35) {
      const targetYaw = Math.atan2(velX, velZ);
      let diff = targetYaw - facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      facingYaw += diff * Math.min(1, dt * 9.5);
    }
    heroRig.rotation.y = facingYaw;

    // Articulated heroic stride & cape flutter scaled by cadence/speed
    const strideFreq = 6.5 + Math.min(cadenceRpm, 120) * 0.075;
    const strideAmp = Math.min(0.62, speed * 0.085);
    leftLeg.rotation.x = Math.sin(timeSec * strideFreq) * strideAmp;
    rightLeg.rotation.x = -Math.sin(timeSec * strideFreq) * strideAmp;
    heroRig.position.y = Math.abs(Math.sin(timeSec * strideFreq)) * strideAmp * 0.16;

    // Flowing luminous cape flutter
    const capeLift = 0.25 + Math.min(0.55, speed * 0.07) + Math.sin(timeSec * 9.5) * 0.08;
    capeRoot.rotation.x = capeLift;
    capeLowerGroup.rotation.x = 0.22 + Math.sin(timeSec * 12.5 - 0.8) * 0.16;

    // Sword arm subtle pulse with Spirit Blade sweeps
    swordArm.rotation.z = -0.08 + Math.sin(timeSec * 4.2) * 0.08 - bladePulse * 0.24;

    // Hit flash tint on armor
    if (hitFlash > 0.01) {
      armorMat.emissive.setHex(0xff3b5c);
      armorMat.emissiveIntensity = 0.4 + hitFlash * 1.6;
    } else {
      armorMat.emissive.setHex(0x1b3358);
      armorMat.emissiveIntensity = 0.22 + Math.min(0.45, ftpRatio * 0.3);
    }

    // Golden Rune Circle rotation & watt glow
    runeCircle.rotation.z = timeSec * (0.45 + ftpRatio * 0.55);
    const runeScale = 0.96 + Math.sin(timeSec * 4.2) * 0.03 + Math.min(0.18, ftpRatio * 0.12);
    runeCircle.scale.setScalar(runeScale);
    runeMat.opacity = Math.min(1, 0.72 + ftpRatio * 0.26);

    // Agile Dodge ring (lights up cleanly at 90+ RPM)
    const targetDodgeOp = agileDodge ? 0.58 + Math.sin(timeSec * 9) * 0.16 : 0;
    dodgeRingMat.opacity += (targetDodgeOp - dodgeRingMat.opacity) * Math.min(1, dt * 8);
    dodgeRing.rotation.z = -timeSec * 2.6;

    // Aegis shield subtle wireframe shimmer
    if (shieldActive) {
      shieldMat.opacity = 0.14 + Math.sin(timeSec * 3.8) * 0.05;
      shieldDome.rotation.y = timeSec * 0.9;
    } else {
      shieldMat.opacity = 0;
    }

    heroLight.intensity = 13 + Math.min(12, ftpRatio * 9) + (novaTimer > 0 ? 18 : 0);

    // Update Orbiting Lightning Orbs
    const clampedOrbs = Math.min(MAX_ORBS, Math.max(0, orbCount));
    orbPositions.length = 0;
    const orbScale = 0.92 + Math.min(0.32, ftpRatio * 0.24);
    for (let i = 0; i < MAX_ORBS; i++) {
      const g = orbGroups[i];
      if (i < clampedOrbs) {
        const a = orbAngle + (i / clampedOrbs) * Math.PI * 2;
        const ox = heroX + Math.cos(a) * orbRadius;
        const oz = heroZ + Math.sin(a) * orbRadius;
        const oy = 1.05 + Math.sin(timeSec * 5.2 + i * 1.4) * 0.12;
        g.position.set(ox, oy, oz);
        g.scale.setScalar(orbScale);
        g.rotation.y = timeSec * 3.2 + i;
        g.visible = true;
        orbPositions.push({ x: ox, z: oz });
      } else {
        g.visible = false;
      }
    }

    // Update Jagged 3D Ring Lightning Arcs connecting orbs
    const jitter = 0.16 + Math.min(0.28, ftpRatio * 0.22);
    for (let i = 0; i < MAX_ORBS; i++) {
      const ra = ringArcs[i];
      if (clampedOrbs >= 2 && i < clampedOrbs) {
        const p0 = orbPositions[i];
        const p1 = orbPositions[(i + 1) % clampedOrbs];
        ra.line.visible = true;
        writeJaggedLine(
          ra.attr,
          p0.x,
          1.05,
          p0.z,
          p1.x,
          1.05,
          p1.z,
          jitter,
          timeSec + i * 0.73,
        );
      } else {
        ra.line.visible = false;
      }
    }

    // Decay Chain Lightning Arcs
    for (let i = 0; i < MAX_CHAIN_ARCS; i++) {
      const slot = chainArcs[i];
      if (slot.life > 0) {
        slot.life -= dt;
        if (slot.life <= 0) {
          slot.line.visible = false;
        } else {
          slot.mat.opacity = slot.life / slot.maxLife;
        }
      }
    }

    // Update Orbiting Spirit Blades
    const clampedBlades = Math.min(MAX_BLADES, Math.max(0, bladeCount));
    bladePositions.length = 0;
    const radialReach = bladeRadius + bladePulse * 0.95;
    for (let i = 0; i < MAX_BLADES; i++) {
      const bg = bladeGroups[i];
      if (i < clampedBlades) {
        const a = bladeAngle + (i / clampedBlades) * Math.PI * 2;
        const bx = heroX + Math.cos(a) * radialReach;
        const bz = heroZ + Math.sin(a) * radialReach;
        bg.position.set(bx, 0.92, bz);
        // Point blade radially outward (+Z local -> direction (cos a, sin a))
        bg.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
        const bScale = 0.95 + bladePulse * 0.24;
        bg.scale.setScalar(bScale);
        bg.visible = true;
        bladePositions.push({
          x: heroX + Math.cos(a) * (radialReach + 0.72),
          z: heroZ + Math.sin(a) * (radialReach + 0.72),
          angle: a,
        });
      } else {
        bg.visible = false;
      }
    }

    // Update Frost Wave
    if (frostTimer > 0) {
      frostTimer -= dt;
      if (frostTimer <= 0) {
        frostWaveMesh.visible = false;
      } else {
        const p = 1 - frostTimer / 0.52;
        const eased = 1 - (1 - p) * (1 - p);
        frostWaveMesh.scale.setScalar(0.8 + eased * frostMaxRadius);
        frostWaveMat.opacity = (1 - p) * 0.85;
      }
    }

    // Update Lightning Nova Shockwave
    if (novaTimer > 0) {
      novaTimer -= dt;
      if (novaTimer <= 0) {
        novaRingMesh.visible = false;
        novaDomeMesh.visible = false;
      } else {
        const p = 1 - novaTimer / 0.72;
        const eased = 1 - Math.pow(1 - p, 2.4);
        novaRingMesh.scale.setScalar(1 + eased * 18.5);
        novaRingMat.opacity = (1 - p) * 0.95;
        novaDomeMesh.scale.setScalar(0.8 + eased * 15.5);
        novaDomeMat.opacity = (1 - p) * 0.42;
      }
    }
  };

  const reset = () => {
    frostTimer = 0;
    novaTimer = 0;
    frostWaveMesh.visible = false;
    novaRingMesh.visible = false;
    novaDomeMesh.visible = false;
    for (const s of chainArcs) {
      s.life = 0;
      s.line.visible = false;
    }
    for (const b of bolts) {
      b.active = false;
      b.mesh.visible = false;
    }
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    root,
    worldGroup,
    orbPositions,
    bladePositions,
    bolts,
    updateVisuals,
    spawnChainArc,
    triggerFrostWave,
    triggerLightningNova,
    spawnArcaneBolt,
    reset,
    dispose,
  };
}
