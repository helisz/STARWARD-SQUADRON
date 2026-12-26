import * as THREE from 'three';
import { applyHeightFog, createNormalMapFromHeight } from './AtmosphereShaders';

export const CITY_ARENA_X = 920;
export const CITY_ARENA_Z = 920;
export const CITY_MAX_ALT = 480;
export const CITY_GROUND_Y = -40;
export const CITY_GROUND_CLEARANCE = 3.4;

export interface CityColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  kind: 'building' | 'bridge';
}

export interface CityTurretRig {
  group: THREE.Group;
  head: THREE.Group;
  barrel: THREE.Group;
  baseMat: THREE.MeshStandardMaterial;
  worldPos: THREE.Vector3;
}

interface TrafficCar {
  axis: 'x' | 'z';
  lanePos: number;
  y: number;
  pos: number;
  speed: number;
  dir: number;
  limit: number;
  len: number;
}

export interface CityEnvironment {
  group: THREE.Group;
  colliders: CityColliderBox[];
  turrets: CityTurretRig[];
  sunPos: THREE.Vector3;
  update: (dt: number) => void;
}

/** Generate a warm purple-to-amber dusk Coruscant sky dome texture. */
function createDuskSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1c1833');
  grad.addColorStop(0.24, '#3d2645');
  grad.addColorStop(0.41, '#8c444a');
  grad.addColorStop(0.51, '#e07b42');
  grad.addColorStop(0.57, '#f7b35b');
  grad.addColorStop(0.67, '#6b3a44');
  grad.addColorStop(1.0, '#2a1d30');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft dusk cloud streaks
  for (let i = 0; i < 26; i += 1) {
    const cx = (i * 197) % w;
    const cy = h * (0.28 + ((i * 37) % 24) * 0.01);
    const rw = 110 + ((i * 53) % 160);
    const rh = 16 + ((i * 19) % 24);
    const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
    if (i % 2 === 0) {
      rg.addColorStop(0, 'rgba(255, 165, 92, 0.24)');
      rg.addColorStop(1, 'rgba(255, 120, 70, 0)');
    } else {
      rg.addColorStop(0, 'rgba(62, 32, 68, 0.32)');
      rg.addColorStop(1, 'rgba(42, 22, 52, 0)');
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, rh / rw);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, rw, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generate an emissive brutalist sci-fi skyscraper facade PBR set (albedo + emissive + roughness + normal). */
function createBuildingTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dCtx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const eCtx = emCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  dCtx.fillStyle = '#5a525c';
  dCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#c8c8c8'; // Matte armored concrete/durasteel (~0.78 roughness)
  rCtx.fillRect(0, 0, w, h);

  // Vertical structural ribs & panel seams + subtle vertical weathering streaks
  for (let x = 0; x < w; x += 32) {
    dCtx.fillStyle = x % 64 === 0 ? '#3e3842' : '#6c636e';
    dCtx.fillRect(x, 0, 5, h);
    rCtx.fillStyle = '#909090'; // Smoother metallic structural ribs
    rCtx.fillRect(x, 0, 5, h);
  }
  for (let y = 0; y < h; y += 32) {
    dCtx.fillStyle = '#3b353e';
    dCtx.fillRect(0, y, w, 3);
  }

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < 48; row += 1) {
    const wy = row * 10 + 4;
    if (row % 8 === 0) continue;
    for (let col = 0; col < 16; col += 1) {
      const wx = col * 16 + 4;
      if (col % 4 === 0) continue;
      // Glass windows are glossy (roughness ~0.18) so they catch sunset reflections!
      rCtx.fillStyle = '#2e2e2e';
      rCtx.fillRect(wx, wy, 9, 5);
      const r = rand();
      if (r < 0.44) {
        const warm = r < 0.35;
        const colStr = warm ? (r < 0.18 ? '#ffd27a' : '#ffae52') : '#8ce2ff';
        dCtx.fillStyle = colStr;
        dCtx.fillRect(wx, wy, 9, 5);
        eCtx.fillStyle = colStr;
        eCtx.fillRect(wx, wy, 9, 5);
      } else {
        dCtx.fillStyle = '#25232e';
        dCtx.fillRect(wx, wy, 9, 5);
      }
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 4);
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(2, 4);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 4);

  const normalMap = createNormalMapFromHeight(
    256,
    (x, y) => {
      const rib = x % 32 < 5 ? 0.85 : 0.45;
      const ledge = y % 32 < 4 ? 0.9 : 0.45;
      const inWin = y % 10 >= 4 && y % 10 < 9 && x % 16 >= 4 && x % 16 < 13 && (x % 64) >= 16;
      return inWin ? 0.1 : Math.max(rib, ledge);
    },
    3.5,
    2,
    4,
  );

  return { map, emissiveMap, roughnessMap, normalMap };
}

/**
 * Generate a rich, clearly visible illuminated Coruscant ground deck (both diffuse & emissive)
 * with bright multi-lane avenues, glowing intersection plazas, and lit lower-city blocks
 * so the ground is unmistakably solid and never blends into dark fog.
 */
function createCityGroundTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dCtx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const eCtx = emCanvas.getContext('2d')!;

  // Warm dusk asphalt/duracrete base (clearly visible against buildings & fog)
  dCtx.fillStyle = '#3a3242';
  dCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#181320';
  eCtx.fillRect(0, 0, size, size);

  // Lower-city block rooftops with subtle lit skylights
  for (let by = 0; by < size; by += 128) {
    for (let bx = 0; bx < size; bx += 128) {
      // Main block foundation
      dCtx.fillStyle = '#4c4354';
      dCtx.fillRect(bx + 18, by + 18, 92, 92);
      dCtx.strokeStyle = '#685b70';
      dCtx.lineWidth = 2;
      dCtx.strokeRect(bx + 18, by + 18, 92, 92);

      // Sub-structures & glowing vents
      dCtx.fillStyle = '#3d3646';
      dCtx.fillRect(bx + 26, by + 26, 36, 36);
      dCtx.fillRect(bx + 68, by + 62, 34, 40);

      // Warm plaza lights & cyan landing strips
      eCtx.fillStyle = '#754e34';
      eCtx.fillRect(bx + 32, by + 32, 24, 6);
      eCtx.fillRect(bx + 32, by + 44, 24, 6);
      eCtx.fillStyle = '#3c8ea8';
      eCtx.fillRect(bx + 72, by + 70, 24, 4);
      eCtx.fillRect(bx + 72, by + 84, 24, 4);
      dCtx.fillStyle = '#ffb86c';
      dCtx.fillRect(bx + 32, by + 32, 24, 6);
      dCtx.fillStyle = '#6fe3ff';
      dCtx.fillRect(bx + 72, by + 70, 24, 4);
    }
  }

  // Wide illuminated arterial highways (X and Z avenues)
  for (let p = 0; p < size; p += 128) {
    // Dark roadway bed
    dCtx.fillStyle = '#25212c';
    dCtx.fillRect(p - 14, 0, 28, size);
    dCtx.fillRect(0, p - 14, size, 28);

    // Bright golden avenue lane dividers & curb streetlamps
    dCtx.fillStyle = '#ffb85c';
    eCtx.fillStyle = '#d98c3f';
    dCtx.fillRect(p - 2, 0, 4, size);
    eCtx.fillRect(p - 2, 0, 4, size);
    dCtx.fillRect(0, p - 2, size, 4);
    eCtx.fillRect(0, p - 2, size, 4);

    // Dashed bright streetlamp dots along both curbs
    eCtx.fillStyle = '#ffdf9e';
    dCtx.fillStyle = '#ffe5ad';
    for (let s = 8; s < size; s += 24) {
      dCtx.fillRect(p - 13, s, 3, 6);
      eCtx.fillRect(p - 13, s, 3, 6);
      dCtx.fillRect(p + 10, s, 3, 6);
      eCtx.fillRect(p + 10, s, 3, 6);

      dCtx.fillRect(s, p - 13, 6, 3);
      eCtx.fillRect(s, p - 13, 6, 3);
      dCtx.fillRect(s, p + 10, 6, 3);
      eCtx.fillRect(s, p + 10, 6, 3);
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 22);
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(22, 22);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

/** Build a single destructible rooftop twin-blaster AA turret rig. */
function createAATurretRig(x: number, y: number, z: number): CityTurretRig {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x676f7d,
    roughness: 0.45,
    metalness: 0.65,
    emissive: new THREE.Color(0x162418),
    emissiveIntensity: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x353b46,
    roughness: 0.55,
    metalness: 0.72,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x45ff7c });

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.8, 3.0, 8), darkMat);
  pad.position.y = 1.5;
  group.add(pad);

  const head = new THREE.Group();
  head.position.y = 4.6;
  group.add(head);

  const body = new THREE.Mesh(new THREE.BoxGeometry(8.4, 5.2, 9.6), baseMat);
  head.add(body);

  const eye = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 1.6), glowMat);
  eye.position.set(0, 3.0, -3.5);
  head.add(eye);

  const barrel = new THREE.Group();
  barrel.position.set(0, 0.8, -3.2);
  head.add(barrel);

  const bGeo = new THREE.CylinderGeometry(0.65, 0.85, 11.5, 8);
  bGeo.rotateX(Math.PI / 2);
  const leftB = new THREE.Mesh(bGeo, darkMat);
  leftB.position.set(-2.1, 0, -5.2);
  const rightB = new THREE.Mesh(bGeo, darkMat);
  rightB.position.set(2.1, 0, -5.2);
  barrel.add(leftB, rightB);

  const muzzleGeo = new THREE.CylinderGeometry(0.82, 0.82, 1.2, 8);
  muzzleGeo.rotateX(Math.PI / 2);
  const mL = new THREE.Mesh(muzzleGeo, glowMat);
  mL.position.set(-2.1, 0, -10.8);
  const mR = new THREE.Mesh(muzzleGeo, glowMat);
  mR.position.set(2.1, 0, -10.8);
  barrel.add(mL, mR);

  return {
    group,
    head,
    barrel,
    baseMat,
    worldPos: new THREE.Vector3(x, y + 6.5, z),
  };
}

type BuildingStyle = 'citadel' | 'ziggurat' | 'cylinder' | 'twin' | 'pad';

/** Builds the Star Wars dusk skyscraper city environment for Operation 03. */
export function buildCityEnvironment(): CityEnvironment {
  const group = new THREE.Group();
  const colliders: CityColliderBox[] = [];
  const turrets: CityTurretRig[] = [];

  const sunPos = new THREE.Vector3(1680, 420, -2950);

  // 1. Dusk sky dome + sunset orb
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(6800, 32, 20),
    new THREE.MeshBasicMaterial({
      map: createDuskSkyTexture(),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  group.add(sky);

  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(190, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffe4a8, fog: false }),
  );
  sunCore.position.copy(sunPos);
  group.add(sunCore);

  const sunHalo = new THREE.Mesh(
    new THREE.SphereGeometry(420, 20, 14),
    new THREE.MeshBasicMaterial({
      color: 0xff8f44,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  sunHalo.position.copy(sunPos);
  group.add(sunHalo);

  const cityFogOpts = {
    color: 0x5c3448,
    sunColor: 0xff9d54,
    sunDir: sunPos,
    density: 0.00052,
    baseY: CITY_GROUND_Y,
    falloff: 0.0075,
  };

  // Dramatic sunset-lit dusk cloud canopy high above the skyline (matching reference mood)
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 512;
  cloudCanvas.height = 512;
  const cCtx = cloudCanvas.getContext('2d')!;
  cCtx.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 42; i += 1) {
    const cx = ((i * 173 + 64) % 440) + 36;
    const cy = ((i * 127 + 40) % 440) + 36;
    const r = 46 + (i % 5) * 22;
    const cg = cCtx.createRadialGradient(cx, cy, 6, cx, cy, r);
    if (i % 3 === 0) {
      cg.addColorStop(0, 'rgba(255, 168, 92, 0.42)');
      cg.addColorStop(0.55, 'rgba(180, 78, 76, 0.24)');
      cg.addColorStop(1, 'rgba(92, 42, 68, 0)');
    } else {
      cg.addColorStop(0, 'rgba(98, 48, 78, 0.45)');
      cg.addColorStop(0.6, 'rgba(58, 30, 58, 0.22)');
      cg.addColorStop(1, 'rgba(38, 22, 46, 0)');
    }
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r, 0, Math.PI * 2);
    cCtx.fill();
  }
  const cloudTex = new THREE.CanvasTexture(cloudCanvas);
  cloudTex.wrapS = THREE.RepeatWrapping;
  cloudTex.wrapT = THREE.RepeatWrapping;
  cloudTex.repeat.set(3, 3);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  const cloudLayer = new THREE.Mesh(
    new THREE.PlaneGeometry(6400, 6400),
    new THREE.MeshBasicMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  cloudLayer.rotation.x = Math.PI / 2;
  cloudLayer.position.y = 620;
  group.add(cloudLayer);

  // 2. Clearly visible illuminated city ground deck (diffuse + emissive grid & plazas + shadows)
  const { map: groundMap, emissiveMap: groundEmissive } = createCityGroundTextures();
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundMap,
    emissive: new THREE.Color(0xffcfa0),
    emissiveMap: groundEmissive,
    emissiveIntensity: 1.15,
    roughness: 0.78,
    metalness: 0.12,
  });
  applyHeightFog(groundMat, cityFogOpts);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5800, 5800), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = CITY_GROUND_Y;
  ground.receiveShadow = true;
  group.add(ground);

  // 3. Elevated luminous highway viaducts along the main city avenues
  const cellStep = 235;
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x2f2a38,
    emissive: new THREE.Color(0x553828),
    emissiveIntensity: 0.45,
    roughness: 0.7,
    metalness: 0.3,
  });
  applyHeightFog(roadMat, cityFogOpts);
  const roadGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc066 });
  const hwyLen = 2200;
  for (const laneIdx of [-2, 0, 2]) {
    const offset = laneIdx * cellStep + 118;
    // Z-axis highway
    const hZ = new THREE.Mesh(new THREE.BoxGeometry(22, 2.2, hwyLen), roadMat);
    hZ.position.set(offset, CITY_GROUND_Y + 6, 0);
    hZ.receiveShadow = true;
    const sZ = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, hwyLen), roadGlowMat);
    sZ.position.set(offset, CITY_GROUND_Y + 6.2, 0);
    // X-axis highway (slightly higher so viaducts cleanly overpass each other)
    const hX = new THREE.Mesh(new THREE.BoxGeometry(hwyLen, 2.2, 22), roadMat);
    hX.position.set(0, CITY_GROUND_Y + 14, offset);
    hX.receiveShadow = true;
    const sX = new THREE.Mesh(new THREE.BoxGeometry(hwyLen, 2.4, 1.4), roadGlowMat);
    sX.position.set(0, CITY_GROUND_Y + 14.2, offset);
    group.add(hZ, sZ, hX, sX);
  }

  // 4. Five distinct Star Wars / Coruscant building archetypes with PBR roughness/normal + dusk height fog
  const {
    map: bMap,
    emissiveMap: bEmissive,
    roughnessMap: bRough,
    normalMap: bNormal,
  } = createBuildingTextures();
  const buildingMat = new THREE.MeshStandardMaterial({
    map: bMap,
    emissive: new THREE.Color(0xffcf94),
    emissiveMap: bEmissive,
    emissiveIntensity: 1.05,
    roughnessMap: bRough,
    roughness: 1.0,
    normalMap: bNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    metalness: 0.38,
    envMapIntensity: 1.35,
  });
  applyHeightFog(buildingMat, cityFogOpts);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x423c4a,
    roughness: 0.48,
    metalness: 0.65,
  });
  applyHeightFog(trimMat, cityFogOpts);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
  const padRingMat = new THREE.MeshBasicMaterial({ color: 0x48e5ff, side: THREE.DoubleSide });
  const ringDeckMat = new THREE.MeshBasicMaterial({ color: 0xffc86b });

  interface TowerSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    style: BuildingStyle;
    tint: number;
    playable: boolean;
    hasTurret: boolean;
    gridKey: string;
  }

  const towers: TowerSpec[] = [];
  const towerByGrid = new Map<string, TowerSpec>();

  let seed = 4201;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const styles: BuildingStyle[] = ['citadel', 'ziggurat', 'cylinder', 'twin', 'pad'];
  const tints = [0xd8c8be, 0xaab4c8, 0xc9b0a0, 0x9aa4b4, 0xc2b2bc];

  for (let gx = -5; gx <= 5; gx += 1) {
    for (let gz = -5; gz <= 5; gz += 1) {
      const baseX = gx * cellStep;
      const baseZ = gz * cellStep;

      // Keep central player spawn avenue open
      if (Math.abs(baseX) < 120 && baseZ > -60 && baseZ < 240) continue;

      const isOuter = Math.abs(gx) >= 4 || Math.abs(gz) >= 4;
      if (!isOuter && rand() < 0.14) continue;

      const jitterX = (rand() - 0.5) * 38;
      const jitterZ = (rand() - 0.5) * 38;
      const x = baseX + jitterX;
      const z = baseZ + jitterZ;

      // Pick varied architectural archetype & dramatic height tiers
      const styleIdx = Math.floor(rand() * styles.length);
      const style: BuildingStyle = isOuter && styleIdx === 4 ? 'citadel' : styles[styleIdx];
      const tint = tints[Math.floor(rand() * tints.length)];

      let w: number;
      let d: number;
      let h: number;

      if (isOuter) {
        w = 64 + rand() * 40;
        d = 64 + rand() * 40;
        h = 180 + rand() * 210; // Dramatic 180-390m skyline rim
      } else if (style === 'pad') {
        // Low-rise wide landing-pad deck (creates huge height contrast!)
        w = 62 + rand() * 22;
        d = 62 + rand() * 22;
        h = 38 + rand() * 28; // 38-66m low-rise
      } else if (style === 'cylinder') {
        w = 42 + rand() * 18;
        d = w;
        h = 95 + rand() * 95; // 95-190m round tower
      } else if (style === 'ziggurat') {
        w = 60 + rand() * 22;
        d = 60 + rand() * 22;
        h = 110 + rand() * 105; // 110-215m sloped Coruscant monolith
      } else if (style === 'twin') {
        w = 64 + rand() * 16;
        d = 40 + rand() * 14;
        h = 135 + rand() * 90; // 135-225m twin-spire skyscraper
      } else {
        // Citadel stepped needle: wide spread from mid-rise 75m to tall 220m
        w = 44 + rand() * 24;
        d = 44 + rand() * 24;
        const tallRoll = rand();
        h = tallRoll < 0.35 ? 65 + rand() * 35 : tallRoll < 0.72 ? 115 + rand() * 55 : 175 + rand() * 50;
      }

      const key = `${gx},${gz}`;
      const spec: TowerSpec = {
        x,
        z,
        w,
        d,
        h,
        style,
        tint,
        playable: !isOuter,
        hasTurret: false,
        gridKey: key,
      };
      towers.push(spec);
      towerByGrid.set(key, spec);
    }
  }

  // Pick 12 well-spaced inner buildings (preferring flat-topped citadel/pad/ziggurat) for active AA turrets
  const innerCandidates = towers
    .filter(
      (t) =>
        t.playable &&
        t.style !== 'twin' &&
        Math.hypot(t.x, t.z + 80) < 660 &&
        Math.hypot(t.x, t.z - 95) > 150,
    )
    .sort((a, b) => Math.hypot(a.x, a.z + 60) - Math.hypot(b.x, b.z + 60));

  for (let i = 0; i < innerCandidates.length && turrets.length < 12; i += 1) {
    const t = innerCandidates[i];
    const tooClose = turrets.some((ex) => Math.hypot(ex.worldPos.x - t.x, ex.worldPos.z - t.z) < 210);
    if (tooClose) continue;
    t.hasTurret = true;
    const topY = CITY_GROUND_Y + t.h;
    const rig = createAATurretRig(t.x, topY, t.z);
    group.add(rig.group);
    turrets.push(rig);
  }

  // Collect instances per architectural archetype for fast GPU instancing
  const boxInstances: { x: number; y: number; z: number; sx: number; sy: number; sz: number; tint: number }[] = [];
  const zigInstances: { x: number; y: number; z: number; sx: number; sy: number; sz: number; tint: number }[] = [];
  const cylInstances: { x: number; y: number; z: number; sx: number; sy: number; sz: number; tint: number }[] = [];
  const spireInstances: { x: number; y: number; z: number; h: number }[] = [];
  const beaconInstances: { x: number; y: number; z: number }[] = [];

  for (const t of towers) {
    const roofY = CITY_GROUND_Y + t.h;

    if (t.style === 'citadel') {
      const h1 = t.h * 0.56;
      const h2 = t.h * 0.30;
      const h3 = t.h * 0.14;
      boxInstances.push({ x: t.x, y: CITY_GROUND_Y + h1 * 0.5, z: t.z, sx: t.w, sy: h1, sz: t.d, tint: t.tint });
      boxInstances.push({
        x: t.x,
        y: CITY_GROUND_Y + h1 + h2 * 0.5,
        z: t.z,
        sx: t.w * 0.78,
        sy: h2,
        sz: t.d * 0.78,
        tint: t.tint,
      });
      boxInstances.push({
        x: t.x,
        y: CITY_GROUND_Y + h1 + h2 + h3 * 0.5,
        z: t.z,
        sx: t.w * 0.54,
        sy: h3,
        sz: t.d * 0.54,
        tint: t.tint,
      });
      if (!t.hasTurret) {
        const sh = 24 + (Math.abs(Math.floor(t.x)) % 28);
        spireInstances.push({ x: t.x, y: roofY + sh * 0.5, z: t.z, h: sh });
        beaconInstances.push({ x: t.x, y: roofY + sh + 1.8, z: t.z });
      }
      if (t.playable) {
        colliders.push({
          minX: t.x - t.w * 0.5,
          maxX: t.x + t.w * 0.5,
          minY: CITY_GROUND_Y,
          maxY: CITY_GROUND_Y + h1,
          minZ: t.z - t.d * 0.5,
          maxZ: t.z + t.d * 0.5,
          kind: 'building',
        });
        colliders.push({
          minX: t.x - t.w * 0.39,
          maxX: t.x + t.w * 0.39,
          minY: CITY_GROUND_Y + h1,
          maxY: roofY,
          minZ: t.z - t.d * 0.39,
          maxZ: t.z + t.d * 0.39,
          kind: 'building',
        });
      }
    } else if (t.style === 'ziggurat') {
      // Iconic Coruscant tapered monolithic trapezoid
      zigInstances.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.5,
        z: t.z,
        sx: t.w,
        sy: t.h,
        sz: t.d,
        tint: t.tint,
      });
      if (!t.hasTurret) {
        // Crown communications needle
        const sh = 30;
        spireInstances.push({ x: t.x, y: roofY + sh * 0.5, z: t.z, h: sh });
        beaconInstances.push({ x: t.x, y: roofY + sh + 1.8, z: t.z });
      }
      if (t.playable) {
        colliders.push({
          minX: t.x - t.w * 0.44,
          maxX: t.x + t.w * 0.44,
          minY: CITY_GROUND_Y,
          maxY: CITY_GROUND_Y + t.h * 0.65,
          minZ: t.z - t.d * 0.44,
          maxZ: t.z + t.d * 0.44,
          kind: 'building',
        });
        colliders.push({
          minX: t.x - t.w * 0.28,
          maxX: t.x + t.w * 0.28,
          minY: CITY_GROUND_Y + t.h * 0.65,
          maxY: roofY,
          minZ: t.z - t.d * 0.28,
          maxZ: t.z + t.d * 0.28,
          kind: 'building',
        });
      }
    } else if (t.style === 'cylinder') {
      cylInstances.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.5,
        z: t.z,
        sx: t.w,
        sy: t.h,
        sz: t.d,
        tint: t.tint,
      });
      // Glowing golden observation ring deck near the top
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(t.w * 0.64, t.w * 0.64, 5.5, 12),
        ringDeckMat,
      );
      ring.position.set(t.x, CITY_GROUND_Y + t.h * 0.82, t.z);
      group.add(ring);

      if (!t.hasTurret) {
        const sh = 20;
        spireInstances.push({ x: t.x, y: roofY + sh * 0.5, z: t.z, h: sh });
        beaconInstances.push({ x: t.x, y: roofY + sh + 1.8, z: t.z });
      }
      if (t.playable) {
        colliders.push({
          minX: t.x - t.w * 0.48,
          maxX: t.x + t.w * 0.48,
          minY: CITY_GROUND_Y,
          maxY: roofY,
          minZ: t.z - t.d * 0.48,
          maxZ: t.z + t.d * 0.48,
          kind: 'building',
        });
      }
    } else if (t.style === 'twin') {
      // Broad podium + twin parallel skyscrapers + high connecting sky-beam
      const podH = t.h * 0.26;
      const shaftH = t.h * 0.74;
      const shaftW = t.w * 0.34;
      const offsetX = t.w * 0.31;
      boxInstances.push({ x: t.x, y: CITY_GROUND_Y + podH * 0.5, z: t.z, sx: t.w, sy: podH, sz: t.d, tint: t.tint });
      boxInstances.push({
        x: t.x - offsetX,
        y: CITY_GROUND_Y + podH + shaftH * 0.5,
        z: t.z,
        sx: shaftW,
        sy: shaftH,
        sz: t.d * 0.85,
        tint: t.tint,
      });
      boxInstances.push({
        x: t.x + offsetX,
        y: CITY_GROUND_Y + podH + shaftH * 0.5,
        z: t.z,
        sx: shaftW,
        sy: shaftH,
        sz: t.d * 0.85,
        tint: t.tint,
      });
      // Connecting crossbeam near top
      boxInstances.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.82,
        z: t.z,
        sx: t.w * 0.65,
        sy: 8.5,
        sz: t.d * 0.55,
        tint: t.tint,
      });
      spireInstances.push({ x: t.x - offsetX, y: roofY + 12, z: t.z, h: 24 });
      spireInstances.push({ x: t.x + offsetX, y: roofY + 12, z: t.z, h: 24 });
      beaconInstances.push({ x: t.x - offsetX, y: roofY + 25.5, z: t.z });
      beaconInstances.push({ x: t.x + offsetX, y: roofY + 25.5, z: t.z });

      if (t.playable) {
        colliders.push({
          minX: t.x - t.w * 0.5,
          maxX: t.x + t.w * 0.5,
          minY: CITY_GROUND_Y,
          maxY: CITY_GROUND_Y + podH,
          minZ: t.z - t.d * 0.5,
          maxZ: t.z + t.d * 0.5,
          kind: 'building',
        });
        colliders.push({
          minX: t.x - offsetX - shaftW * 0.5,
          maxX: t.x - offsetX + shaftW * 0.5,
          minY: CITY_GROUND_Y + podH,
          maxY: roofY,
          minZ: t.z - t.d * 0.43,
          maxZ: t.z + t.d * 0.43,
          kind: 'building',
        });
        colliders.push({
          minX: t.x + offsetX - shaftW * 0.5,
          maxX: t.x + offsetX + shaftW * 0.5,
          minY: CITY_GROUND_Y + podH,
          maxY: roofY,
          minZ: t.z - t.d * 0.43,
          maxZ: t.z + t.d * 0.43,
          kind: 'building',
        });
      }
    } else {
      // 'pad': low-rise armored block with glowing cyan landing-pad ring on roof
      boxInstances.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.5,
        z: t.z,
        sx: t.w,
        sy: t.h,
        sz: t.d,
        tint: t.tint,
      });
      if (!t.hasTurret) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(t.w * 0.24, t.w * 0.31, 20),
          padRingMat,
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(t.x, roofY + 0.5, t.z);
        group.add(ring);
      }
      if (t.playable) {
        colliders.push({
          minX: t.x - t.w * 0.5,
          maxX: t.x + t.w * 0.5,
          minY: CITY_GROUND_Y,
          maxY: roofY,
          minZ: t.z - t.d * 0.5,
          maxZ: t.z + t.d * 0.5,
          kind: 'building',
        });
      }
    }
  }

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // Instanced Boxes
  if (boxInstances.length > 0) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), buildingMat, boxInstances.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    boxInstances.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.setHex(b.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }

  // Instanced Tapered Ziggurats (4-sided frustum rotated 45°)
  if (zigInstances.length > 0) {
    const zigGeo = new THREE.CylinderGeometry(0.42, 0.72, 1, 4);
    zigGeo.rotateY(Math.PI / 4);
    const mesh = new THREE.InstancedMesh(zigGeo, buildingMat, zigInstances.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    zigInstances.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.setHex(b.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }

  // Instanced Octagonal/Cylindrical Towers
  if (cylInstances.length > 0) {
    const cylGeo = new THREE.CylinderGeometry(0.48, 0.54, 1, 10);
    const mesh = new THREE.InstancedMesh(cylGeo, buildingMat, cylInstances.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cylInstances.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(b.sx, b.sy, b.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.setHex(b.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }

  // Instanced Spires & Red Roof Beacons
  if (spireInstances.length > 0) {
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 2.2, 1, 6), trimMat, spireInstances.length);
    spireInstances.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, s.h, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  if (beaconInstances.length > 0) {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(2.4, 8, 6), beaconMat, beaconInstances.length);
    beaconInstances.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // 5. Elevated Skybridges between neighboring playable skyscrapers (with real AABB colliders!)
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: 0x524c58,
    emissive: new THREE.Color(0xffb562),
    emissiveIntensity: 0.28,
    roughness: 0.55,
    metalness: 0.55,
  });
  applyHeightFog(bridgeMat, cityFogOpts);
  const bridgeLightMat = new THREE.MeshBasicMaterial({ color: 0xffd788 });

  let bridgeCount = 0;
  for (const t of towers) {
    if (!t.playable || t.style === 'pad' || bridgeCount >= 14) continue;
    const [gx, gz] = t.gridKey.split(',').map(Number);
    const neighbors = [
      { key: `${gx + 1},${gz}`, axis: 'x' as const },
      { key: `${gx},${gz - 1}`, axis: 'z' as const },
    ];
    for (const nb of neighbors) {
      if (bridgeCount >= 14) break;
      const other = towerByGrid.get(nb.key);
      if (!other || !other.playable || other.style === 'pad') continue;
      if ((gx * 7 + gz * 13 + (nb.axis === 'x' ? 1 : 2)) % 3 !== 0) continue;

      const minRoof = Math.min(t.h, other.h);
      if (minRoof < 75) continue;
      const bridgeY = CITY_GROUND_Y + Math.max(52, minRoof * (0.52 + (bridgeCount % 3) * 0.11));
      const mx = (t.x + other.x) * 0.5;
      const mz = (t.z + other.z) * 0.5;
      const dx = other.x - t.x;
      const dz = other.z - t.z;
      const span = Math.hypot(dx, dz);
      if (span < 90 || span > 310) continue;

      const bWidth = 11.5;
      const bHeight = 8.5;

      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(mx, bridgeY, mz);
      bridgeGroup.rotation.y = Math.atan2(dx, dz);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(bWidth, bHeight, span), bridgeMat);
      bridgeGroup.add(deck);

      const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, span * 0.92), bridgeLightMat);
      stripL.position.set(-bWidth * 0.51, 0.8, 0);
      const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, span * 0.92), bridgeLightMat);
      stripR.position.set(bWidth * 0.51, 0.8, 0);
      bridgeGroup.add(stripL, stripR);
      group.add(bridgeGroup);

      const halfSpanX = (Math.abs(dx) + bWidth) * 0.5;
      const halfSpanZ = (Math.abs(dz) + bWidth) * 0.5;
      colliders.push({
        minX: mx - halfSpanX,
        maxX: mx + halfSpanX,
        minY: bridgeY - bHeight * 0.5,
        maxY: bridgeY + bHeight * 0.5,
        minZ: mz - halfSpanZ,
        maxZ: mz + halfSpanZ,
        kind: 'bridge',
      });
      bridgeCount += 1;
    }
  }

  // 6. Glowing holographic billboards mounted on skyscraper sides
  const neonColors = [0x48e5ff, 0xd85cff, 0xffae3b, 0x52ff9b];
  const signGeo = new THREE.PlaneGeometry(18, 26);
  let signIdx = 0;
  for (const t of towers) {
    if (!t.playable || t.style === 'pad' || t.style === 'cylinder' || signIdx >= 28) continue;
    if (signIdx % 2 === 0 || rand() < 0.55) {
      const color = neonColors[signIdx % neonColors.length];
      const signMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      });
      const sign = new THREE.Mesh(signGeo, signMat);
      const side = signIdx % 4;
      const sy = CITY_GROUND_Y + t.h * (0.4 + (signIdx % 3) * 0.13);
      if (side === 0) {
        sign.position.set(t.x, sy, t.z + t.d * 0.5 + 1.0);
      } else if (side === 1) {
        sign.position.set(t.x, sy, t.z - t.d * 0.5 - 1.0);
      } else if (side === 2) {
        sign.position.set(t.x + t.w * 0.5 + 1.0, sy, t.z);
        sign.rotation.y = Math.PI / 2;
      } else {
        sign.position.set(t.x - t.w * 0.5 - 1.0, sy, t.z);
        sign.rotation.y = Math.PI / 2;
      }
      group.add(sign);
      signIdx += 1;
    }
  }

  // 7. Dense, clearly visible ground & sky-lane hover-traffic streams (340 speeders & light trails)
  const carCount = 340;
  const carGeo = new THREE.BoxGeometry(3.4, 1.5, 1.0);
  const carMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const carMesh = new THREE.InstancedMesh(carGeo, carMat, carCount);
  const cars: TrafficCar[] = [];
  const headCol = new THREE.Color(0xfff0b8);
  const tailCol = new THREE.Color(0xff4238);
  const shuttleCol = new THREE.Color(0x52e5ff);

  const heights = [CITY_GROUND_Y + 3.2, CITY_GROUND_Y + 8.5, CITY_GROUND_Y + 16.5, CITY_GROUND_Y + 28];
  for (let i = 0; i < carCount; i += 1) {
    const axis = i % 2 === 0 ? 'z' : 'x';
    const laneIdx = (i % 7) - 3;
    const dir = i % 4 < 2 ? 1 : -1;
    const lanePos = laneIdx * cellStep + 118 + (dir > 0 ? 7.5 : -7.5);
    const y = heights[i % heights.length];
    const limit = 1100;
    const pos = ((i * 83) % (limit * 2)) - limit;
    const speed = 55 + (i % 6) * 18;
    const len = 10 + (i % 4) * 4;
    cars.push({ axis, lanePos, y, pos, speed, dir, limit, len });
    const col = i % 9 === 0 ? shuttleCol : dir > 0 ? headCol : tailCol;
    carMesh.setColorAt(i, col);
  }
  if (carMesh.instanceColor) carMesh.instanceColor.needsUpdate = true;
  group.add(carMesh);

  const update = (dt: number) => {
    for (let i = 0; i < carCount; i += 1) {
      const c = cars[i];
      c.pos += c.speed * c.dir * dt;
      if (c.pos > c.limit) c.pos = -c.limit;
      else if (c.pos < -c.limit) c.pos = c.limit;

      if (c.axis === 'z') {
        dummy.position.set(c.lanePos, c.y, c.pos);
        dummy.rotation.set(0, 0, 0);
      } else {
        dummy.position.set(c.pos, c.y, c.lanePos);
        dummy.rotation.set(0, Math.PI / 2, 0);
      }
      dummy.scale.set(1, 1, c.len);
      dummy.updateMatrix();
      carMesh.setMatrixAt(i, dummy.matrix);
    }
    carMesh.instanceMatrix.needsUpdate = true;
  };
  update(0.016);

  group.visible = false;
  return { group, colliders, turrets, sunPos, update };
}
