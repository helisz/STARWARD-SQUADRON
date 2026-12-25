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

export interface TexturePack {
  playerHull: THREE.CanvasTexture;
  enemyHull: THREE.CanvasTexture;
  capitalHull: THREE.CanvasTexture;
  asteroid: THREE.CanvasTexture;
  cockpitMetal: THREE.CanvasTexture;
  nebulaSky: THREE.CanvasTexture;
}

export function createTexturePack(): TexturePack {
  const playerHull = makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#c8d2de';
    ctx.fillRect(0, 0, w, h);

    // Panel grid
    ctx.fillStyle = '#9aa8b8';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    // Subtle grime / rivets
    ctx.fillStyle = '#7e8c9c';
    for (let y = 2; y < h; y += 16) {
      for (let x = 2; x < w; x += 16) {
        ctx.fillRect(x, y, 1, 1);
        ctx.fillRect(x + 11, y, 1, 1);
        ctx.fillRect(x, y + 11, 1, 1);
        ctx.fillRect(x + 11, y + 11, 1, 1);
      }
    }

    // Accent racing stripes (amber / crimson original squadron livery)
    ctx.fillStyle = '#e0662e';
    ctx.fillRect(0, 24, w, 6);
    ctx.fillStyle = '#f2b84b';
    ctx.fillRect(0, 31, w, 2);

    // Dark maintenance hatches
    ctx.fillStyle = '#4c5868';
    ctx.fillRect(8, 8, 8, 6);
    ctx.fillRect(42, 42, 12, 8);
  });

  const enemyHull = makePixelTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#3b4252';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b303c';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    ctx.fillStyle = '#525b70';
    ctx.fillRect(4, 4, 24, 12);
    ctx.fillRect(36, 20, 20, 16);

    ctx.fillStyle = '#d93848';
    ctx.fillRect(0, 38, w, 4);
  });

  const capitalHull = makePixelTexture(
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#5f6978';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#48505e';
      for (let i = 0; i < w; i += 8) {
        ctx.fillRect(0, i, w, 1);
        ctx.fillRect(i, 0, 1, h);
      }
      // Armor blocks
      ctx.fillStyle = '#737f91';
      ctx.fillRect(2, 2, 12, 5);
      ctx.fillRect(18, 10, 20, 5);
      ctx.fillRect(42, 34, 18, 12);
      ctx.fillRect(6, 44, 16, 10);

      // Tiny lit windows
      ctx.fillStyle = '#ffe599';
      for (let i = 0; i < 18; i += 1) {
        const wx = ((i * 19 + 7) % 60) + 2;
        const wy = ((i * 29 + 11) % 60) + 2;
        ctx.fillRect(wx, wy, 2, 1);
      }
      ctx.fillStyle = '#6cf0ff';
      ctx.fillRect(12, 26, 2, 1);
      ctx.fillRect(48, 14, 2, 1);
    },
    true,
  );

  const asteroid = makePixelTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#4f4a45';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i += 1) {
      const px = (i * 13 + 3) % w;
      const py = (i * 17 + 7) % h;
      ctx.fillStyle = i % 3 === 0 ? '#69625c' : i % 3 === 1 ? '#36322f' : '#5b554e';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.fillStyle = '#262220';
    ctx.fillRect(6, 8, 6, 5);
    ctx.fillRect(20, 18, 7, 6);
  });

  const cockpitMetal = makePixelTexture(32, 32, (ctx, w, h) => {
    ctx.fillStyle = '#1e2430';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2c3546';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, 16, w, 2);
    ctx.fillStyle = '#141821';
    ctx.fillRect(0, 14, w, 2);
    ctx.fillStyle = '#f2a93b';
    ctx.fillRect(2, 26, 4, 2);
    ctx.fillRect(10, 26, 4, 2);
    ctx.fillRect(18, 26, 4, 2);
  });

  const nebulaSky = makePixelTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, w, h);

    // Subtle deep-space gradient bands
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#090b1d');
    grad.addColorStop(0.45, '#0b1429');
    grad.addColorStop(0.65, '#19122e');
    grad.addColorStop(1.0, '#04060d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Pixel nebula clouds (ordered clusters for spatial orientation)
    const clouds = [
      { cx: 120, cy: 112, rx: 95, ry: 28, col: 'rgba(34, 96, 152, 0.32)' },
      { cx: 150, cy: 108, rx: 58, ry: 18, col: 'rgba(62, 168, 212, 0.22)' },
      { cx: 360, cy: 140, rx: 105, ry: 26, col: 'rgba(130, 48, 112, 0.28)' },
      { cx: 390, cy: 136, rx: 60, ry: 16, col: 'rgba(224, 98, 72, 0.18)' },
      { cx: 260, cy: 76, rx: 70, ry: 18, col: 'rgba(42, 68, 148, 0.25)' },
    ];
    for (const c of clouds) {
      for (let i = 0; i < 160; i += 1) {
        const a = i * 2.39996;
        const r = Math.sqrt(i / 160);
        const x = Math.round(c.cx + Math.cos(a) * c.rx * r);
        const y = Math.round(c.cy + Math.sin(a) * c.ry * r);
        ctx.fillStyle = c.col;
        ctx.fillRect(x, y, 4 + (i % 4) * 2, 2 + (i % 3));
      }
    }

    // Crisp stars
    for (let i = 0; i < 420; i += 1) {
      const sx = (i * 73 + 19) % w;
      const sy = (i * 137 + 41) % h;
      const bright = i % 19 === 0;
      ctx.fillStyle =
        i % 29 === 0
          ? '#ffd7a1'
          : i % 17 === 0
            ? '#9be7ff'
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
  };
}
