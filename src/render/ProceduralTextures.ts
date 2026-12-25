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

  const playerHull = makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#dce5f0';
    ctx.fillRect(0, 0, w, h);

    // Panel grid with crisp shadow & highlight bevel
    ctx.fillStyle = '#8b99ab';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    ctx.fillStyle = '#f5f9ff';
    for (let y = 1; y < h; y += 16) ctx.fillRect(1, y, w - 1, 1);

    // Rivets
    ctx.fillStyle = '#6f7e91';
    for (let y = 3; y < h; y += 16) {
      for (let x = 3; x < w; x += 16) {
        ctx.fillRect(x, y, 1, 1);
        ctx.fillRect(x + 10, y, 1, 1);
        ctx.fillRect(x, y + 10, 1, 1);
        ctx.fillRect(x + 10, y + 10, 1, 1);
      }
    }

    // Accent squadron livery stripes
    ctx.fillStyle = '#ef6a32';
    ctx.fillRect(0, 24, w, 6);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(0, 31, w, 2);

    // Maintenance hatches + sensor light
    ctx.fillStyle = '#404c5c';
    ctx.fillRect(8, 8, 8, 6);
    ctx.fillRect(42, 42, 12, 8);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(44, 44, 2, 2);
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
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#758296';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#495264';
      for (let i = 0; i < w; i += 8) {
        ctx.fillRect(0, i, w, 1);
        ctx.fillRect(i, 0, 1, h);
      }
      ctx.fillStyle = '#92a0b8';
      ctx.fillRect(2, 2, 12, 5);
      ctx.fillRect(18, 10, 20, 5);
      ctx.fillRect(42, 34, 18, 12);
      ctx.fillRect(6, 44, 16, 10);

      // Crisp lit windows
      ctx.fillStyle = '#ffe599';
      for (let i = 0; i < 20; i += 1) {
        const wx = ((i * 19 + 7) % 60) + 2;
        const wy = ((i * 29 + 11) % 60) + 2;
        ctx.fillRect(wx, wy, 2, 1);
      }
      ctx.fillStyle = '#6cf0ff';
      ctx.fillRect(12, 26, 2, 1);
      ctx.fillRect(48, 14, 2, 1);
      ctx.fillRect(30, 50, 2, 1);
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
