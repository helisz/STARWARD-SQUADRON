import * as THREE from 'three';

export const CITY_ARENA_X = 920;
export const CITY_ARENA_Z = 920;
export const CITY_MAX_ALT = 440;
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
  grad.addColorStop(0.0, '#1c1833'); // Deep twilight indigo zenith
  grad.addColorStop(0.24, '#3d2645'); // Dusky violet
  grad.addColorStop(0.41, '#8c444a'); // Crimson-rose sunset band
  grad.addColorStop(0.51, '#e07b42'); // Burning sunset orange
  grad.addColorStop(0.57, '#f7b35b'); // Bright golden horizon glow
  grad.addColorStop(0.67, '#6b3a44'); // City smog haze below horizon
  grad.addColorStop(1.0, '#1b1424'); // Deep city trench floor
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft dusk cloud streaks
  for (let i = 0; i < 26; i += 1) {
    const cx = ((i * 197) % w);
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

/** Generate an emissive brutalist sci-fi skyscraper facade texture with warm/cool lit windows. */
function createBuildingTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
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

  // Armored durasteel paneling base
  dCtx.fillStyle = '#4e4850';
  dCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Vertical structural ribs & panel seams
  for (let x = 0; x < w; x += 32) {
    dCtx.fillStyle = x % 64 === 0 ? '#3a343d' : '#5d555e';
    dCtx.fillRect(x, 0, 5, h);
  }
  for (let y = 0; y < h; y += 32) {
    dCtx.fillStyle = '#38323a';
    dCtx.fillRect(0, y, w, 3);
  }

  // Deterministic lit office/hab windows
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < 48; row += 1) {
    const wy = row * 10 + 4;
    if (row % 8 === 0) continue; // Mechanical floor gap
    for (let col = 0; col < 16; col += 1) {
      const wx = col * 16 + 4;
      if (col % 4 === 0) continue; // Structural pillar
      const r = rand();
      if (r < 0.42) {
        const warm = r < 0.34;
        const colStr = warm
          ? r < 0.18
            ? '#ffd27a'
            : '#ffae52'
          : '#8ce2ff';
        dCtx.fillStyle = colStr;
        dCtx.fillRect(wx, wy, 9, 5);
        eCtx.fillStyle = colStr;
        eCtx.fillRect(wx, wy, 9, 5);
      } else {
        dCtx.fillStyle = '#24222c';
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

  return { map, emissiveMap };
}

/** Generate a dark lower-level city avenue grid texture with glowing street lanes. */
function createCityGroundTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d1826';
  ctx.fillRect(0, 0, size, size);

  // Dark city blocks
  ctx.fillStyle = '#2a2233';
  for (let y = 0; y < size; y += 64) {
    for (let x = 0; x < size; x += 64) {
      ctx.fillRect(x + 8, y + 8, 48, 48);
    }
  }

  // Glowing avenue centerlines
  ctx.strokeStyle = 'rgba(255, 168, 86, 0.42)';
  ctx.lineWidth = 2;
  for (let p = 0; p < size; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

  // Armored octagonal rooftop pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.8, 3.0, 8), darkMat);
  pad.position.y = 1.5;
  group.add(pad);

  // Rotating turret head
  const head = new THREE.Group();
  head.position.y = 4.6;
  group.add(head);

  const body = new THREE.Mesh(new THREE.BoxGeometry(8.4, 5.2, 9.6), baseMat);
  head.add(body);

  // Glowing targeting sensor eye on turret crown
  const eye = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 1.6), glowMat);
  eye.position.set(0, 3.0, -3.5);
  head.add(eye);

  // Pitching twin cannon barrels pointing along -Z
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

  // Green muzzle rings for visual readability at range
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

/** Builds the Star Wars dusk skyscraper city environment for Operation 03. */
export function buildCityEnvironment(): CityEnvironment {
  const group = new THREE.Group();
  const colliders: CityColliderBox[] = [];
  const turrets: CityTurretRig[] = [];

  // Low sunset sun in the far horizon
  const sunPos = new THREE.Vector3(1680, 420, -2950);

  // 1. Dusk sky dome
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

  // Glowing sunset orb + warm atmospheric halo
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

  // 2. City ground deck (deep glowing avenue grid)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(5800, 5800),
    new THREE.MeshStandardMaterial({
      map: createCityGroundTexture(),
      roughness: 0.85,
      metalness: 0.15,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = CITY_GROUND_Y;
  group.add(ground);

  // 3. Skyscraper layout with WIDE spacing for comfortable dogfighting
  // Grid cells spaced 235m apart so flight alleys between 44-66m wide buildings are ~170-190m wide!
  const { map: bMap, emissiveMap: bEmissive } = createBuildingTextures();
  const buildingMat = new THREE.MeshStandardMaterial({
    map: bMap,
    emissive: new THREE.Color(0xffc988),
    emissiveMap: bEmissive,
    emissiveIntensity: 0.95,
    roughness: 0.62,
    metalness: 0.35,
  });

  const spireMat = new THREE.MeshStandardMaterial({
    color: 0x3b3642,
    roughness: 0.5,
    metalness: 0.65,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });

  interface TowerSpec {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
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

  const cellStep = 235;
  for (let gx = -5; gx <= 5; gx += 1) {
    for (let gz = -5; gz <= 5; gz += 1) {
      const baseX = gx * cellStep;
      const baseZ = gz * cellStep;

      // Leave the player spawn lane (x~0, z~95) & Dreadnought core plaza clear
      if (Math.abs(baseX) < 120 && baseZ > -60 && baseZ < 240) continue;

      const isOuter = Math.abs(gx) >= 4 || Math.abs(gz) >= 4;
      // Sparse organic gaps in inner zone for extra breathing room
      if (!isOuter && rand() < 0.16) continue;

      const jitterX = (rand() - 0.5) * 42;
      const jitterZ = (rand() - 0.5) * 42;
      const x = baseX + jitterX;
      const z = baseZ + jitterZ;

      const w = isOuter ? 62 + rand() * 36 : 44 + rand() * 24;
      const d = isOuter ? 62 + rand() * 36 : 44 + rand() * 24;
      // Keep inner towers below y=160 so the Dreadnought hovering at y=225 commands the sky
      const h = isOuter ? 210 + rand() * 170 : 95 + rand() * 88;

      const key = `${gx},${gz}`;
      const spec: TowerSpec = {
        x,
        z,
        w,
        d,
        h,
        playable: !isOuter,
        hasTurret: false,
        gridKey: key,
      };
      towers.push(spec);
      towerByGrid.set(key, spec);
    }
  }

  // Pick 12 well-spaced inner skyscrapers for active destructible AA turrets
  const innerCandidates = towers
    .filter((t) => t.playable && Math.hypot(t.x, t.z + 80) < 640 && Math.hypot(t.x, t.z - 95) > 150)
    .sort((a, b) => Math.hypot(a.x, a.z + 60) - Math.hypot(b.x, b.z + 60));

  for (let i = 0; i < innerCandidates.length && turrets.length < 12; i += 1) {
    const t = innerCandidates[i];
    // Ensure turrets aren't clustered right next to each other
    const tooClose = turrets.some((ex) => Math.hypot(ex.worldPos.x - t.x, ex.worldPos.z - t.z) < 210);
    if (tooClose) continue;
    t.hasTurret = true;
    const topY = CITY_GROUND_Y + t.h;
    const rig = createAATurretRig(t.x, topY, t.z);
    group.add(rig.group);
    turrets.push(rig);
  }

  // Instantiate skyscraper lower shafts, upper setbacks, roof spires, and red nav beacons
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const baseMesh = new THREE.InstancedMesh(boxGeo, buildingMat, towers.length);
  const topMesh = new THREE.InstancedMesh(boxGeo, buildingMat, towers.length);
  const spireGeo = new THREE.CylinderGeometry(0.6, 2.2, 1, 6);
  const spireMesh = new THREE.InstancedMesh(spireGeo, spireMat, towers.length);
  const beaconGeo = new THREE.SphereGeometry(2.2, 8, 6);
  const beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, towers.length);

  const dummy = new THREE.Object3D();
  towers.forEach((t, idx) => {
    const baseH = t.h * 0.68;
    const topH = t.h * 0.32;
    const baseCenterY = CITY_GROUND_Y + baseH * 0.5;
    const topCenterY = CITY_GROUND_Y + baseH + topH * 0.5;

    dummy.position.set(t.x, baseCenterY, t.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(t.w, baseH, t.d);
    dummy.updateMatrix();
    baseMesh.setMatrixAt(idx, dummy.matrix);

    const topW = t.w * 0.78;
    const topD = t.d * 0.78;
    dummy.position.set(t.x, topCenterY, t.z);
    dummy.scale.set(topW, topH, topD);
    dummy.updateMatrix();
    topMesh.setMatrixAt(idx, dummy.matrix);

    // Roof antenna spire (omit on AA turret pads so turrets sit cleanly on flat roofs)
    const spireH = t.hasTurret ? 0.01 : 18 + (idx % 5) * 7;
    const roofY = CITY_GROUND_Y + t.h;
    dummy.position.set(t.x, roofY + spireH * 0.5, t.z);
    dummy.scale.set(1, spireH, 1);
    dummy.updateMatrix();
    spireMesh.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, roofY + spireH + 1.5, t.z);
    dummy.scale.setScalar(t.hasTurret ? 0.01 : 1);
    dummy.updateMatrix();
    beaconMesh.setMatrixAt(idx, dummy.matrix);

    if (t.playable) {
      // Exact two-tier AABB colliders for the building (base + narrower upper setback)
      colliders.push({
        minX: t.x - t.w * 0.5,
        maxX: t.x + t.w * 0.5,
        minY: CITY_GROUND_Y,
        maxY: CITY_GROUND_Y + baseH,
        minZ: t.z - t.d * 0.5,
        maxZ: t.z + t.d * 0.5,
        kind: 'building',
      });
      colliders.push({
        minX: t.x - topW * 0.5,
        maxX: t.x + topW * 0.5,
        minY: CITY_GROUND_Y + baseH,
        maxY: roofY,
        minZ: t.z - topD * 0.5,
        maxZ: t.z + topD * 0.5,
        kind: 'building',
      });
    }
  });
  baseMesh.instanceMatrix.needsUpdate = true;
  topMesh.instanceMatrix.needsUpdate = true;
  spireMesh.instanceMatrix.needsUpdate = true;
  beaconMesh.instanceMatrix.needsUpdate = true;
  group.add(baseMesh, topMesh, spireMesh, beaconMesh);

  // 4. Elevated Skybridges between neighboring playable skyscrapers (with real AABB colliders!)
  const bridgeMat = new THREE.MeshStandardMaterial({
    color: 0x524c58,
    emissive: new THREE.Color(0xffb562),
    emissiveIntensity: 0.28,
    roughness: 0.55,
    metalness: 0.55,
  });
  const bridgeLightMat = new THREE.MeshBasicMaterial({ color: 0xffd788 });

  let bridgeCount = 0;
  for (const t of towers) {
    if (!t.playable || bridgeCount >= 14) continue;
    const [gx, gz] = t.gridKey.split(',').map(Number);
    // Try connecting to east neighbor or north neighbor
    const neighbors = [
      { key: `${gx + 1},${gz}`, axis: 'x' as const },
      { key: `${gx},${gz - 1}`, axis: 'z' as const },
    ];
    for (const nb of neighbors) {
      if (bridgeCount >= 14) break;
      const other = towerByGrid.get(nb.key);
      if (!other || !other.playable) continue;
      if ((gx * 7 + gz * 13 + (nb.axis === 'x' ? 1 : 2)) % 3 !== 0) continue;

      const minRoof = Math.min(t.h, other.h);
      const bridgeY = CITY_GROUND_Y + Math.max(48, minRoof * (0.52 + (bridgeCount % 3) * 0.12));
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
      const angle = Math.atan2(dx, dz);
      bridgeGroup.rotation.y = angle;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(bWidth, bHeight, span), bridgeMat);
      bridgeGroup.add(deck);

      // Glowing side window strips along both edges of the skybridge
      const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, span * 0.92), bridgeLightMat);
      stripL.position.set(-bWidth * 0.51, 0.8, 0);
      const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, span * 0.92), bridgeLightMat);
      stripR.position.set(bWidth * 0.51, 0.8, 0);
      bridgeGroup.add(stripL, stripR);
      group.add(bridgeGroup);

      // Axis-aligned collision box tightly wrapping the skybridge span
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

  // 5. Glowing holographic billboards mounted on skyscraper sides
  const neonColors = [0x48e5ff, 0xd85cff, 0xffae3b, 0x52ff9b];
  const signGeo = new THREE.PlaneGeometry(18, 26);
  let signIdx = 0;
  for (const t of towers) {
    if (!t.playable || signIdx >= 26) continue;
    if (signIdx % 2 === 0 || rand() < 0.55) {
      const color = neonColors[signIdx % neonColors.length];
      const signMat = new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const sign = new THREE.Mesh(signGeo, signMat);
      const side = signIdx % 4;
      const sy = CITY_GROUND_Y + t.h * (0.42 + (signIdx % 3) * 0.14);
      if (side === 0) {
        sign.position.set(t.x, sy, t.z + t.d * 0.5 + 0.8);
      } else if (side === 1) {
        sign.position.set(t.x, sy, t.z - t.d * 0.5 - 0.8);
      } else if (side === 2) {
        sign.position.set(t.x + t.w * 0.5 + 0.8, sy, t.z);
        sign.rotation.y = Math.PI / 2;
      } else {
        sign.position.set(t.x - t.w * 0.5 - 0.8, sy, t.z);
        sign.rotation.y = Math.PI / 2;
      }
      group.add(sign);
      signIdx += 1;
    }
  }

  // 6. Moving hover-car traffic streams in the lower canyon avenues (purely atmospheric)
  const carCount = 120;
  const carGeo = new THREE.BoxGeometry(2.4, 1.2, 7.5);
  const carMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const carMesh = new THREE.InstancedMesh(carGeo, carMat, carCount);
  const cars: TrafficCar[] = [];
  const headCol = new THREE.Color(0xfff2cc);
  const tailCol = new THREE.Color(0xff4c3b);

  for (let i = 0; i < carCount; i += 1) {
    const axis = i % 2 === 0 ? 'z' : 'x';
    const laneIdx = (i % 7) - 3;
    const dir = i % 4 < 2 ? 1 : -1;
    const lanePos = laneIdx * cellStep + 118 + (dir > 0 ? 10 : -10);
    const y = CITY_GROUND_Y + 12 + (i % 4) * 14;
    const limit = 1050;
    const pos = ((i * 97) % (limit * 2)) - limit;
    const speed = 42 + (i % 5) * 14;
    cars.push({ axis, lanePos, y, pos, speed, dir, limit });
    carMesh.setColorAt(i, dir > 0 ? headCol : tailCol);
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
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carMesh.setMatrixAt(i, dummy.matrix);
    }
    carMesh.instanceMatrix.needsUpdate = true;
  };
  update(0.016);

  group.visible = false;
  return { group, colliders, turrets, sunPos, update };
}
