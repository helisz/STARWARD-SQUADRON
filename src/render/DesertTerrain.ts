import * as THREE from 'three';

export const DESERT_ARENA_X = 285;
export const DESERT_ARENA_Z = 285;
export const DESERT_MAX_ALT = 158;
export const DESERT_GROUND_CLEARANCE = 3.4;

/**
 * Deterministic rolling sand dune heightfield shared by both the terrain mesh
 * and gameplay physics (player crash/bounce, enemy altitude floor, boss clearance,
 * laser ground impacts, and player ground shadow).
 */
export function getDesertHeight(x: number, z: number): number {
  const base =
    Math.sin(x * 0.0115 + 0.4) * Math.cos(z * 0.0098 - 0.3) * 7.5 +
    Math.sin(x * 0.024 - z * 0.019) * 3.8 +
    Math.cos(x * 0.0065 + z * 0.0072 + 1.2) * 5.2;

  // Sharp wind-carved dune ridge feel
  const ridge = Math.abs(Math.sin(x * 0.014 + z * 0.008 + Math.sin(z * 0.009) * 1.4));
  const duneCrest = (1 - ridge) * 4.2;

  // Flatten slightly along the center approach corridor for clean spawn sightlines
  const centerDist = Math.hypot(x * 0.85, z * 0.55);
  const centerFlatten = Math.min(1, Math.max(0.28, centerDist / 160));

  // Rise into tall distant dunes outside the playable canyon perimeter
  const edgeX = Math.max(0, Math.abs(x) - 295);
  const edgeZ = Math.max(0, Math.abs(z) - 295);
  const edgeDist = Math.hypot(edgeX, edgeZ);
  const outerRise = Math.pow(Math.min(edgeDist, 420) / 420, 1.55) * 95;

  return -24 + (base + duneCrest) * centerFlatten + outerRise;
}

/** Generate a seamless rippled desert sand texture (512x512). */
export function createDesertSandTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfa06b';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const ripple =
        Math.sin(v * 20 + Math.sin(u * 2) * 1.4) * 0.5 +
        Math.sin(v * 40 + u * 3) * 0.18;
      const grain =
        Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const g = (grain - Math.floor(grain) - 0.5) * 10;

      const idx = (y * size + x) * 4;
      const shade = ripple * 14 + g;
      data[idx] = Math.max(0, Math.min(255, 212 + shade));
      data[idx + 1] = Math.max(0, Math.min(255, 166 + shade * 0.85));
      data[idx + 2] = Math.max(0, Math.min(255, 108 + shade * 0.65));
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate a warm Tatooine-style twin-sun daylight sky dome gradient texture. */
export function createDesertSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#729ec4'); // Zenith warm sky blue
  grad.addColorStop(0.26, '#a8b7c0'); // High dusty blue-beige
  grad.addColorStop(0.45, '#e2c299'); // Golden haze
  grad.addColorStop(0.56, '#ebd0a4'); // Bright sunlit horizon
  grad.addColorStop(0.68, '#d4ad7b'); // Below horizon sand bounce
  grad.addColorStop(1.0, '#9c7548');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit atmospheric glow bands near the horizon
  for (let i = 0; i < 6; i += 1) {
    const cx = w * (0.15 + i * 0.14);
    const cy = h * (0.42 + Math.sin(i * 1.9) * 0.04);
    const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 180 + (i % 2) * 80);
    rg.addColorStop(0, 'rgba(255, 240, 205, 0.22)');
    rg.addColorStop(1, 'rgba(255, 220, 160, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate a soft circular contact shadow texture for the player ship over sand. */
export function createGroundShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(54, 34, 16, 0.58)');
  g.addColorStop(0.45, 'rgba(54, 34, 16, 0.34)');
  g.addColorStop(0.75, 'rgba(54, 34, 16, 0.12)');
  g.addColorStop(1.0, 'rgba(54, 34, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/** Stratified sandstone texture for canyon cliffs and natural arches. */
function createSandstoneTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a4643a';
  ctx.fillRect(0, 0, size, size);

  const bands = ['#8f502b', '#b97848', '#7d4425', '#c98d59', '#9b5c34'];
  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = bands[Math.floor((y / 8) * 1.7 + Math.sin(y * 0.2) * 2 + 10) % bands.length];
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, y, size, 6 + (y % 5));
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface DesertEnvironment {
  group: THREE.Group;
  shadowMesh: THREE.Mesh;
  wreckAnchor: THREE.Group;
  sunPos: THREE.Vector3;
}

/** Builds the complete daylight desert canyon environment matching the reference visual style. */
export function buildDesertEnvironment(): DesertEnvironment {
  const group = new THREE.Group();
  const sunPos = new THREE.Vector3(-1650, 920, -2350);

  // 1. Daylight desert sky dome
  const skyTex = createDesertSkyTexture();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(5200, 32, 20),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  group.add(sky);

  // 2. Twin suns (primary larger upper-left sun, secondary smaller lower sun)
  const sunMatA = new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false });
  const sunA = new THREE.Mesh(new THREE.SphereGeometry(148, 24, 18), sunMatA);
  sunA.position.copy(sunPos);
  group.add(sunA);

  const haloMatA = new THREE.MeshBasicMaterial({
    color: 0xffd58f,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const haloA = new THREE.Mesh(new THREE.SphereGeometry(290, 20, 14), haloMatA);
  haloA.position.copy(sunPos);
  group.add(haloA);

  const sunBPos = new THREE.Vector3(-1240, 560, -2580);
  const sunB = new THREE.Mesh(
    new THREE.SphereGeometry(96, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xffe4ad, fog: false }),
  );
  sunB.position.copy(sunBPos);
  group.add(sunB);

  const haloB = new THREE.Mesh(
    new THREE.SphereGeometry(195, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0xffbf75,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  haloB.position.copy(sunBPos);
  group.add(haloB);

  // 3. Rolling sand dune terrain mesh
  const terrainSize = 1850;
  const segs = 120;
  const geo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color(0xb67d47);
  const cMid = new THREE.Color(0xd5a36b);
  const cHigh = new THREE.Color(0xe6c08a);
  const tmpC = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const vy = getDesertHeight(vx, vz);
    pos.setY(i, vy);

    const t = Math.max(0, Math.min(1, (vy + 26) / 36));
    if (t < 0.5) tmpC.lerpColors(cLow, cMid, t * 2);
    else tmpC.lerpColors(cMid, cHigh, (t - 0.5) * 2);
    colors[i * 3] = tmpC.r;
    colors[i * 3 + 1] = tmpC.g;
    colors[i * 3 + 2] = tmpC.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const sandTex = createDesertSandTexture();
  const terrain = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: sandTex,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  group.add(terrain);

  // 4. Canyon cliffs & rocky mesas ringing the combat corridor
  const rockTex = createSandstoneTexture();
  const rockMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    roughness: 0.92,
    metalness: 0.04,
  });

  const cliffGeo = new THREE.DodecahedronGeometry(1, 1);
  const cp = cliffGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i += 1) {
    const vx = cp.getX(i);
    const vy = cp.getY(i);
    const vz = cp.getZ(i);
    // Flatten tops & step ledges for sandstone cliff feel
    const step = 0.88 + 0.16 * Math.sin(vx * 3.1 + vz * 2.4) + 0.08 * Math.cos(vy * 6.0);
    cp.setXYZ(i, vx * step, vy * (vy > 0.3 ? 0.72 : 1.0) * step, vz * step);
  }
  cliffGeo.computeVertexNormals();

  // Place sculpted cliff clusters around the canyon walls (outside the main flight lane)
  const cliffPlacements: { x: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [
    // Left (west) canyon wall
    { x: -240, z: -110, sx: 62, sy: 48, sz: 54, ry: 0.3 },
    { x: -275, z: -20, sx: 58, sy: 56, sz: 62, ry: 1.1 },
    { x: -265, z: 95, sx: 68, sy: 52, sz: 58, ry: 2.2 },
    { x: -225, z: -210, sx: 70, sy: 44, sz: 50, ry: 0.7 },
    { x: -175, z: -275, sx: 60, sy: 42, sz: 46, ry: 1.8 },
    // Right (east) canyon wall
    { x: 245, z: -85, sx: 64, sy: 52, sz: 52, ry: 0.9 },
    { x: 270, z: 25, sx: 60, sy: 60, sz: 60, ry: 2.5 },
    { x: 260, z: 125, sx: 66, sy: 48, sz: 56, ry: 1.4 },
    { x: 235, z: 225, sx: 72, sy: 45, sz: 54, ry: 0.2 },
    // Rear (south) canyon ridge
    { x: -120, z: 295, sx: 75, sy: 44, sz: 52, ry: 0.5 },
    { x: 110, z: 305, sx: 80, sy: 46, sz: 56, ry: 2.1 },
    // Distant rock spires
    { x: -340, z: -310, sx: 75, sy: 62, sz: 68, ry: 0.6 },
    { x: 350, z: -250, sx: 70, sy: 54, sz: 64, ry: 1.9 },
  ];

  const cliffMesh = new THREE.InstancedMesh(cliffGeo, rockMat, cliffPlacements.length);
  const dummy = new THREE.Object3D();
  cliffPlacements.forEach((c, idx) => {
    const gy = getDesertHeight(c.x, c.z);
    dummy.position.set(c.x, gy + c.sy * 0.32, c.z);
    dummy.rotation.set(0, c.ry, 0);
    dummy.scale.set(c.sx, c.sy, c.sz);
    dummy.updateMatrix();
    cliffMesh.setMatrixAt(idx, dummy.matrix);
  });
  cliffMesh.instanceMatrix.needsUpdate = true;
  group.add(cliffMesh);

  // 5. Two iconic natural sandstone arches (left-mid & right-mid like the reference image)
  const addRockArch = (x: number, z: number, radius: number, tube: number, rotY: number) => {
    const archGeo = new THREE.TorusGeometry(radius, tube, 8, 22, Math.PI * 1.12);
    const ap = archGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < ap.count; i += 1) {
      const vx = ap.getX(i);
      const vy = ap.getY(i);
      const vz = ap.getZ(i);
      const wobble = 1 + 0.14 * Math.sin(vx * 0.15 + vz * 0.21) + 0.08 * Math.cos(vy * 0.22);
      ap.setXYZ(i, vx * wobble, vy * wobble, vz * wobble);
    }
    archGeo.computeVertexNormals();
    const arch = new THREE.Mesh(archGeo, rockMat);
    const gy = getDesertHeight(x, z);
    arch.position.set(x, gy - 4, z);
    arch.rotation.set(0, rotY, -0.06);
    group.add(arch);
  };
  addRockArch(195, -135, 36, 9.5, -0.45);
  addRockArch(-145, -210, 42, 10.5, 0.35);

  // 6. Scattered foreground/midground boulders + dry desert shrubs (InstancedMesh)
  const boulderCount = 46;
  const boulderMesh = new THREE.InstancedMesh(cliffGeo, rockMat, boulderCount);
  for (let i = 0; i < boulderCount; i += 1) {
    const angle = (i / boulderCount) * Math.PI * 2 + Math.sin(i * 3.1) * 0.3;
    const dist = 135 + ((i * 57) % 165);
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const by = getDesertHeight(bx, bz);
    const s = 4.5 + ((i * 19) % 11);
    dummy.position.set(bx, by + s * 0.25, bz);
    dummy.rotation.set((i % 5) * 0.2, i * 1.1, (i % 3) * 0.15);
    dummy.scale.set(s * 1.25, s * 0.72, s);
    dummy.updateMatrix();
    boulderMesh.setMatrixAt(i, dummy.matrix);
  }
  boulderMesh.instanceMatrix.needsUpdate = true;
  group.add(boulderMesh);

  const shrubGeo = new THREE.IcosahedronGeometry(1, 0);
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0x6c6e42,
    roughness: 0.98,
    metalness: 0.0,
  });
  const shrubCount = 54;
  const shrubMesh = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  for (let i = 0; i < shrubCount; i += 1) {
    const angle = (i / shrubCount) * Math.PI * 2 + i * 0.41;
    const dist = 80 + ((i * 43) % 210);
    const sx = Math.cos(angle) * dist;
    const sz = Math.sin(angle) * dist;
    const sy = getDesertHeight(sx, sz);
    const sc = 1.6 + ((i * 7) % 18) * 0.14;
    dummy.position.set(sx, sy + sc * 0.4, sz);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(sc * 1.4, sc * 0.65, sc * 1.2);
    dummy.updateMatrix();
    shrubMesh.setMatrixAt(i, dummy.matrix);
  }
  shrubMesh.instanceMatrix.needsUpdate = true;
  group.add(shrubMesh);

  // 7. Static desert outpost landmark (purely decorative — does NOT fire!)
  const outpost = new THREE.Group();
  const opX = -158;
  const opZ = -125;
  const opY = getDesertHeight(opX, opZ);
  outpost.position.set(opX, opY, opZ);
  outpost.rotation.y = 0.42;

  const adobeMat = new THREE.MeshStandardMaterial({
    color: 0xb99d79,
    roughness: 0.92,
    metalness: 0.05,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x666a6f,
    roughness: 0.55,
    metalness: 0.55,
  });

  // Main fortified bunker block
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(58, 12, 24), adobeMat);
  mainWall.position.set(0, 5, 0);
  outpost.add(mainWall);

  // Side armored bastions
  const leftDome = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 10.5, 15, 12), adobeMat);
  leftDome.position.set(-22, 6.5, 2);
  outpost.add(leftDome);
  const rightDome = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 9.5, 13, 12), adobeMat);
  rightDome.position.set(22, 5.5, -2);
  outpost.add(rightDome);

  // Comm spire towers
  const addTower = (tx: number, tz: number, h: number) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, h, 8), steelMat);
    mast.position.set(tx, h * 0.5, tz);
    outpost.add(mast);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), steelMat);
    dish.position.set(tx, h - 2, tz);
    dish.rotation.x = Math.PI * 0.65;
    outpost.add(dish);
  };
  addTower(-34, 8, 34);
  addTower(32, -8, 28);
  addTower(0, -10, 22);

  // Decorative inactive gun turrets on top of the bunker
  for (const tx of [-12, 12]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 4.2, 10), steelMat);
    base.position.set(tx, 12.8, 4);
    outpost.add(base);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 9.5), steelMat);
    barrel.position.set(tx, 14.5, 8.2);
    barrel.rotation.x = -0.35;
    outpost.add(barrel);
  }
  group.add(outpost);

  // 8. Anchor where the crashed Dreadnought GLB clone gets mounted diagonally in the far sand dunes
  const wreckAnchor = new THREE.Group();
  const wx = 205;
  const wz = -395;
  const wy = getDesertHeight(wx, wz);
  wreckAnchor.position.set(wx, wy + 8, wz);
  wreckAnchor.rotation.set(-0.28, -0.82, 0.12);
  group.add(wreckAnchor);

  // 9. Lightweight grounded contact shadow disc for the player ship
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 18),
    new THREE.MeshBasicMaterial({
      map: createGroundShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  group.add(shadowMesh);

  group.visible = false;
  return { group, shadowMesh, wreckAnchor, sunPos };
}
