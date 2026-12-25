import * as THREE from 'three';

function makePixelTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function makeToonGradient(): THREE.DataTexture {
  // Brighter 4-band stepped cel-shading ramp so silhouettes never crush to black
  const colors = new Uint8Array([
    108, 114, 128, 255,
    162, 168, 180, 255,
    218, 222, 230, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export interface TexturePack {
  playerHull: THREE.CanvasTexture;
  enemyHull: THREE.CanvasTexture;
  capitalHull: THREE.CanvasTexture;
  asteroid: THREE.CanvasTexture;
  cockpitMetal: THREE.CanvasTexture;
  nebulaSky: THREE.CanvasTexture;
  planetBands: THREE.CanvasTexture;
  toonGradient: THREE.DataTexture;
}

export function createTexturePack(): TexturePack {
  const toonGradient = makeToonGradient();

  const playerHull = makePixelTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#dde6f2';
    ctx.fillRect(0, 0, w, h);

    // Subtle armor plate tonal variation
    ctx.fillStyle = '#cfdbe8';
    ctx.fillRect(0, 0, 64, 32);
    ctx.fillRect(64, 64, 64, 32);
    ctx.fillStyle = '#e7effa';
    ctx.fillRect(64, 0, 64, 32);
    ctx.fillRect(0, 96, 64, 32);

    // Crisp panel grid with shadow & highlight bevel
    ctx.fillStyle = '#8796aa';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    ctx.fillStyle = '#f8fbff';
    for (let y = 1; y < h; y += 16) ctx.fillRect(1, y, w - 1, 1);

    // Fine rivets
    ctx.fillStyle = '#6c7c91';
    for (let y = 3; y < h; y += 16) {
      for (let x = 3; x < w; x += 16) {
        ctx.fillRect(x, y, 1, 1);
        ctx.fillRect(x + 10, y, 1, 1);
        ctx.fillRect(x, y + 10, 1, 1);
        ctx.fillRect(x + 10, y + 10, 1, 1);
      }
    }

    // Accent squadron livery stripes + hazard ticks
    ctx.fillStyle = '#ef6a32';
    ctx.fillRect(0, 48, w, 10);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(0, 59, w, 3);
    ctx.fillStyle = '#2c3645';
    for (let x = 0; x < w; x += 12) ctx.fillRect(x, 48, 3, 2);

    // Cooling vents & maintenance hatches
    ctx.fillStyle = '#3c485a';
    ctx.fillRect(12, 12, 18, 10);
    ctx.fillRect(84, 84, 24, 14);
    ctx.fillStyle = '#202836';
    for (let y = 14; y < 21; y += 2) ctx.fillRect(14, y, 14, 1);
    for (let y = 86; y < 96; y += 2) ctx.fillRect(86, y, 20, 1);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(88, 102, 4, 3);
  });

  const enemyHull = makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#4e5870';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2d3444';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    ctx.fillStyle = '#6e7a99';
    ctx.fillRect(4, 4, 24, 12);
    ctx.fillRect(36, 20, 20, 16);

    ctx.fillStyle = '#ff384d';
    ctx.fillRect(0, 38, w, 4);
    ctx.fillStyle = '#ffa852';
    ctx.fillRect(0, 42, w, 1);
  });

  const capitalHull = makePixelTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#7b889c';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#4c5669';
      for (let i = 0; i < w; i += 8) {
        ctx.fillRect(0, i, w, 1);
        ctx.fillRect(i, 0, 1, h);
      }
      // Layered armor plating
      ctx.fillStyle = '#97a6be';
      ctx.fillRect(2, 2, 24, 10);
      ctx.fillRect(36, 18, 34, 12);
      ctx.fillRect(82, 66, 36, 20);
      ctx.fillRect(10, 86, 30, 18);
      ctx.fillStyle = '#647085';
      ctx.fillRect(68, 10, 28, 22);
      ctx.fillRect(18, 42, 44, 18);

      // Dense lit deck windows
      ctx.fillStyle = '#ffe8a3';
      for (let i = 0; i < 64; i += 1) {
        const wx = ((i * 23 + 7) % 120) + 4;
        const wy = ((i * 37 + 11) % 120) + 4;
        ctx.fillRect(wx, wy, 3, 1);
      }
      ctx.fillStyle = '#6cf0ff';
      for (let i = 0; i < 16; i += 1) {
        const wx = ((i * 41 + 13) % 116) + 6;
        const wy = ((i * 29 + 19) % 116) + 6;
        ctx.fillRect(wx, wy, 3, 1);
      }
    },
    true,
  );

  const asteroid = makePixelTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#6e655c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i += 1) {
      const px = (i * 13 + 3) % w;
      const py = (i * 17 + 7) % h;
      ctx.fillStyle = i % 3 === 0 ? '#91867b' : i % 3 === 1 ? '#453e38' : '#7a7066';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.fillStyle = '#2d2824';
    ctx.fillRect(6, 8, 6, 5);
    ctx.fillRect(20, 18, 7, 6);
  });

  const cockpitMetal = makePixelTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#222c3e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3d4f6b';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, 16, w, 2);
    ctx.fillStyle = '#151c29';
    ctx.fillRect(0, 14, w, 2);
    ctx.fillStyle = '#566d91';
    ctx.fillRect(4, 5, 6, 1);
    ctx.fillRect(18, 11, 5, 1);
    ctx.fillStyle = '#f2a93b';
    ctx.fillRect(2, 26, 4, 2);
    ctx.fillRect(10, 26, 4, 2);
    ctx.fillRect(18, 26, 4, 2);
  });

  // Vivid gas-giant planet texture so it reads clearly from across the sector
  const planetBands = makePixelTexture(128, 64, (ctx, w, h) => {
    const bands = [
      '#3a6ea5',
      '#5891c7',
      '#7cb4e0',
      '#4f7fb3',
      '#c79c78',
      '#e3c3a0',
      '#9b7365',
      '#5c8bbd',
      '#7ec2e6',
      '#476f9c',
      '#36557d',
      '#5882ab',
    ];
    for (let y = 0; y < h; y += 1) {
      const idx = Math.floor((y / h) * bands.length);
      ctx.fillStyle = bands[idx];
      ctx.fillRect(0, y, w, 1);
    }
    // Subtle pixel storm bands & speckles
    for (let i = 0; i < 240; i += 1) {
      const sx = (i * 23) % w;
      const sy = (i * 11) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(20,38,68,0.18)';
      ctx.fillRect(sx, sy, 6 + (i % 8), 1);
    }
    // Great eye storm oval
    ctx.fillStyle = '#f0a875';
    ctx.fillRect(44, 28, 22, 8);
    ctx.fillStyle = '#ffd9b0';
    ctx.fillRect(48, 30, 14, 4);
  });

  // Brighter deep-indigo / teal / magenta space skybox with fixed crisp stars
  const nebulaSky = makePixelTexture(1024, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#0f1633');
    grad.addColorStop(0.32, '#14244d');
    grad.addColorStop(0.55, '#251c4a');
    grad.addColorStop(0.78, '#16254a');
    grad.addColorStop(1.0, '#0c1229');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Rich painted pixel nebula belts
    const clouds = [
      { cx: 210, cy: 210, rx: 220, ry: 72, col: 'rgba(46, 142, 214, 0.36)' },
      { cx: 260, cy: 196, rx: 130, ry: 44, col: 'rgba(104, 214, 250, 0.28)' },
      { cx: 700, cy: 270, rx: 240, ry: 68, col: 'rgba(176, 68, 152, 0.32)' },
      { cx: 760, cy: 256, rx: 135, ry: 40, col: 'rgba(248, 132, 92, 0.24)' },
      { cx: 510, cy: 148, rx: 170, ry: 50, col: 'rgba(68, 110, 210, 0.32)' },
      { cx: 520, cy: 360, rx: 185, ry: 52, col: 'rgba(54, 168, 184, 0.22)' },
    ];
    for (const c of clouds) {
      for (let i = 0; i < 280; i += 1) {
        const a = i * 2.39996;
        const r = Math.sqrt(i / 280);
        const x = Math.round(c.cx + Math.cos(a) * c.rx * r);
        const y = Math.round(c.cy + Math.sin(a) * c.ry * r);
        ctx.fillStyle = c.col;
        ctx.fillRect(x, y, 8 + (i % 5) * 3, 4 + (i % 4) * 2);
      }
    }

    // Crisp fixed stars (multi-hue, subtle size hierarchy)
    for (let i = 0; i < 1100; i += 1) {
      const sx = (i * 173 + 29) % w;
      const sy = (i * 257 + 53) % h;
      const isBig = i % 31 === 0;
      const isMed = i % 11 === 0;
      ctx.fillStyle =
        i % 41 === 0
          ? '#ffd8a8'
          : i % 23 === 0
            ? '#a8f0ff'
            : i % 53 === 0
              ? '#ffb8dc'
              : isBig || isMed
                ? '#ffffff'
                : '#c8d8f5';
      const sz = isBig ? 2 : 1;
      ctx.fillRect(sx, sy, sz, sz);
    }
  });

  return {
    playerHull,
    enemyHull,
    capitalHull,
    asteroid,
    cockpitMetal,
    nebulaSky,
    planetBands,
    toonGradient,
  };
}
