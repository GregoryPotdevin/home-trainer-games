import * as THREE from 'three';

export interface RelicTextures {
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  boulderColor: THREE.CanvasTexture;
  boulderBump: THREE.CanvasTexture;
  cliffColor: THREE.CanvasTexture;
  waterfallMap: THREE.CanvasTexture;
  woodBarricadeMap: THREE.CanvasTexture;
  statueReliefMap: THREE.CanvasTexture;
  coinFaceMap: THREE.CanvasTexture;
  softParticleMap: THREE.CanvasTexture;
  sunbeamMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Deterministic pseudo-random helper for repeatable organic textures
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createMossyStoneTextures(): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const rand = mulberry32(4207);

  // Dark mossy mortar base
  cCtx.fillStyle = '#3c4732';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);

  const rows = 6;
  const rowH = size / rows;

  for (let r = 0; r < rows; r++) {
    const cols = 3 + (r % 2);
    const offset = (r % 2) * 44;
    const colW = size / cols;

    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const gap = 5;
      const bx = x + gap;
      const by = y + gap;
      const bw = colW - gap * 2;
      const bh = rowH - gap * 2;

      const shade = 158 + Math.floor((rand() - 0.5) * 34);
      const warm = Math.floor(rand() * 14);
      const rCol = Math.min(220, shade + warm);
      const gCol = Math.min(212, shade + Math.floor(warm * 0.65));
      const bCol = Math.max(95, shade - 22);

      // Stone block fill with subtle top-to-bottom bevel gradient
      const grad = cCtx.createLinearGradient(bx, by, bx, by + bh);
      grad.addColorStop(0, `rgb(${rCol + 14}, ${gCol + 12}, ${bCol + 6})`);
      grad.addColorStop(0.55, `rgb(${rCol}, ${gCol}, ${bCol})`);
      grad.addColorStop(1, `rgb(${rCol - 20}, ${gCol - 20}, ${bCol - 18})`);
      cCtx.fillStyle = grad;
      cCtx.fillRect(bx, by, bw, bh);

      // Bump block
      bCtx.fillStyle = `rgb(${175 + Math.floor(rand() * 45)}, ${175 + Math.floor(rand() * 45)}, ${175 + Math.floor(rand() * 45)})`;
      bCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);

      // Carved subtle Mayan inner border groove on some blocks
      if (rand() > 0.55) {
        cCtx.strokeStyle = 'rgba(72, 62, 46, 0.35)';
        cCtx.lineWidth = 2;
        cCtx.strokeRect(bx + 8, by + 8, bw - 16, bh - 16);
        bCtx.strokeStyle = '#555555';
        bCtx.lineWidth = 2;
        bCtx.strokeRect(bx + 8, by + 8, bw - 16, bh - 16);
      }

      // Surface weathered cracks & stone grain speckles
      for (let s = 0; s < 26; s++) {
        const sx = bx + rand() * bw;
        const sy = by + rand() * bh;
        const sr = 1 + rand() * 3.5;
        cCtx.fillStyle = rand() > 0.5 ? 'rgba(235, 224, 195, 0.14)' : 'rgba(54, 48, 36, 0.16)';
        cCtx.fillRect(sx, sy, sr, sr);
      }

      if (rand() > 0.5) {
        cCtx.strokeStyle = 'rgba(46, 42, 32, 0.42)';
        cCtx.lineWidth = 1.4;
        cCtx.beginPath();
        const cx0 = bx + rand() * bw;
        const cy0 = by + rand() * bh;
        cCtx.moveTo(cx0, cy0);
        cCtx.lineTo(cx0 + (rand() - 0.5) * 28, cy0 + (rand() - 0.5) * 22);
        cCtx.stroke();
      }
    }
  }

  // Lush jungle moss creeping through joints and edges
  for (let m = 0; m < 130; m++) {
    const mx = rand() * size;
    const my = Math.floor(rand() * rows) * rowH + (rand() - 0.5) * 16;
    const mr = 6 + rand() * 20;
    const mGrad = cCtx.createRadialGradient(mx, my, 1, mx, my, mr);
    mGrad.addColorStop(0, `rgba(${78 + Math.floor(rand() * 36)}, ${118 + Math.floor(rand() * 36)}, ${44 + Math.floor(rand() * 22)}, 0.72)`);
    mGrad.addColorStop(1, 'rgba(65, 102, 38, 0)');
    cCtx.fillStyle = mGrad;
    cCtx.beginPath();
    cCtx.arc(mx, my, mr, 0, Math.PI * 2);
    cCtx.fill();
  }

  const color = new THREE.CanvasTexture(cCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;

  return { color, bump };
}

/**
 * Carved hexagonal/pentagonal Mayan spiral boulder texture matching relicrun.jpg!
 */
function createCarvedBoulderTextures(): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 512;
  const h = 512;
  const [cCanvas, cCtx] = makeCanvas(w, h);
  const [bCanvas, bCtx] = makeCanvas(w, h);
  const rand = mulberry32(9913);

  // Warm weathered granite base
  cCtx.fillStyle = '#8b836f';
  cCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, w, h);

  // Draw interlocking Mayan carved hexagonal panels with spiral glyphs
  const hexR = 64;
  const dx = hexR * 1.5;
  const dy = hexR * Math.sqrt(3);

  for (let row = -1; row <= Math.ceil(h / dy) + 1; row++) {
    for (let col = -1; col <= Math.ceil(w / dx) + 1; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);

      // Subtle color variation per carved stone plate
      const v = 132 + Math.floor((rand() - 0.5) * 34);
      const rCol = v + 14;
      const gCol = v + 8;
      const bCol = v - 10;

      const drawHex = (ctx: CanvasRenderingContext2D, radius: number) => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = cx + Math.cos(a) * radius;
          const py = cy + Math.sin(a) * radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };

      // Deep dark stone seam
      drawHex(cCtx, hexR);
      cCtx.fillStyle = '#3b372c';
      cCtx.fill();
      drawHex(bCtx, hexR);
      bCtx.fillStyle = '#1d1d1d';
      bCtx.fill();

      // Raised bevel stone facet
      drawHex(cCtx, hexR - 4.5);
      const fGrad = cCtx.createRadialGradient(cx - 10, cy - 10, 6, cx, cy, hexR);
      fGrad.addColorStop(0, `rgb(${rCol + 22}, ${gCol + 18}, ${bCol + 10})`);
      fGrad.addColorStop(1, `rgb(${rCol - 18}, ${gCol - 20}, ${bCol - 22})`);
      cCtx.fillStyle = fGrad;
      cCtx.fill();

      drawHex(bCtx, hexR - 5);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fill();

      // Engraved Mayan spiral glyph inside each stone plate (iconic look from relicrun.jpg!)
      const drawSpiral = (ctx: CanvasRenderingContext2D, stroke: string, lineWidth: number) => {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        let rad = 5;
        let angle = rand() * Math.PI * 2;
        const steps = 26;
        for (let s = 0; s < steps; s++) {
          const px = cx + Math.cos(angle) * rad;
          const py = cy + Math.sin(angle) * rad;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
          angle += 0.44;
          rad += 1.38;
        }
        ctx.stroke();
      };

      drawSpiral(cCtx, 'rgba(54, 48, 36, 0.72)', 5.2);
      drawSpiral(cCtx, 'rgba(218, 206, 176, 0.25)', 1.8);
      drawSpiral(bCtx, '#303030', 6);
    }
  }

  // Moss patches nestled in the boulder seams
  for (let m = 0; m < 75; m++) {
    const mx = rand() * w;
    const my = rand() * h;
    const mr = 10 + rand() * 26;
    const mGrad = cCtx.createRadialGradient(mx, my, 2, mx, my, mr);
    mGrad.addColorStop(0, 'rgba(94, 134, 48, 0.75)');
    mGrad.addColorStop(0.6, 'rgba(72, 108, 36, 0.42)');
    mGrad.addColorStop(1, 'rgba(60, 92, 32, 0)');
    cCtx.fillStyle = mGrad;
    cCtx.beginPath();
    cCtx.arc(mx, my, mr, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Granular stone pitting
  for (let p = 0; p < 600; p++) {
    const px = rand() * w;
    const py = rand() * h;
    const ps = 1 + rand() * 2.8;
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(40,36,28,0.22)' : 'rgba(240,232,208,0.16)';
    cCtx.fillRect(px, py, ps, ps);
  }

  const color = new THREE.CanvasTexture(cCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;

  return { color, bump };
}

function createCliffTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(1337);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5f7a44');
  grad.addColorStop(0.24, '#8b775b');
  grad.addColorStop(0.68, '#74634c');
  grad.addColorStop(1, '#4c4637');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal sandstone strata
  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(210, 188, 148, 0.14)' : 'rgba(45, 38, 28, 0.18)';
    ctx.fillRect(0, y, 256, 3 + rand() * 6);
  }

  // Vertical hanging moss streaks
  for (let i = 0; i < 40; i++) {
    const x = rand() * 256;
    const len = 30 + rand() * 140;
    const mGrad = ctx.createLinearGradient(x, 0, x, len);
    mGrad.addColorStop(0, 'rgba(84, 132, 52, 0.78)');
    mGrad.addColorStop(1, 'rgba(62, 102, 42, 0)');
    ctx.fillStyle = mGrad;
    ctx.fillRect(x, 0, 6 + rand() * 12, len);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWaterfallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const rand = mulberry32(7731);

  const base = ctx.createLinearGradient(0, 0, 128, 0);
  base.addColorStop(0, 'rgba(130, 224, 232, 0.12)');
  base.addColorStop(0.18, 'rgba(166, 238, 245, 0.78)');
  base.addColorStop(0.5, 'rgba(232, 252, 255, 0.94)');
  base.addColorStop(0.82, 'rgba(166, 238, 245, 0.78)');
  base.addColorStop(1, 'rgba(130, 224, 232, 0.12)');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 256);

  // Flowing white foam ribbons (seamless vertically)
  for (let i = 0; i < 42; i++) {
    const x = 14 + rand() * 100;
    const y = rand() * 256;
    const h = 28 + rand() * 72;
    const w = 3 + rand() * 8;
    const alpha = 0.25 + rand() * 0.5;
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
    ctx.fillRect(x, y, w, h);
    if (y + h > 256) {
      ctx.fillRect(x, 0, w, y + h - 256);
    }
  }

  // Aqua depth ribbons
  for (let i = 0; i < 18; i++) {
    const x = 18 + rand() * 92;
    const y = rand() * 256;
    const h = 35 + rand() * 85;
    ctx.fillStyle = 'rgba(72, 190, 206, 0.32)';
    ctx.fillRect(x, y, 6 + rand() * 10, h);
    if (y + h > 256) {
      ctx.fillRect(x, 0, 8, y + h - 256);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWoodBarricadeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(5512);

  ctx.fillStyle = '#6c4524';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal weathered temple planks
  const planks = 4;
  const pH = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * pH;
    const shade = 112 + Math.floor((rand() - 0.5) * 28);
    ctx.fillStyle = `rgb(${shade + 22}, ${Math.floor(shade * 0.72)}, ${Math.floor(shade * 0.36)})`;
    ctx.fillRect(0, y + 3, 256, pH - 6);

    // Wood grain lines
    for (let g = 0; g < 16; g++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(54, 30, 12, 0.25)' : 'rgba(218, 172, 108, 0.16)';
      ctx.fillRect(0, y + 5 + rand() * (pH - 10), 256, 1.8);
    }
  }

  // High-visibility amber-gold painted chevron warning stripes
  ctx.fillStyle = 'rgba(246, 190, 56, 0.82)';
  for (let x = -40; x < 300; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x - 16, 256);
    ctx.lineTo(x - 40, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStatueReliefTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  const rand = mulberry32(8008);

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#787562');
  grad.addColorStop(0.5, '#a69e82');
  grad.addColorStop(1, '#6f6c5a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Carved Mayan headdress bands
  ctx.fillStyle = '#4e4a3b';
  ctx.fillRect(16, 24, 224, 24);
  ctx.fillRect(24, 62, 208, 16);
  ctx.fillStyle = '#c2b692';
  for (let x = 28; x < 224; x += 32) {
    ctx.fillRect(x, 28, 18, 16);
  }

  // Stylized Tiki/Mayan eyes & brow
  ctx.fillStyle = '#3b372a';
  ctx.fillRect(36, 118, 184, 20);
  ctx.fillRect(46, 152, 64, 42);
  ctx.fillRect(146, 152, 64, 42);
  ctx.fillStyle = '#b4aa8b';
  ctx.fillRect(60, 164, 36, 18);
  ctx.fillRect(160, 164, 36, 18);

  // Nose & wide carved mouth
  ctx.fillStyle = '#8b836a';
  ctx.fillRect(108, 148, 40, 96);
  ctx.fillStyle = '#3c382c';
  ctx.fillRect(62, 260, 132, 34);
  ctx.fillStyle = '#b5ab8a';
  for (let x = 74; x < 180; x += 24) {
    ctx.fillRect(x, 266, 14, 22);
  }

  // Chest medallion & stepped Mayan fretwork
  ctx.strokeStyle = '#474334';
  ctx.lineWidth = 8;
  ctx.strokeRect(44, 336, 168, 132);
  ctx.strokeRect(72, 364, 112, 76);

  // Mossy weathering
  for (let m = 0; m < 60; m++) {
    const mx = rand() * 256;
    const my = rand() * 512;
    const mr = 8 + rand() * 24;
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    mg.addColorStop(0, 'rgba(84, 126, 48, 0.55)');
    mg.addColorStop(1, 'rgba(65, 102, 38, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCoinFaceTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const cx = 64;
  const cy = 64;

  const grad = ctx.createRadialGradient(50, 46, 8, cx, cy, 62);
  grad.addColorStop(0, '#fff7be');
  grad.addColorStop(0.55, '#f6be32');
  grad.addColorStop(1, '#c67e12');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();

  // Embossed Aztec ring & sun emblem
  ctx.strokeStyle = '#995c06';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fff3ad';
  ctx.fillRect(cx - 8, cy - 26, 16, 52);
  ctx.fillRect(cx - 26, cy - 8, 52, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 250, 236, 1)');
  grad.addColorStop(0.45, 'rgba(246, 230, 198, 0.55)');
  grad.addColorStop(1, 'rgba(235, 210, 170, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunbeamTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
  hGrad.addColorStop(0, 'rgba(255, 244, 196, 0)');
  hGrad.addColorStop(0.5, 'rgba(255, 244, 196, 0.28)');
  hGrad.addColorStop(1, 'rgba(255, 244, 196, 0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 128, 256);

  ctx.globalCompositeOperation = 'destination-in';
  const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
  vGrad.addColorStop(0, 'rgba(255,255,255,0.9)');
  vGrad.addColorStop(0.65, 'rgba(255,255,255,0.45)');
  vGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRelicTextures(): RelicTextures {
  const stone = createMossyStoneTextures();
  const boulder = createCarvedBoulderTextures();
  const cliffColor = createCliffTexture();
  const waterfallMap = createWaterfallTexture();
  const woodBarricadeMap = createWoodBarricadeTexture();
  const statueReliefMap = createStatueReliefTexture();
  const coinFaceMap = createCoinFaceTexture();
  const softParticleMap = createSoftParticleTexture();
  const sunbeamMap = createSunbeamTexture();

  const all: THREE.Texture[] = [
    stone.color,
    stone.bump,
    boulder.color,
    boulder.bump,
    cliffColor,
    waterfallMap,
    woodBarricadeMap,
    statueReliefMap,
    coinFaceMap,
    softParticleMap,
    sunbeamMap,
  ];

  return {
    stoneColor: stone.color,
    stoneBump: stone.bump,
    boulderColor: boulder.color,
    boulderBump: boulder.bump,
    cliffColor,
    waterfallMap,
    woodBarricadeMap,
    statueReliefMap,
    coinFaceMap,
    softParticleMap,
    sunbeamMap,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
