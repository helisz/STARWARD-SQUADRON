import * as THREE from 'three';
import { applyHeightFog } from './AtmosphereShaders';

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

/** Load a seamless AI-generated JPEG texture with proper tiling & anisotropy. */
function loadCityTex(
  loader: THREE.TextureLoader,
  url: string,
  repeatX: number,
  repeatY: number,
): THREE.Texture {
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Builds a higher-polygon beveled/chamfered architectural skyscraper prism (16 side faces)
 * with clean non-distorted UVs so AI facade textures wrap crisply around beveled corners.
 */
function createChamferedTowerGeo(): THREE.BufferGeometry {
  const c = 0.36; // Inner corner before 45-deg chamfer
  const e = 0.50; // Outer face half-width
  // 8-point chamfered square contour (CCW from top)
  const pts: [number, number][] = [
    [-c, e],
    [c, e],
    [e, c],
    [e, -c],
    [c, -e],
    [-c, -e],
    [-e, -c],
    [-e, c],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Side walls (2 verts bottom + 2 verts top per edge for crisp normals & clean UVs)
  let uCursor = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % pts.length];
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const uNext = uCursor + segLen;
    const base = positions.length / 3;

    positions.push(x0, -0.5, z0, x1, -0.5, z1, x1, 0.5, z1, x0, 0.5, z0);
    uvs.push(uCursor, 0, uNext, 0, uNext, 1, uCursor, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    uCursor = uNext;
  }

  // Flat roof cap (fan from center)
  const capCenter = positions.length / 3;
  positions.push(0, 0.5, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < pts.length; i += 1) {
    const [x, z] = pts[i];
    positions.push(x, 0.5, z);
    uvs.push(x + 0.5, z + 0.5);
  }
  for (let i = 0; i < pts.length; i += 1) {
    const a = capCenter + 1 + i;
    const b = capCenter + 1 + ((i + 1) % pts.length);
    indices.push(capCenter, b, a);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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

/** Build a detailed destructible rooftop twin-blaster AA turret rig. */
function createAATurretRig(x: number, y: number, z: number): CityTurretRig {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x6f7785,
    roughness: 0.44,
    metalness: 0.68,
    emissive: new THREE.Color(0x18281a),
    emissiveIntensity: 0.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x353b46,
    roughness: 0.52,
    metalness: 0.74,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x45ff7c });

  // Multi-tiered armored octagonal rooftop bastion pad
  const lowerPad = new THREE.Mesh(new THREE.CylinderGeometry(10.2, 11.4, 2.2, 12), darkMat);
  lowerPad.position.y = 1.1;
  group.add(lowerPad);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 9.2, 2.2, 12), baseMat);
  pad.position.y = 3.0;
  group.add(pad);

  const head = new THREE.Group();
  head.position.y = 5.6;
  group.add(head);

  const body = new THREE.Mesh(new THREE.BoxGeometry(8.8, 5.2, 10.2), baseMat);
  head.add(body);
  const cheekL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.8, 7.6), darkMat);
  cheekL.position.set(-4.8, -0.3, 0.4);
  const cheekR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.8, 7.6), darkMat);
  cheekR.position.set(4.8, -0.3, 0.4);
  head.add(cheekL, cheekR);

  const eye = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 1.6), glowMat);
  eye.position.set(0, 3.1, -3.6);
  head.add(eye);

  const barrel = new THREE.Group();
  barrel.position.set(0, 0.9, -3.4);
  head.add(barrel);

  const bGeo = new THREE.CylinderGeometry(0.62, 0.92, 12.2, 10);
  bGeo.rotateX(Math.PI / 2);
  const leftB = new THREE.Mesh(bGeo, darkMat);
  leftB.position.set(-2.2, 0, -5.5);
  const rightB = new THREE.Mesh(bGeo, darkMat);
  rightB.position.set(2.2, 0, -5.5);
  barrel.add(leftB, rightB);

  const muzzleGeo = new THREE.CylinderGeometry(0.86, 0.86, 1.3, 10);
  muzzleGeo.rotateX(Math.PI / 2);
  const mL = new THREE.Mesh(muzzleGeo, glowMat);
  mL.position.set(-2.2, 0, -11.4);
  const mR = new THREE.Mesh(muzzleGeo, glowMat);
  mR.position.set(2.2, 0, -11.4);
  barrel.add(mL, mR);

  return {
    group,
    head,
    barrel,
    baseMat,
    worldPos: new THREE.Vector3(x, y + 7.2, z),
  };
}

type BuildingStyle = 'citadel' | 'ziggurat' | 'cylinder' | 'twin' | 'pad';

/** Builds the Star Wars dusk skyscraper city environment for Operation 03. */
export function buildCityEnvironment(): CityEnvironment {
  const group = new THREE.Group();
  const colliders: CityColliderBox[] = [];
  const turrets: CityTurretRig[] = [];

  const sunPos = new THREE.Vector3(1680, 420, -2950);
  const texLoader = new THREE.TextureLoader();
  const base = import.meta.env.BASE_URL || './';

  // 1. Dusk sky dome + sunset orb + sunset-lit cloud canopy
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

  // Dramatic sunset-lit dusk cloud canopy high above the skyline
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
    ctxArcClose(cCtx);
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

  // 2. High-detail AI-textured Coruscant lower-city ground deck
  const groundTex = loadCityTex(texLoader, `${base}textures/city_ground_deck.jpg`, 18, 18);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    emissive: new THREE.Color(0xffc994),
    emissiveMap: groundTex,
    emissiveIntensity: 0.48,
    bumpMap: groundTex,
    bumpScale: 0.85,
    roughness: 0.76,
    metalness: 0.18,
  });
  applyHeightFog(groundMat, cityFogOpts);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5800, 5800), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = CITY_GROUND_Y;
  ground.receiveShadow = true;
  group.add(ground);

  // 3. Elevated luminous highway viaducts along the main city avenues
  const cellStep = 235;
  const roadTex = loadCityTex(texLoader, `${base}textures/city_bridge_side.jpg`, 18, 1);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    emissive: new THREE.Color(0xffaa55),
    emissiveMap: roadTex,
    emissiveIntensity: 0.35,
    roughness: 0.65,
    metalness: 0.38,
  });
  applyHeightFog(roadMat, cityFogOpts);
  const roadGlowMat = new THREE.MeshBasicMaterial({ color: 0xffc066 });
  const hwyLen = 2200;
  for (const laneIdx of [-2, 0, 2]) {
    const offset = laneIdx * cellStep + 118;
    const hZ = new THREE.Mesh(new THREE.BoxGeometry(22, 3.2, hwyLen), roadMat);
    hZ.position.set(offset, CITY_GROUND_Y + 6.5, 0);
    hZ.receiveShadow = true;
    const sZ = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.4, hwyLen), roadGlowMat);
    sZ.position.set(offset, CITY_GROUND_Y + 6.7, 0);
    const hX = new THREE.Mesh(new THREE.BoxGeometry(hwyLen, 3.2, 22), roadMat);
    hX.position.set(0, CITY_GROUND_Y + 14.5, offset);
    hX.receiveShadow = true;
    const sX = new THREE.Mesh(new THREE.BoxGeometry(hwyLen, 3.4, 1.4), roadGlowMat);
    sX.position.set(0, CITY_GROUND_Y + 14.7, offset);
    group.add(hZ, sZ, hX, sX);
  }

  // 4. Two high-detail AI-generated skyscraper PBR materials (weathered warm durasteel + dark gunmetal high-rise)
  const facadeTexA = loadCityTex(texLoader, `${base}textures/city_tower_facade.jpg`, 1.5, 3);
  const buildingMatA = new THREE.MeshStandardMaterial({
    map: facadeTexA,
    emissive: new THREE.Color(0xffc98c),
    emissiveMap: facadeTexA,
    emissiveIntensity: 0.36,
    bumpMap: facadeTexA,
    bumpScale: 1.15,
    roughness: 0.64,
    metalness: 0.34,
    envMapIntensity: 1.25,
  });
  applyHeightFog(buildingMatA, cityFogOpts);

  const facadeTexB = loadCityTex(texLoader, `${base}textures/city_tower_alt.jpg`, 1.5, 3);
  const buildingMatB = new THREE.MeshStandardMaterial({
    map: facadeTexB,
    emissive: new THREE.Color(0xffc88a),
    emissiveMap: facadeTexB,
    emissiveIntensity: 0.44,
    bumpMap: facadeTexB,
    bumpScale: 1.1,
    roughness: 0.56,
    metalness: 0.42,
    envMapIntensity: 1.35,
  });
  applyHeightFog(buildingMatB, cityFogOpts);

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x453e4d,
    bumpMap: facadeTexA,
    bumpScale: 0.45,
    roughness: 0.48,
    metalness: 0.62,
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
    variant: 0 | 1;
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
  const tints = [0xffffff, 0xe8d8ce, 0xd4dce8, 0xf0dfd2, 0xdad4e4];

  for (let gx = -5; gx <= 5; gx += 1) {
    for (let gz = -5; gz <= 5; gz += 1) {
      const baseX = gx * cellStep;
      const baseZ = gz * cellStep;
      if (Math.abs(baseX) < 120 && baseZ > -60 && baseZ < 240) continue;

      const isOuter = Math.abs(gx) >= 4 || Math.abs(gz) >= 4;
      if (!isOuter && rand() < 0.14) continue;

      const jitterX = (rand() - 0.5) * 38;
      const jitterZ = (rand() - 0.5) * 38;
      const x = baseX + jitterX;
      const z = baseZ + jitterZ;

      const styleIdx = Math.floor(rand() * styles.length);
      const style: BuildingStyle = isOuter && styleIdx === 4 ? 'citadel' : styles[styleIdx];
      const variant: 0 | 1 = rand() < 0.52 ? 0 : 1;
      const tint = tints[Math.floor(rand() * tints.length)];

      let w: number;
      let d: number;
      let h: number;

      if (isOuter) {
        w = 64 + rand() * 40;
        d = 64 + rand() * 40;
        h = 180 + rand() * 210;
      } else if (style === 'pad') {
        w = 62 + rand() * 22;
        d = 62 + rand() * 22;
        h = 38 + rand() * 28;
      } else if (style === 'cylinder') {
        w = 42 + rand() * 18;
        d = w;
        h = 95 + rand() * 95;
      } else if (style === 'ziggurat') {
        w = 60 + rand() * 22;
        d = 60 + rand() * 22;
        h = 110 + rand() * 105;
      } else if (style === 'twin') {
        w = 64 + rand() * 16;
        d = 40 + rand() * 14;
        h = 135 + rand() * 90;
      } else {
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
        variant,
        tint,
        playable: !isOuter,
        hasTurret: false,
        gridKey: key,
      };
      towers.push(spec);
      towerByGrid.set(key, spec);
    }
  }

  // Pick 12 well-spaced inner buildings for active destructible AA turrets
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

  interface InstData {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    tint: number;
  }

  const chamferA: InstData[] = [];
  const chamferB: InstData[] = [];
  const zigA: InstData[] = [];
  const zigB: InstData[] = [];
  const cylA: InstData[] = [];
  const cylB: InstData[] = [];
  const collarTrim: InstData[] = []; // Protruding architectural ledges, rooftop parapets & buttress bands
  const spireInstances: { x: number; y: number; z: number; h: number }[] = [];
  const beaconInstances: { x: number; y: number; z: number }[] = [];

  for (const t of towers) {
    const roofY = CITY_GROUND_Y + t.h;
    const targetChamfer = t.variant === 0 ? chamferA : chamferB;
    const targetZig = t.variant === 0 ? zigA : zigB;
    const targetCyl = t.variant === 0 ? cylA : cylB;

    if (t.style === 'citadel') {
      const h1 = t.h * 0.54;
      const h2 = t.h * 0.30;
      const h3 = t.h * 0.16;
      targetChamfer.push({ x: t.x, y: CITY_GROUND_Y + h1 * 0.5, z: t.z, sx: t.w, sy: h1, sz: t.d, tint: t.tint });
      targetChamfer.push({
        x: t.x,
        y: CITY_GROUND_Y + h1 + h2 * 0.5,
        z: t.z,
        sx: t.w * 0.78,
        sy: h2,
        sz: t.d * 0.78,
        tint: t.tint,
      });
      targetChamfer.push({
        x: t.x,
        y: CITY_GROUND_Y + h1 + h2 + h3 * 0.5,
        z: t.z,
        sx: t.w * 0.54,
        sy: h3,
        sz: t.d * 0.54,
        tint: t.tint,
      });
      // Protruding heavy mechanical collar ledges between tiers & rooftop parapet crown
      collarTrim.push({ x: t.x, y: CITY_GROUND_Y + h1, z: t.z, sx: t.w * 1.06, sy: 4.2, sz: t.d * 1.06, tint: 0xffffff });
      collarTrim.push({ x: t.x, y: CITY_GROUND_Y + h1 + h2, z: t.z, sx: t.w * 0.84, sy: 3.6, sz: t.d * 0.84, tint: 0xffffff });
      collarTrim.push({ x: t.x, y: roofY, z: t.z, sx: t.w * 0.60, sy: 3.2, sz: t.d * 0.60, tint: 0xffffff });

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
      targetZig.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.5,
        z: t.z,
        sx: t.w,
        sy: t.h,
        sz: t.d,
        tint: t.tint,
      });
      // Mid-height armored collar & upper crown cap
      collarTrim.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.45,
        z: t.z,
        sx: t.w * 0.88,
        sy: 4.5,
        sz: t.d * 0.88,
        tint: 0xffffff,
      });
      collarTrim.push({ x: t.x, y: roofY, z: t.z, sx: t.w * 0.62, sy: 4.0, sz: t.d * 0.62, tint: 0xffffff });
      if (!t.hasTurret) {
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
      targetCyl.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.5,
        z: t.z,
        sx: t.w,
        sy: t.h,
        sz: t.d,
        tint: t.tint,
      });
      // Dual glowing observation decks for richer silhouette
      const ringA = new THREE.Mesh(
        new THREE.CylinderGeometry(t.w * 0.65, t.w * 0.65, 5.2, 20),
        ringDeckMat,
      );
      ringA.position.set(t.x, CITY_GROUND_Y + t.h * 0.82, t.z);
      const ringB = new THREE.Mesh(
        new THREE.CylinderGeometry(t.w * 0.58, t.w * 0.58, 3.6, 20),
        trimMat,
      );
      ringB.position.set(t.x, CITY_GROUND_Y + t.h * 0.52, t.z);
      group.add(ringA, ringB);

      if (!t.hasTurret) {
        const sh = 22;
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
      const podH = t.h * 0.26;
      const shaftH = t.h * 0.74;
      const shaftW = t.w * 0.34;
      const offsetX = t.w * 0.31;
      targetChamfer.push({ x: t.x, y: CITY_GROUND_Y + podH * 0.5, z: t.z, sx: t.w, sy: podH, sz: t.d, tint: t.tint });
      targetChamfer.push({
        x: t.x - offsetX,
        y: CITY_GROUND_Y + podH + shaftH * 0.5,
        z: t.z,
        sx: shaftW,
        sy: shaftH,
        sz: t.d * 0.85,
        tint: t.tint,
      });
      targetChamfer.push({
        x: t.x + offsetX,
        y: CITY_GROUND_Y + podH + shaftH * 0.5,
        z: t.z,
        sx: shaftW,
        sy: shaftH,
        sz: t.d * 0.85,
        tint: t.tint,
      });
      // Twin sky-beams connecting the parallel shafts
      collarTrim.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.82,
        z: t.z,
        sx: t.w * 0.68,
        sy: 8.5,
        sz: t.d * 0.55,
        tint: 0xffffff,
      });
      collarTrim.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.55,
        z: t.z,
        sx: t.w * 0.66,
        sy: 5.0,
        sz: t.d * 0.48,
        tint: 0xffffff,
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
      targetChamfer.push({
        x: t.x,
        y: CITY_GROUND_Y + t.h * 0.5,
        z: t.z,
        sx: t.w,
        sy: t.h,
        sz: t.d,
        tint: t.tint,
      });
      collarTrim.push({ x: t.x, y: roofY, z: t.z, sx: t.w * 1.04, sy: 3.0, sz: t.d * 1.04, tint: 0xffffff });
      if (!t.hasTurret) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(t.w * 0.24, t.w * 0.31, 24),
          padRingMat,
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(t.x, roofY + 1.8, t.z);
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

  const buildInstancedBatch = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    list: InstData[],
    castShadows: boolean,
  ) => {
    if (list.length === 0) return;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.castShadow = castShadows;
    mesh.receiveShadow = true;
    list.forEach((b, i) => {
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
  };

  // Higher-poly beveled chamfered skyscraper prisms (2 AI texture variants)
  const chamferGeo = createChamferedTowerGeo();
  buildInstancedBatch(chamferGeo, buildingMatA, chamferA, true);
  buildInstancedBatch(chamferGeo, buildingMatB, chamferB, true);

  // Tapered Coruscant Ziggurats (8-sided chamfered frustum, 2 AI texture variants)
  const zigGeo = new THREE.CylinderGeometry(0.42, 0.72, 1, 8);
  zigGeo.rotateY(Math.PI / 8);
  buildInstancedBatch(zigGeo, buildingMatA, zigA, true);
  buildInstancedBatch(zigGeo, buildingMatB, zigB, true);

  // Higher-poly 20-segment Cylindrical Towers (2 AI texture variants)
  const cylGeo = new THREE.CylinderGeometry(0.48, 0.54, 1, 20);
  buildInstancedBatch(cylGeo, buildingMatA, cylA, true);
  buildInstancedBatch(cylGeo, buildingMatB, cylB, true);

  // Protruding mechanical collars, sky-beams, and armored rooftop parapets
  buildInstancedBatch(chamferGeo, trimMat, collarTrim, false);

  // Instanced Spires & Red Roof Beacons
  if (spireInstances.length > 0) {
    const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 2.2, 1, 8), trimMat, spireInstances.length);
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

  // 5. Detailed Multi-Part Elevated Skybridges with AI Girder/Truss Texture & Support Struts
  const bridgeSideTex = loadCityTex(texLoader, `${base}textures/city_bridge_side.jpg`, 5, 1);
  const bridgeMat = new THREE.MeshStandardMaterial({
    map: bridgeSideTex,
    emissive: new THREE.Color(0xffbe68),
    emissiveMap: bridgeSideTex,
    emissiveIntensity: 0.45,
    bumpMap: bridgeSideTex,
    bumpScale: 1.0,
    roughness: 0.56,
    metalness: 0.52,
    envMapIntensity: 1.25,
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

      const bWidth = 12.5;
      const bHeight = 10.5;

      const bridgeGroup = new THREE.Group();
      bridgeGroup.position.set(mx, bridgeY, mz);
      bridgeGroup.rotation.y = Math.atan2(dx, dz);

      // Main AI-textured girder truss span
      const deck = new THREE.Mesh(new THREE.BoxGeometry(bWidth, bHeight, span), bridgeMat);
      deck.castShadow = true;
      deck.receiveShadow = true;
      bridgeGroup.add(deck);

      // Heavy overhanging upper & lower steel flange rails (adds real 3D depth)
      const topFlange = new THREE.Mesh(new THREE.BoxGeometry(bWidth + 2.8, 1.8, span), trimMat);
      topFlange.position.y = bHeight * 0.5 + 0.6;
      const botFlange = new THREE.Mesh(new THREE.BoxGeometry(bWidth + 2.4, 2.0, span), trimMat);
      botFlange.position.y = -bHeight * 0.5 - 0.8;
      bridgeGroup.add(topFlange, botFlange);

      // Top parapet guard walls along both sides
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, span), trimMat);
        rail.position.set(side * (bWidth * 0.5 + 0.6), bHeight * 0.5 + 2.4, 0);
        bridgeGroup.add(rail);
      }

      // Diagonal heavy support knee-braces anchoring both ends into the skyscraper facades
      for (const endSign of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(bWidth * 0.78, 3.2, 28), trimMat);
        brace.position.set(0, -bHeight * 0.5 - 9.5, endSign * (span * 0.36));
        brace.rotation.x = endSign * 0.62;
        bridgeGroup.add(brace);
      }

      // Glowing under-bridge amber navigation beacon pods
      for (const frac of [-0.28, 0, 0.28]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 4.5), bridgeLightMat);
        pod.position.set(0, -bHeight * 0.5 - 2.1, span * frac);
        bridgeGroup.add(pod);
      }

      group.add(bridgeGroup);

      const halfSpanX = (Math.abs(dx) + bWidth) * 0.5;
      const halfSpanZ = (Math.abs(dz) + bWidth) * 0.5;
      colliders.push({
        minX: mx - halfSpanX,
        maxX: mx + halfSpanX,
        minY: bridgeY - bHeight * 0.5 - 1.8,
        maxY: bridgeY + bHeight * 0.5 + 2.5,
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
        sign.position.set(t.x, sy, t.z + t.d * 0.5 + 1.4);
      } else if (side === 1) {
        sign.position.set(t.x, sy, t.z - t.d * 0.5 - 1.4);
      } else if (side === 2) {
        sign.position.set(t.x + t.w * 0.5 + 1.4, sy, t.z);
        sign.rotation.y = Math.PI / 2;
      } else {
        sign.position.set(t.x - t.w * 0.5 - 1.4, sy, t.z);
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

function ctxArcClose(ctx: CanvasRenderingContext2D): void {
  ctx.fill();
}
