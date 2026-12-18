import * as THREE from 'three';
import { PALETTE } from './constants';
import type { SkyCourierTextures } from './textures';

export interface BicycleUpdateInput {
  position: THREE.Vector3;
  pitch: number;
  bank: number;
  yaw: number;
  ftpRatio: number;
  cadenceRpm: number;
  speed: number;
  boostIntensity: number;
  dt: number;
  elapsed: number;
}

export interface BicycleSystem {
  root: THREE.Group;
  effectsGroup: THREE.Group;
  update: (input: BicycleUpdateInput) => void;
  dropParcel: (fromPos: THREE.Vector3, targetPos: THREE.Vector3) => void;
  reset: () => void;
  dispose: () => void;
}

interface ActiveParachuteParcel {
  group: THREE.Group;
  chute: THREE.Group;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  age: number;
  duration: number;
  swayPhase: number;
  active: boolean;
}

const TRAIL_SEGMENTS = 26;

export function createBicycleSystem(textures: SkyCourierTextures): BicycleSystem {
  const root = new THREE.Group();
  const effectsGroup = new THREE.Group();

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

  // Materials matching skycourier.jpg
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.wood,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  const woodDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.woodDark,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: PALETTE.brass,
      roughness: 0.3,
      metalness: 0.78,
    }),
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b2927,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const spokeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9cbb2,
      roughness: 0.35,
      metalness: 0.65,
    }),
  );
  const canvasWingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.canvasWing,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const wickerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.wicker,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const parcelMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.parcel,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f4324,
      roughness: 0.68,
      metalness: 0.08,
    }),
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf0e4cf,
      roughness: 0.82,
    }),
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f6478,
      roughness: 0.8,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8b992,
      roughness: 0.72,
    }),
  );
  const scarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfaf2df,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
  );
  const goggleLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8be4ff,
      emissive: 0x2a7c9c,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.35,
    }),
  );
  const propBlurMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xead4aa,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  // Inner bike assembly scaled to feel crisp & heroic in 3rd-person view
  const bike = new THREE.Group();
  bike.scale.setScalar(1.38);
  root.add(bike);

  // =========================================================================
  // 1. SPOKED WHEELS (Front at z = -0.92, Rear at z = +0.92)
  // =========================================================================
  const tireGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.055, 10, 24));
  const rimGeo = trackGeo(new THREE.TorusGeometry(0.41, 0.022, 8, 24));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10));
  const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.82, 5));

  function buildWheel(): THREE.Group {
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    wheel.add(tire);

    const rim = new THREE.Mesh(rimGeo, brassMat);
    rim.rotation.y = Math.PI / 2;
    wheel.add(rim);

    const hub = new THREE.Mesh(hubGeo, brassMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);

    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(spokeGeo, spokeMat);
      spoke.rotation.x = (i / 6) * Math.PI;
      wheel.add(spoke);
    }
    return wheel;
  }

  const frontWheel = buildWheel();
  frontWheel.position.set(0, -0.42, -0.92);
  bike.add(frontWheel);

  const rearWheel = buildWheel();
  rearWheel.position.set(0, -0.42, 0.92);
  bike.add(rearWheel);

  // Rear golden fender curving over rear wheel
  const fenderGeo = trackGeo(new THREE.TorusGeometry(0.54, 0.036, 8, 16, Math.PI * 0.72));
  const fender = new THREE.Mesh(fenderGeo, brassMat);
  fender.rotation.y = Math.PI / 2;
  fender.rotation.z = 0.25;
  fender.position.set(0, -0.42, 0.92);
  bike.add(fender);

  // =========================================================================
  // 2. WOODEN BICYCLE FRAME, FORK, HANDLEBARS & SADDLE
  // =========================================================================
  function addTube(
    a: [number, number, number],
    b: [number, number, number],
    radius: number,
    mat: THREE.Material,
  ): void {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dist = va.distanceTo(vb);
    const geo = trackGeo(new THREE.CylinderGeometry(radius, radius, dist, 8));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      vb.clone().sub(va).normalize(),
    );
    mesh.castShadow = true;
    bike.add(mesh);
  }

  // Main wooden diamond frame
  addTube([0, 0.28, -0.62], [0, 0.22, 0.36], 0.042, woodMat); // Top tube
  addTube([0, 0.24, -0.62], [0, -0.34, 0.06], 0.045, woodMat); // Down tube
  addTube([0, 0.34, 0.38], [0, -0.34, 0.06], 0.042, woodMat); // Seat tube
  addTube([0, 0.22, 0.36], [0.06, -0.42, 0.92], 0.028, woodMat); // Seat stay R
  addTube([0, 0.22, 0.36], [-0.06, -0.42, 0.92], 0.028, woodMat); // Seat stay L
  addTube([0, -0.34, 0.06], [0.06, -0.42, 0.92], 0.028, woodMat); // Chain stay R
  addTube([0, -0.34, 0.06], [-0.06, -0.42, 0.92], 0.028, woodMat); // Chain stay L
  // Front fork & head tube
  addTube([0, 0.42, -0.58], [0, 0.14, -0.68], 0.052, brassMat); // Head tube
  addTube([0, 0.18, -0.66], [0.07, -0.42, -0.92], 0.032, woodMat); // Fork R
  addTube([0, 0.18, -0.66], [-0.07, -0.42, -0.92], 0.032, woodMat); // Fork L

  // Handlebars
  addTube([-0.42, 0.48, -0.5], [0.42, 0.48, -0.5], 0.026, brassMat);
  addTube([0, 0.42, -0.58], [0, 0.48, -0.54], 0.03, brassMat);
  const gripGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.16, 8));
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(gripGeo, leatherMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.4, 0.48, -0.5);
    bike.add(grip);
  }

  // Leather saddle
  const saddleGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.08, 0.36));
  const saddle = new THREE.Mesh(saddleGeo, leatherMat);
  saddle.position.set(0, 0.38, 0.4);
  bike.add(saddle);

  // =========================================================================
  // 3. SPINNING WOODEN NOSE PROPELLER & BRASS COWLING
  // =========================================================================
  const noseMountGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 0.24, 10));
  const noseMount = new THREE.Mesh(noseMountGeo, brassMat);
  noseMount.rotation.x = Math.PI / 2;
  noseMount.position.set(0, 0.34, -0.82);
  bike.add(noseMount);

  const propHub = new THREE.Group();
  propHub.position.set(0, 0.34, -0.98);
  bike.add(propHub);

  const spinnerGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.18, 10));
  const spinner = new THREE.Mesh(spinnerGeo, brassMat);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.07;
  propHub.add(spinner);

  const bladeGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.72, 0.024));
  const blade1 = new THREE.Mesh(bladeGeo, woodMat);
  blade1.position.y = 0.36;
  blade1.rotation.y = 0.24;
  propHub.add(blade1);

  const blade2 = new THREE.Mesh(bladeGeo, woodMat);
  blade2.position.y = -0.36;
  blade2.rotation.y = -0.24;
  propHub.add(blade2);

  const propBlurGeo = trackGeo(new THREE.CircleGeometry(0.72, 24));
  const propBlurDisc = new THREE.Mesh(propBlurGeo, propBlurMat);
  propBlurDisc.position.z = -0.01;
  propHub.add(propBlurDisc);

  // =========================================================================
  // 4. ARTICULATED CREAM CANVAS BIRD-LIKE WINGS (Left & Right)
  // =========================================================================
  function buildWing(side: -1 | 1): THREE.Group {
    const wing = new THREE.Group();
    wing.position.set(side * 0.2, 0.4, -0.42);

    // Scalloped cream canvas sail shape (matches the warm ribbed wings in skycourier.jpg)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.18);
    shape.quadraticCurveTo(side * 1.15, 0.32, side * 2.48, 0.12);
    shape.quadraticCurveTo(side * 2.05, -0.22, side * 1.85, -0.45);
    shape.quadraticCurveTo(side * 1.5, -0.32, side * 1.25, -0.58);
    shape.quadraticCurveTo(side * 0.9, -0.42, side * 0.65, -0.68);
    shape.quadraticCurveTo(side * 0.32, -0.52, 0, -0.56);
    shape.closePath();

    const wingGeo = trackGeo(new THREE.ShapeGeometry(shape, 10));
    wingGeo.rotateX(-Math.PI / 2);
    const wingMesh = new THREE.Mesh(wingGeo, canvasWingMat);
    wingMesh.castShadow = true;
    wing.add(wingMesh);

    // Leading wooden spar
    const sparGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.018, 2.52, 8));
    const spar = new THREE.Mesh(sparGeo, woodMat);
    spar.rotation.z = -side * Math.PI * 0.5;
    spar.rotation.y = side * 0.05;
    spar.position.set(side * 1.24, 0.02, -0.15);
    wing.add(spar);

    // Radial wooden wing ribs
    const ribSpecs: Array<[number, number, number]> = [
      [0.64, 0.72, 0.14],
      [1.26, 0.74, 0.05],
      [1.86, 0.58, -0.04],
    ];
    for (const [rx, len, zOff] of ribSpecs) {
      const ribGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.012, len, 6));
      const rib = new THREE.Mesh(ribGeo, woodDarkMat);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -side * 0.12;
      rib.position.set(side * rx, 0.015, zOff + 0.16);
      wing.add(rib);
    }

    // Brass hinge bracket near root
    const hingeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.08, 0.16));
    const hinge = new THREE.Mesh(hingeGeo, brassMat);
    hinge.position.set(side * 0.06, 0.02, -0.1);
    wing.add(hinge);

    return wing;
  }

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  bike.add(leftWing);
  bike.add(rightWing);

  // =========================================================================
  // 5. REAR WICKER PARCEL BASKET STACKED WITH TIED PARCELS
  // =========================================================================
  const rackGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.04, 0.54));
  const rack = new THREE.Mesh(rackGeo, woodDarkMat);
  rack.position.set(0, 0.16, 0.96);
  bike.add(rack);

  const basketGroup = new THREE.Group();
  basketGroup.position.set(0, 0.36, 1.0);
  bike.add(basketGroup);

  const basketBodyGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.36, 0.54));
  const basketBody = new THREE.Mesh(basketBodyGeo, wickerMat);
  basketBody.castShadow = true;
  basketGroup.add(basketBody);

  const basketRimGeo = trackGeo(new THREE.BoxGeometry(0.5, 0.06, 0.58));
  const basketRim = new THREE.Mesh(basketRimGeo, woodMat);
  basketRim.position.y = 0.17;
  basketGroup.add(basketRim);

  // Stacked tied parcels inside the wicker basket
  const parcelLargeGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.22, 0.36));
  const parcelLarge = new THREE.Mesh(parcelLargeGeo, parcelMat);
  parcelLarge.position.set(-0.02, 0.22, -0.02);
  parcelLarge.rotation.y = 0.12;
  parcelLarge.castShadow = true;
  basketGroup.add(parcelLarge);

  const parcelSmallGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.16, 0.24));
  const parcelSmall = new THREE.Mesh(parcelSmallGeo, parcelMat);
  parcelSmall.position.set(0.06, 0.36, 0.04);
  parcelSmall.rotation.y = -0.22;
  parcelSmall.castShadow = true;
  basketGroup.add(parcelSmall);

  // =========================================================================
  // 6. AVIATOR RIDER WITH GOGGLES, ANIMATED LEGS & FLUTTERING SCARF
  // =========================================================================
  const rider = new THREE.Group();
  rider.position.set(0, 0.42, 0.26);
  bike.add(rider);

  // Torso (leaning forward dynamically into the wind)
  const torso = new THREE.Group();
  torso.rotation.x = -0.44;
  rider.add(torso);

  const vestGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.52, 0.24));
  const vest = new THREE.Mesh(vestGeo, leatherMat);
  vest.position.set(0, 0.3, 0);
  vest.castShadow = true;
  torso.add(vest);

  // Leather courier satchel strap on hip
  const satchelGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.22, 0.24));
  const satchel = new THREE.Mesh(satchelGeo, woodDarkMat);
  satchel.position.set(-0.22, 0.12, 0.04);
  torso.add(satchel);

  // Sleeves / arms reaching forward to handlebars
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8));
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, shirtMat);
    arm.position.set(sx * 0.27, 0.32, -0.22);
    arm.rotation.x = 1.2;
    arm.rotation.z = -sx * 0.24;
    torso.add(arm);
  }

  // Head + Aviator Leather Cap + Brass Goggles
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, -0.02);
  headGroup.rotation.x = 0.35; // Keep head looking forward toward the horizon
  torso.add(headGroup);

  const headGeo = trackGeo(new THREE.SphereGeometry(0.18, 12, 10));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const capGeo = trackGeo(
    new THREE.SphereGeometry(0.195, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
  );
  const cap = new THREE.Mesh(capGeo, leatherMat);
  cap.position.y = 0.02;
  headGroup.add(cap);

  // Aviator goggles on forehead/eyes
  const goggleBandGeo = trackGeo(new THREE.TorusGeometry(0.19, 0.022, 6, 16));
  const goggleBand = new THREE.Mesh(goggleBandGeo, woodDarkMat);
  goggleBand.rotation.x = Math.PI / 2;
  goggleBand.position.y = 0.04;
  headGroup.add(goggleBand);

  const lensGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 10));
  for (const sx of [-1, 1]) {
    const lens = new THREE.Mesh(lensGeo, goggleLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx * 0.075, 0.04, -0.175);
    headGroup.add(lens);
  }

  // Multi-segment fluttering cream scarf streaming behind the neck!
  const scarfSegments: THREE.Mesh[] = [];
  const scarfSegGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.032, 0.24));
  let scarfParent: THREE.Object3D = headGroup;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(scarfSegGeo, scarfMat);
    if (i === 0) {
      seg.position.set(-0.08, -0.14, 0.18);
    } else {
      seg.position.set(0, 0, 0.21);
    }
    scarfParent.add(seg);
    scarfSegments.push(seg);
    scarfParent = seg;
  }

  // Pedaling legs synced with crankset
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.058, 0.42, 8));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.1, 0.2));

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.02, 0.02);
  const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
  leftLegMesh.position.y = -0.2;
  const leftBoot = new THREE.Mesh(bootGeo, woodDarkMat);
  leftBoot.position.set(0, -0.42, -0.04);
  leftLeg.add(leftLegMesh, leftBoot);
  rider.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.02, 0.02);
  const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rightLegMesh.position.y = -0.2;
  const rightBoot = new THREE.Mesh(bootGeo, woodDarkMat);
  rightBoot.position.set(0, -0.42, -0.04);
  rightLeg.add(rightLegMesh, rightBoot);
  rider.add(rightLeg);

  // =========================================================================
  // 7. WINGTIP WIND-STREAM CONTRAILS (Ribbon meshes)
  // =========================================================================
  function createRibbonTrail(): {
    mesh: THREE.Mesh;
    points: THREE.Vector3[];
    update: (tipWorldPos: THREE.Vector3, width: number, opacity: number) => void;
    reset: (pos: THREE.Vector3) => void;
  } {
    const positions = new Float32Array(TRAIL_SEGMENTS * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_SEGMENTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);

    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    effectsGroup.add(mesh);

    const points: THREE.Vector3[] = [];
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      points.push(new THREE.Vector3());
    }

    const reset = (pos: THREE.Vector3) => {
      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        points[i].copy(pos);
      }
    };

    const update = (tipWorldPos: THREE.Vector3, width: number, opacity: number) => {
      mat.opacity = opacity;
      // Shift trail points backward
      for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
        points[i].copy(points[i - 1]);
      }
      points[0].copy(tipWorldPos);

      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        const taper = 1 - i / (TRAIL_SEGMENTS - 1);
        const halfW = width * taper * 0.5;
        const p = points[i];
        attr.setXYZ(i * 2, p.x - halfW, p.y, p.z);
        attr.setXYZ(i * 2 + 1, p.x + halfW, p.y, p.z);
      }
      attr.needsUpdate = true;
    };

    return { mesh, points, update, reset };
  }

  const leftTrail = createRibbonTrail();
  const rightTrail = createRibbonTrail();
  const leftTipLocal = new THREE.Vector3(-2.48, 0.42, -0.35);
  const rightTipLocal = new THREE.Vector3(2.48, 0.42, -0.35);
  const tipWorldTemp = new THREE.Vector3();

  // =========================================================================
  // 8. PARACHUTE PARCEL DROP POOL
  // =========================================================================
  const chuteCanopyGeo = trackGeo(
    new THREE.SphereGeometry(1.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
  );
  const chuteCanopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d8,
      emissive: 0xffd27a,
      emissiveIntensity: 0.18,
      roughness: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  const chuteStripeGeo = trackGeo(new THREE.TorusGeometry(1.12, 0.07, 6, 16));
  const chuteStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0523c,
      roughness: 0.65,
    }),
  );
  const dropBoxGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.72, 0.86));
  const ropeGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 4));
  const ropeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf0e4c8 }));

  const parachutePool: ActiveParachuteParcel[] = [];
  for (let i = 0; i < 6; i++) {
    const group = new THREE.Group();
    group.visible = false;

    const box = new THREE.Mesh(dropBoxGeo, parcelMat);
    box.castShadow = true;
    group.add(box);

    const chute = new THREE.Group();
    chute.position.y = 0.65;
    const canopy = new THREE.Mesh(chuteCanopyGeo, chuteCanopyMat);
    canopy.position.y = 1.05;
    chute.add(canopy);

    const stripe = new THREE.Mesh(chuteStripeGeo, chuteStripeMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.y = 1.1;
    chute.add(stripe);

    const ropeOffsets: Array<[number, number]> = [
      [-0.55, -0.55],
      [0.55, -0.55],
      [-0.55, 0.55],
      [0.55, 0.55],
    ];
    for (const [rx, rz] of ropeOffsets) {
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      rope.position.set(rx * 0.5, 0.52, rz * 0.5);
      rope.rotation.z = -rx * 0.42;
      rope.rotation.x = rz * 0.42;
      chute.add(rope);
    }

    group.add(chute);
    effectsGroup.add(group);

    parachutePool.push({
      group,
      chute,
      startPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      age: 0,
      duration: 2.6,
      swayPhase: i * 1.4,
      active: false,
    });
  }

  let pedalPhase = 0;
  let propAngle = 0;
  let basketPopPulse = 0;
  let trailsInitialized = false;

  function dropParcel(fromPos: THREE.Vector3, targetPos: THREE.Vector3): void {
    const slot = parachutePool.find((p) => !p.active) ?? parachutePool[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = 2.4;
    slot.startPos.copy(fromPos);
    slot.targetPos.copy(targetPos);
    slot.group.position.copy(fromPos);
    slot.group.visible = true;
    slot.chute.scale.setScalar(0.1);
    basketPopPulse = 1.0;
  }

  function reset(): void {
    trailsInitialized = false;
    basketPopPulse = 0;
    for (const p of parachutePool) {
      p.active = false;
      p.group.visible = false;
    }
  }

  return {
    root,
    effectsGroup,
    dropParcel,
    reset,
    update: ({ position, pitch, bank, yaw, ftpRatio, cadenceRpm, speed, boostIntensity, dt, elapsed }) => {
      root.position.copy(position);
      root.rotation.order = 'YXZ';
      root.rotation.y = yaw;
      root.rotation.x = pitch;
      root.rotation.z = bank;

      // Propeller speed driven directly by watts (ftpRatio)
      const propSpeed = 14 + Math.max(0.2, ftpRatio) * 32 + boostIntensity * 14;
      propAngle += propSpeed * dt;
      propHub.rotation.z = propAngle;
      propBlurMat.opacity = Math.min(0.46, 0.14 + ftpRatio * 0.24 + boostIntensity * 0.1);

      // Spoked wheels & rider pedaling synced to cadence RPM
      const crankRadPerSec = Math.max(1.2, (cadenceRpm / 60) * Math.PI * 2);
      pedalPhase += crankRadPerSec * dt;
      frontWheel.rotation.x -= (speed * 0.18 + crankRadPerSec * 0.35) * dt;
      rearWheel.rotation.x -= (speed * 0.18 + crankRadPerSec * 0.35) * dt;

      leftLeg.rotation.x = Math.sin(pedalPhase) * 0.48 - 0.15;
      rightLeg.rotation.x = Math.sin(pedalPhase + Math.PI) * 0.48 - 0.15;

      // Articulated canvas wings flex gently with watts & airflow
      const wingBreath =
        Math.sin(elapsed * 3.8) * (0.045 + Math.max(0, ftpRatio - 0.5) * 0.04) +
        pitch * 0.25;
      leftWing.rotation.z = 0.07 + wingBreath;
      rightWing.rotation.z = -0.07 - wingBreath;

      // Fluttering cream scarf in the wind
      const windFlutterFreq = 9 + speed * 0.18;
      for (let i = 0; i < scarfSegments.length; i++) {
        const seg = scarfSegments[i];
        seg.rotation.y = Math.sin(elapsed * windFlutterFreq - i * 1.1) * (0.18 + i * 0.07);
        seg.rotation.x = Math.cos(elapsed * (windFlutterFreq * 0.72) - i * 0.8) * 0.12;
      }

      // Subtle parcel basket bounce after dropping a parcel
      if (basketPopPulse > 0) {
        basketPopPulse = Math.max(0, basketPopPulse - dt * 2.8);
      }
      const bounce = Math.sin(basketPopPulse * Math.PI) * 0.14;
      parcelSmall.position.y = 0.36 + bounce;
      parcelLarge.position.y = 0.22 + bounce * 0.5;

      // Wingtip aerodynamic contrails
      bike.updateMatrixWorld(true);
      const trailOpacity = 0.24 + boostIntensity * 0.32 + Math.max(0, (speed - 36) / 28) * 0.2;
      const trailWidth = 0.38 + boostIntensity * 0.26;

      tipWorldTemp.copy(leftTipLocal);
      bike.localToWorld(tipWorldTemp);
      if (!trailsInitialized) leftTrail.reset(tipWorldTemp);
      leftTrail.update(tipWorldTemp, trailWidth, trailOpacity);

      tipWorldTemp.copy(rightTipLocal);
      bike.localToWorld(tipWorldTemp);
      if (!trailsInitialized) {
        rightTrail.reset(tipWorldTemp);
        trailsInitialized = true;
      }
      rightTrail.update(tipWorldTemp, trailWidth, trailOpacity);

      // Update active parachuted parcels gliding down to delivery cottages
      for (const p of parachutePool) {
        if (!p.active) continue;
        p.age += dt;
        const t = Math.min(1, p.age / p.duration);
        const ease = 1 - Math.pow(1 - t, 2.2);

        // Smooth arc from bicycle down toward cottage roof
        p.group.position.lerpVectors(p.startPos, p.targetPos, ease);
        p.group.position.y += Math.sin(t * Math.PI) * 4.5;

        // Open parachute crisply in first 0.25s
        const openScale = Math.min(1, p.age / 0.28);
        p.chute.scale.setScalar(0.15 + openScale * 0.85);

        // Gentle pendulum sway as parcel descends
        const sway = Math.sin(elapsed * 5.2 + p.swayPhase) * 0.22 * (1 - t * 0.4);
        p.group.rotation.z = sway;
        p.group.rotation.y += dt * 0.8;

        if (t >= 1) {
          p.active = false;
          p.group.visible = false;
        }
      }
    },
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
