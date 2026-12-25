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
  muzzleFlashL: THREE.Mesh;
  muzzleFlashR: THREE.Mesh;
}

export function createPlayerShip(textures: TexturePack): PlayerShipRig {
  const root = new THREE.Group();
  root.name = 'ship_player_root';

  const hullGroup = new THREE.Group();
  hullGroup.name = 'ship_player_hull';
  root.add(hullGroup);

  const hullMat = new THREE.MeshLambertMaterial({ map: textures.playerHull });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x394252 });
  const canopyMat = new THREE.MeshLambertMaterial({
    color: 0x1a3048,
    emissive: 0x091624,
  });
  const accentMat = new THREE.MeshLambertMaterial({ color: 0xe0662e });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x5ce8ff });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff3a8 });

  // Main fuselage (points toward -Z)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.52, 3.6), hullMat);
  nose.position.set(0, 0, -2.1);
  hullGroup.add(nose);

  const noseTip = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.34, 1.3), accentMat);
  noseTip.position.set(0, -0.04, -4.3);
  hullGroup.add(noseTip);

  const midBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.78, 2.8), hullMat);
  midBody.position.set(0, 0.02, 0.8);
  hullGroup.add(midBody);

  // Exterior canopy (visible in chase view)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.44, 1.7), canopyMat);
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
  wingAngles.forEach((cfg, idx) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.45), hullMat);
    wing.position.set(cfg.side * 1.95, cfg.yOff, 0.9);
    wing.rotation.z = cfg.rot;
    hullGroup.add(wing);

    const cannon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 2.1), darkMat);
    cannon.position.set(cfg.side * 3.1, cfg.yOff * 1.8, -0.15);
    hullGroup.add(cannon);

    // Engine nacelle + thruster flame
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 1.35), darkMat);
    nacelle.position.set(cfg.side * 0.92, cfg.yOff * 1.4, 1.75);
    hullGroup.add(nacelle);

    const socket = new THREE.Object3D();
    socket.name = `socket_thruster_0${idx + 1}`;
    socket.position.set(cfg.side * 0.92, cfg.yOff * 1.4, 2.55);
    hullGroup.add(socket);

    const flame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.2), flameMat);
    flame.position.set(0, 0, 0.55);
    socket.add(flame);
    thrusterFlames.push(flame);
  });

  // Tail fins
  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 1.1), accentMat);
  finL.position.set(-0.52, 0.58, 1.85);
  hullGroup.add(finL);
  const finR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 1.1), accentMat);
  finR.position.set(0.52, 0.58, 1.85);
  hullGroup.add(finR);

  // Muzzle sockets
  const muzzleLeft = new THREE.Object3D();
  muzzleLeft.name = 'socket_muzzle_l';
  muzzleLeft.position.set(-3.1, 0, -1.25);
  root.add(muzzleLeft);

  const muzzleRight = new THREE.Object3D();
  muzzleRight.name = 'socket_muzzle_r';
  muzzleRight.position.set(3.1, 0, -1.25);
  root.add(muzzleRight);

  const muzzleFlashL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.9), flashMat);
  muzzleFlashL.visible = false;
  muzzleLeft.add(muzzleFlashL);

  const muzzleFlashR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.9), flashMat);
  muzzleFlashR.visible = false;
  muzzleRight.add(muzzleFlashR);

  // Camera anchors (GDD naming convention)
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.name = 'anchor_cockpit_cam';
  cockpitAnchor.position.set(0, 0.52, -0.55);
  root.add(cockpitAnchor);

  const chaseAnchor = new THREE.Object3D();
  chaseAnchor.name = 'anchor_chase_cam';
  chaseAnchor.position.set(0, 2.35, 8.8);
  root.add(chaseAnchor);

  // First-person cockpit interior frame + 3D dashboard base
  // Crisp dynamic radar blips & gauges are drawn on the high-res HUD overlay canvas
  const cockpitGroup = new THREE.Group();
  cockpitGroup.name = 'cockpit_interior';
  root.add(cockpitGroup);

  const frameMat = new THREE.MeshLambertMaterial({ map: textures.cockpitMetal });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0x162230 });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x3be8ff });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xffa63b });

  // Lower dashboard desk
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 0.65), frameMat);
  dash.position.set(0, 0.02, -1.35);
  dash.rotation.x = 0.25;
  cockpitGroup.add(dash);

  // Center radar well housing (3D base)
  const radarWell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 10), trimMat);
  radarWell.position.set(0, 0.18, -1.24);
  radarWell.rotation.x = Math.PI * 0.38;
  cockpitGroup.add(radarWell);

  // Subtle glowing side strips on cockpit console
  const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.03), stripMat);
  stripL.position.set(-0.5, 0.18, -1.16);
  cockpitGroup.add(stripL);
  const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.03), amberMat);
  stripR.position.set(0.5, 0.18, -1.16);
  cockpitGroup.add(stripR);

  // Canopy struts (left, right, top bar) for strong spatial anchor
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

  // Visible nose tips from cockpit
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
    muzzleFlashL,
    muzzleFlashR,
  };
}

export function createEnemyMesh(
  kind: 'fighter' | 'gunboat',
  textures: TexturePack,
): THREE.Group {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshLambertMaterial({ map: textures.enemyHull });
  const glowMat = new THREE.MeshBasicMaterial({ color: kind === 'fighter' ? 0xff4252 : 0xffaa2b });

  if (kind === 'fighter') {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 1.6), hullMat);
    group.add(pod);

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 3.1), hullMat);
    wingL.position.set(-1.95, 0, 0);
    group.add(wingL);

    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 3.1), hullMat);
    wingR.position.set(1.95, 0, 0);
    group.add(wingR);

    const strutL = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 0.55), hullMat);
    strutL.position.set(-1.25, 0, 0);
    group.add(strutL);

    const strutR = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 0.55), hullMat);
    strutR.position.set(1.25, 0, 0);
    group.add(strutR);

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.4, 0.25), glowMat);
    eye.position.set(0, 0.1, -0.82);
    group.add(eye);
  } else {
    // Heavy gunboat
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.8, 5.2), hullMat);
    group.add(body);
    const prow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 2.2), hullMat);
    prow.position.set(0, 0, -3.4);
    group.add(prow);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 2.6), hullMat);
    wing.position.set(0, -0.2, 0.5);
    group.add(wing);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.6), hullMat);
    bridge.position.set(0, 1.35, 0.8);
    group.add(bridge);
    const core = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.4), glowMat);
    core.position.set(0, 0.1, -4.52);
    group.add(core);
  }

  return group;
}

export function createCapitalShip(textures: TexturePack): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ship_capital_dreadnought';

  const hullMat = new THREE.MeshLambertMaterial({ map: textures.capitalHull });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x353c48 });
  const engineGlow = new THREE.MeshBasicMaterial({ color: 0x62e8ff });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5566 });

  // Wedge main hull (constructed from tiered low-poly blocks for crisp silhouette)
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(92, 14, 210), hullMat);
  group.add(mainHull);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(62, 11, 145), hullMat);
  upperDeck.position.set(0, 11, 16);
  group.add(upperDeck);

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

  // Shield generator domes
  const domeGeo = new THREE.OctahedronGeometry(5.5, 0);
  const domeL = new THREE.Mesh(domeGeo, beaconMat);
  domeL.position.set(-14, 52, 56);
  group.add(domeL);
  const domeR = new THREE.Mesh(domeGeo, beaconMat);
  domeR.position.set(14, 52, 56);
  group.add(domeR);

  // Rear engine bank glow
  for (let i = -2; i <= 2; i += 1) {
    const r = i === 0 ? 11 : Math.abs(i) === 1 ? 8 : 6;
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 4, 8), engineGlow);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(i * 18, 0, 106);
    group.add(eng);
  }

  return group;
}
