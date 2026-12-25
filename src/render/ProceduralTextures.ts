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
  // Crisp 4-band stepped cel-shading ramp for retro arcade lighting
  const colors = new Uint8Array([
    68, 68, 68, 255,
    132, 132, 132, 255,
    198, 198, 198, 255,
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
  toonGradient: THREE.DataTexture;
}

export function createTexturePack(): TexturePack {
  const toonGradient = makeToonGradient();

  const playerHull = makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#d4dde8';
    ctx.fillRect(0, 0, w, h);

    // Panel grid with crisp shadow & highlight bevel
    ctx.fillStyle = '#8b99ab';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    ctx.fillStyle = '#edf3fa';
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

    // Accent racing stripes (amber / crimson original squadron livery)
    ctx.fillStyle = '#e0662e';
    ctx.fillRect(0, 24, w, 6);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(0, 31, w, 2);

    // Dark maintenance hatches + warning ticks
    ctx.fillStyle = '#404c5c';
    ctx.fillRect(8, 8, 8, 6);
    ctx.fillRect(42, 42, 12, 8);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(44, 44, 2, 2);
  });

  const enemyHull = makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#3e4659';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#252a36';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    ctx.fillStyle = '#5c6680';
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
      ctx.fillStyle = '#626d7f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3f4756';
      for (let i = 0; i < w; i += 8) {
        ctx.fillRect(0, i, w, 1);
        ctx.fillRect(i, 0, 1, h);
      }
      // Armor blocks & trench detailing
      ctx.fillStyle = '#7e8ba1';
      ctx.fillRect(2, 2, 12, 5);
      ctx.fillRect(18, 10, 20, 5);
      ctx.fillRect(42, 34, 18, 12);
      ctx.fillRect(6, 44, 16, 10);

      // Tiny lit windows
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
    ctx.fillStyle = '#575049';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i += 1) {
      const px = (i * 13 + 3) % w;
      const py = (i * 17 + 7) % h;
      ctx.fillStyle = i % 3 === 0 ? '#786e65' : i % 3 === 1 ? '#36322f' : '#635b52';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.fillStyle = '#262220';
    ctx.fillRect(6, 8, 6, 5);
    ctx.fillRect(20, 18, 7, 6);
  });

  const cockpitMetal = makePixelTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#1b2230';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#334157';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, 16, w, 2);
    ctx.fillStyle = '#111621';
    ctx.fillRect(0, 14, w, 2);
    // Subtle scratch / bevel highlights
    ctx.fillStyle = '#475a75';
    ctx.fillRect(4, 5, 6, 1);
    ctx.fillRect(18, 11, 5, 1);
    ctx.fillStyle = '#f2a93b';
    ctx.fillRect(2, 26, 4, 2);
    ctx.fillRect(10, 26, 4, 2);
    ctx.fillRect(18, 26, 4, 2);
  });

  const nebulaSky = makePixelTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#040712';
    ctx.fillRect(0, 0, w, h);

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#070a1c');
    grad.addColorStop(0.4, '#0c1833');
    grad.addColorStop(0.62, '#1d1336');
    grad.addColorStop(1.0, '#04060d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Richer nebula bands for crisp spatial orientation during rolls
    const clouds = [
      { cx: 120, cy: 112, rx: 105, ry: 30, col: 'rgba(38, 112, 178, 0.34)' },
      { cx: 150, cy: 106, rx: 62, ry: 18, col: 'rgba(72, 188, 232, 0.25)' },
      { cx: 360, cy: 140, rx: 115, ry: 28, col: 'rgba(148, 52, 126, 0.30)' },
      { cx: 392, cy: 135, rx: 64, ry: 17, col: 'rgba(235, 108, 72, 0.22)' },
      { cx: 260, cy: 76, rx: 78, ry: 20, col: 'rgba(48, 78, 168, 0.28)' },
    ];
    for (const c of clouds) {
      for (let i = 0; i < 190; i += 1) {
        const a = i * 2.39996;
        const r = Math.sqrt(i / 190);
        const x = Math.round(c.cx + Math.cos(a) * c.rx * r);
        const y = Math.round(c.cy + Math.sin(a) * c.ry * r);
        ctx.fillStyle = c.col;
        ctx.fillRect(x, y, 4 + (i % 4) * 2, 2 + (i % 3));
      }
    }

    // Crisp multi-hue stars
    for (let i = 0; i < 480; i += 1) {
      const sx = (i * 73 + 19) % w;
      const sy = (i * 137 + 41) % h;
      const bright = i % 17 === 0;
      ctx.fillStyle =
        i % 29 === 0
          ? '#ffd7a1'
          : i % 19 === 0
            ? '#9be7ff'
            : i % 37 === 0
              ? '#ff9ec7'
              : bright
                ? '#ffffff'
                : '#9aa8c4';
      ctx.fillRect(sx, sy, bright ? 2 : 1, bright ? 2 : 1);
    }
  });

  return {
    playerHull,
    enemyHull,
    capitalHull,
    asteroid,
    cockpitMetal,
    nebulaSky,
    toonGradient,
  };
}
