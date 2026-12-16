import * as THREE from 'three';
import {
  CHUNK_LENGTH,
  CHUNKS_AHEAD,
  CHUNKS_BEHIND,
  SANDSTONE_COLORS,
  TOTAL_CHUNKS,
  canyonCenterX,
  seededRandom,
} from './constants';

export interface RockObstacle {
  /** World X center */
  x: number;
  /** World Y center */
  y: number;
  /** World Z center */
  z: number;
  /** Half-extents for forgiving box/ellipsoid graze check */
  hx: number;
  hy: number;
  hz: number;
  /** Prevent multi-triggering on same obstacle */
  hit: boolean;
}

export interface WindZone {
  zStart: number; // closer to 0 (larger Z)
  zEnd: number; // further ahead (smaller Z)
  centerX: number;
  centerY: number;
  radiusY: number;
}

interface FloatingIsland {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  amp: number;
}

interface DriftCloud {
  group: THREE.Group;
  baseX: number;
  speed: number;
  phase: number;
}

interface CanyonChunk {
  index: number;
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  terrainGeo: THREE.BufferGeometry;
  propsGroup: THREE.Group;
  chunkGeos: THREE.BufferGeometry[];
  islands: FloatingIsland[];
  clouds: DriftCloud[];
  obstacles: RockObstacle[];
  windZones: WindZone[];
  stormGroup: THREE.Group | null;
}

export interface CanyonSystem {
  root: THREE.Group;
  update: (playerZ: number, dt: number, elapsed: number) => void;
  checkGraze: (pos: THREE.Vector3) => boolean;
  isInHeadwind: (pos: THREE.Vector3) => boolean;
  getArchCrownNearZ: (z: number) => number | null;
  reset: () => void;
  dispose: () => void;
}

const Z_SEGS = 12;
const X_SEGS = 28;
const TERRAIN_HALF_WIDTH = 125;

// Precomputed normalized cross-section X offsets (denser near canyon walls & valley floor)
const X_SAMPLES: number[] = (() => {
  const arr: number[] = [];
  for (let i = 0; i <= X_SEGS; i++) {
    const u = (i / X_SEGS) * 2 - 1; // -1..1
    // Non-linear distribution gives higher mesh resolution in the canyon floor & steep cliff faces
    const sign = Math.sign(u);
    const mag = Math.abs(u);
    const shaped = sign * (mag * 0.45 + Math.pow(mag, 1.85) * 0.55);
    arr.push(shaped * TERRAIN_HALF_WIDTH);
  }
  return arr;
})();

export function createCanyonSystem(): CanyonSystem {
  const root = new THREE.Group();

  // Shared materials for optimal draw-call batching & consistent art direction
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true,
  });

  const cactusMat = new THREE.MeshStandardMaterial({
    color: SANDSTONE_COLORS.cactus,
    roughness: 0.84,
    metalness: 0.02,
    flatShading: true,
  });

  const cloudMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });

  const stormCloudMat = new THREE.MeshStandardMaterial({
    color: 0x765652,
    emissive: 0x3b2420,
    emissiveIntensity: 0.22,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.84,
  });

  const windStreakMat = new THREE.MeshBasicMaterial({
    color: 0xffd7a4,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Shared reusable geometries for small desert props (cacti, cloud puffs, spires, boulders)
  const sharedGeos: THREE.BufferGeometry[] = [];
  const cactusTrunkGeo = new THREE.CylinderGeometry(0.28, 0.34, 2.5, 6);
  const cactusArmGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.15, 5);
  const boulderGeo = createStratifiedRockGeo(new THREE.DodecahedronGeometry(1.0, 0), 0.18, 1);
  const spireGeo = createStratifiedSpireGeo();
  const cloudPuffGeo = createCloudPuffGeo();
  const windStreakGeo = new THREE.PlaneGeometry(0.18, 9.5);
  windStreakGeo.rotateX(Math.PI / 2);
  sharedGeos.push(
    cactusTrunkGeo,
    cactusArmGeo,
    boulderGeo,
    spireGeo,
    cloudPuffGeo,
    windStreakGeo,
  );

  // Track arch crowns by Z so ring spawner can frame rings right through or above arches!
  const archInfoByChunk = new Map<number, { z: number; crownY: number }>();

  const chunks: CanyonChunk[] = [];
  for (let i = 0; i < TOTAL_CHUNKS; i++) {
    const chunkIndex = i - CHUNKS_BEHIND;
    const chunk = createChunkSlot();
    populateChunk(chunk, chunkIndex);
    chunks.push(chunk);
    root.add(chunk.group);
  }

  function createChunkSlot(): CanyonChunk {
    const group = new THREE.Group();
    const terrainGeo = createEmptyTerrainGeo();
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = false;
    group.add(terrainMesh);

    const propsGroup = new THREE.Group();
    group.add(propsGroup);

    return {
      index: 0,
      group,
      terrainMesh,
      terrainGeo,
      propsGroup,
      chunkGeos: [],
      islands: [],
      clouds: [],
      obstacles: [],
      windZones: [],
      stormGroup: null,
    };
  }

  function clearChunkProps(chunk: CanyonChunk): void {
    while (chunk.propsGroup.children.length > 0) {
      chunk.propsGroup.remove(chunk.propsGroup.children[0]);
    }
    for (const geo of chunk.chunkGeos) {
      geo.dispose();
    }
    chunk.chunkGeos.length = 0;
    chunk.islands.length = 0;
    chunk.clouds.length = 0;
    chunk.obstacles.length = 0;
    chunk.windZones.length = 0;
    chunk.stormGroup = null;
  }

  function populateChunk(chunk: CanyonChunk, chunkIndex: number): void {
    clearChunkProps(chunk);
    chunk.index = chunkIndex;

    // Chunk spans world Z from zNear = -chunkIndex * CHUNK_LENGTH to zFar = -(chunkIndex + 1) * CHUNK_LENGTH
    const zNear = -chunkIndex * CHUNK_LENGTH;
    const zMid = zNear - CHUNK_LENGTH * 0.5;
    const centerXMid = canyonCenterX(zMid);
    const rng = seededRandom(chunkIndex * 73856093 + 19349663);

    // 1. Update seamless canyon floor & mesa wall vertices
    updateTerrainGeometry(chunk.terrainGeo, zNear);

    // 2. Massive Natural Sandstone Rock Arch (placed on alternating scenic chunks starting at index 1!)
    // Index 1 puts a glorious hero arch right in front of the player at game start like aeroglide.jpg!
    const hasArch = chunkIndex >= 1 && (chunkIndex === 1 || chunkIndex % 2 === 1);
    if (hasArch) {
      const archZ = zNear - CHUNK_LENGTH * (0.45 + (rng() - 0.5) * 0.14);
      const archCenterX = canyonCenterX(archZ);
      const archSpanHalf = 27 + rng() * 5;
      const archCrownY = 33 + rng() * 7; // 33..40 -> plenty of room to fly THROUGH or OVER!
      const archThickness = 4.6 + rng() * 1.4;

      const archGeo = buildSandstoneArchGeo(
        archSpanHalf,
        archCrownY,
        archThickness,
        chunkIndex * 31 + 7,
      );
      chunk.chunkGeos.push(archGeo);
      const archMesh = new THREE.Mesh(archGeo, rockMat);
      archMesh.position.set(archCenterX, 0, archZ);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      chunk.propsGroup.add(archMesh);

      archInfoByChunk.set(chunkIndex, { z: archZ, crownY: archCrownY });

      // Forgiving rock graze bounds for the arch lintel (top bridge) and left/right pillars
      chunk.obstacles.push({
        x: archCenterX,
        y: archCrownY + 0.5,
        z: archZ,
        hx: archSpanHalf * 0.78,
        hy: archThickness * 0.48,
        hz: 3.4,
        hit: false,
      });
    } else {
      archInfoByChunk.delete(chunkIndex);
    }

    // 3. Floating Inverted Sandstone Monolith Islands (iconic Alto's Odyssey / aeroglide.jpg touch!)
    const islandCount = chunkIndex >= 0 ? 1 + Math.floor(rng() * 2) : 1;
    for (let i = 0; i < islandCount; i++) {
      const side = (chunkIndex + i) % 2 === 0 ? -1 : 1;
      const iz = zNear - CHUNK_LENGTH * (0.18 + rng() * 0.68);
      const ix = canyonCenterX(iz) + side * (16 + rng() * 26);
      const iy = 50 + rng() * 24;
      const radius = 4.2 + rng() * 5.2;
      const height = 7.5 + rng() * 8.5;

      const islandGeo = buildFloatingMonolithGeo(radius, height, chunkIndex * 97 + i * 13);
      chunk.chunkGeos.push(islandGeo);
      const islandMesh = new THREE.Mesh(islandGeo, rockMat);
      islandMesh.position.set(ix, iy, iz);
      islandMesh.rotation.y = rng() * Math.PI * 2;
      islandMesh.castShadow = true;
      islandMesh.receiveShadow = true;
      chunk.propsGroup.add(islandMesh);

      chunk.islands.push({
        mesh: islandMesh,
        baseY: iy,
        phase: rng() * Math.PI * 2,
        amp: 0.7 + rng() * 0.85,
      });
    }

    // 4. Valley Floor Hoodoo Spires, Boulders & Tiny Cacti
    const spireCount = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < spireCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const sz = zNear - rng() * CHUNK_LENGTH;
      const localX = side * (13.5 + rng() * 14);
      const sx = canyonCenterX(sz) + localX;
      const groundY = sampleTerrainHeight(localX, sz);

      const spire = new THREE.Mesh(spireGeo, rockMat);
      const scaleH = 0.7 + rng() * 1.45;
      const scaleW = 0.65 + rng() * 0.9;
      spire.scale.set(scaleW, scaleH, scaleW);
      spire.position.set(sx, groundY - 0.8, sz);
      spire.rotation.y = rng() * Math.PI * 2;
      spire.castShadow = true;
      spire.receiveShadow = true;
      chunk.propsGroup.add(spire);
    }

    // Occasional dramatic central-edge rock pillar obstacle on non-arch chunks (adds exciting dodging / height play)
    if (!hasArch && chunkIndex >= 2 && chunkIndex % 2 === 0) {
      const pz = zNear - CHUNK_LENGTH * 0.52;
      const side = chunkIndex % 4 === 0 ? -1 : 1;
      const px = canyonCenterX(pz) + side * (7.5 + rng() * 4.5);
      const pillarH = 16 + rng() * 10;

      const pillar = new THREE.Mesh(spireGeo, rockMat);
      pillar.scale.set(1.5, pillarH / 9.5, 1.5);
      pillar.position.set(px, 0.2, pz);
      pillar.rotation.y = rng() * Math.PI;
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      chunk.propsGroup.add(pillar);

      chunk.obstacles.push({
        x: px,
        y: pillarH * 0.45,
        z: pz,
        hx: 2.8,
        hy: pillarH * 0.48,
        hz: 2.8,
        hit: false,
      });
    }

    // Boulders & miniature stylized cacti perched on canyon floor edges & terraces
    const propCount = 5 + Math.floor(rng() * 4);
    for (let i = 0; i < propCount; i++) {
      const side = rng() < 0.5 ? -1 : 1;
      const pz = zNear - rng() * CHUNK_LENGTH;
      const localX = side * (11 + rng() * 24);
      const px = canyonCenterX(pz) + localX;
      const py = sampleTerrainHeight(localX, pz);

      if (rng() < 0.55) {
        const b = new THREE.Mesh(boulderGeo, rockMat);
        const s = 0.9 + rng() * 2.4;
        b.scale.set(s * 1.2, s * 0.72, s);
        b.position.set(px, py + s * 0.15, pz);
        b.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
        b.castShadow = true;
        b.receiveShadow = true;
        chunk.propsGroup.add(b);
      } else {
        const cactus = buildCactus(cactusTrunkGeo, cactusArmGeo, cactusMat, rng);
        const cs = 0.7 + rng() * 0.65;
        cactus.scale.setScalar(cs);
        cactus.position.set(px, py + 0.75 * cs, pz);
        cactus.rotation.y = rng() * Math.PI * 2;
        chunk.propsGroup.add(cactus);
      }
    }

    // 5. Soft Clustered Faceted Warm Clouds drifting in the valley
    const cloudCount = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < cloudCount; i++) {
      const cz = zNear - CHUNK_LENGTH * (0.15 + rng() * 0.7);
      const side = i % 2 === 0 ? 1 : -1;
      const cx = canyonCenterX(cz) + side * (14 + rng() * 28);
      const cy = 22 + rng() * 34;

      const cloudGroup = buildFacetedCloud(cloudPuffGeo, cloudMat, rng, 1.0 + rng() * 0.85);
      cloudGroup.position.set(cx, cy, cz);
      chunk.propsGroup.add(cloudGroup);

      chunk.clouds.push({
        group: cloudGroup,
        baseX: cx,
        speed: 0.2 + rng() * 0.25,
        phase: rng() * Math.PI * 2,
      });
    }

    // 6. Occasional Wind / Storm Cloud Zone (triggers FTMS headwind resistance!)
    if (chunkIndex >= 3 && chunkIndex % 4 === 3) {
      const wzCenter = zMid;
      const wy = 24 + (rng() - 0.5) * 10;
      const stormGroup = new THREE.Group();
      stormGroup.position.set(centerXMid, wy, wzCenter);

      // Flanking amber-slate wind cloud banks
      for (const side of [-1, 1]) {
        const bank = buildFacetedCloud(cloudPuffGeo, stormCloudMat, rng, 1.35);
        bank.position.set(side * 15, (rng() - 0.5) * 4, (rng() - 0.5) * 14);
        stormGroup.add(bank);
      }

      // Animated wind-gust ribbons blowing toward the player (+Z)
      for (let s = 0; s < 14; s++) {
        const streak = new THREE.Mesh(windStreakGeo, windStreakMat);
        streak.position.set(
          (rng() - 0.5) * 28,
          (rng() - 0.5) * 16,
          (rng() - 0.5) * 44,
        );
        streak.userData.speed = 26 + rng() * 18;
        stormGroup.add(streak);
      }

      chunk.propsGroup.add(stormGroup);
      chunk.stormGroup = stormGroup;
      chunk.windZones.push({
        zStart: wzCenter + 24,
        zEnd: wzCenter - 24,
        centerX: centerXMid,
        centerY: wy,
        radiusY: 16,
      });
    }
  }

  function update(playerZ: number, dt: number, elapsed: number): void {
    const currentChunkIdx = Math.floor(-playerZ / CHUNK_LENGTH);
    const minNeeded = currentChunkIdx - CHUNKS_BEHIND;
    const maxNeeded = currentChunkIdx + CHUNKS_AHEAD - 1;

    // Recycle chunks that have fallen behind the camera ahead of the player
    for (const chunk of chunks) {
      if (chunk.index < minNeeded) {
        let highest = minNeeded - 1;
        for (const c of chunks) {
          if (c.index > highest) highest = c.index;
        }
        const nextIdx = Math.max(highest + 1, minNeeded);
        if (nextIdx <= maxNeeded + 1) {
          populateChunk(chunk, nextIdx);
        }
      }
    }

    // Subtle living world motion: floating monoliths bob, warm clouds drift, wind streaks whip past
    for (const chunk of chunks) {
      for (const isl of chunk.islands) {
        isl.mesh.position.y =
          isl.baseY + Math.sin(elapsed * 0.7 + isl.phase) * isl.amp;
      }
      for (const cl of chunk.clouds) {
        cl.group.position.x =
          cl.baseX + Math.sin(elapsed * cl.speed + cl.phase) * 3.5;
      }
      if (chunk.stormGroup) {
        for (const child of chunk.stormGroup.children) {
          const speed = child.userData.speed as number | undefined;
          if (speed) {
            child.position.z += speed * dt;
            if (child.position.z > 24) {
              child.position.z = -24;
            }
          }
        }
      }
    }
  }

  function checkGraze(pos: THREE.Vector3): boolean {
    for (const chunk of chunks) {
      for (const obs of chunk.obstacles) {
        if (obs.hit) continue;
        const dx = Math.abs(pos.x - obs.x);
        const dy = Math.abs(pos.y - obs.y);
        const dz = Math.abs(pos.z - obs.z);
        if (dx < obs.hx + 1.8 && dy < obs.hy + 0.9 && dz < obs.hz + 1.5) {
          obs.hit = true;
          return true;
        }
      }
    }
    return false;
  }

  function isInHeadwind(pos: THREE.Vector3): boolean {
    for (const chunk of chunks) {
      for (const wz of chunk.windZones) {
        if (
          pos.z <= wz.zStart &&
          pos.z >= wz.zEnd &&
          Math.abs(pos.y - wz.centerY) <= wz.radiusY
        ) {
          return true;
        }
      }
    }
    return false;
  }

  function getArchCrownNearZ(z: number): number | null {
    for (const info of archInfoByChunk.values()) {
      if (Math.abs(info.z - z) < 20) {
        return info.crownY;
      }
    }
    return null;
  }

  function reset(): void {
    archInfoByChunk.clear();
    for (let i = 0; i < chunks.length; i++) {
      populateChunk(chunks[i], i - CHUNKS_BEHIND);
    }
  }

  function dispose(): void {
    for (const chunk of chunks) {
      clearChunkProps(chunk);
      chunk.terrainGeo.dispose();
    }
    for (const g of sharedGeos) g.dispose();
    terrainMat.dispose();
    rockMat.dispose();
    cactusMat.dispose();
    cloudMat.dispose();
    stormCloudMat.dispose();
    windStreakMat.dispose();
  }

  return {
    root,
    update,
    checkGraze,
    isInHeadwind,
    getArchCrownNearZ,
    reset,
    dispose,
  };
}

// ============================================================================
// PROCEDURAL TERRAIN & SANDSTONE GEOMETRY HELPERS
// ============================================================================

/** Continuous deterministic 2D-ish canyon height function for seamless chunk boundaries */
function sampleTerrainHeight(localX: number, worldZ: number): number {
  const absX = Math.abs(localX);
  const sideSign = localX >= 0 ? 1 : -1;

  // Smooth multi-octave organic canyon modulation
  const n1 = Math.sin(worldZ * 0.023 + sideSign * 1.4) * Math.cos(localX * 0.045);
  const n2 = Math.sin(worldZ * 0.061 + localX * 0.072) * 0.5;
  const n3 = Math.cos(worldZ * 0.011 - sideSign * 0.8);

  // Subtle canyon width variation so the gorge breathes naturally
  const wallStart = 18.5 + n3 * 4.5 + Math.sin(worldZ * 0.037) * 2.2;

  if (absX < wallStart) {
    // Sunlit desert valley floor with flowing sand dunes
    const dune =
      Math.sin(worldZ * 0.055 + localX * 0.12) * 1.35 +
      Math.cos(worldZ * 0.028 - localX * 0.08) * 1.1;
    const edgeLift = Math.pow(absX / wallStart, 2.6) * 4.2;
    return Math.max(0.2, 1.8 + dune + edgeLift);
  }

  // Rising stepped sandstone mesa cliff walls
  const d = absX - wallStart;
  const rawRise = Math.min(72, d * 1.55 + Math.pow(d, 1.15) * 0.35);

  // Sculpt horizontal sandstone terrace steps (distinct Mesa strata look!)
  const terracePeriod = 15.5;
  const terraceStep =
    Math.floor(rawRise / terracePeriod) * terracePeriod +
    smoothTerrace((rawRise % terracePeriod) / terracePeriod) * terracePeriod;

  // Craggy mesa rim variation & distant mountain silhouette
  const crag = n1 * 7.5 + n2 * 4.5 + (absX > 55 ? Math.sin(worldZ * 0.019 + localX * 0.03) * 12 : 0);
  return Math.max(4.0, 5.5 + terraceStep + crag);
}

function smoothTerrace(t: number): number {
  // Flat ledge for first 35%, then steep faceted cliff rise
  if (t < 0.35) return t * 0.25;
  const u = (t - 0.35) / 0.65;
  return 0.0875 + u * u * (3 - 2 * u) * 0.9125;
}

function createEmptyTerrainGeo(): THREE.BufferGeometry {
  const vertsX = X_SEGS + 1;
  const vertsZ = Z_SEGS + 1;
  const totalVerts = vertsX * vertsZ;

  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  for (let iz = 0; iz < Z_SEGS; iz++) {
    for (let ix = 0; ix < X_SEGS; ix++) {
      const a = iz * vertsX + ix;
      const b = a + 1;
      const c = (iz + 1) * vertsX + ix;
      const d = c + 1;
      // Alternating diagonal triangulation enhances low-poly handcrafted facet feel (CCW upward +Y)
      if ((ix + iz) % 2 === 0) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, b, d, a, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

function updateTerrainGeometry(geo: THREE.BufferGeometry, zNear: number): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const colAttr = geo.getAttribute('color') as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;
  const colArr = colAttr.array as Float32Array;

  const vertsX = X_SEGS + 1;
  const tmpColor = new THREE.Color();

  for (let iz = 0; iz <= Z_SEGS; iz++) {
    const worldZ = zNear - (iz / Z_SEGS) * CHUNK_LENGTH;
    const centerX = canyonCenterX(worldZ);

    for (let ix = 0; ix <= X_SEGS; ix++) {
      const localX = X_SAMPLES[ix];
      const worldX = centerX + localX;
      const worldY = sampleTerrainHeight(localX, worldZ);

      const idx = (iz * vertsX + ix) * 3;
      posArr[idx] = worldX;
      posArr[idx + 1] = worldY;
      posArr[idx + 2] = worldZ;

      computeSandstoneVertexColor(worldX, worldY, worldZ, Math.abs(localX), tmpColor);
      colArr[idx] = tmpColor.r;
      colArr[idx + 1] = tmpColor.g;
      colArr[idx + 2] = tmpColor.b;
    }
  }

  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

function computeSandstoneVertexColor(
  worldX: number,
  worldY: number,
  worldZ: number,
  absLocalX: number,
  out: THREE.Color,
): void {
  if (worldY < 5.5 && absLocalX < 23) {
    // Sunlit sandy desert valley floor with warm golden dune shading
    const duneTone = 0.5 + 0.5 * Math.sin(worldZ * 0.055 + worldX * 0.09);
    out.copy(SANDSTONE_COLORS.valleyFloorMid).lerp(SANDSTONE_COLORS.valleyFloorLight, duneTone);
    if (absLocalX > 15) {
      out.lerp(SANDSTONE_COLORS.valleyFloorShade, (absLocalX - 15) / 10);
    }
    return;
  }

  // Stratified sedimentary sandstone cliff bands (authentic Red Rock / Monument Valley look!)
  const strataWave = Math.sin(worldY * 0.34 + Math.sin(worldZ * 0.04) * 1.1);
  const strataFine = Math.sin(worldY * 0.85 + worldX * 0.05) * 0.25;
  const band = THREE.MathUtils.clamp((strataWave + strataFine + 1.15) / 2.3, 0, 1);

  if (band < 0.28) {
    out.copy(SANDSTONE_COLORS.deepShadow).lerp(SANDSTONE_COLORS.terracotta, band / 0.28);
  } else if (band < 0.62) {
    out.copy(SANDSTONE_COLORS.terracotta).lerp(SANDSTONE_COLORS.warmSienna, (band - 0.28) / 0.34);
  } else if (band < 0.86) {
    out.copy(SANDSTONE_COLORS.warmSienna).lerp(SANDSTONE_COLORS.ochreSand, (band - 0.62) / 0.24);
  } else {
    out.copy(SANDSTONE_COLORS.ochreSand).lerp(SANDSTONE_COLORS.sunlitMesa, (band - 0.86) / 0.14);
  }

  // Higher mesa caps catch warm golden sunlight
  if (worldY > 46) {
    const sunMix = THREE.MathUtils.clamp((worldY - 46) / 38, 0, 0.42);
    out.lerp(SANDSTONE_COLORS.sunlitMesa, sunMix);
  }
}

/** Build a dramatic faceted sandstone natural rock arch spanning across the canyon */
function buildSandstoneArchGeo(
  halfSpan: number,
  crownY: number,
  thickness: number,
  seed: number,
): THREE.BufferGeometry {
  const rng = seededRandom(seed);
  const radialSegs = 7;
  const archSteps = 16;

  // Centerline curve of the arch from left cliff abutment up over the crown to right cliff abutment
  const curvePts: THREE.Vector3[] = [];
  const radiiX: number[] = [];
  const radiiZ: number[] = [];

  for (let i = 0; i <= archSteps; i++) {
    const t = i / archSteps; // 0..1
    const angle = Math.PI * (1 - t); // PI -> 0
    // Slightly asymmetric organic stone bridge silhouette like aeroglide.jpg!
    const asym = Math.sin(t * Math.PI * 2) * 2.2;
    const x = Math.cos(angle) * (halfSpan + 5);
    const y = Math.pow(Math.sin(angle), 0.72) * crownY + asym * 0.45 - 3.5;
    const z = Math.sin(t * Math.PI) * (rng() - 0.5) * 4.5;
    curvePts.push(new THREE.Vector3(x, y, z));

    // Thick heavy pillars at ends, sculpted organic bridge near crown
    const crownFactor = Math.sin(t * Math.PI);
    const baseThick = thickness * (1.75 - crownFactor * 0.78);
    radiiX.push(baseThick * (0.85 + rng() * 0.32));
    radiiZ.push(baseThick * (0.95 + rng() * 0.35));
  }

  const ringVerts = radialSegs + 1;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3(0, 0, 1);
  const tmpColor = new THREE.Color();

  for (let i = 0; i <= archSteps; i++) {
    const p = curvePts[i];
    if (i === 0) {
      tangent.subVectors(curvePts[1], curvePts[0]).normalize();
    } else if (i === archSteps) {
      tangent.subVectors(curvePts[archSteps], curvePts[archSteps - 1]).normalize();
    } else {
      tangent.subVectors(curvePts[i + 1], curvePts[i - 1]).normalize();
    }
    normal.crossVectors(binormal, tangent).normalize();

    const rN = radiiX[i];
    const rB = radiiZ[i];

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      // Faceted blocky sandstone displacement
      const jitter = 0.84 + rng() * 0.34;
      const cosA = Math.cos(a) * rN * jitter;
      const sinA = Math.sin(a) * rB * jitter;

      const vx = p.x + normal.x * cosA;
      const vy = p.y + normal.y * cosA;
      const vz = p.z + sinA;

      positions.push(vx, vy, vz);

      // Warm sandstone strata coloring along height
      const strata = 0.5 + 0.5 * Math.sin(vy * 0.42 + vx * 0.08);
      tmpColor
        .copy(SANDSTONE_COLORS.terracotta)
        .lerp(SANDSTONE_COLORS.ochreSand, strata * 0.8);
      if (normal.y * Math.cos(a) > 0.25) {
        // Sunlit top ridge of arch
        tmpColor.lerp(SANDSTONE_COLORS.sunlitMesa, 0.42);
      } else if (normal.y * Math.cos(a) < -0.3) {
        // Warm shadow underside of arch
        tmpColor.lerp(SANDSTONE_COLORS.deepShadow, 0.45);
      }
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  for (let i = 0; i < archSteps; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringVerts + j;
      const b = a + 1;
      const c = (i + 1) * ringVerts + j;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a chunky faceted floating inverted rock monolith island (like top-left of aeroglide.jpg) */
function buildFloatingMonolithGeo(
  radius: number,
  height: number,
  seed: number,
): THREE.BufferGeometry {
  const rng = seededRandom(seed);
  // 5-tier stepped inverted sandstone silhouette
  const geo = new THREE.CylinderGeometry(radius * 0.92, 0.25, height, 7, 4);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const hNorm = (y + height * 0.5) / height; // 0 (bottom tip) .. 1 (top mesa)
    // Stepped inverted strata rings
    const stepBulge = 1.0 + Math.sin(hNorm * Math.PI * 3.5) * 0.18;
    const jitter = 0.85 + rng() * 0.3;
    if (hNorm > 0.08 && hNorm < 0.96) {
      x *= stepBulge * jitter;
      z *= stepBulge * jitter;
    } else if (hNorm >= 0.96) {
      // Gently uneven flat plateau top
      y += (rng() - 0.5) * 0.55;
    }
    pos.setXYZ(i, x, y, z);

    tmpColor
      .copy(SANDSTONE_COLORS.deepShadow)
      .lerp(SANDSTONE_COLORS.terracotta, Math.min(1, hNorm * 1.4))
      .lerp(SANDSTONE_COLORS.sunlitMesa, Math.max(0, (hNorm - 0.6) * 1.6));
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createStratifiedRockGeo(
  baseGeo: THREE.BufferGeometry,
  jitterAmt: number,
  seed: number,
): THREE.BufferGeometry {
  const rng = seededRandom(seed);
  const pos = baseGeo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * (1 + (rng() - 0.5) * jitterAmt);
    const y = pos.getY(i) * (1 + (rng() - 0.5) * jitterAmt);
    const z = pos.getZ(i) * (1 + (rng() - 0.5) * jitterAmt);
    pos.setXYZ(i, x, y, z);

    const t = THREE.MathUtils.clamp((y + 1) * 0.5, 0, 1);
    tmpColor.copy(SANDSTONE_COLORS.terracotta).lerp(SANDSTONE_COLORS.ochreSand, t);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  baseGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  baseGeo.computeVertexNormals();
  return baseGeo;
}

function createStratifiedSpireGeo(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.65, 2.5, 9.5, 6, 4);
  geo.translate(0, 4.75, 0);
  const rng = seededRandom(4207);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const hNorm = y / 9.5;
    const bulge = 1 + Math.sin(hNorm * Math.PI * 3) * 0.14;
    pos.setX(i, pos.getX(i) * bulge * (0.9 + rng() * 0.2));
    pos.setZ(i, pos.getZ(i) * bulge * (0.9 + rng() * 0.2));

    tmpColor
      .copy(SANDSTONE_COLORS.deepShadow)
      .lerp(SANDSTONE_COLORS.warmSienna, Math.min(1, hNorm * 1.3))
      .lerp(SANDSTONE_COLORS.sunlitMesa, Math.max(0, (hNorm - 0.55) * 1.4));
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createCloudPuffGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    // Slightly flatten bottoms of clouds for that crisp stylized desert cumulus silhouette
    const flatY = y < 0 ? y * 0.52 : y * 0.82;
    pos.setY(i, flatY);

    const t = THREE.MathUtils.clamp((flatY + 0.55) / 1.35, 0, 1);
    tmpColor.copy(SANDSTONE_COLORS.cloudUnderside).lerp(SANDSTONE_COLORS.cloudWarm, t);
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildFacetedCloud(
  puffGeo: THREE.BufferGeometry,
  mat: THREE.Material,
  rng: () => number,
  scale: number,
): THREE.Group {
  const group = new THREE.Group();
  const puffs = 4 + Math.floor(rng() * 3);
  for (let i = 0; i < puffs; i++) {
    const m = new THREE.Mesh(puffGeo, mat);
    const sx = (2.6 + rng() * 3.4) * scale;
    const sy = (1.5 + rng() * 1.9) * scale;
    const sz = (2.0 + rng() * 2.4) * scale;
    m.scale.set(sx, sy, sz);
    m.position.set(
      (i - (puffs - 1) * 0.5) * 3.2 * scale + (rng() - 0.5) * 1.5,
      (rng() - 0.35) * 1.4 * scale,
      (rng() - 0.5) * 2.2 * scale,
    );
    m.rotation.y = rng() * Math.PI;
    group.add(m);
  }
  return group;
}

function buildCactus(
  trunkGeo: THREE.BufferGeometry,
  armGeo: THREE.BufferGeometry,
  mat: THREE.Material,
  rng: () => number,
): THREE.Group {
  const grp = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, mat);
  grp.add(trunk);

  const leftArm = new THREE.Mesh(armGeo, mat);
  leftArm.position.set(-0.46, 0.25, 0);
  leftArm.rotation.z = 0.45;
  grp.add(leftArm);

  if (rng() > 0.25) {
    const rightArm = new THREE.Mesh(armGeo, mat);
    rightArm.position.set(0.46, -0.05, 0);
    rightArm.rotation.z = -0.45;
    grp.add(rightArm);
  }
  return grp;
}
