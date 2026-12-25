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
  ctx.imageSmoothingEnabled = true;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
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

function makeDataCanvasTexture(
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
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface TexturePack {
  playerHull: THREE.CanvasTexture;
  playerBump: THREE.CanvasTexture;
  playerRoughness: THREE.CanvasTexture;
  enemyHull: THREE.CanvasTexture;
  enemyBump: THREE.CanvasTexture;
  capitalHull: THREE.CanvasTexture;
  capitalBump: THREE.CanvasTexture;
  asteroid: THREE.CanvasTexture;
  asteroidBump: THREE.CanvasTexture;
  cockpitMetal: THREE.CanvasTexture;
  cockpitBump: THREE.CanvasTexture;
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
    ctx.fillStyle = '#6d7b99';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#404a61';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);

    ctx.fillStyle = '#92a3c7';
    ctx.fillRect(4, 4, 24, 12);
    ctx.fillRect(36, 20, 20, 16);

    ctx.fillStyle = '#ff4d62';
    ctx.fillRect(0, 38, w, 4);
    ctx.fillStyle = '#ffc16e';
    ctx.fillRect(0, 42, w, 1);
  });

  const capitalHull = makePixelTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#9ba9bf';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#627087';
      for (let i = 0; i < w; i += 8) {
        ctx.fillRect(0, i, w, 1);
        ctx.fillRect(i, 0, 1, h);
      }
      // Layered armor plating
      ctx.fillStyle = '#bccbe0';
      ctx.fillRect(2, 2, 24, 10);
      ctx.fillRect(36, 18, 34, 12);
      ctx.fillRect(82, 66, 36, 20);
      ctx.fillRect(10, 86, 30, 18);
      ctx.fillStyle = '#8090a8';
      ctx.fillRect(68, 10, 28, 22);
      ctx.fillRect(18, 42, 44, 18);

      // Dense lit deck windows
      ctx.fillStyle = '#fff0b8';
      for (let i = 0; i < 64; i += 1) {
        const wx = ((i * 23 + 7) % 120) + 4;
        const wy = ((i * 37 + 11) % 120) + 4;
        ctx.fillRect(wx, wy, 3, 1);
      }
      ctx.fillStyle = '#8cf4ff';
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
    ctx.fillStyle = '#36445c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5a6f91';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, 16, w, 2);
    ctx.fillStyle = '#232e40';
    ctx.fillRect(0, 14, w, 2);
    ctx.fillStyle = '#7c96bd';
    ctx.fillRect(4, 5, 6, 1);
    ctx.fillRect(18, 11, 5, 1);
    ctx.fillStyle = '#ffbe4d';
    ctx.fillRect(2, 26, 4, 2);
    ctx.fillRect(10, 26, 4, 2);
    ctx.fillRect(18, 26, 4, 2);
  });

  // High-detail 512x256 realistic muted gas-giant texture (Saturn/ice-giant inspired, natural tones)
  const planetBands = makePixelTexture(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#49525e');
    grad.addColorStop(0.12, '#6c737d');
    grad.addColorStop(0.24, '#9b968a');
    grad.addColorStop(0.36, '#b8ae9c');
    grad.addColorStop(0.46, '#8f8679');
    grad.addColorStop(0.56, '#c4b8a3');
    grad.addColorStop(0.68, '#a39785');
    grad.addColorStop(0.8, '#73767d');
    grad.addColorStop(0.92, '#535a66');
    grad.addColorStop(1.0, '#3e4552');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Fine horizontal atmospheric shear bands & subtle cloud wisps
    let pSeed = 4419;
    const pr = () => {
      pSeed = (pSeed * 1664525 + 1013904223) >>> 0;
      return pSeed / 4294967296;
    };
    for (let y = 0; y < h; y += 2) {
      const alpha = 0.04 + pr() * 0.09;
      ctx.fillStyle = pr() > 0.5 ? `rgba(235, 228, 214, ${alpha})` : `rgba(42, 46, 56, ${alpha})`;
      ctx.fillRect(0, y, w, 1 + Math.floor(pr() * 2));
    }
    for (let i = 0; i < 650; i += 1) {
      const sx = Math.floor(pr() * w);
      const sy = Math.floor(pr() * h);
      const sw = 12 + Math.floor(pr() * 34);
      ctx.fillStyle = pr() > 0.48 ? 'rgba(238, 232, 218, 0.11)' : 'rgba(48, 52, 62, 0.12)';
      ctx.fillRect(sx, sy, sw, 1 + (i % 2));
    }

    // Subtle realistic anticyclone storm oval (muted warm sandstone)
    const stGrad = ctx.createRadialGradient(192, 138, 4, 192, 138, 32);
    stGrad.addColorStop(0, 'rgba(214, 192, 165, 0.65)');
    stGrad.addColorStop(0.55, 'rgba(168, 138, 114, 0.42)');
    stGrad.addColorStop(1, 'rgba(168, 138, 114, 0)');
    ctx.fillStyle = stGrad;
    ctx.save();
    ctx.translate(192, 138);
    ctx.scale(1.6, 0.72);
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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

    // Two logarithmic pixel spiral arms (brightened for clear deep-space visibility)
    for (let arm = 0; arm < 2; arm += 1) {
      const baseAngle = arm * Math.PI;
      for (let i = 0; i < 190; i += 1) {
        const t = i / 190;
        const angle = baseAngle + t * 4.4 + (rand() - 0.5) * 0.45;
        const r = Math.pow(t, 0.85) * radius * (0.85 + rand() * 0.25);
        const px = Math.round(Math.cos(angle) * r);
        const py = Math.round(Math.sin(angle) * r);
        const sz = t < 0.22 ? 3 : rand() > 0.62 ? 2 : 1;
        ctx.fillStyle =
          t < 0.2
            ? 'rgba(255, 249, 224, 0.96)'
            : rand() > 0.3
              ? 'rgba(176, 226, 255, 0.82)'
              : 'rgba(255, 214, 162, 0.72)';
        ctx.fillRect(px, py, sz, sz);
      }
    }

    // Bright galactic core nucleus
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = 'rgba(255, 234, 175, 0.9)';
    ctx.fillRect(-8, -2, 16, 4);
    ctx.fillRect(-2, -8, 4, 16);
    ctx.restore();
  };

  // Standalone transparent spiral galaxy billboard texture for 3D deep-space vistas
  const spiralGalaxy = makePixelTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    drawSpiralGalaxy(
      ctx,
      w * 0.5,
      h * 0.5,
      118,
      0.46,
      -0.35,
      'rgba(255, 244, 204, 1.0)',
      'rgba(122, 198, 255, 0.72)',
      'rgba(132, 88, 196, 0.38)',
    );
  });

  // High-contrast 2048x1024 deep-space skybox: true dark voids + localized galactic nebula band
  // (Crisp organic stars are rendered separately via 3D clustered THREE.Points to avoid spherical UV uniformity)
  const nebulaSky = makePixelTexture(2048, 1024, (ctx, w, h) => {
    // Deep cosmic black-navy base so empty space feels truly dark
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, w, h);

    // Subtle localized deep-space tint pools (non-uniform across sky)
    const pools = [
      { cx: 420, cy: 460, rx: 520, ry: 220, rot: -0.32, col: 'rgba(14, 30, 62, 0.55)' },
      { cx: 1220, cy: 540, rx: 560, ry: 240, rot: 0.24, col: 'rgba(22, 18, 52, 0.52)' },
      { cx: 1740, cy: 410, rx: 420, ry: 180, rot: -0.2, col: 'rgba(10, 26, 54, 0.48)' },
    ];
    for (const p of pools) {
      ctx.save();
      ctx.translate(p.cx, p.cy);
      ctx.rotate(p.rot);
      ctx.scale(1, p.ry / p.rx);
      const rg = ctx.createRadialGradient(0, 0, p.rx * 0.05, 0, 0, p.rx);
      rg.addColorStop(0, p.col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Localized sweeping nebula ribbons (leaving large dark voids elsewhere)
    const nebulae = [
      { cx: 360, cy: 470, rx: 360, ry: 130, rot: -0.34, c0: 'rgba(42, 114, 186, 0.42)', c1: 'rgba(16, 44, 88, 0.14)' },
      { cx: 640, cy: 380, rx: 280, ry: 105, rot: -0.28, c0: 'rgba(72, 152, 218, 0.36)', c1: 'rgba(32, 58, 120, 0.10)' },
      { cx: 1120, cy: 530, rx: 390, ry: 145, rot: 0.22, c0: 'rgba(102, 64, 156, 0.36)', c1: 'rgba(28, 38, 86, 0.12)' },
      { cx: 1460, cy: 465, rx: 300, ry: 115, rot: -0.35, c0: 'rgba(46, 126, 192, 0.36)', c1: 'rgba(14, 36, 74, 0.10)' },
      // Warm amber cosmic dust pockets
      { cx: 510, cy: 425, rx: 165, ry: 66, rot: -0.3, c0: 'rgba(208, 128, 66, 0.28)', c1: 'rgba(110, 56, 36, 0.05)' },
      { cx: 1250, cy: 505, rx: 190, ry: 72, rot: 0.16, c0: 'rgba(218, 142, 74, 0.25)', c1: 'rgba(116, 58, 44, 0.04)' },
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

      // Pixel-dithered nebula wisps
      for (let i = 0; i < 120; i += 1) {
        const a = rand() * Math.PI * 2;
        const r = Math.pow(rand(), 0.75) * n.rx * 0.85;
        const px = Math.round(Math.cos(a) * r);
        const py = Math.round(Math.sin(a) * r);
        ctx.fillStyle = n.c0;
        ctx.fillRect(px, py, 4 + Math.floor(rand() * 8), 2 + Math.floor(rand() * 4));
      }
      ctx.restore();
    }

    // Dark cosmic dust rifts cutting across nebula bands for realistic dramatic contrast
    const rifts = [
      { cx: 470, cy: 455, rx: 180, ry: 34, rot: -0.32 },
      { cx: 1180, cy: 515, rx: 220, ry: 38, rot: 0.2 },
      { cx: 860, cy: 310, rx: 260, ry: 140, rot: 0.1 },
      { cx: 180, cy: 760, rx: 290, ry: 160, rot: -0.15 },
    ];
    for (const rf of rifts) {
      ctx.save();
      ctx.translate(rf.cx, rf.cy);
      ctx.rotate(rf.rot);
      ctx.scale(1, rf.ry / rf.rx);
      const rg = ctx.createRadialGradient(0, 0, rf.rx * 0.08, 0, 0, rf.rx);
      rg.addColorStop(0, 'rgba(2, 4, 9, 0.88)');
      rg.addColorStop(0.65, 'rgba(2, 4, 9, 0.45)');
      rg.addColorStop(1, 'rgba(2, 4, 9, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, rf.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Embedded distant spiral galaxies
    drawSpiralGalaxy(
      ctx,
      460,
      360,
      96,
      0.42,
      -0.4,
      'rgba(255, 234, 184, 0.84)',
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
      'rgba(255, 224, 168, 0.82)',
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
  });

  // --- Ace Combat Procedural PBR Bump & Roughness Maps ---
  const playerBump = makeDataCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    // Subtle raised panel blocks
    ctx.fillStyle = '#929292';
    ctx.fillRect(0, 0, 64, 32);
    ctx.fillRect(64, 64, 64, 32);
    // Recessed panel seams
    ctx.fillStyle = '#282828';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);
    // Fine rivets
    ctx.fillStyle = '#c8c8c8';
    for (let y = 3; y < h; y += 16) {
      for (let x = 3; x < w; x += 16) {
        ctx.fillRect(x, y, 1, 1);
        ctx.fillRect(x + 10, y, 1, 1);
        ctx.fillRect(x, y + 10, 1, 1);
        ctx.fillRect(x + 10, y + 10, 1, 1);
      }
    }
    // Deep cooling louvers
    ctx.fillStyle = '#181818';
    for (let y = 14; y < 21; y += 2) ctx.fillRect(14, y, 14, 1);
    for (let y = 86; y < 96; y += 2) ctx.fillRect(86, y, 20, 1);
  });

  const playerRoughness = makeDataCanvasTexture(128, 128, (ctx, w, h) => {
    // Base satin tactical composite/metal (~0.42 roughness)
    ctx.fillStyle = '#6c6c6c';
    ctx.fillRect(0, 0, w, h);
    // Glossy painted livery stripe
    ctx.fillStyle = '#424242';
    ctx.fillRect(0, 48, w, 14);
    // Matte weathered exhaust & maintenance vents
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(12, 12, 18, 10);
    ctx.fillRect(84, 84, 24, 14);
    // Panel seam dirt traps
    ctx.fillStyle = '#c8c8c8';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);
    // Subtle high-speed airflow streaks
    ctx.fillStyle = '#565656';
    for (let i = 0; i < 40; i += 1) {
      ctx.fillRect((i * 19) % w, (i * 29) % h, 2, 14);
    }
  });

  const enemyBump = makeDataCanvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9c9c9c';
    ctx.fillRect(4, 4, 24, 12);
    ctx.fillRect(36, 20, 20, 16);
    ctx.fillStyle = '#222222';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, h);
  });

  const capitalBump = makeDataCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#a8a8a8';
      ctx.fillRect(2, 2, 24, 10);
      ctx.fillRect(36, 18, 34, 12);
      ctx.fillRect(82, 66, 36, 20);
      ctx.fillRect(10, 86, 30, 18);
      ctx.fillStyle = '#555555';
      ctx.fillRect(68, 10, 28, 22);
      ctx.fillRect(18, 42, 44, 18);
      ctx.fillStyle = '#1e1e1e';
      for (let i = 0; i < w; i += 8) {
        ctx.fillRect(0, i, w, 1);
        ctx.fillRect(i, 0, 1, h);
      }
    },
    true,
  );

  const asteroidBump = makeDataCanvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#7f7f7f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i += 1) {
      const px = (i * 17 + 5) % w;
      const py = (i * 23 + 11) % h;
      ctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#4a4a4a';
      ctx.fillRect(px, py, 3, 3);
    }
    ctx.fillStyle = '#202020';
    ctx.fillRect(12, 16, 10, 8);
    ctx.fillRect(38, 34, 12, 10);
  });

  const cockpitBump = makeDataCanvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b4b4b4';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillRect(0, 32, w, 4);
    ctx.fillStyle = '#262626';
    ctx.fillRect(0, 28, w, 4);
    ctx.fillStyle = '#dcdcdc';
    for (let x = 6; x < w; x += 12) {
      ctx.fillRect(x, 8, 2, 2);
      ctx.fillRect(x, 40, 2, 2);
    }
  });

  return {
    playerHull,
    playerBump,
    playerRoughness,
    enemyHull,
    enemyBump,
    capitalHull,
    capitalBump,
    asteroid,
    asteroidBump,
    cockpitMetal,
    cockpitBump,
    nebulaSky,
    planetBands,
    spiralGalaxy,
    toonGradient,
  };
}
