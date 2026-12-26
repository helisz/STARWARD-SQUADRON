import * as THREE from 'three';
import { applyHeightFog, createNormalMapFromHeight } from './AtmosphereShaders';

export const DESERT_ARENA_X = 920;
export const DESERT_ARENA_Z = 920;
export const DESERT_MAX_ALT = 380;
export const DESERT_GROUND_CLEARANCE = 3.4;

/**
 * Deterministic rolling sand dune heightfield shared by both the terrain mesh
 * and gameplay physics (player crash/bounce, enemy altitude floor, boss clearance,
 * laser ground impacts, and player ground shadow).
 */
export function getDesertHeight(x: number, z: number): number {
  const base =
    Math.sin(x * 0.0046 + 0.4) * Math.cos(z * 0.0042 - 0.3) * 18.0 +
    Math.sin(x * 0.0105 - z * 0.0085) * 8.5 +
    Math.cos(x * 0.0028 + z * 0.0031 + 1.2) * 12.0;

  // Sweeping wind-carved dune ridge feel across the wide canyon
  const ridge = Math.abs(Math.sin(x * 0.0058 + z * 0.0034 + Math.sin(z * 0.0036) * 1.4));
  const duneCrest = (1 - ridge) * 10.5;

  // Flatten slightly along the center approach corridor for clean spawn sightlines
  const centerDist = Math.hypot(x * 0.85, z * 0.55);
  const centerFlatten = Math.min(1, Math.max(0.28, centerDist / 380));

  // Rise into tall distant dunes outside the playable canyon perimeter
  const edgeX = Math.max(0, Math.abs(x) - 940);
  const edgeZ = Math.max(0, Math.abs(z) - 940);
  const edgeDist = Math.hypot(edgeX, edgeZ);
  const outerRise = Math.pow(Math.min(edgeDist, 1200) / 1200, 1.55) * 185;

  return -32 + (base + duneCrest) * centerFlatten + outerRise;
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
  tex.repeat.set(56, 56);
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
    new THREE.SphereGeometry(6800, 32, 20),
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

  // 3. Rolling sand dune terrain mesh (3.2x wider for sweeping canyon combat)
  const terrainSize = 5600;
  const segs = 148;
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

    const t = Math.max(0, Math.min(1, (vy + 42) / 96));
    if (t < 0.5) tmpC.lerpColors(cLow, cMid, t * 2);
    else tmpC.lerpColors(cMid, cHigh, (t - 0.5) * 2);
    colors[i * 3] = tmpC.r;
    colors[i * 3 + 1] = tmpC.g;
    colors[i * 3 + 2] = tmpC.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const sandTex = createDesertSandTexture();
  const sandNormal = createNormalMapFromHeight(
    256,
    (x, y) => {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      return (
        Math.sin(v * 20 + Math.sin(u * 2) * 1.4) * 0.5 +
        Math.sin(v * 40 + u * 3) * 0.22
      );
    },
    2.6,
    56,
    56,
  );
  const desertFogOpts = {
    color: 0xe0bd8e,
    sunColor: 0xffe6b0,
    sunDir: sunPos,
    density: 0.00046,
    baseY: -28,
    falloff: 0.011,
  };
  const terrainMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    normalMap: sandNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  applyHeightFog(terrainMat, desertFogOpts);
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // 4. Canyon cliffs & rocky mesas ringing the wide combat basin
  const rockTex = createSandstoneTexture();
  const rockNormal = createNormalMapFromHeight(
    256,
    (x, y) => {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const strata = Math.sin(v * 14 + Math.sin(u * 3) * 0.8) * 0.65;
      const crack = Math.cos(u * 9 + Math.sin(v * 5) * 1.2) * 0.35;
      return strata + crack;
    },
    3.2,
    2,
    2,
  );
  const rockMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    normalMap: rockNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.88,
    metalness: 0.05,
  });
  applyHeightFog(rockMat, desertFogOpts);

  const cliffGeo = new THREE.DodecahedronGeometry(1, 1);
  const cp = cliffGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i += 1) {
    const vx = cp.getX(i);
    const vy = cp.getY(i);
    const vz = cp.getZ(i);
    const step = 0.88 + 0.16 * Math.sin(vx * 3.1 + vz * 2.4) + 0.08 * Math.cos(vy * 6.0);
    cp.setXYZ(i, vx * step, vy * (vy > 0.3 ? 0.72 : 1.0) * step, vz * step);
  }
  cliffGeo.computeVertexNormals();

  // Grand sandstone mesas lining the 3.2x perimeter
  const cliffPlacements: { x: number; z: number; sx: number; sy: number; sz: number; ry: number }[] = [
    // Left (west) canyon wall
    { x: -780, z: -360, sx: 145, sy: 108, sz: 128, ry: 0.3 },
    { x: -860, z: -60, sx: 138, sy: 122, sz: 145, ry: 1.1 },
    { x: -820, z: 310, sx: 162, sy: 112, sz: 138, ry: 2.2 },
    { x: -740, z: -680, sx: 168, sy: 96, sz: 120, ry: 0.7 },
    { x: -520, z: -870, sx: 148, sy: 92, sz: 116, ry: 1.8 },
    // Right (east) canyon wall
    { x: 785, z: -280, sx: 152, sy: 116, sz: 124, ry: 0.9 },
    { x: 860, z: 80, sx: 142, sy: 128, sz: 140, ry: 2.5 },
    { x: 825, z: 395, sx: 156, sy: 105, sz: 132, ry: 1.4 },
    { x: 735, z: 720, sx: 170, sy: 98, sz: 128, ry: 0.2 },
    // Rear (south) canyon ridge
    { x: -390, z: 920, sx: 185, sy: 102, sz: 135, ry: 0.5 },
    { x: 350, z: 940, sx: 192, sy: 108, sz: 142, ry: 2.1 },
    // Distant rock spires
    { x: -1120, z: -980, sx: 190, sy: 145, sz: 172, ry: 0.6 },
    { x: 1140, z: -810, sx: 182, sy: 132, sz: 164, ry: 1.9 },
    { x: 120, z: -980, sx: 165, sy: 118, sz: 145, ry: 1.2 },
    // Mid-arena dramatic landmark mesas (plenty of clearance around them)
    { x: -460, z: -260, sx: 88, sy: 70, sz: 78, ry: 0.8 },
    { x: 510, z: 240, sx: 92, sy: 74, sz: 82, ry: 2.4 },
  ];

  const cliffMesh = new THREE.InstancedMesh(cliffGeo, rockMat, cliffPlacements.length);
  cliffMesh.castShadow = true;
  cliffMesh.receiveShadow = true;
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

  // 5. Three monumental natural sandstone arches
  const addRockArch = (x: number, z: number, radius: number, tube: number, rotY: number) => {
    const archGeo = new THREE.TorusGeometry(radius, tube, 8, 22, Math.PI * 1.12);
    const ap = archGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < ap.count; i += 1) {
      const vx = ap.getX(i);
      const vy = ap.getY(i);
      const vz = ap.getZ(i);
      const wobble = 1 + 0.14 * Math.sin(vx * 0.08 + vz * 0.11) + 0.08 * Math.cos(vy * 0.12);
      ap.setXYZ(i, vx * wobble, vy * wobble, vz * wobble);
    }
    archGeo.computeVertexNormals();
    const arch = new THREE.Mesh(archGeo, rockMat);
    arch.castShadow = true;
    arch.receiveShadow = true;
    const gy = getDesertHeight(x, z);
    arch.position.set(x, gy - 8, z);
    arch.rotation.set(0, rotY, -0.06);
    group.add(arch);
  };
  addRockArch(520, -340, 88, 21, -0.45);
  addRockArch(-460, -560, 102, 24, 0.35);
  addRockArch(-540, 320, 84, 20, 0.9);

  // 6. Scattered boulders + dry desert shrubs across the wide basin (InstancedMesh)
  const boulderCount = 96;
  const boulderMesh = new THREE.InstancedMesh(cliffGeo, rockMat, boulderCount);
  boulderMesh.castShadow = true;
  boulderMesh.receiveShadow = true;
  for (let i = 0; i < boulderCount; i += 1) {
    const angle = (i / boulderCount) * Math.PI * 2 + Math.sin(i * 3.1) * 0.3;
    const dist = 260 + ((i * 137) % 690);
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const by = getDesertHeight(bx, bz);
    const s = 9.0 + ((i * 23) % 24);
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
  const shrubCount = 120;
  const shrubMesh = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  for (let i = 0; i < shrubCount; i += 1) {
    const angle = (i / shrubCount) * Math.PI * 2 + i * 0.41;
    const dist = 160 + ((i * 119) % 740);
    const sx = Math.cos(angle) * dist;
    const sz = Math.sin(angle) * dist;
    const sy = getDesertHeight(sx, sz);
    const sc = 2.4 + ((i * 7) % 22) * 0.18;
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
  const opX = -280;
  const opZ = -240;
  const opY = getDesertHeight(opX, opZ);
  outpost.position.set(opX, opY, opZ);
  outpost.rotation.y = 0.42;
  outpost.scale.setScalar(1.45);

  const adobeMat = new THREE.MeshStandardMaterial({
    color: 0xc2a37c,
    normalMap: rockNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.9,
    metalness: 0.06,
  });
  applyHeightFog(adobeMat, desertFogOpts);
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x6c727a,
    roughness: 0.48,
    metalness: 0.62,
  });
  applyHeightFog(steelMat, desertFogOpts);

  // Main fortified bunker block
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(58, 12, 24), adobeMat);
  mainWall.position.set(0, 5, 0);
  mainWall.castShadow = true;
  mainWall.receiveShadow = true;
  outpost.add(mainWall);

  // Side armored bastions
  const leftDome = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 10.5, 15, 12), adobeMat);
  leftDome.position.set(-22, 6.5, 2);
  leftDome.castShadow = true;
  leftDome.receiveShadow = true;
  outpost.add(leftDome);
  const rightDome = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 9.5, 13, 12), adobeMat);
  rightDome.position.set(22, 5.5, -2);
  rightDome.castShadow = true;
  rightDome.receiveShadow = true;
  outpost.add(rightDome);

  // Comm spire towers
  const addTower = (tx: number, tz: number, h: number) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, h, 8), steelMat);
    mast.position.set(tx, h * 0.5, tz);
    mast.castShadow = true;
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
    base.castShadow = true;
    outpost.add(base);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 9.5), steelMat);
    barrel.position.set(tx, 14.5, 8.2);
    barrel.rotation.x = -0.35;
    outpost.add(barrel);
  }
  group.add(outpost);

  // 8. Anchor where the crashed Dreadnought GLB clone gets mounted diagonally in the far sand dunes
  const wreckAnchor = new THREE.Group();
  const wx = 580;
  const wz = -1120;
  const wy = getDesertHeight(wx, wz);
  wreckAnchor.position.set(wx, wy + 24, wz);
  wreckAnchor.rotation.set(-0.28, -0.82, 0.12);
  wreckAnchor.scale.setScalar(1.95);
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
