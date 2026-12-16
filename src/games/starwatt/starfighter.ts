import * as THREE from 'three';
import { BARREL_ROLL_DURATION, PALETTE, SHIP_Z } from './constants';
import type { StarWattTextures } from './textures';

interface ExhaustParticle {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  velocity: THREE.Vector3;
}

export interface StarfighterRig {
  root: THREE.Group;
  shipBody: THREE.Group;
  muzzleLeftWorld: THREE.Vector3;
  muzzleRightWorld: THREE.Vector3;
  update: (
    dt: number,
    elapsed: number,
    state: {
      x: number;
      y: number;
      vy: number;
      vx: number;
      ftpRatio: number;
      cadenceLocked: boolean;
      barrelRollTimer: number;
      hitFlashTimer: number;
      shieldRecharging: boolean;
      muzzleFlashTimer: number;
    },
  ) => void;
  dispose: () => void;
}

/** Build sleek Arwing-inspired white & cyan hero starfighter matching starwatt.jpg */
export function createStarfighter(textures: StarWattTextures): StarfighterRig {
  const root = new THREE.Group();
  root.position.set(0, 4.2, SHIP_Z);

  const shipBody = new THREE.Group();
  root.add(shipBody);

  const disposables: Array<{ dispose: () => void }> = [];

  // Shared PBR Materials
  const whiteHullMat = new THREE.MeshStandardMaterial({
    color: PALETTE.shipWhite,
    map: textures.shipMap,
    roughness: 0.28,
    metalness: 0.38,
  });
  const darkSlateMat = new THREE.MeshStandardMaterial({
    color: 0x243242,
    roughness: 0.36,
    metalness: 0.78,
  });
  const cyanTrimMat = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.95,
    roughness: 0.22,
    metalness: 0.45,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0c4a6e,
    emissive: 0x082f49,
    emissiveIntensity: 0.5,
    roughness: 0.1,
    metalness: 0.85,
  });
  const jetCoreMat = new THREE.MeshBasicMaterial({
    color: 0xc2fbff,
  });
  const jetConeInnerMat = new THREE.MeshBasicMaterial({
    color: 0x9af8ff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const jetConeOuterMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.46,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldBubbleMat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const barrelRingMat = new THREE.MeshBasicMaterial({
    color: 0x7ef9ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  disposables.push(
    whiteHullMat,
    darkSlateMat,
    cyanTrimMat,
    canopyMat,
    jetCoreMat,
    jetConeInnerMat,
    jetConeOuterMat,
    shieldBubbleMat,
    barrelRingMat,
  );

  // --- 1. Sculpted Fuselage & Tapered Nose (-Z is forward!) ---
  const noseGeo = new THREE.ConeGeometry(0.56, 2.45, 4);
  noseGeo.rotateX(-Math.PI * 0.5);
  noseGeo.rotateZ(Math.PI * 0.25);
  noseGeo.scale(1.18, 0.58, 1.0);
  const nose = new THREE.Mesh(noseGeo, whiteHullMat);
  nose.position.set(0, 0.04, -1.92);
  shipBody.add(nose);
  disposables.push(noseGeo);

  const mainBodyGeo = new THREE.BoxGeometry(1.18, 0.56, 2.05);
  const mainBody = new THREE.Mesh(mainBodyGeo, whiteHullMat);
  mainBody.position.set(0, 0.06, -0.05);
  shipBody.add(mainBody);
  disposables.push(mainBodyGeo);

  // Lower dark armor belly intake
  const bellyGeo = new THREE.BoxGeometry(0.92, 0.3, 1.9);
  const belly = new THREE.Mesh(bellyGeo, darkSlateMat);
  belly.position.set(0, -0.22, 0.05);
  shipBody.add(belly);
  disposables.push(bellyGeo);

  // Sleek cyan dorsal nose ridge accent
  const spineGeo = new THREE.BoxGeometry(0.18, 0.09, 2.1);
  const spine = new THREE.Mesh(spineGeo, cyanTrimMat);
  spine.position.set(0, 0.28, -1.25);
  spine.rotation.x = 0.09;
  shipBody.add(spine);
  disposables.push(spineGeo);

  // Angular tinted glass cockpit canopy
  const canopyGeo = new THREE.BoxGeometry(0.56, 0.34, 1.25);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.36, -0.45);
  canopy.rotation.x = 0.14;
  shipBody.add(canopy);
  disposables.push(canopyGeo);

  const canopyFrameGeo = new THREE.BoxGeometry(0.62, 0.1, 1.32);
  const canopyFrame = new THREE.Mesh(canopyFrameGeo, cyanTrimMat);
  canopyFrame.position.set(0, 0.24, -0.45);
  shipBody.add(canopyFrame);
  disposables.push(canopyFrameGeo);

  // --- 2. Swept Arwing Wings, Vertical Winglets & Twin Tail Fins ---
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.65);
  wingShape.lineTo(2.75, -0.55);
  wingShape.lineTo(2.95, -0.88);
  wingShape.lineTo(0.35, -0.42);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI * 0.5);
  disposables.push(wingGeo);

  const tailFinShape = new THREE.Shape();
  tailFinShape.moveTo(0, 0);
  tailFinShape.lineTo(0.85, 0);
  tailFinShape.lineTo(0.58, 0.88);
  tailFinShape.lineTo(0.24, 0.88);
  tailFinShape.closePath();

  const tailFinGeo = new THREE.ExtrudeGeometry(tailFinShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  tailFinGeo.rotateY(Math.PI * 0.5);
  disposables.push(tailFinGeo);

  const wingletGeo = new THREE.BoxGeometry(0.08, 0.68, 0.56);
  const wingTrimGeo = new THREE.BoxGeometry(2.45, 0.05, 0.14);
  const cannonGeo = new THREE.CylinderGeometry(0.055, 0.075, 1.35, 8);
  cannonGeo.rotateX(Math.PI * 0.5);
  disposables.push(wingletGeo, wingTrimGeo, cannonGeo);

  const muzzleLeftLocal = new THREE.Vector3(-1.42, -0.08, -1.12);
  const muzzleRightLocal = new THREE.Vector3(1.42, -0.08, -1.12);

  const muzzleSprites: THREE.Sprite[] = [];
  const muzzleMat = new THREE.SpriteMaterial({
    map: textures.glowSprite,
    color: 0x7ef9ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(muzzleMat);

  for (const side of [-1, 1]) {
    // Swept main wing
    const wing = new THREE.Mesh(wingGeo, whiteHullMat);
    wing.scale.x = side;
    wing.position.set(side * 0.42, 0.04, 0.18);
    wing.rotation.z = side * -0.07;
    shipBody.add(wing);

    // Cyan wing accent stripe
    const wingTrim = new THREE.Mesh(wingTrimGeo, cyanTrimMat);
    wingTrim.position.set(side * 1.65, 0.08, 0.02);
    wingTrim.rotation.y = side * -0.34;
    wingTrim.rotation.z = side * -0.07;
    shipBody.add(wingTrim);

    // Upturned outer wingtip vertical stabilizer
    const winglet = new THREE.Mesh(wingletGeo, whiteHullMat);
    winglet.position.set(side * 3.18, 0.18, 0.85);
    winglet.rotation.z = side * -0.18;
    shipBody.add(winglet);

    // Wingtip cyan tip light
    const tipLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.24, 0.18),
      cyanTrimMat,
    );
    tipLight.position.set(side * 3.24, 0.48, 0.92);
    shipBody.add(tipLight);
    disposables.push(tipLight.geometry);

    // Canted vertical tail stabilizer flanking rear engines
    const tail = new THREE.Mesh(tailFinGeo, whiteHullMat);
    tail.position.set(side * 0.72, 0.26, 0.98);
    tail.rotation.z = side * -0.24;
    shipBody.add(tail);

    // Wing-mounted plasma cannon barrel
    const cannon = new THREE.Mesh(cannonGeo, darkSlateMat);
    cannon.position.set(side * 1.42, -0.08, -0.45);
    shipBody.add(cannon);

    // Muzzle flash sprite
    const muzzle = new THREE.Sprite(muzzleMat);
    muzzle.position.set(side * 1.42, -0.08, -1.16);
    muzzle.scale.set(0.85, 0.85, 1);
    shipBody.add(muzzle);
    muzzleSprites.push(muzzle);
  }

  // --- 3. Twin Rear Circular Plasma Thrusters & Volumetric Exhaust Cones ---
  const nacelleGeo = new THREE.CylinderGeometry(0.36, 0.42, 1.35, 16);
  nacelleGeo.rotateX(Math.PI * 0.5);
  const nozzleRingGeo = new THREE.TorusGeometry(0.34, 0.065, 10, 20);
  const coreDiscGeo = new THREE.CircleGeometry(0.28, 16);
  const coneInnerGeo = new THREE.ConeGeometry(0.26, 2.35, 12, 1, true);
  coneInnerGeo.rotateX(Math.PI * 0.5);
  coneInnerGeo.translate(0, 0, 1.18);
  const coneOuterGeo = new THREE.ConeGeometry(0.42, 3.6, 12, 1, true);
  coneOuterGeo.rotateX(Math.PI * 0.5);
  coneOuterGeo.translate(0, 0, 1.8);

  disposables.push(nacelleGeo, nozzleRingGeo, coreDiscGeo, coneInnerGeo, coneOuterGeo);

  const jetInnerCones: THREE.Mesh[] = [];
  const jetOuterCones: THREE.Mesh[] = [];
  const thrusterOffsets = [new THREE.Vector3(-0.68, 0.04, 1.35), new THREE.Vector3(0.68, 0.04, 1.35)];

  for (const offset of thrusterOffsets) {
    const nacelle = new THREE.Mesh(nacelleGeo, darkSlateMat);
    nacelle.position.set(offset.x, offset.y, offset.z - 0.55);
    shipBody.add(nacelle);

    const nozzleRing = new THREE.Mesh(nozzleRingGeo, cyanTrimMat);
    nozzleRing.position.copy(offset);
    shipBody.add(nozzleRing);

    const coreDisc = new THREE.Mesh(coreDiscGeo, jetCoreMat);
    coreDisc.position.set(offset.x, offset.y, offset.z + 0.02);
    shipBody.add(coreDisc);

    const innerCone = new THREE.Mesh(coneInnerGeo, jetConeInnerMat);
    innerCone.position.copy(offset);
    shipBody.add(innerCone);
    jetInnerCones.push(innerCone);

    const outerCone = new THREE.Mesh(coneOuterGeo, jetConeOuterMat);
    outerCone.position.copy(offset);
    shipBody.add(outerCone);
    jetOuterCones.push(outerCone);
  }

  // --- 4. Shield Bubble & Barrel Roll Energy Deflection Halo ---
  const shieldGeo = new THREE.IcosahedronGeometry(2.35, 2);
  const shieldBubble = new THREE.Mesh(shieldGeo, shieldBubbleMat);
  shieldBubble.scale.set(1.25, 0.68, 1.05);
  shipBody.add(shieldBubble);
  disposables.push(shieldGeo);

  const barrelRingGeo = new THREE.RingGeometry(1.9, 2.38, 28);
  const barrelRing = new THREE.Mesh(barrelRingGeo, barrelRingMat);
  barrelRing.position.z = 0.2;
  shipBody.add(barrelRing);
  disposables.push(barrelRingGeo);

  // --- 5. Pooled Additive Plasma Exhaust Trail Particles (in world space under root.parent or root) ---
  const exhaustGroup = new THREE.Group();
  root.add(exhaustGroup);

  const particles: ExhaustParticle[] = [];
  const particleCount = 34;
  for (let i = 0; i < particleCount; i++) {
    const mat = new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: i % 3 === 0 ? 0xcffafe : 0x38e8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(mat);
    const sprite = new THREE.Sprite(mat);
    exhaustGroup.add(sprite);
    particles.push({
      sprite,
      life: 0,
      maxLife: 0.38,
      velocity: new THREE.Vector3(),
    });
  }

  let particleCursor = 0;
  let spawnAccum = 0;
  let smoothPitch = 0;
  let smoothRoll = 0;

  const muzzleLeftWorld = new THREE.Vector3();
  const muzzleRightWorld = new THREE.Vector3();
  const tempSpawn = new THREE.Vector3();

  return {
    root,
    shipBody,
    muzzleLeftWorld,
    muzzleRightWorld,
    update(dt, elapsed, state) {
      root.position.set(state.x, state.y, SHIP_Z);

      // Dynamic banking & pitch response to climbing/diving watts and lateral weave
      const targetPitch = THREE.MathUtils.clamp(state.vy * 0.055, -0.36, 0.36);
      const targetRoll = THREE.MathUtils.clamp(-state.vx * 0.075, -0.42, 0.42);
      smoothPitch = THREE.MathUtils.lerp(smoothPitch, targetPitch, Math.min(1, dt * 8.5));
      smoothRoll = THREE.MathUtils.lerp(smoothRoll, targetRoll, Math.min(1, dt * 7.5));

      let barrelRollAngle = 0;
      if (state.barrelRollTimer > 0) {
        const progress = 1 - state.barrelRollTimer / BARREL_ROLL_DURATION;
        // Smooth ease-in-out 360° barrel roll
        const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        barrelRollAngle = eased * Math.PI * 2;
        barrelRingMat.opacity = Math.sin(progress * Math.PI) * 0.72;
        barrelRing.rotation.z = elapsed * 10;
        barrelRing.scale.setScalar(0.92 + Math.sin(progress * Math.PI) * 0.35);
      } else {
        barrelRingMat.opacity = 0;
      }

      shipBody.rotation.set(smoothPitch, -state.vx * 0.02, smoothRoll + barrelRollAngle);

      // Pulse twin thruster exhaust cones with wattage & barrel-roll surge
      const thrustScale =
        0.78 +
        THREE.MathUtils.clamp(state.ftpRatio, 0.2, 1.6) * 0.58 +
        (state.barrelRollTimer > 0 ? 0.55 : 0);
      const flicker = 0.92 + Math.sin(elapsed * 42) * 0.08;

      for (let i = 0; i < jetInnerCones.length; i++) {
        jetInnerCones[i].scale.set(1, 1, thrustScale * flicker);
        jetOuterCones[i].scale.set(
          1 + (state.barrelRollTimer > 0 ? 0.25 : 0),
          1 + (state.barrelRollTimer > 0 ? 0.25 : 0),
          thrustScale * (0.95 + Math.cos(elapsed * 35 + i) * 0.08),
        );
      }

      // Shield bubble visual feedback (red on impact, cyan pulse on barrel roll or recharge)
      if (state.hitFlashTimer > 0) {
        shieldBubbleMat.color.setHex(0xff3b30);
        shieldBubbleMat.opacity = Math.min(0.65, state.hitFlashTimer * 1.9);
        shieldBubble.rotation.y += dt * 4.5;
      } else if (state.barrelRollTimer > 0) {
        shieldBubbleMat.color.setHex(0x67e8f9);
        shieldBubbleMat.opacity = 0.42;
        shieldBubble.rotation.y += dt * 7;
      } else if (state.shieldRecharging) {
        shieldBubbleMat.color.setHex(0x22d3ee);
        shieldBubbleMat.opacity = 0.1 + Math.sin(elapsed * 8) * 0.05;
        shieldBubble.rotation.y += dt * 1.6;
      } else {
        shieldBubbleMat.opacity = Math.max(0, shieldBubbleMat.opacity - dt * 2.5);
      }

      // Muzzle flash fade
      muzzleMat.opacity = Math.min(0.95, state.muzzleFlashTimer * 9);
      const mScale = 0.6 + state.muzzleFlashTimer * 5.2;
      for (const ms of muzzleSprites) {
        ms.scale.set(mScale, mScale, 1);
      }

      // Spawn engine exhaust particles behind both thrusters (in local root space, streaming +Z)
      const spawnRate = state.barrelRollTimer > 0 ? 75 : 48;
      spawnAccum += dt * spawnRate;
      while (spawnAccum >= 1) {
        spawnAccum -= 1;
        const p = particles[particleCursor];
        particleCursor = (particleCursor + 1) % particleCount;

        const nozzleIdx = particleCursor % 2;
        tempSpawn.copy(thrusterOffsets[nozzleIdx]);
        tempSpawn.z += 0.35;
        tempSpawn.applyEuler(shipBody.rotation);

        p.sprite.position.copy(tempSpawn);
        p.life = 0.001;
        p.maxLife = 0.24 + (particleCursor % 4) * 0.04;
        p.velocity.set(
          ((particleCursor % 5) - 2) * 0.35,
          ((particleCursor % 3) - 1) * 0.32 - state.vy * 0.18,
          14 + thrustScale * 9,
        );
      }

      for (const p of particles) {
        if (p.life <= 0) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.life = 0;
          p.sprite.material.opacity = 0;
          continue;
        }
        const t = p.life / p.maxLife;
        p.sprite.position.addScaledVector(p.velocity, dt);
        const size = (1 - t * 0.72) * (state.barrelRollTimer > 0 ? 1.35 : 0.92);
        p.sprite.scale.set(size, size, 1);
        p.sprite.material.opacity = (1 - t) * (state.cadenceLocked ? 0.75 : 0.58);
      }

      // Compute world positions of wingtip cannons for laser spawning
      shipBody.updateWorldMatrix(true, false);
      muzzleLeftWorld.copy(muzzleLeftLocal).applyMatrix4(shipBody.matrixWorld);
      muzzleRightWorld.copy(muzzleRightLocal).applyMatrix4(shipBody.matrixWorld);
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
