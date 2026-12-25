import * as THREE from 'three';
import type { TexturePack } from './ProceduralTextures';

export interface PlayerShipRig {
  root: THREE.Group;
  hullGroup: THREE.Group;
  cockpitGroup: THREE.Group;
  cockpitAnchor: THREE.Object3D;
  chaseAnchor: THREE.Object3D;
  muzzleLeft: THREE.Object3D;
  muzzleRight: THREE.Object3D;
  thrusterFlames: THREE.Mesh[];
  thrusterCores: THREE.Mesh[];
  muzzleFlashL: THREE.Mesh;
  muzzleFlashR: THREE.Mesh;
  shieldDome: THREE.Mesh;
}

export interface EnemyMeshRig {
  group: THREE.Group;
  hullMat: THREE.MeshToonMaterial;
}

export interface CapitalShipRig {
  group: THREE.Group;
  shieldDomes: THREE.Mesh[];
  turrets: THREE.Mesh[];
  reactorCore: THREE.Mesh;
  navBeacons: THREE.Mesh[];
}

export function createPlayerShip(textures: TexturePack): PlayerShipRig {
  const root = new THREE.Group();
  root.name = 'ship_player_root';

  const hullGroup = new THREE.Group();
  hullGroup.name = 'ship_player_hull';
  root.add(hullGroup);

  const hullMat = new THREE.MeshToonMaterial({
    map: textures.playerHull,
    gradientMap: textures.toonGradient,
  });
  const darkMat = new THREE.MeshToonMaterial({
    color: 0x394252,
    gradientMap: textures.toonGradient,
  });
  const canopyMat = new THREE.MeshToonMaterial({
    color: 0x1a3652,
    emissive: 0x0b2036,
    gradientMap: textures.toonGradient,
  });
  const accentMat = new THREE.MeshToonMaterial({
    color: 0xe0662e,
    gradientMap: textures.toonGradient,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff7b8 });

  // Main fuselage (points toward -Z)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.5, 3.6), hullMat);
  nose.position.set(0, 0, -2.1);
  hullGroup.add(nose);

  const noseTip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 1.4), accentMat);
  noseTip.position.set(0, -0.05, -4.4);
  hullGroup.add(noseTip);

  const midBody = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.8, 2.9), hullMat);
  midBody.position.set(0, 0.02, 0.8);
  hullGroup.add(midBody);

  // Side intake blocks
  const intakeL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 1.5), darkMat);
  intakeL.position.set(-0.92, -0.06, -0.45);
  hullGroup.add(intakeL);
  const intakeR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 1.5), darkMat);
  intakeR.position.set(0.92, -0.06, -0.45);
  hullGroup.add(intakeR);

  // Exterior canopy (visible in chase view)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.46, 1.75), canopyMat);
  canopy.position.set(0, 0.56, -0.35);
  hullGroup.add(canopy);

  // Twin swept split wings (iconic silhouettes, original geometry)
  const wingAngles = [
    { side: -1, yOff: 0.22, rot: -0.22 },
    { side: -1, yOff: -0.22, rot: 0.22 },
    { side: 1, yOff: 0.22, rot: 0.22 },
    { side: 1, yOff: -0.22, rot: -0.22 },
  ];

  const thrusterFlames: THREE.Mesh[] = [];
  const thrusterCores: THREE.Mesh[] = [];

  wingAngles.forEach((cfg, idx) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 1.48), hullMat);
    wing.position.set(cfg.side * 1.98, cfg.yOff, 0.9);
    wing.rotation.z = cfg.rot;
    hullGroup.add(wing);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 1.52), accentMat);
    stripe.position.set(cfg.side * 2.25, cfg.yOff * 1.15, 0.9);
    stripe.rotation.z = cfg.rot;
    hullGroup.add(stripe);

    const cannon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.25), darkMat);
    cannon.position.set(cfg.side * 3.15, cfg.yOff * 1.85, -0.2);
    hullGroup.add(cannon);

    // Engine nacelle + dual-core thruster flame
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 1.38), darkMat);
    nacelle.position.set(cfg.side * 0.94, cfg.yOff * 1.4, 1.78);
    hullGroup.add(nacelle);

    const socket = new THREE.Object3D();
    socket.name = `socket_thruster_0${idx + 1}`;
    socket.position.set(cfg.side * 0.94, cfg.yOff * 1.4, 2.58);
    hullGroup.add(socket);

    const flame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.35), flameOuterMat);
    flame.position.set(0, 0, 0.62);
    socket.add(flame);
    thrusterFlames.push(flame);

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.95), flameCoreMat);
    core.position.set(0, 0, 0.4);
    socket.add(core);
    thrusterCores.push(core);
  });

  // Tail fins
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.68, 1.12), accentMat);
  finL.position.set(-0.52, 0.6, 1.85);
  hullGroup.add(finL);
  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.68, 1.12), accentMat);
  finR.position.set(0.52, 0.6, 1.85);
  hullGroup.add(finR);

  // Pixel wireframe shield pulse dome (flashes on hit)
  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(4.1, 1),
    new THREE.MeshBasicMaterial({
      color: 0x48e5ff,
      wireframe: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  shieldDome.visible = false;
  root.add(shieldDome);

  // Muzzle sockets
  const muzzleLeft = new THREE.Object3D();
  muzzleLeft.name = 'socket_muzzle_l';
  muzzleLeft.position.set(-3.15, 0, -1.35);
  root.add(muzzleLeft);

  const muzzleRight = new THREE.Object3D();
  muzzleRight.name = 'socket_muzzle_r';
  muzzleRight.position.set(3.15, 0, -1.35);
  root.add(muzzleRight);

  const muzzleFlashL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 1.05), flashMat);
  muzzleFlashL.visible = false;
  muzzleLeft.add(muzzleFlashL);

  const muzzleFlashR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 1.05), flashMat);
  muzzleFlashR.visible = false;
  muzzleRight.add(muzzleFlashR);

  // Camera anchors (GDD naming convention)
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.name = 'anchor_cockpit_cam';
  cockpitAnchor.position.set(0, 0.52, -0.55);
  root.add(cockpitAnchor);

  const chaseAnchor = new THREE.Object3D();
  chaseAnchor.name = 'anchor_chase_cam';
  chaseAnchor.position.set(0, 2.45, 9.0);
  root.add(chaseAnchor);

  // First-person cockpit interior frame + 3D dashboard base
  const cockpitGroup = new THREE.Group();
  cockpitGroup.name = 'cockpit_interior';
  root.add(cockpitGroup);

  const frameMat = new THREE.MeshToonMaterial({
    map: textures.cockpitMetal,
    gradientMap: textures.toonGradient,
  });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0x132030 });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x3be8ff });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xffa63b });

  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.36, 0.66), frameMat);
  dash.position.set(0, 0.02, -1.35);
  dash.rotation.x = 0.25;
  cockpitGroup.add(dash);

  const radarWell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 10), trimMat);
  radarWell.position.set(0, 0.18, -1.24);
  radarWell.rotation.x = Math.PI * 0.38;
  cockpitGroup.add(radarWell);

  const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.03), stripMat);
  stripL.position.set(-0.5, 0.18, -1.16);
  cockpitGroup.add(stripL);
  const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.03), amberMat);
  stripR.position.set(0.5, 0.18, -1.16);
  cockpitGroup.add(stripR);

  const strutGeo = new THREE.BoxGeometry(0.06, 1.05, 0.06);
  const strutL = new THREE.Mesh(strutGeo, frameMat);
  strutL.position.set(-0.78, 0.56, -1.18);
  strutL.rotation.z = -0.3;
  cockpitGroup.add(strutL);

  const strutR = new THREE.Mesh(strutGeo, frameMat);
  strutR.position.set(0.78, 0.56, -1.18);
  strutR.rotation.z = 0.3;
  cockpitGroup.add(strutR);

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.08), frameMat);
  topBar.position.set(0, 1.04, -1.15);
  cockpitGroup.add(topBar);

  const noseCockpit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.2, 2.2), hullMat);
  noseCockpit.position.set(0, -0.1, -2.55);
  cockpitGroup.add(noseCockpit);

  return {
    root,
    hullGroup,
    cockpitGroup,
    cockpitAnchor,
    chaseAnchor,
    muzzleLeft,
    muzzleRight,
    thrusterFlames,
    thrusterCores,
    muzzleFlashL,
    muzzleFlashR,
    shieldDome,
  };
}

export function createEnemyMesh(
  kind: 'fighter' | 'gunboat',
  textures: TexturePack,
): EnemyMeshRig {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshToonMaterial({
    map: textures.enemyHull,
    gradientMap: textures.toonGradient,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: kind === 'fighter' ? 0xff4252 : 0xffaa2b });

  if (kind === 'fighter') {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 1.6), hullMat);
    group.add(pod);

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 3.2), hullMat);
    wingL.position.set(-1.95, 0, 0);
    group.add(wingL);

    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 3.2), hullMat);
    wingR.position.set(1.95, 0, 0);
    group.add(wingR);

    const strutL = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 0.56), hullMat);
    strutL.position.set(-1.25, 0, 0);
    group.add(strutL);

    const strutR = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.36, 0.56), hullMat);
    strutR.position.set(1.25, 0, 0);
    group.add(strutR);

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.4, 0.25), glowMat);
    eye.position.set(0, 0.1, -0.82);
    group.add(eye);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.85, 5.4), hullMat);
    group.add(body);
    const prow = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.25, 2.3), hullMat);
    prow.position.set(0, 0, -3.5);
    group.add(prow);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.52, 2.7), hullMat);
    wing.position.set(0, -0.2, 0.5);
    group.add(wing);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.15, 1.65), hullMat);
    bridge.position.set(0, 1.4, 0.8);
    group.add(bridge);
    const core = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 0.42), glowMat);
    core.position.set(0, 0.1, -4.65);
    group.add(core);
  }

  return { group, hullMat };
}

export function createCapitalShip(textures: TexturePack): CapitalShipRig {
  const group = new THREE.Group();
  group.name = 'ship_capital_dreadnought';

  const hullMat = new THREE.MeshToonMaterial({
    map: textures.capitalHull,
    gradientMap: textures.toonGradient,
  });
  const darkMat = new THREE.MeshToonMaterial({
    color: 0x353c48,
    gradientMap: textures.toonGradient,
  });
  const engineGlow = new THREE.MeshBasicMaterial({ color: 0x62e8ff });
  const navBeacons: THREE.Mesh[] = [];

  // Wedge main hull (constructed from tiered low-poly blocks for crisp silhouette)
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(92, 14, 210), hullMat);
  group.add(mainHull);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(62, 11, 145), hullMat);
  upperDeck.position.set(0, 11, 16);
  group.add(upperDeck);

  const trench = new THREE.Mesh(new THREE.BoxGeometry(94, 4, 204), darkMat);
  trench.position.set(0, 0, 0);
  group.add(trench);

  const prow = new THREE.Mesh(new THREE.ConeGeometry(46, 110, 4), hullMat);
  prow.rotation.x = -Math.PI / 2;
  prow.rotation.y = Math.PI / 4;
  prow.scale.set(1.0, 1.0, 0.28);
  prow.position.set(0, 0, -155);
  group.add(prow);

  // Command bridge tower
  const towerStem = new THREE.Mesh(new THREE.BoxGeometry(20, 26, 26), darkMat);
  towerStem.position.set(0, 28, 56);
  group.add(towerStem);

  const bridgeHead = new THREE.Mesh(new THREE.BoxGeometry(40, 10, 18), hullMat);
  bridgeHead.position.set(0, 44, 56);
  group.add(bridgeHead);

  // Destructible Stage 1: Shield Generator Domes
  const domeGeo = new THREE.OctahedronGeometry(7.2, 0);
  const shieldDomes: THREE.Mesh[] = [];
  [-16, 16].forEach((x, idx) => {
    const domeMat = new THREE.MeshBasicMaterial({ color: 0xff44aa });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.name = `boss_shield_dome_${idx}`;
    dome.position.set(x, 54, 56);
    group.add(dome);
    shieldDomes.push(dome);
  });

  // Destructible Stage 2: Deck Turret Array
  const turrets: THREE.Mesh[] = [];
  const turretCoords: [number, number, number][] = [
    [-26, 19, -20],
    [26, 19, -20],
    [0, 19, -68],
  ];
  turretCoords.forEach(([x, y, z], idx) => {
    const tMat = new THREE.MeshBasicMaterial({ color: 0xffaa2b });
    const turret = new THREE.Mesh(new THREE.BoxGeometry(10, 7, 10), tMat);
    turret.name = `boss_turret_${idx}`;
    turret.position.set(x, y, z);
    group.add(turret);
    turrets.push(turret);
  });

  // Destructible Stage 3: Exposed Reactor Core
  const reactorMat = new THREE.MeshBasicMaterial({ color: 0x3be8ff });
  const reactorCore = new THREE.Mesh(new THREE.OctahedronGeometry(11.5, 0), reactorMat);
  reactorCore.name = 'boss_reactor_core';
  reactorCore.position.set(0, -14, -10);
  reactorCore.visible = false;
  group.add(reactorCore);

  // Rear engine bank glow
  for (let i = -2; i <= 2; i += 1) {
    const r = i === 0 ? 11.5 : Math.abs(i) === 1 ? 8.5 : 6.2;
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 4.5, 8), engineGlow);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(i * 18, 0, 106);
    group.add(eng);
  }

  // Blinking navigation beacons
  const beaconGeo = new THREE.BoxGeometry(2.8, 2.8, 2.8);
  const beaconCoords: [number, number, number][] = [
    [-46, 8, -98],
    [46, 8, -98],
    [-46, 8, 98],
    [46, 8, 98],
  ];
  beaconCoords.forEach(([x, y, z]) => {
    const b = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0xff4252 }));
    b.position.set(x, y, z);
    group.add(b);
    navBeacons.push(b);
  });

  return { group, shieldDomes, turrets, reactorCore, navBeacons };
}
