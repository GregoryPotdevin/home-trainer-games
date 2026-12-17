import * as THREE from 'three';

export interface SantaRushTextures {
  candyCane: THREE.CanvasTexture;
  snowRoad: THREE.CanvasTexture;
  woodSlats: THREE.CanvasTexture;
  chaletCream: THREE.CanvasTexture;
  chaletWarm: THREE.CanvasTexture;
  chaletFrost: THREE.CanvasTexture;
  warmWindow: THREE.CanvasTexture;
  awningStripe: THREE.CanvasTexture;
  safeArchBanner: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  return [canvas, ctx];
}

function createCandyCaneTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#fff9f5';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#d9212a';
  const stripeW = 32;
  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(-Math.PI / 4);
  for (let x = -320; x < 320; x += stripeW * 2) {
    ctx.fillRect(x, -320, stripeW, 640);
  }
  ctx.restore();

  // Subtle sheen highlight along edges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(-Math.PI / 4);
  for (let x = -320; x < 320; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x + 2, -320);
    ctx.lineTo(x + 2, 320);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(2, 4);
  return tex;
}

function createSnowRoadTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Soft snow-covered cobble base in twilight cool periwinkle-white
  const bg = ctx.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0, '#eef4ff');
  bg.addColorStop(0.14, '#dbe7f8');
  bg.addColorStop(0.5, '#cbd9ee');
  bg.addColorStop(0.86, '#dbe7f8');
  bg.addColorStop(1, '#eef4ff');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle snow-dusted cobblestone hints beneath the snow
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const offset = (row % 2) * 20;
    for (let col = 0; col < 14; col++) {
      const x = col * 38 + offset;
      ctx.fillStyle =
        (row + col) % 3 === 0
          ? 'rgba(136, 158, 192, 0.22)'
          : 'rgba(164, 184, 214, 0.16)';
      ctx.beginPath();
      ctx.roundRect(x, y + 3, 32, 24, 6);
      ctx.fill();
    }
  }

  // Soft powdery snow blanket overlay
  const snowOverlay = ctx.createLinearGradient(0, 0, 512, 0);
  snowOverlay.addColorStop(0, 'rgba(248, 252, 255, 0.92)');
  snowOverlay.addColorStop(0.18, 'rgba(232, 242, 255, 0.52)');
  snowOverlay.addColorStop(0.5, 'rgba(220, 232, 248, 0.34)');
  snowOverlay.addColorStop(0.82, 'rgba(232, 242, 255, 0.52)');
  snowOverlay.addColorStop(1, 'rgba(248, 252, 255, 0.92)');
  ctx.fillStyle = snowOverlay;
  ctx.fillRect(0, 0, 512, 512);

  // Cargo trike tire tracks (center front wheel + dual rear tracks)
  const tracks = [184, 256, 328];
  for (const tx of tracks) {
    const grad = ctx.createLinearGradient(tx - 16, 0, tx + 16, 0);
    grad.addColorStop(0, 'rgba(132, 156, 192, 0)');
    grad.addColorStop(0.35, 'rgba(122, 146, 184, 0.42)');
    grad.addColorStop(0.5, 'rgba(104, 128, 168, 0.52)');
    grad.addColorStop(0.65, 'rgba(122, 146, 184, 0.42)');
    grad.addColorStop(1, 'rgba(132, 156, 192, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - 16, 0, 32, 512);

    // Subtle tread marks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    for (let y = 0; y < 512; y += 16) {
      ctx.fillRect(tx - 5, y, 10, 4);
    }
  }

  // Sparkling snow dots
  for (let i = 0; i < 320; i++) {
    const sx = (i * 97) % 512;
    const sy = (i * 173) % 512;
    const r = (i % 3) + 0.8;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(218,234,255,0.5)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1, 3);
  return tex;
}

function createWoodSlatsTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b522a';
  ctx.fillRect(0, 0, 256, 256);

  const slatH = 42;
  for (let i = 0; i < 7; i++) {
    const y = i * slatH;
    ctx.fillStyle = i % 2 === 0 ? '#9c5d30' : '#854d25';
    ctx.fillRect(0, y + 2, 256, slatH - 4);

    // Wood grain lines
    ctx.strokeStyle = 'rgba(60, 28, 10, 0.24)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 3; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 10 + g * 10);
      ctx.bezierCurveTo(80, y + 6 + g * 10, 170, y + 14 + g * 10, 256, y + 10 + g * 10);
      ctx.stroke();
    }

    // Dark seam between slats
    ctx.fillStyle = '#4a2611';
    ctx.fillRect(0, y, 256, 3);
  }

  // Corner iron rivets
  ctx.fillStyle = '#3b2c26';
  for (let i = 0; i < 6; i++) {
    const y = i * slatH + 21;
    ctx.beginPath();
    ctx.arc(16, y, 4, 0, Math.PI * 2);
    ctx.arc(240, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChaletWallTexture(baseColor: string, beamColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle warm plaster noise
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(90,60,30,0.05)';
    ctx.fillRect((i * 53) % 256, (i * 89) % 256, 14, 10);
  }

  // Half-timbered Alpine beams
  ctx.fillStyle = beamColor;
  // Horizontal beams
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 120, 256, 16);
  ctx.fillRect(0, 240, 256, 16);
  // Vertical beams
  ctx.fillRect(0, 0, 16, 256);
  ctx.fillRect(120, 0, 16, 256);
  ctx.fillRect(240, 0, 16, 256);

  // Diagonal corner braces
  ctx.strokeStyle = beamColor;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(14, 124);
  ctx.lineTo(74, 16);
  ctx.moveTo(242, 124);
  ctx.lineTo(182, 16);
  ctx.moveTo(14, 244);
  ctx.lineTo(66, 134);
  ctx.moveTo(242, 244);
  ctx.lineTo(190, 134);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWarmWindowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 160);
  const grad = ctx.createRadialGradient(64, 80, 10, 64, 80, 92);
  grad.addColorStop(0, '#fff7cc');
  grad.addColorStop(0.55, '#ffd066');
  grad.addColorStop(1, '#e88b2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 160);

  // Wooden window frame & muntins
  ctx.strokeStyle = '#5a321a';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 116, 148);

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(64, 6);
  ctx.lineTo(64, 154);
  ctx.moveTo(6, 60);
  ctx.lineTo(122, 60);
  ctx.moveTo(6, 108);
  ctx.lineTo(122, 108);
  ctx.stroke();

  // Frosted snow corners on panes
  ctx.fillStyle = 'rgba(245, 252, 255, 0.55)';
  ctx.beginPath();
  ctx.arc(14, 148, 14, 0, Math.PI * 2);
  ctx.arc(114, 148, 14, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAwningTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  const stripeW = 32;
  for (let x = 0; x < 256; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#d82b33' : '#fff8f0';
    ctx.fillRect(x, 0, stripeW, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSafeArchBannerTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 256);

  // Deep festive emerald gradient pill
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#138a4b');
  bg.addColorStop(0.5, '#0f733d');
  bg.addColorStop(1, '#094e29');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(14, 14, 996, 228, 44);
  ctx.fill();

  // Warm golden double border
  ctx.strokeStyle = '#ffd86b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(18, 18, 988, 220, 40);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 248, 210, 0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(30, 30, 964, 196, 32);
  ctx.stroke();

  // Left & Right Elf badges
  const drawElfBadge = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    // Warm circle backdrop
    ctx.fillStyle = '#ffe599';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    // Rosy elf face
    ctx.fillStyle = '#ffcfb0';
    ctx.beginPath();
    ctx.arc(0, 12, 34, 0, Math.PI * 2);
    ctx.fill();
    // Pointy ears
    ctx.beginPath();
    ctx.moveTo(-32, 8);
    ctx.lineTo(-48, 2);
    ctx.lineTo(-30, 22);
    ctx.moveTo(32, 8);
    ctx.lineTo(48, 2);
    ctx.lineTo(30, 22);
    ctx.fill();
    // Pointy green elf hat
    ctx.fillStyle = '#22b14c';
    ctx.beginPath();
    ctx.moveTo(-38, -4);
    ctx.lineTo(38, -4);
    ctx.lineTo(4, -58);
    ctx.closePath();
    ctx.fill();
    // Red hat trim & gold bell
    ctx.fillStyle = '#e63946';
    ctx.fillRect(-38, -10, 76, 12);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(4, -56, 9, 0, Math.PI * 2);
    ctx.fill();
    // Cute eyes & big smile
    ctx.fillStyle = '#2b1d18';
    ctx.beginPath();
    ctx.arc(-12, 10, 4.5, 0, Math.PI * 2);
    ctx.arc(12, 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9c2c2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 18, 13, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
  };

  drawElfBadge(102, 128);
  drawElfBadge(922, 128);

  // Main title text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffdf2';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 10;
  ctx.font = '900 48px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ZONE SÛRE · RAVITAILLEMENT LUTINS', 512, 92);

  // Row of 5 glowing green downward arrows underneath!
  ctx.shadowColor = '#66ff99';
  ctx.shadowBlur = 16;
  const arrowXs = [312, 412, 512, 612, 712];
  for (const ax of arrowXs) {
    ctx.fillStyle = '#6dff9c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ax - 15, 146);
    ctx.lineTo(ax + 15, 146);
    ctx.lineTo(ax + 15, 178);
    ctx.lineTo(ax + 30, 178);
    ctx.lineTo(ax, 212);
    ctx.lineTo(ax - 30, 178);
    ctx.lineTo(ax - 15, 178);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.8, 'rgba(230, 244, 255, 0.25)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSantaRushTextures(): SantaRushTextures {
  const candyCane = createCandyCaneTexture();
  const snowRoad = createSnowRoadTexture();
  const woodSlats = createWoodSlatsTexture();
  const chaletCream = createChaletWallTexture('#ede2d0', '#5a3822');
  const chaletWarm = createChaletWallTexture('#e8ccb0', '#4f2f1c');
  const chaletFrost = createChaletWallTexture('#c6d6e2', '#4c382c');
  const warmWindow = createWarmWindowTexture();
  const awningStripe = createAwningTexture();
  const safeArchBanner = createSafeArchBannerTexture();
  const softParticle = createSoftParticleTexture();

  const all = [
    candyCane,
    snowRoad,
    woodSlats,
    chaletCream,
    chaletWarm,
    chaletFrost,
    warmWindow,
    awningStripe,
    safeArchBanner,
    softParticle,
  ];

  return {
    candyCane,
    snowRoad,
    woodSlats,
    chaletCream,
    chaletWarm,
    chaletFrost,
    warmWindow,
    awningStripe,
    safeArchBanner,
    softParticle,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
