import * as THREE from 'three';

export interface BastionTextures {
  grass: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  cliff: THREE.CanvasTexture;
  timberWall: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  brass: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createBastionTextures(): BastionTextures {
  // 1. Lush sunlit meadow grass
  const [grassC, gCtx] = makeCanvas(256, 256);
  const randG = seededRand(101);
  gCtx.fillStyle = '#6ea847';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = randG() * 256;
    const y = randG() * 256;
    const r = 6 + randG() * 22;
    gCtx.fillStyle = randG() > 0.45 ? 'rgba(136, 186, 76, 0.24)' : 'rgba(72, 126, 46, 0.22)';
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  for (let i = 0; i < 650; i++) {
    const x = randG() * 256;
    const y = randG() * 256;
    gCtx.strokeStyle = randG() > 0.5 ? 'rgba(164, 212, 98, 0.4)' : 'rgba(65, 114, 42, 0.35)';
    gCtx.lineWidth = 1.4;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + (randG() - 0.5) * 4, y - 5 - randG() * 5);
    gCtx.stroke();
  }
  // Tiny sunlit meadow daisies/buttercups
  for (let i = 0; i < 36; i++) {
    const x = randG() * 256;
    const y = randG() * 256;
    gCtx.fillStyle = randG() > 0.4 ? '#f7e67b' : '#fffdf2';
    gCtx.beginPath();
    gCtx.arc(x, y, 1.8 + randG() * 1.1, 0, Math.PI * 2);
    gCtx.fill();
  }
  const grass = finalizeTexture(grassC, 4, 4);

  // 2. Warm cobblestone road
  const [cobbleC, cCtx] = makeCanvas(256, 256);
  const randC = seededRand(202);
  cCtx.fillStyle = '#8d8373';
  cCtx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 3;
      const y = r * rh + 3;
      const w = cw - 6;
      const h = rh - 6;
      const shade = 176 + Math.floor((randC() - 0.5) * 34);
      const warm = Math.floor((randC() - 0.5) * 14);
      cCtx.fillStyle = `rgb(${shade + warm + 10}, ${shade + warm + 4}, ${shade - 4})`;
      cCtx.beginPath();
      cCtx.roundRect(x, y, w, h, 7);
      cCtx.fill();
      cCtx.strokeStyle = 'rgba(84, 74, 62, 0.55)';
      cCtx.lineWidth = 2;
      cCtx.stroke();
      // Top bevel highlight
      cCtx.fillStyle = 'rgba(255, 250, 238, 0.25)';
      cCtx.fillRect(x + 4, y + 3, w - 8, 4);
    }
  }
  const cobble = finalizeTexture(cobbleC, 2, 10);

  // 3. Medieval stone brickwork
  const [stoneC, sCtx] = makeCanvas(256, 256);
  const randS = seededRand(303);
  sCtx.fillStyle = '#7c7870';
  sCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      const x = c * 64 + off;
      const v = 148 + Math.floor((randS() - 0.5) * 30);
      sCtx.fillStyle = `rgb(${v + 8}, ${v + 4}, ${v - 4})`;
      sCtx.fillRect(x + 2, y + 2, 60, 28);
      sCtx.fillStyle = 'rgba(255, 248, 232, 0.16)';
      sCtx.fillRect(x + 2, y + 2, 60, 4);
      sCtx.fillStyle = 'rgba(42, 38, 34, 0.24)';
      sCtx.fillRect(x + 2, y + 26, 60, 4);
    }
  }
  const stone = finalizeTexture(stoneC, 2, 2);

  // 4. Layered floating island cliff rock
  const [cliffC, clCtx] = makeCanvas(256, 256);
  const randCl = seededRand(404);
  clCtx.fillStyle = '#736c61';
  clCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const y = randCl() * 256;
    const h = 8 + randCl() * 26;
    const v = 98 + Math.floor((randCl() - 0.5) * 42);
    clCtx.fillStyle = `rgb(${v + 12}, ${v + 5}, ${v - 4})`;
    clCtx.fillRect(0, y, 256, h);
  }
  for (let i = 0; i < 70; i++) {
    const x = randCl() * 256;
    const y = randCl() * 256;
    clCtx.strokeStyle = 'rgba(46, 40, 34, 0.42)';
    clCtx.lineWidth = 2 + randCl() * 2.5;
    clCtx.beginPath();
    clCtx.moveTo(x, y);
    clCtx.lineTo(x + (randCl() - 0.5) * 28, y + 18 + randCl() * 34);
    clCtx.stroke();
  }
  const cliff = finalizeTexture(cliffC, 3, 2);

  // 5. Half-timbered cream plaster & dark oak beams
  const [timberC, tCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#efe0c0';
  tCtx.fillRect(0, 0, 256, 256);
  // Subtle plaster grain
  const randT = seededRand(505);
  for (let i = 0; i < 200; i++) {
    tCtx.fillStyle = randT() > 0.5 ? 'rgba(205, 182, 142, 0.25)' : 'rgba(255, 250, 236, 0.25)';
    tCtx.fillRect(randT() * 256, randT() * 256, 12, 8);
  }
  // Oak beams
  tCtx.fillStyle = '#5d3b22';
  tCtx.fillRect(0, 0, 256, 20);
  tCtx.fillRect(0, 118, 256, 20);
  tCtx.fillRect(0, 236, 256, 20);
  tCtx.fillRect(0, 0, 20, 256);
  tCtx.fillRect(118, 0, 20, 256);
  tCtx.fillRect(236, 0, 20, 256);
  // Diagonal braces
  tCtx.strokeStyle = '#5d3b22';
  tCtx.lineWidth = 14;
  tCtx.beginPath();
  tCtx.moveTo(20, 118);
  tCtx.lineTo(118, 20);
  tCtx.moveTo(236, 118);
  tCtx.lineTo(138, 20);
  tCtx.stroke();
  // Warm mullioned window in lower panel
  tCtx.fillStyle = '#ffcf73';
  tCtx.fillRect(42, 152, 54, 62);
  tCtx.fillStyle = '#fff0b8';
  tCtx.fillRect(48, 158, 20, 24);
  tCtx.strokeStyle = '#472a15';
  tCtx.lineWidth = 6;
  tCtx.strokeRect(42, 152, 54, 62);
  tCtx.beginPath();
  tCtx.moveTo(69, 152);
  tCtx.lineTo(69, 214);
  tCtx.moveTo(42, 183);
  tCtx.lineTo(96, 183);
  tCtx.stroke();
  const timberWall = finalizeTexture(timberC, 1, 1);

  // 6. Terracotta roof shingles
  const [roofC, rCtx] = makeCanvas(256, 256);
  const randR = seededRand(606);
  rCtx.fillStyle = '#b44d2e';
  rCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 10; r++) {
    const y = r * 26;
    const off = (r % 2) * 16;
    for (let c = -1; c < 10; c++) {
      const x = c * 32 + off;
      const shift = Math.floor((randR() - 0.5) * 26);
      rCtx.fillStyle = `rgb(${184 + shift}, ${76 + Math.floor(shift * 0.5)}, ${46 + Math.floor(shift * 0.3)})`;
      rCtx.beginPath();
      rCtx.roundRect(x + 2, y + 2, 28, 22, [4, 4, 10, 10]);
      rCtx.fill();
      rCtx.strokeStyle = 'rgba(72, 22, 12, 0.42)';
      rCtx.lineWidth = 1.6;
      rCtx.stroke();
    }
  }
  const roofTile = finalizeTexture(roofC, 2, 2);

  // 7. Wood planks (bridges, railings, windmills)
  const [woodC, wCtx] = makeCanvas(256, 256);
  const randW = seededRand(707);
  wCtx.fillStyle = '#8b5e36';
  wCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    const v = Math.floor((randW() - 0.5) * 24);
    wCtx.fillStyle = `rgb(${144 + v}, ${96 + Math.floor(v * 0.7)}, ${56 + Math.floor(v * 0.4)})`;
    wCtx.fillRect(0, y + 1, 256, 29);
    wCtx.fillStyle = 'rgba(42, 24, 12, 0.55)';
    wCtx.fillRect(0, y + 30, 256, 2);
    for (let g = 0; g < 6; g++) {
      wCtx.strokeStyle = 'rgba(65, 38, 18, 0.2)';
      wCtx.lineWidth = 1;
      wCtx.beginPath();
      wCtx.moveTo(0, y + 5 + g * 4);
      wCtx.lineTo(256, y + 6 + g * 4 + (randW() - 0.5) * 3);
      wCtx.stroke();
    }
  }
  const woodPlank = finalizeTexture(woodC, 1, 2);

  // 8. Brushed steampunk copper-brass plate with rivets
  const [brassC, bCtx] = makeCanvas(256, 256);
  const gradB = bCtx.createLinearGradient(0, 0, 256, 256);
  gradB.addColorStop(0, '#d89b4c');
  gradB.addColorStop(0.45, '#b67432');
  gradB.addColorStop(0.75, '#e2ab5c');
  gradB.addColorStop(1, '#8c5422');
  bCtx.fillStyle = gradB;
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    bCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 185, 0.08)' : 'rgba(55, 28, 8, 0.08)';
    bCtx.fillRect(0, i * 1.6, 256, 1);
  }
  bCtx.strokeStyle = 'rgba(52, 28, 10, 0.45)';
  bCtx.lineWidth = 4;
  bCtx.strokeRect(4, 4, 248, 248);
  const rivetPos = [18, 238];
  for (const rx of rivetPos) {
    for (const ry of rivetPos) {
      bCtx.fillStyle = '#5c3312';
      bCtx.beginPath();
      bCtx.arc(rx + 2, ry + 2, 6, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.fillStyle = '#f2c478';
      bCtx.beginPath();
      bCtx.arc(rx, ry, 5.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  const brass = finalizeTexture(brassC, 1, 1);

  // 9. Warm sunlit sky dome gradient
  const [skyC, skCtx] = makeCanvas(64, 512);
  const skyGrad = skCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#4f92d6');
  skyGrad.addColorStop(0.32, '#80bee8');
  skyGrad.addColorStop(0.56, '#c2e2f6');
  skyGrad.addColorStop(0.74, '#f3ebd8');
  skyGrad.addColorStop(0.88, '#e8dbc9');
  skyGrad.addColorStop(1.0, '#c8d8e8');
  skCtx.fillStyle = skyGrad;
  skCtx.fillRect(0, 0, 64, 512);
  const sky = finalizeTexture(skyC, 1, 1);
  sky.wrapS = THREE.ClampToEdgeWrapping;
  sky.wrapT = THREE.ClampToEdgeWrapping;

  const all = [grass, cobble, stone, cliff, timberWall, roofTile, woodPlank, brass, sky];
  return {
    grass,
    cobble,
    stone,
    cliff,
    timberWall,
    roofTile,
    woodPlank,
    brass,
    sky,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
