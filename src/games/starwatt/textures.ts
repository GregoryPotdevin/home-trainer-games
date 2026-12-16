import * as THREE from 'three';

export interface StarWattTextures {
  hullMap: THREE.CanvasTexture;
  hullRoughness: THREE.CanvasTexture;
  hullBump: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  shipMap: THREE.CanvasTexture;
  asteroidMap: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D canvas context for StarWatt textures');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Procedural industrial sci-fi bulkhead plating texture (color, roughness, bump) */
function createHullTextures(): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  // Base gunmetal gradient
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#2a3646');
  grad.addColorStop(0.5, '#344356');
  grad.addColorStop(1, '#232e3c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#6c6c6c';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle brushed metal micro-streaks
  for (let i = 0; i < 420; i++) {
    const y = (i * 19.7) % size;
    const x = (i * 97.3) % size;
    const w = 32 + ((i * 29) % 110);
    const alpha = 0.03 + ((i * 7) % 10) * 0.005;
    ctx.fillStyle = i % 2 === 0 ? `rgba(180,210,240,${alpha})` : `rgba(8,14,22,${alpha})`;
    ctx.fillRect(x, y, w, 1.5);
  }

  // Modular armored panel grid
  const cols = 4;
  const rows = 4;
  const cw = size / cols;
  const ch = size / rows;

  for (let gx = 0; gx < cols; gx++) {
    for (let gy = 0; gy < rows; gy++) {
      const px = gx * cw;
      const py = gy * ch;
      const shade = ((gx * 7 + gy * 13) % 5) * 6 - 10;
      const r = 46 + shade;
      const g = 58 + shade;
      const b = 74 + shade;

      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(px + 5, py + 5, cw - 10, ch - 10);

      // Panel bevel highlight
      ctx.strokeStyle = 'rgba(148, 184, 218, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 6, py + 6, cw - 12, ch - 12);

      // Deep panel seam
      ctx.strokeStyle = '#111822';
      ctx.lineWidth = 4;
      ctx.strokeRect(px + 2, py + 2, cw - 4, ch - 4);

      // Bump groove & raised plate
      bCtx.fillStyle = '#a4a4a4';
      bCtx.fillRect(px + 7, py + 7, cw - 14, ch - 14);
      bCtx.strokeStyle = '#242424';
      bCtx.lineWidth = 5;
      bCtx.strokeRect(px + 2, py + 2, cw - 4, ch - 4);

      // Roughness variation per plate
      const rv = 90 + ((gx * 17 + gy * 31) % 60);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(px + 6, py + 6, cw - 12, ch - 12);

      // Corner rivets
      const inset = 14;
      const corners = [
        [px + inset, py + inset],
        [px + cw - inset, py + inset],
        [px + inset, py + ch - inset],
        [px + cw - inset, py + ch - inset],
      ];
      for (const [rx, ry] of corners) {
        ctx.fillStyle = '#151f2b';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(180, 212, 240, 0.35)';
        ctx.beginPath();
        ctx.arc(rx - 0.8, ry - 0.8, 1.3, 0, Math.PI * 2);
        ctx.fill();

        bCtx.fillStyle = '#d8d8d8';
        bCtx.beginPath();
        bCtx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        bCtx.fill();
      }

      // Recessed technical vent slats on alternating panels
      if ((gx + gy) % 3 === 0) {
        for (let s = 0; s < 4; s++) {
          const sy = py + 28 + s * 16;
          ctx.fillStyle = '#131b26';
          ctx.fillRect(px + 24, sy, cw - 48, 6);
          bCtx.fillStyle = '#303030';
          bCtx.fillRect(px + 24, sy, cw - 48, 6);
        }
      }
    }
  }

  return {
    map: finalizeTexture(cMap, 2, 1, true),
    roughness: finalizeTexture(cRough, 2, 1, false),
    bump: finalizeTexture(cBump, 2, 1, false),
  };
}

/** Trench floor deck with center trench rail channel, ribbed treads & subtle amber warning trim */
function createFloorTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  ctx.fillStyle = '#1f2a38';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Side armor deck plates
  ctx.fillStyle = '#293748';
  ctx.fillRect(0, 0, 168, size);
  ctx.fillRect(size - 168, 0, 168, size);

  // Central recessed service channel
  ctx.fillStyle = '#16202c';
  ctx.fillRect(184, 0, size - 368, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(184, 0, size - 368, size);

  // Metallic rail tracks flanking center channel
  ctx.fillStyle = '#4c5f76';
  ctx.fillRect(168, 0, 16, size);
  ctx.fillRect(size - 184, 0, 16, size);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(168, 0, 16, size);
  bCtx.fillRect(size - 184, 0, 16, size);

  // Cross-ties and floor grates along Z (V axis)
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = '#111822';
    ctx.fillRect(0, y, size, 4);
    bCtx.fillStyle = '#252525';
    bCtx.fillRect(0, y, size, 4);

    // Center grate slats
    ctx.fillStyle = '#2d3d50';
    ctx.fillRect(198, y + 10, size - 396, 10);
    bCtx.fillStyle = '#a0a0a0';
    bCtx.fillRect(198, y + 10, size - 396, 10);
  }

  // Subtle weathered amber industrial lane markings
  ctx.fillStyle = 'rgba(245, 166, 35, 0.32)';
  for (let y = 8; y < size; y += 64) {
    ctx.fillRect(146, y, 10, 32);
    ctx.fillRect(size - 156, y, 10, 32);
  }

  // Cyan guide ticks in center channel
  ctx.fillStyle = 'rgba(56, 232, 255, 0.25)';
  for (let y = 16; y < size; y += 64) {
    ctx.fillRect(size / 2 - 4, y, 8, 22);
  }

  return {
    map: finalizeTexture(cMap, 1, 2, true),
    bump: finalizeTexture(cBump, 1, 2, false),
  };
}

/** Sleek white-and-cyan starfighter armor panel texture */
function createShipTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#e7eff8';
  ctx.fillRect(0, 0, size, size);

  // Subtle gray-blue hull shading panels
  ctx.fillStyle = '#d3e0ee';
  ctx.fillRect(0, 0, size, 52);
  ctx.fillRect(0, 196, size, 60);

  // Crisp cyan tactical racing stripes
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(0, 56, size, 12);
  ctx.fillRect(0, 184, size, 8);

  // Fine mechanical seam lines
  ctx.strokeStyle = 'rgba(30, 50, 74, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 32; x < size; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }
  for (let y = 32; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 1, true);
}

/** Craggy space asteroid rock texture */
function createAsteroidTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#47505c';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 65; i++) {
    const cx = (i * 53.7) % size;
    const cy = (i * 89.3) % size;
    const r = 6 + ((i * 17) % 24);
    const shade = 48 + ((i * 23) % 45);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Crater rim highlight
    ctx.strokeStyle = 'rgba(160, 185, 208, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx - 1, cy - 1, r * 0.8, 0, Math.PI * 2);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 1, true);
}

/** Soft radial glow sprite for plasma particles, stars, and explosion flares */
function createGlowSprite(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(210, 250, 255, 0.92)');
  grad.addColorStop(0.55, 'rgba(72, 220, 255, 0.35)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createStarWattTextures(): StarWattTextures {
  const hull = createHullTextures();
  const floor = createFloorTextures();
  const shipMap = createShipTexture();
  const asteroidMap = createAsteroidTexture();
  const glowSprite = createGlowSprite();

  return {
    hullMap: hull.map,
    hullRoughness: hull.roughness,
    hullBump: hull.bump,
    floorMap: floor.map,
    floorBump: floor.bump,
    shipMap,
    asteroidMap,
    glowSprite,
    dispose: () => {
      hull.map.dispose();
      hull.roughness.dispose();
      hull.bump.dispose();
      floor.map.dispose();
      floor.bump.dispose();
      shipMap.dispose();
      asteroidMap.dispose();
      glowSprite.dispose();
    },
  };
}
