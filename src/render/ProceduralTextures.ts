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
  spiralGalaxy: THREE.CanvasTexture;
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

  // Deterministic pseudo-random helper for crisp repeatable cosmic skybox
  let seed = 133742;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Helper to paint a tilted pixel spiral galaxy onto any 2D canvas
  const drawSpiralGalaxy = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    tiltY: number,
    rot: number,
    coreColor: string,
    armColor: string,
    dustColor: string,
  ): void => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(1, tiltY);

    // Outer galactic halo
    const halo = ctx.createRadialGradient(0, 0, radius * 0.05, 0, 0, radius);
    halo.addColorStop(0, coreColor);
    halo.addColorStop(0.28, armColor);
    halo.addColorStop(0.68, dustColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Two logarithmic pixel spiral arms
    for (let arm = 0; arm < 2; arm += 1) {
      const baseAngle = arm * Math.PI;
      for (let i = 0; i < 160; i += 1) {
        const t = i / 160;
        const angle = baseAngle + t * 4.4 + (rand() - 0.5) * 0.45;
        const r = Math.pow(t, 0.85) * radius * (0.85 + rand() * 0.25);
        const px = Math.round(Math.cos(angle) * r);
        const py = Math.round(Math.sin(angle) * r);
        const sz = t < 0.2 ? 3 : rand() > 0.7 ? 2 : 1;
        ctx.fillStyle =
          t < 0.18
            ? 'rgba(255, 244, 214, 0.85)'
            : rand() > 0.35
              ? 'rgba(155, 214, 255, 0.55)'
              : 'rgba(255, 198, 145, 0.45)';
        ctx.fillRect(px, py, sz, sz);
      }
    }

    // Bright galactic core nucleus
    ctx.fillStyle = '#fff9e6';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.fillStyle = 'rgba(255, 224, 155, 0.7)';
    ctx.fillRect(-6, -2, 12, 4);
    ctx.fillRect(-2, -6, 4, 12);
    ctx.restore();
  };

  // Standalone transparent spiral galaxy billboard texture for 3D deep-space vistas
  const spiralGalaxy = makePixelTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    drawSpiralGalaxy(
      ctx,
      w * 0.5,
      h * 0.5,
      114,
      0.46,
      -0.35,
      'rgba(255, 232, 178, 0.85)',
      'rgba(92, 168, 240, 0.45)',
      'rgba(96, 62, 145, 0.22)',
    );
  });

  // High-detail 2048x1024 deep-space skybox inspired by reference visual direction
  const nebulaSky = makePixelTexture(2048, 1024, (ctx, w, h) => {
    // Deep slate-navy space base (clean contrast for bright ships, lasers & explosions)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#060a16');
    grad.addColorStop(0.28, '#091226');
    grad.addColorStop(0.52, '#0e1933');
    grad.addColorStop(0.75, '#0a1226');
    grad.addColorStop(1.0, '#050812');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sweeping diagonal galactic nebula river (steel blue + dusty violet + warm amber accents)
    const nebulae = [
      { cx: 340, cy: 460, rx: 420, ry: 170, rot: -0.26, c0: 'rgba(42, 104, 172, 0.38)', c1: 'rgba(20, 48, 92, 0.14)' },
      { cx: 680, cy: 390, rx: 360, ry: 145, rot: -0.22, c0: 'rgba(66, 138, 204, 0.34)', c1: 'rgba(38, 62, 128, 0.12)' },
      { cx: 1020, cy: 520, rx: 460, ry: 175, rot: 0.18, c0: 'rgba(92, 64, 142, 0.32)', c1: 'rgba(34, 48, 96, 0.12)' },
      { cx: 1380, cy: 440, rx: 380, ry: 150, rot: -0.32, c0: 'rgba(46, 118, 182, 0.36)', c1: 'rgba(18, 42, 84, 0.12)' },
      { cx: 1720, cy: 560, rx: 400, ry: 155, rot: 0.24, c0: 'rgba(116, 72, 124, 0.28)', c1: 'rgba(26, 38, 78, 0.10)' },
      // Warm dusty gold/amber nebula cores matching reference's subtle warm space dust
      { cx: 520, cy: 430, rx: 190, ry: 80, rot: -0.25, c0: 'rgba(196, 124, 68, 0.22)', c1: 'rgba(120, 68, 44, 0.05)' },
      { cx: 1240, cy: 495, rx: 220, ry: 88, rot: -0.15, c0: 'rgba(210, 136, 76, 0.20)', c1: 'rgba(128, 66, 52, 0.04)' },
      { cx: 1620, cy: 520, rx: 170, ry: 70, rot: 0.2, c0: 'rgba(92, 192, 232, 0.22)', c1: 'rgba(36, 98, 148, 0.04)' },
    ];

    for (const n of nebulae) {
      ctx.save();
      ctx.translate(n.cx, n.cy);
      ctx.rotate(n.rot);
      ctx.scale(1, n.ry / n.rx);
      const rg = ctx.createRadialGradient(0, 0, n.rx * 0.06, 0, 0, n.rx);
      rg.addColorStop(0, n.c0);
      rg.addColorStop(0.55, n.c1);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, n.rx, 0, Math.PI * 2);
      ctx.fill();

      // Pixel-dithered nebula wisps inside each cloud
      for (let i = 0; i < 140; i += 1) {
        const a = rand() * Math.PI * 2;
        const r = Math.pow(rand(), 0.7) * n.rx * 0.85;
        const px = Math.round(Math.cos(a) * r);
        const py = Math.round(Math.sin(a) * r);
        ctx.fillStyle = n.c0;
        ctx.fillRect(px, py, 4 + Math.floor(rand() * 8), 2 + Math.floor(rand() * 4));
      }
      ctx.restore();
    }

    // Embedded distant spiral & elliptical galaxies across the sky dome
    drawSpiralGalaxy(
      ctx,
      460,
      360,
      96,
      0.42,
      -0.4,
      'rgba(255, 234, 184, 0.82)',
      'rgba(104, 178, 245, 0.42)',
      'rgba(74, 58, 128, 0.16)',
    );
    drawSpiralGalaxy(
      ctx,
      1180,
      430,
      112,
      0.36,
      0.28,
      'rgba(255, 224, 168, 0.80)',
      'rgba(136, 186, 255, 0.38)',
      'rgba(128, 74, 146, 0.18)',
    );
    drawSpiralGalaxy(
      ctx,
      1680,
      380,
      74,
      0.52,
      -0.62,
      'rgba(235, 246, 255, 0.78)',
      'rgba(88, 172, 238, 0.36)',
      'rgba(48, 72, 132, 0.14)',
    );
    drawSpiralGalaxy(
      ctx,
      820,
      620,
      62,
      0.44,
      0.55,
      'rgba(255, 218, 174, 0.72)',
      'rgba(182, 126, 212, 0.32)',
      'rgba(66, 48, 108, 0.12)',
    );

    // Dense crisp fixed starfield (~2600 pinpoint stars)
    for (let i = 0; i < 2600; i += 1) {
      const sx = Math.floor(rand() * w);
      // Slight concentration toward the middle galactic plane
      const planeBias = rand() < 0.55 ? 0.5 + (rand() - 0.5) * 0.55 : rand();
      const sy = Math.floor(Math.max(4, Math.min(h - 4, planeBias * h)));
      const tier = rand();
      const hue = rand();
      ctx.fillStyle =
        hue < 0.14
          ? '#ffd8a8'
          : hue < 0.3
            ? '#a8e6ff'
            : hue < 0.38
              ? '#ffc2de'
              : tier > 0.85
                ? '#ffffff'
                : tier > 0.45
                  ? '#cbd8f0'
                  : '#7a8db0';

      if (tier > 0.986) {
        // Crisp 4-point pixel sparkle star
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
        ctx.fillRect(sx - 4, sy, 9, 1);
        ctx.fillRect(sx, sy - 4, 1, 9);
      } else if (tier > 0.92) {
        ctx.fillRect(sx, sy, 2, 2);
      } else {
        ctx.fillRect(sx, sy, 1, 1);
      }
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
    spiralGalaxy,
    toonGradient,
  };
}
