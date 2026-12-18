import * as THREE from 'three';

export interface SkyCourierTextures {
  grass: THREE.CanvasTexture;
  cliff: THREE.CanvasTexture;
  plaster: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  wicker: THREE.CanvasTexture;
  parcel: THREE.CanvasTexture;
  canvasWing: THREE.CanvasTexture;
  waterfall: THREE.CanvasTexture;
  balloons: THREE.CanvasTexture[];
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for SkyCourier procedural texture');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createGrassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  // Warm sunlit emerald meadow base
  ctx.fillStyle = '#79bc46';
  ctx.fillRect(0, 0, 256, 256);

  // Soft painterly patches
  const patches = [
    '#8dcf52',
    '#66a93b',
    '#85c74d',
    '#5e9c35',
    '#9bd65c',
  ];
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = patches[i % patches.length];
    ctx.globalAlpha = 0.28;
    const x = ((i * 73) % 256);
    const y = ((i * 137) % 256);
    const r = 14 + (i % 5) * 8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Grass tuft strokes
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#4e8a2c';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 180; i++) {
    const x = (i * 47 + 13) % 256;
    const y = (i * 89 + 29) % 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 2, y - 6);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2, y - 5);
    ctx.stroke();
  }

  // Joyful Ghibli wildflowers scattered across the meadow
  const flowerColors = ['#fff59d', '#ffffff', '#ff9eb5', '#90e0ff', '#ffd166'];
  ctx.globalAlpha = 0.92;
  for (let i = 0; i < 55; i++) {
    const x = (i * 61 + 19) % 248 + 4;
    const y = (i * 107 + 7) % 248 + 4;
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.beginPath();
    ctx.arc(x, y, i % 3 === 0 ? 2.6 : 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(canvas, 2, 2);
}

function createCliffTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5a8f3b'); // Mossy lip at top
  grad.addColorStop(0.14, '#7d6e58');
  grad.addColorStop(0.55, '#8c7c65');
  grad.addColorStop(1, '#5d5347');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal rock strata & faceted ledges
  for (let i = 0; i < 36; i++) {
    const y = 30 + ((i * 23) % 220);
    const x = (i * 53) % 256;
    const w = 36 + (i % 4) * 20;
    const h = 8 + (i % 3) * 6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(62, 52, 42, 0.25)' : 'rgba(176, 158, 132, 0.22)';
    ctx.fillRect(x, y, w, h);
  }

  // Trailing green moss vines hanging over top edge
  ctx.fillStyle = '#62a43c';
  for (let i = 0; i < 24; i++) {
    const x = i * 11;
    const len = 16 + ((i * 19) % 34);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 12, 0);
    ctx.lineTo(x + 6, len);
    ctx.closePath();
    ctx.fill();
  }

  return finalizeTexture(canvas, 2, 1);
}

function createPlasterTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#f4eee0';
  ctx.fillRect(0, 0, 256, 256);

  // Soft warm stucco variation
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(218, 202, 178, 0.22)' : 'rgba(255, 252, 245, 0.28)';
    const x = (i * 67) % 256;
    const y = (i * 113) % 256;
    ctx.beginPath();
    ctx.arc(x, y, 12 + (i % 4) * 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle exposed stone accents near lower band
  ctx.fillStyle = 'rgba(165, 146, 120, 0.22)';
  for (let i = 0; i < 16; i++) {
    const x = (i * 39) % 240;
    const y = 188 + (i % 4) * 14;
    ctx.fillRect(x, y, 18, 9);
  }

  return finalizeTexture(canvas, 1, 1);
}

function createRoofTileTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c8593d';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 10;
  const cols = 10;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const offsetX = (r % 2) * (colW * 0.5);
      const x = (c * colW + offsetX) % 256;
      const y = r * rowH;
      const shade = ((r * 7 + c * 13) % 5) - 2;
      ctx.fillStyle = shade > 0 ? '#d86a4b' : shade < 0 ? '#b24930' : '#c8593d';
      ctx.beginPath();
      ctx.arc(x + colW * 0.5, y + rowH * 0.5, colW * 0.52, 0, Math.PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(92, 28, 16, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, 2, 2);
}

function createWoodTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9f6537';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 48; i++) {
    const y = (i / 48) * 256;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(72, 40, 18, 0.28)' : 'rgba(210, 152, 92, 0.2)';
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
    ctx.stroke();
  }
  return finalizeTexture(canvas, 1, 1);
}

function createWickerTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#ba874c';
  ctx.fillRect(0, 0, 128, 128);

  const step = 16;
  for (let y = 0; y < 128; y += step) {
    for (let x = 0; x < 128; x += step) {
      const alt = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = alt ? '#d6a465' : '#9c6c38';
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      ctx.strokeStyle = 'rgba(76, 46, 18, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  return finalizeTexture(canvas, 2, 2);
}

function createParcelTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  // Warm kraft paper box
  ctx.fillStyle = '#d9b07c';
  ctx.fillRect(0, 0, 128, 128);

  // Subtle paper grain
  ctx.fillStyle = 'rgba(155, 110, 62, 0.14)';
  for (let i = 0; i < 24; i++) {
    ctx.fillRect((i * 29) % 128, (i * 41) % 128, 18, 3);
  }

  // Twine ribbon straps
  ctx.fillStyle = '#7e5430';
  ctx.fillRect(58, 0, 12, 128);
  ctx.fillRect(0, 58, 128, 12);
  ctx.fillStyle = '#f5ebd5';
  ctx.fillRect(61, 0, 6, 128);
  ctx.fillRect(0, 61, 128, 6);

  // Tiny red airmail wax seal / stamp
  ctx.fillStyle = '#d9483b';
  ctx.fillRect(84, 18, 24, 20);
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(88, 22, 16, 12);
  ctx.fillStyle = '#d9483b';
  ctx.beginPath();
  ctx.arc(96, 28, 4, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas, 1, 1);
}

function createCanvasWingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#fcf6e8');
  grad.addColorStop(0.65, '#f2e4c7');
  grad.addColorStop(1, '#e4d0ad');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle stitched linen weave
  ctx.strokeStyle = 'rgba(145, 112, 74, 0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  for (let i = 0; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 1);
}

function createWaterfallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, '#c8f5ff');
  grad.addColorStop(0.18, '#58c9ed');
  grad.addColorStop(0.5, '#3cb5e2');
  grad.addColorStop(0.82, '#58c9ed');
  grad.addColorStop(1, '#c8f5ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  // Vertical sparkling foam streaks
  for (let i = 0; i < 42; i++) {
    const x = 6 + ((i * 23) % 116);
    const y = (i * 37) % 256;
    const len = 28 + (i % 4) * 18;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(214, 248, 255, 0.55)';
    ctx.fillRect(x, y, 3 + (i % 3), len);
    // Wrap seamlessly across vertical seam
    if (y + len > 256) {
      ctx.fillRect(x, 0, 3 + (i % 3), y + len - 256);
    }
  }

  return finalizeTexture(canvas, 1, 2);
}

function createBalloonTexture(colors: string[]): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  const stripes = 12;
  const stripeW = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(i * stripeW, 0, stripeW + 1, 128);
  }
  // Decorative golden equatorial band
  ctx.fillStyle = 'rgba(255, 245, 212, 0.85)';
  ctx.fillRect(0, 56, 256, 10);
  ctx.fillStyle = 'rgba(180, 118, 52, 0.45)';
  ctx.fillRect(0, 54, 256, 2);
  ctx.fillRect(0, 66, 256, 2);

  return finalizeTexture(canvas, 1, 1);
}

export function createSkyCourierTextures(): SkyCourierTextures {
  const grass = createGrassTexture();
  const cliff = createCliffTexture();
  const plaster = createPlasterTexture();
  const roofTile = createRoofTileTexture();
  const wood = createWoodTexture();
  const wicker = createWickerTexture();
  const parcel = createParcelTexture();
  const canvasWing = createCanvasWingTexture();
  const waterfall = createWaterfallTexture();

  const balloons = [
    createBalloonTexture(['#f4a261', '#fdf3dc', '#e76f51', '#f6d58e']),
    createBalloonTexture(['#67b7dc', '#f6f3e7', '#89d4c4', '#4d96c2']),
    createBalloonTexture(['#d88bb8', '#fdf2df', '#f4b57c', '#9c8fd4']),
  ];

  const all: THREE.Texture[] = [
    grass,
    cliff,
    plaster,
    roofTile,
    wood,
    wicker,
    parcel,
    canvasWing,
    waterfall,
    ...balloons,
  ];

  return {
    grass,
    cliff,
    plaster,
    roofTile,
    wood,
    wicker,
    parcel,
    canvasWing,
    waterfall,
    balloons,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
