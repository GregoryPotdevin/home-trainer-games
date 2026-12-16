import * as THREE from 'three';

export interface BouleTextures {
  walnut: THREE.CanvasTexture;
  brass: THREE.CanvasTexture;
  chaletWall: THREE.CanvasTexture;
  chaletEmissive: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  awningRed: THREE.CanvasTexture;
  awningGreen: THREE.CanvasTexture;
  iceRink: THREE.CanvasTexture;
  snowSparkle: THREE.CanvasTexture;
  snowflake: THREE.CanvasTexture;
  bokeh: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for Boule à Neige textures');
  }
  return [canvas, ctx];
}

function makeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function buildWalnutTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);

  // Rich warm dark walnut base
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#3e2314');
  grad.addColorStop(0.35, '#4e2d1a');
  grad.addColorStop(0.7, '#391f12');
  grad.addColorStop(1, '#472817');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Flowing dark wood grain streaks
  for (let i = 0; i < 180; i++) {
    const y = (i / 180) * 512;
    const thickness = 1 + ((i * 17) % 4);
    const alpha = 0.08 + ((i * 29) % 10) * 0.014;
    ctx.strokeStyle = i % 3 === 0 ? `rgba(22, 10, 5, ${alpha})` : `rgba(116, 70, 38, ${alpha * 0.8})`;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin(x * 0.015 + i * 0.37) * 5 + Math.cos(x * 0.032 - i * 0.2) * 2.5;
      ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Subtle warm knots
  for (let k = 0; k < 4; k++) {
    const kx = 80 + k * 115;
    const ky = 90 + ((k * 167) % 340);
    const kGrad = ctx.createRadialGradient(kx, ky, 3, kx, ky, 38);
    kGrad.addColorStop(0, 'rgba(20, 9, 4, 0.45)');
    kGrad.addColorStop(0.6, 'rgba(38, 19, 10, 0.18)');
    kGrad.addColorStop(1, 'rgba(38, 19, 10, 0)');
    ctx.fillStyle = kGrad;
    ctx.fillRect(kx - 40, ky - 40, 80, 80);
  }

  return makeTexture(canvas, 1, 1);
}

function buildBrassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#c6933d');
  grad.addColorStop(0.5, '#e8bf6e');
  grad.addColorStop(1, '#a9772c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle brushed metal lines
  for (let y = 0; y < 256; y += 2) {
    const bright = (y * 13) % 7 === 0;
    ctx.fillStyle = bright ? 'rgba(255, 244, 200, 0.09)' : 'rgba(65, 42, 12, 0.06)';
    ctx.fillRect(0, y, 256, 1);
  }

  return makeTexture(canvas, 1, 1);
}

function buildChaletTextures(): {
  wall: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} {
  const [wallCanvas, wCtx] = createCanvas(256, 256);
  const [emCanvas, eCtx] = createCanvas(256, 256);

  // Warm stone base + cream-ochre stucco upper wall
  wCtx.fillStyle = '#d9c5a7';
  wCtx.fillRect(0, 0, 256, 256);

  // Stone foundation strip at bottom
  wCtx.fillStyle = '#7e6b58';
  wCtx.fillRect(0, 200, 256, 56);
  for (let i = 0; i < 16; i++) {
    wCtx.fillStyle = i % 2 === 0 ? '#6e5c4b' : '#8b7763';
    wCtx.fillRect((i % 8) * 32 + (i >= 8 ? 14 : 2), 204 + Math.floor(i / 8) * 26, 26, 20);
  }

  // Dark half-timber wooden beams
  wCtx.fillStyle = '#4a2b18';
  // Horizontal beams
  wCtx.fillRect(0, 0, 256, 12);
  wCtx.fillRect(0, 108, 256, 12);
  wCtx.fillRect(0, 194, 256, 12);
  // Vertical posts
  wCtx.fillRect(0, 0, 12, 200);
  wCtx.fillRect(122, 0, 12, 200);
  wCtx.fillRect(244, 0, 12, 200);

  // Diagonal timber braces
  wCtx.strokeStyle = '#4a2b18';
  wCtx.lineWidth = 8;
  wCtx.beginPath();
  wCtx.moveTo(10, 114);
  wCtx.lineTo(54, 196);
  wCtx.moveTo(246, 114);
  wCtx.lineTo(202, 196);
  wCtx.stroke();

  // Emissive starts black
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 256, 256);

  // Four warm glowing multi-pane windows (2 upper, 2 lower)
  const windows = [
    { x: 34, y: 28, w: 62, h: 64 },
    { x: 160, y: 28, w: 62, h: 64 },
    { x: 34, y: 128, w: 62, h: 56 },
    { x: 160, y: 128, w: 62, h: 56 },
  ];

  for (const win of windows) {
    // Timber frame
    wCtx.fillStyle = '#382012';
    wCtx.fillRect(win.x - 5, win.y - 5, win.w + 10, win.h + 10);

    // Warm candlelight gradient inside panes
    const wGrad = wCtx.createRadialGradient(
      win.x + win.w * 0.5,
      win.y + win.h * 0.55,
      4,
      win.x + win.w * 0.5,
      win.y + win.h * 0.55,
      win.w * 0.72,
    );
    wGrad.addColorStop(0, '#fff2c2');
    wGrad.addColorStop(0.55, '#ffbb52');
    wGrad.addColorStop(1, '#d97a26');

    wCtx.fillStyle = wGrad;
    wCtx.fillRect(win.x, win.y, win.w, win.h);

    eCtx.fillStyle = wGrad;
    eCtx.fillRect(win.x, win.y, win.w, win.h);

    // Mullion crossbars (dark on both wall and emissive)
    const drawCross = (ctx: CanvasRenderingContext2D, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(win.x + win.w * 0.5 - 2.5, win.y, 5, win.h);
      ctx.fillRect(win.x, win.y + win.h * 0.5 - 2.5, win.w, 5);
    };
    drawCross(wCtx, '#3e2313');
    drawCross(eCtx, '#000000');

    // Tiny snow sill under window
    wCtx.fillStyle = '#eef4fb';
    wCtx.fillRect(win.x - 7, win.y + win.h + 2, win.w + 14, 6);
  }

  return {
    wall: makeTexture(wallCanvas, 1, 1),
    emissive: makeTexture(emCanvas, 1, 1),
  };
}

function buildStoneTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#8b8379';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 24;
    for (let c = -1; c < 6; c++) {
      const x = c * 48 + offset;
      const y = r * rowH;
      const shade = 112 + (((r * 31 + c * 17) & 31) - 12);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 4})`;
      ctx.fillRect(x + 2, y + 2, 44, rowH - 4);
      // Frost highlight on top of stone block
      ctx.fillStyle = 'rgba(235, 242, 252, 0.16)';
      ctx.fillRect(x + 3, y + 2, 42, 3);
    }
  }

  return makeTexture(canvas, 2, 1);
}

function buildAwningTexture(primary: string, secondary: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const stripes = 8;
  const sw = 128 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? primary : secondary;
    ctx.fillRect(i * sw, 0, sw + 1, 128);
  }
  return makeTexture(canvas, 1, 1);
}

function buildIceRinkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
  grad.addColorStop(0, '#d8f1ff');
  grad.addColorStop(0.65, '#a8d8f4');
  grad.addColorStop(0.92, '#cde6f7');
  grad.addColorStop(1, '#eef6fc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate skate arcs across the ice
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.arc(
      128 + Math.cos(i * 1.1) * 32,
      128 + Math.sin(i * 1.7) * 26,
      24 + (i % 4) * 14,
      i * 0.4,
      i * 0.4 + Math.PI * 0.85,
    );
    ctx.stroke();
  }

  return makeTexture(canvas, 1, 1);
}

function buildSoftCircleTexture(innerColor: string, midColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, midColor);
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSnowflakeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  // Soft warm glow behind crystal
  const glow = ctx.createRadialGradient(64, 64, 2, 64, 64, 54);
  glow.addColorStop(0, 'rgba(255, 250, 232, 0.85)');
  glow.addColorStop(0.45, 'rgba(255, 238, 198, 0.35)');
  glow.addColorStop(1, 'rgba(255, 238, 198, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp 6-pointed crystalline snowflake
  ctx.save();
  ctx.translate(64, 64);
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.96)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -44);
    ctx.stroke();

    // Branch chevrons
    ctx.lineWidth = 2.2;
    for (const d of [18, 30]) {
      ctx.beginPath();
      ctx.moveTo(0, -d);
      ctx.lineTo(-10, -d - 9);
      ctx.moveTo(0, -d);
      ctx.lineTo(10, -d - 9);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBouleTextures(): BouleTextures {
  const walnut = buildWalnutTexture();
  const brass = buildBrassTexture();
  const chalet = buildChaletTextures();
  const stone = buildStoneTexture();
  const awningRed = buildAwningTexture('#b82a26', '#f7ede0');
  const awningGreen = buildAwningTexture('#245a3a', '#f7ede0');
  const iceRink = buildIceRinkTexture();
  const snowSparkle = buildSoftCircleTexture(
    'rgba(255, 252, 242, 1)',
    'rgba(255, 241, 212, 0.55)',
  );
  const snowflake = buildSnowflakeTexture();
  const bokeh = buildSoftCircleTexture(
    'rgba(255, 232, 178, 0.95)',
    'rgba(255, 195, 110, 0.42)',
  );

  const all = [
    walnut,
    brass,
    chalet.wall,
    chalet.emissive,
    stone,
    awningRed,
    awningGreen,
    iceRink,
    snowSparkle,
    snowflake,
    bokeh,
  ];

  return {
    walnut,
    brass,
    chaletWall: chalet.wall,
    chaletEmissive: chalet.emissive,
    stone,
    awningRed,
    awningGreen,
    iceRink,
    snowSparkle,
    snowflake,
    bokeh,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
