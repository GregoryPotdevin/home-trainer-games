import * as THREE from 'three';
import {
  HIGHWAY_Z_FAR,
  LANE_WIDTH,
  LANES,
  laneCoordToLocalX,
  sampleHighwayPoint,
  UNITS_PER_BEAT,
  type HighwayCurveState,
  type LaneIndex,
} from './constants';
import type { TrackNote } from './tracks';

export interface ActiveNoteState {
  note: TrackNote;
  status: 'upcoming' | 'holding' | 'hit' | 'missed';
  /** Number of hold ticks awarded so far */
  holdTicksAwarded: number;
  /** Whether currently aligned inside lane while holding */
  currentlyHeld: boolean;
}

export interface HoverChevronRig {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    laneCoord: number,
    lateralVelocity: number,
    activeLane: LaneIndex,
    harmonyActive: boolean
  ) => void;
  dispose: () => void;
}

export interface SparkVfx {
  group: THREE.Group;
  burstHit: (lane: LaneIndex, intensity?: number) => void;
  burstGateShatter: (lane: LaneIndex) => void;
  emitHoldStream: (lane: LaneIndex, dt: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export interface NoteVisualPool {
  group: THREE.Group;
  sync: (
    notes: readonly ActiveNoteState[],
    currentBeat: number,
    elapsed: number,
    curveState: HighwayCurveState
  ) => void;
  dispose: () => void;
}

// ============================================================================
// 1. HOVER-CHEVRON PLAYER CRAFT
// ============================================================================

export function createHoverChevron(): HoverChevronRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Sleek futuristic V-chevron silhouette matching synthpedal.jpg
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.35); // sharp nose pointing -Z after rotation
  shape.lineTo(1.28, -0.78);
  shape.lineTo(0.86, -0.96);
  shape.lineTo(0, 0.14);
  shape.lineTo(-0.86, -0.96);
  shape.lineTo(-1.28, -0.78);
  shape.closePath();

  const bodyGeom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  bodyGeom.rotateX(-Math.PI / 2);
  bodyGeom.translate(0, 0.0, 0.1);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0b1630,
    emissive: 0x165588,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.85,
  });
  const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
  group.add(bodyMesh);
  disposables.push(bodyGeom, bodyMat);

  // Luminous glowing neon outline chevron rim (blooms crisply!)
  const rimShape = new THREE.Shape();
  rimShape.moveTo(0, 1.42);
  rimShape.lineTo(1.36, -0.82);
  rimShape.lineTo(0.84, -1.04);
  rimShape.lineTo(0, 0.04);
  rimShape.lineTo(-0.84, -1.04);
  rimShape.lineTo(-1.36, -0.82);
  rimShape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(0, 1.12);
  hole.lineTo(1.06, -0.68);
  hole.lineTo(0.84, -0.78);
  hole.lineTo(0, 0.34);
  hole.lineTo(-0.84, -0.78);
  hole.lineTo(-1.06, -0.68);
  hole.closePath();
  rimShape.holes.push(hole);

  const rimGeom = new THREE.ShapeGeometry(rimShape);
  rimGeom.rotateX(-Math.PI / 2);
  const rimMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x90f5ff).multiplyScalar(1.35),
    side: THREE.DoubleSide,
  });
  const rimMesh = new THREE.Mesh(rimGeom, rimMat);
  rimMesh.position.y = 0.29;
  group.add(rimMesh);
  disposables.push(rimGeom, rimMat);

  // Luminous cockpit energy spine
  const spineGeom = new THREE.BoxGeometry(0.16, 0.14, 1.05);
  const spineMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xd8fbff).multiplyScalar(1.4),
  });
  const spineMesh = new THREE.Mesh(spineGeom, spineMat);
  spineMesh.position.set(0, 0.26, -0.42);
  group.add(spineMesh);
  disposables.push(spineGeom, spineMat);

  // Thruster contrail plume trailing behind along +Z
  const trailGeom = new THREE.PlaneGeometry(1.15, 3.8);
  trailGeom.rotateX(-Math.PI / 2);
  const trailMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(0x00e8ff) },
      uTime: { value: 0 },
      uHarmony: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uHarmony;

      void main() {
        // vUv.y = 1 near craft, 0 at tail end
        float cx = abs(vUv.x - 0.5) * 2.0;
        float core = exp(-cx * 4.2) * pow(vUv.y, 1.45);
        float shimmer = 0.82 + 0.18 * sin(vUv.y * 20.0 - uTime * 22.0);
        vec3 col = mix(uColor, vec3(1.0, 0.88, 0.45), uHarmony * 0.48);
        col = mix(col, vec3(1.0), core * 0.45);
        float alpha = core * shimmer * (0.72 + uHarmony * 0.25);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 1.15, alpha);
      }
    `,
  });
  const trailMesh = new THREE.Mesh(trailGeom, trailMat);
  trailMesh.position.set(0, 0.16, 2.05);
  group.add(trailMesh);
  disposables.push(trailGeom, trailMat);

  // Cadence Harmony Overdrive Aura (glowing prismatic ring + energy wings when 82–98 RPM!)
  const auraGroup = new THREE.Group();
  const auraRingGeom = new THREE.RingGeometry(1.48, 1.72, 40);
  auraRingGeom.rotateX(-Math.PI / 2);
  const auraRingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uStrength;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float ang = atan(p.y, p.x);
        float sweep = 0.55 + 0.45 * sin(ang * 4.0 - uTime * 7.5);
        vec3 col = mix(vec3(0.15, 0.96, 1.0), vec3(1.0, 0.84, 0.25), 0.5 + 0.5 * sin(ang * 2.0 + uTime * 3.0));
        float alpha = uStrength * sweep * 0.85;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 1.35, alpha);
      }
    `,
  });
  const auraRing = new THREE.Mesh(auraRingGeom, auraRingMat);
  auraRing.position.y = 0.18;
  auraGroup.add(auraRing);
  group.add(auraGroup);
  disposables.push(auraRingGeom, auraRingMat);

  const curColor = new THREE.Color(LANES[0].colorNum);
  const targetColor = new THREE.Color(LANES[0].colorNum);
  const whiteColor = new THREE.Color(0xffffff);
  let harmonySmooth = 0;

  group.position.set(laneCoordToLocalX(0), 0.34, 0.18);

  const update = (
    dt: number,
    elapsed: number,
    laneCoord: number,
    lateralVelocity: number,
    activeLane: LaneIndex,
    harmonyActive: boolean
  ): void => {
    const x = laneCoordToLocalX(laneCoord);
    const hoverY = 0.34 + Math.sin(elapsed * 5.2) * 0.045;
    group.position.set(x, hoverY, 0.18);

    // Sleek dynamic roll when sliding between power zones
    const targetRoll = THREE.MathUtils.clamp(-lateralVelocity * 0.14, -0.34, 0.34);
    group.rotation.z += (targetRoll - group.rotation.z) * (1 - Math.exp(-14 * dt));

    // Smooth color tint toward active lane + harmony overdrive shimmer
    targetColor.setHex(LANES[activeLane].colorNum);
    curColor.lerp(targetColor, 1 - Math.exp(-10 * dt));

    harmonySmooth += ((harmonyActive ? 1 : 0) - harmonySmooth) * (1 - Math.exp(-7 * dt));

    rimMat.color
      .copy(curColor)
      .lerp(whiteColor, 0.42 + harmonySmooth * 0.25)
      .multiplyScalar(1.28 + harmonySmooth * 0.25);

    bodyMat.emissive.copy(curColor);
    bodyMat.emissiveIntensity = 0.45 + harmonySmooth * 0.45;

    trailMat.uniforms.uColor.value.copy(curColor);
    trailMat.uniforms.uTime.value = elapsed;
    trailMat.uniforms.uHarmony.value = harmonySmooth;

    auraRingMat.uniforms.uTime.value = elapsed;
    auraRingMat.uniforms.uStrength.value = harmonySmooth;
    auraGroup.visible = harmonySmooth > 0.02;
    const auraScale = 0.92 + harmonySmooth * 0.16 + Math.sin(elapsed * 8) * 0.03;
    auraRing.scale.set(auraScale, auraScale, 1);
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
  };

  return { group, update, dispose };
}

// ============================================================================
// 2. POOLED 3D NOTES (BEAT PADS, CURVING HOLD RAILS, NEON LIGHT GATES)
// ============================================================================

const BEAT_POOL_SIZE = 38;
const HOLD_POOL_SIZE = 10;
const HOLD_SEGMENTS = 24;
const GATE_POOL_SIZE = 10;

interface BeatVisual {
  group: THREE.Group;
  frameMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
}

interface HoldVisual {
  group: THREE.Group;
  ribbonGeom: THREE.BufferGeometry;
  ribbonMat: THREE.ShaderMaterial;
  startCap: THREE.Mesh;
  startCapMat: THREE.MeshBasicMaterial;
  endCap: THREE.Mesh;
  endCapMat: THREE.MeshBasicMaterial;
}

interface GateVisual {
  group: THREE.Group;
  pillarMat: THREE.MeshBasicMaterial;
  curtainMat: THREE.ShaderMaterial;
}

function createHoldRibbonGeometry(): THREE.BufferGeometry {
  const verts = (HOLD_SEGMENTS + 1) * 2;
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices: number[] = [];

  for (let i = 0; i <= HOLD_SEGMENTS; i++) {
    const t = i / HOLD_SEGMENTS;
    uvs[i * 4 + 0] = 0;
    uvs[i * 4 + 1] = t;
    uvs[i * 4 + 2] = 1;
    uvs[i * 4 + 3] = t;
    if (i < HOLD_SEGMENTS) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

export function createNoteVisualPool(): NoteVisualPool {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared geometries
  const beatFrameGeom = new THREE.BoxGeometry(LANE_WIDTH * 0.78, 0.24, 0.96);
  const beatCoreGeom = new THREE.BoxGeometry(LANE_WIDTH * 0.66, 0.14, 0.52);
  const holdCapGeom = new THREE.BoxGeometry(LANE_WIDTH * 0.64, 0.22, 0.68);
  const gatePillarGeom = new THREE.BoxGeometry(0.28, 3.6, 0.34);
  const gateTopGeom = new THREE.BoxGeometry(LANE_WIDTH * 0.96, 0.22, 0.28);
  const gateCurtainGeom = new THREE.PlaneGeometry(LANE_WIDTH * 0.88, 3.35);

  disposables.push(
    beatFrameGeom,
    beatCoreGeom,
    holdCapGeom,
    gatePillarGeom,
    gateTopGeom,
    gateCurtainGeom
  );

  // Beat Note Pool
  const beatPool: BeatVisual[] = [];
  for (let i = 0; i < BEAT_POOL_SIZE; i++) {
    const g = new THREE.Group();
    const frameMat = new THREE.MeshBasicMaterial({
      color: 0x00e8ff,
      transparent: true,
      opacity: 0.92,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });

    const frame = new THREE.Mesh(beatFrameGeom, frameMat);
    frame.position.y = 0.14;
    const core = new THREE.Mesh(beatCoreGeom, coreMat);
    core.position.y = 0.24;

    g.add(frame, core);
    g.visible = false;
    group.add(g);
    beatPool.push({ group: g, frameMat, coreMat });
    disposables.push(frameMat, coreMat);
  }

  // Hold Rail Pool
  const holdPool: HoldVisual[] = [];
  for (let i = 0; i < HOLD_POOL_SIZE; i++) {
    const g = new THREE.Group();
    const ribbonGeom = createHoldRibbonGeometry();
    const ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0x00ff7a) },
        uTime: { value: 0 },
        uHeld: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform vec3 uColor;
        uniform float uTime;
        uniform float uHeld;

        void main() {
          float cx = abs(vUv.x - 0.5) * 2.0;
          float core = exp(-cx * 3.0);
          float rim = smoothstep(0.72, 0.96, cx) * 0.9;
          float wave = 0.65 + 0.35 * sin(vUv.y * 28.0 - uTime * 14.0);
          float boost = 1.0 + uHeld * 0.65;
          vec3 col = mix(uColor, vec3(1.0), core * (0.42 + uHeld * 0.35) + rim * 0.25);
          float alpha = clamp((core * 0.78 + rim * 0.7) * wave * boost, 0.0, 0.96);
          gl_FragColor = vec4(col * (1.1 + uHeld * 0.45), alpha);
        }
      `,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeom, ribbonMat);
    ribbonMesh.frustumCulled = false;

    const startCapMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const startCap = new THREE.Mesh(holdCapGeom, startCapMat);
    const endCapMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const endCap = new THREE.Mesh(holdCapGeom, endCapMat);

    g.add(ribbonMesh, startCap, endCap);
    g.visible = false;
    group.add(g);
    holdPool.push({ group: g, ribbonGeom, ribbonMat, startCap, startCapMat, endCap, endCapMat });
    disposables.push(ribbonGeom, ribbonMat, startCapMat, endCapMat);
  }

  // Neon Light Gate Pool
  const gatePool: GateVisual[] = [];
  for (let i = 0; i < GATE_POOL_SIZE; i++) {
    const g = new THREE.Group();
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xff24dc,
    });
    const curtainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0xff24dc) },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform vec3 uColor;
        uniform float uTime;

        void main() {
          // Holographic neon energy curtain with scanlines & glowing edges
          float scan = 0.65 + 0.35 * sin(vUv.y * 44.0 - uTime * 9.0);
          float edgeX = exp(-min(vUv.x, 1.0 - vUv.x) * 9.0);
          float edgeY = exp(-min(vUv.y, 1.0 - vUv.y) * 7.0);
          float chevron = exp(-abs(fract(vUv.y * 3.0 - uTime * 1.4 - abs(vUv.x - 0.5) * 1.2) - 0.5) * 12.0) * 0.45;
          float intensity = (0.24 + edgeX * 0.72 + edgeY * 0.55 + chevron) * scan;
          vec3 col = mix(uColor, vec3(1.0), edgeX * 0.45 + chevron * 0.5);
          gl_FragColor = vec4(col * 1.15, clamp(intensity * 0.78, 0.0, 0.9));
        }
      `,
    });

    const halfPillarX = LANE_WIDTH * 0.47;
    const leftPillar = new THREE.Mesh(gatePillarGeom, pillarMat);
    leftPillar.position.set(-halfPillarX, 1.82, 0);
    const rightPillar = new THREE.Mesh(gatePillarGeom, pillarMat);
    rightPillar.position.set(halfPillarX, 1.82, 0);
    const topBar = new THREE.Mesh(gateTopGeom, pillarMat);
    topBar.position.set(0, 3.55, 0);
    const curtain = new THREE.Mesh(gateCurtainGeom, curtainMat);
    curtain.position.set(0, 1.78, 0);

    g.add(leftPillar, rightPillar, topBar, curtain);
    g.visible = false;
    group.add(g);
    gatePool.push({ group: g, pillarMat, curtainMat });
    disposables.push(pillarMat, curtainMat);
  }

  const tmpPos = new THREE.Vector3();
  const tmpPosNext = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const white = new THREE.Color(0xffffff);

  const sync = (
    notes: readonly ActiveNoteState[],
    currentBeat: number,
    elapsed: number,
    curveState: HighwayCurveState
  ): void => {
    let beatIdx = 0;
    let holdIdx = 0;
    let gateIdx = 0;

    for (let i = 0; i < notes.length; i++) {
      const item = notes[i];
      if (item.status === 'hit') continue;

      const { note } = item;
      const startZ = -(note.beat - currentBeat) * UNITS_PER_BEAT;
      const endZ = -(note.beat + note.durationBeats - currentBeat) * UNITS_PER_BEAT;

      // Cull behind camera or far beyond horizon
      if (note.kind === 'hold') {
        if (endZ > 6 || startZ < HIGHWAY_Z_FAR + 4) continue;
      } else {
        if (startZ > 5.5 || startZ < HIGHWAY_Z_FAR + 4) continue;
      }

      const laneSpec = LANES[note.lane];
      const isMissed = item.status === 'missed';

      if (note.kind === 'beat' && beatIdx < BEAT_POOL_SIZE) {
        const vis = beatPool[beatIdx++];
        sampleHighwayPoint(startZ, laneSpec.centerX, 0.05, curveState, tmpPos);
        sampleHighwayPoint(startZ - 2.0, laneSpec.centerX, 0.05, curveState, tmpPosNext);
        const yaw = Math.atan2(tmpPos.x - tmpPosNext.x, tmpPos.z - tmpPosNext.z);

        vis.group.position.copy(tmpPos);
        vis.group.rotation.set(0, yaw, 0);
        const proximity = THREE.MathUtils.clamp(1 - Math.abs(startZ) / 36, 0, 1);
        const s = 1 + proximity * 0.14;
        vis.group.scale.set(s, 1, s);

        tmpColor.setHex(laneSpec.colorNum);
        if (isMissed) {
          vis.frameMat.color.copy(tmpColor).multiplyScalar(0.28);
          vis.coreMat.color.copy(tmpColor).multiplyScalar(0.35);
          vis.frameMat.opacity = 0.45;
        } else {
          vis.frameMat.color.copy(tmpColor).multiplyScalar(1.18 + proximity * 0.22);
          vis.coreMat.color.copy(tmpColor).lerp(white, 0.72).multiplyScalar(1.32);
          vis.frameMat.opacity = 0.94;
        }
        vis.group.visible = true;
      } else if (note.kind === 'hold' && holdIdx < HOLD_POOL_SIZE) {
        const vis = holdPool[holdIdx++];
        // Clamp visible portion of the hold rail between hit-line (when actively holding) and horizon
        const clampedStartZ =
          item.status === 'holding' ? Math.min(0, startZ) : Math.min(4, startZ);
        const clampedEndZ = Math.max(HIGHWAY_Z_FAR + 2, endZ);
        if (clampedEndZ >= clampedStartZ - 0.1) continue;

        const posAttr = vis.ribbonGeom.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const halfRailW = LANE_WIDTH * 0.34;

        for (let s = 0; s <= HOLD_SEGMENTS; s++) {
          const frac = s / HOLD_SEGMENTS;
          const z = THREE.MathUtils.lerp(clampedStartZ, clampedEndZ, frac);
          sampleHighwayPoint(z, laneSpec.centerX, 0.12, curveState, tmpPos);
          const idx = s * 6;
          arr[idx + 0] = tmpPos.x - halfRailW;
          arr[idx + 1] = tmpPos.y;
          arr[idx + 2] = z;
          arr[idx + 3] = tmpPos.x + halfRailW;
          arr[idx + 4] = tmpPos.y;
          arr[idx + 5] = z;
        }
        posAttr.needsUpdate = true;

        tmpColor.setHex(laneSpec.colorNum);
        vis.ribbonMat.uniforms.uColor.value.copy(tmpColor);
        vis.ribbonMat.uniforms.uTime.value = elapsed;
        vis.ribbonMat.uniforms.uHeld.value = item.currentlyHeld ? 1.0 : isMissed ? -0.45 : 0.0;

        // Start & end glowing caps
        sampleHighwayPoint(clampedStartZ, laneSpec.centerX, 0.14, curveState, tmpPos);
        vis.startCap.position.copy(tmpPos);
        vis.startCapMat.color
          .copy(tmpColor)
          .lerp(white, item.currentlyHeld ? 0.85 : 0.55)
          .multiplyScalar(item.currentlyHeld ? 1.45 : 1.15);

        sampleHighwayPoint(clampedEndZ, laneSpec.centerX, 0.14, curveState, tmpPos);
        vis.endCap.position.copy(tmpPos);
        vis.endCapMat.color.copy(tmpColor).lerp(white, 0.45).multiplyScalar(1.1);

        vis.group.visible = true;
      } else if (note.kind === 'gate' && gateIdx < GATE_POOL_SIZE) {
        const vis = gatePool[gateIdx++];
        sampleHighwayPoint(startZ, laneSpec.centerX, 0.04, curveState, tmpPos);
        sampleHighwayPoint(startZ - 2.2, laneSpec.centerX, 0.04, curveState, tmpPosNext);
        const yaw = Math.atan2(tmpPos.x - tmpPosNext.x, tmpPos.z - tmpPosNext.z);

        vis.group.position.copy(tmpPos);
        vis.group.rotation.set(0, yaw, 0);

        tmpColor.setHex(laneSpec.colorNum);
        const dim = isMissed ? 0.25 : 1.28;
        vis.pillarMat.color.copy(tmpColor).lerp(white, isMissed ? 0 : 0.35).multiplyScalar(dim);
        vis.curtainMat.uniforms.uColor.value.copy(tmpColor).multiplyScalar(isMissed ? 0.3 : 1.0);
        vis.curtainMat.uniforms.uTime.value = elapsed;

        vis.group.visible = true;
      }
    }

    // Hide unused pooled visuals
    for (let i = beatIdx; i < BEAT_POOL_SIZE; i++) beatPool[i].group.visible = false;
    for (let i = holdIdx; i < HOLD_POOL_SIZE; i++) holdPool[i].group.visible = false;
    for (let i = gateIdx; i < GATE_POOL_SIZE; i++) gatePool[i].group.visible = false;
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
  };

  return { group, sync, dispose };
}

// ============================================================================
// 3. POOLED SPARK BURSTS & GATE SHATTER SHARDS
// ============================================================================

const SPARK_COUNT = 380;
const SHARD_COUNT = 26;

interface ShardParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export function createSparkVfx(): SparkVfx {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Point-cloud additive spark particles
  const positions = new Float32Array(SPARK_COUNT * 3);
  const colors = new Float32Array(SPARK_COUNT * 3);
  const velX = new Float32Array(SPARK_COUNT);
  const velY = new Float32Array(SPARK_COUNT);
  const velZ = new Float32Array(SPARK_COUNT);
  const life = new Float32Array(SPARK_COUNT);
  const maxLife = new Float32Array(SPARK_COUNT);

  for (let i = 0; i < SPARK_COUNT; i++) {
    positions[i * 3 + 1] = -999;
  }

  const sparkGeom = new THREE.BufferGeometry();
  sparkGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sparkGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const sparkMat = new THREE.PointsMaterial({
    size: 0.42,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const sparkPoints = new THREE.Points(sparkGeom, sparkMat);
  sparkPoints.frustumCulled = false;
  group.add(sparkPoints);
  disposables.push(sparkGeom, sparkMat);

  let sparkCursor = 0;
  const tmpColor = new THREE.Color();
  const white = new THREE.Color(0xffffff);

  const spawnSpark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    duration: number,
    whiteness: number
  ): void => {
    const idx = sparkCursor;
    sparkCursor = (sparkCursor + 1) % SPARK_COUNT;

    positions[idx * 3 + 0] = x;
    positions[idx * 3 + 1] = y;
    positions[idx * 3 + 2] = z;
    velX[idx] = vx;
    velY[idx] = vy;
    velZ[idx] = vz;
    life[idx] = duration;
    maxLife[idx] = duration;

    tmpColor.setHex(colorHex).lerp(white, whiteness).multiplyScalar(1.45);
    colors[idx * 3 + 0] = tmpColor.r;
    colors[idx * 3 + 1] = tmpColor.g;
    colors[idx * 3 + 2] = tmpColor.b;
  };

  // Tumbling crystal shards for Neon Light Gate shatters
  const shardGeom = new THREE.OctahedronGeometry(0.28, 0);
  disposables.push(shardGeom);
  const shards: ShardParticle[] = [];

  for (let i = 0; i < SHARD_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(shardGeom, mat);
    mesh.visible = false;
    group.add(mesh);
    shards.push({
      mesh,
      mat,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
    });
    disposables.push(mat);
  }
  let shardCursor = 0;

  const burstHit = (lane: LaneIndex, intensity = 1.0): void => {
    const spec = LANES[lane];
    const count = Math.round(24 * intensity);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (3.5 + Math.random() * 8.5) * intensity;
      spawnSpark(
        spec.centerX + (Math.random() - 0.5) * 1.4,
        0.25 + Math.random() * 0.25,
        (Math.random() - 0.5) * 0.4,
        Math.cos(ang) * spd,
        2.5 + Math.random() * 7.2 * intensity,
        Math.sin(ang) * spd * 0.65 + 2.0,
        spec.colorNum,
        0.35 + Math.random() * 0.35,
        Math.random() * 0.6
      );
    }
  };

  const burstGateShatter = (lane: LaneIndex): void => {
    const spec = LANES[lane];
    // Big fountain of glowing sparks
    for (let i = 0; i < 62; i++) {
      const side = (Math.random() - 0.5) * LANE_WIDTH * 0.9;
      spawnSpark(
        spec.centerX + side,
        0.3 + Math.random() * 3.1,
        (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 14,
        2.0 + Math.random() * 10.5,
        2.0 + Math.random() * 10,
        spec.colorNum,
        0.5 + Math.random() * 0.48,
        0.25 + Math.random() * 0.65
      );
    }

    // Tumbling neon shards exploding outward
    for (let i = 0; i < 14; i++) {
      const s = shards[shardCursor];
      shardCursor = (shardCursor + 1) % SHARD_COUNT;

      s.mesh.position.set(
        spec.centerX + (Math.random() - 0.5) * LANE_WIDTH * 0.85,
        0.5 + Math.random() * 2.8,
        0
      );
      s.mesh.scale.set(
        0.6 + Math.random() * 1.1,
        0.9 + Math.random() * 1.6,
        0.4 + Math.random() * 0.6
      );
      s.vel.set(
        (Math.random() - 0.5) * 16,
        3.5 + Math.random() * 8.5,
        4.0 + Math.random() * 9.0
      );
      s.rotVel.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12
      );
      s.life = 0.68 + Math.random() * 0.3;
      s.maxLife = s.life;
      s.mat.color.setHex(spec.colorNum).lerp(white, 0.35).multiplyScalar(1.4);
      s.mat.opacity = 0.95;
      s.mesh.visible = true;
    }
  };

  let holdEmitAcc = 0;
  const emitHoldStream = (lane: LaneIndex, dt: number): void => {
    const spec = LANES[lane];
    holdEmitAcc += dt * 46;
    while (holdEmitAcc >= 1) {
      holdEmitAcc -= 1;
      spawnSpark(
        spec.centerX + (Math.random() - 0.5) * 1.0,
        0.24,
        0.1,
        (Math.random() - 0.5) * 5.2,
        2.4 + Math.random() * 4.5,
        4.0 + Math.random() * 5.5,
        spec.colorNum,
        0.28 + Math.random() * 0.24,
        0.45
      );
    }
  };

  const update = (dt: number): void => {
    const posAttr = sparkGeom.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = sparkGeom.getAttribute('color') as THREE.BufferAttribute;
    let dirty = false;

    for (let i = 0; i < SPARK_COUNT; i++) {
      if (life[i] <= 0) continue;
      dirty = true;
      life[i] -= dt;
      if (life[i] <= 0) {
        positions[i * 3 + 1] = -999;
        continue;
      }

      velY[i] -= 14.5 * dt;
      positions[i * 3 + 0] += velX[i] * dt;
      positions[i * 3 + 1] += velY[i] * dt;
      positions[i * 3 + 2] += velZ[i] * dt;

      const fade = Math.max(0, life[i] / maxLife[i]);
      // Gentle decay toward black for additive blending fade-out
      if (fade < 0.45) {
        const mult = 1 - dt * 4.2;
        colors[i * 3 + 0] *= mult;
        colors[i * 3 + 1] *= mult;
        colors[i * 3 + 2] *= mult;
      }
    }

    if (dirty) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    for (let i = 0; i < SHARD_COUNT; i++) {
      const s = shards[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= 16 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      s.mat.opacity = Math.max(0, s.life / s.maxLife);
    }
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
  };

  return { group, burstHit, burstGateShatter, emitHoldStream, update, dispose };
}
