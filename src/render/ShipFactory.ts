import * as THREE from 'three';
import type { TexturePack } from './ProceduralTextures';
import { CockpitPanel } from './CockpitPanel';

export interface PlayerShipRig {
  root: THREE.Group;
  hullGroup: THREE.Group;
  cockpitGroup: THREE.Group;
  cockpitPanel: CockpitPanel;
  cockpitScreen: THREE.Mesh;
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
  hullMat: THREE.MeshStandardMaterial;
}

export interface CapitalShipRig {
  group: THREE.Group;
  shieldDomes: THREE.Mesh[];
  turrets: THREE.Mesh[];
  reactorCore: THREE.Mesh;
  navBeacons: THREE.Mesh[];
}

function makeSweptWingGeometry(span: number, rootChord: number, tipChord: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -rootChord * 0.5);
  shape.lineTo(span, -tipChord * 0.5 + 0.55);
  shape.lineTo(span, tipChord * 0.5 + 0.55);
  shape.lineTo(0, rootChord * 0.5);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.25,
    bevelSize: 0.04,
    bevelSegments: 1,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

export function createPlayerShip(textures: TexturePack): PlayerShipRig {
  const root = new THREE.Group();
  root.name = 'ship_player_root';

  const hullGroup = new THREE.Group();
  hullGroup.name = 'ship_player_hull';
  root.add(hullGroup);

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.playerHull,
    bumpMap: textures.playerBump,
    bumpScale: 0.08,
    roughnessMap: textures.playerRoughness,
    roughness: 0.56,
    metalness: 0.62,
    envMapIntensity: 1.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x3b4657,
    bumpMap: textures.playerBump,
    bumpScale: 0.05,
    roughness: 0.48,
    metalness: 0.72,
    envMapIntensity: 1.25,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x2a6ea8,
    emissive: 0x0d2642,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.28,
    envMapIntensity: 1.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xe6642b,
    roughness: 0.34,
    metalness: 0.35,
    envMapIntensity: 1.15,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.28,
    metalness: 0.85,
    envMapIntensity: 1.45,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7b2e });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa5c });

  // Sleek tapered nose cone (faceted octagonal fuselage pointing toward -Z)
  const noseGeo = new THREE.CylinderGeometry(0.18, 0.62, 4.4, 8);
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1.08, 0.62, 1.0);
  const nose = new THREE.Mesh(noseGeo, hullMat);
  nose.position.set(0, -0.02, -2.5);
  hullGroup.add(nose);

  // Sharp nose pitot / sensor tip
  const tipGeo = new THREE.ConeGeometry(0.18, 1.05, 6);
  tipGeo.rotateX(-Math.PI / 2);
  const tip = new THREE.Mesh(tipGeo, accentMat);
  tip.position.set(0, -0.03, -5.15);
  hullGroup.add(tip);

  // Sculpted mid fuselage + dorsal spine
  const midGeo = new THREE.CylinderGeometry(0.62, 0.92, 3.2, 8);
  midGeo.rotateX(-Math.PI / 2);
  midGeo.scale(1.18, 0.64, 1.0);
  const midBody = new THREE.Mesh(midGeo, hullMat);
  midBody.position.set(0, 0.0, 1.05);
  hullGroup.add(midBody);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 3.4), darkMat);
  spine.position.set(0, 0.42, 0.85);
  hullGroup.add(spine);

  // Recessed armored canopy bubble
  const canopyGeo = new THREE.SphereGeometry(0.54, 10, 8);
  canopyGeo.scale(0.88, 0.56, 2.05);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.48, -0.45);
  hullGroup.add(canopy);

  // Canopy frame ribs
  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.14), darkMat);
  rib.position.set(0, 0.64, -0.82);
  hullGroup.add(rib);

  // Sculpted side engine intake cowlings
  [-1, 1].forEach((side) => {
    const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.5, 2.6), darkMat);
    cowling.position.set(side * 1.02, -0.05, 0.85);
    hullGroup.add(cowling);

    const intakeRing = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.56, 0.24), accentMat);
    intakeRing.position.set(side * 1.02, -0.05, -0.48);
    hullGroup.add(intakeRing);

    const intakeHole = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.34, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x0c1828 }),
    );
    intakeHole.position.set(side * 1.02, -0.05, -0.58);
    hullGroup.add(intakeHole);

    // Sensor blister
    const blister = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 6), goldMat);
    blister.rotation.x = Math.PI / 2;
    blister.position.set(side * 0.66, -0.26, -1.65);
    hullGroup.add(blister);
  });

  // Swept beveled split wings + laser barrels + cooling fins + quad thrusters
  const wingGeo = makeSweptWingGeometry(2.65, 1.85, 0.72, 0.1);
  const thrusterFlames: THREE.Mesh[] = [];
  const thrusterCores: THREE.Mesh[] = [];

  const wingConfigs = [
    { side: -1, yOff: 0.22, rot: -0.22 },
    { side: -1, yOff: -0.22, rot: 0.22 },
    { side: 1, yOff: 0.22, rot: 0.22 },
    { side: 1, yOff: -0.22, rot: -0.22 },
  ];

  wingConfigs.forEach((cfg, idx) => {
    const wing = new THREE.Mesh(wingGeo, hullMat);
    wing.position.set(cfg.side * 2.15, cfg.yOff, 1.0);
    wing.scale.set(cfg.side, 1, 1);
    wing.rotation.z = cfg.rot;
    hullGroup.add(wing);

    // Wing racing stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 1.1), accentMat);
    stripe.position.set(cfg.side * 2.2, cfg.yOff * 1.25, 0.98);
    stripe.rotation.z = cfg.rot;
    hullGroup.add(stripe);

    // Wingtip laser cannon barrel & emitter ring
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 2.85, 6), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(cfg.side * 3.45, cfg.yOff * 2.15, -0.15);
    hullGroup.add(barrel);

    const tipEmit = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 6), goldMat);
    tipEmit.rotation.x = Math.PI / 2;
    tipEmit.position.set(cfg.side * 3.45, cfg.yOff * 2.15, -1.55);
    hullGroup.add(tipEmit);

    // Cylindrical engine pod + thruster nozzle + layered glowing exhaust
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.65, 8), darkMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(cfg.side * 0.96, cfg.yOff * 1.45, 1.85);
    hullGroup.add(nacelle);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.35, 8), goldMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(cfg.side * 0.96, cfg.yOff * 1.45, 2.62);
    hullGroup.add(nozzle);

    const socket = new THREE.Object3D();
    socket.name = `socket_thruster_0${idx + 1}`;
    socket.position.set(cfg.side * 0.96, cfg.yOff * 1.45, 2.75);
    hullGroup.add(socket);

    const flameGeo = new THREE.ConeGeometry(0.22, 1.6, 6);
    flameGeo.rotateX(Math.PI / 2);
    const flame = new THREE.Mesh(flameGeo, flameOuterMat);
    flame.position.set(0, 0, 0.8);
    socket.add(flame);
    thrusterFlames.push(flame);

    const coreGeo = new THREE.ConeGeometry(0.11, 1.1, 6);
    coreGeo.rotateX(Math.PI / 2);
    const core = new THREE.Mesh(coreGeo, flameCoreMat);
    core.position.set(0, 0, 0.52);
    socket.add(core);
    thrusterCores.push(core);
  });

  // Angled twin tail stabilizers
  [-1, 1].forEach((side) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 1.25), accentMat);
    fin.position.set(side * 0.62, 0.68, 2.02);
    fin.rotation.z = side * -0.22;
    fin.rotation.x = -0.22;
    hullGroup.add(fin);

    // Wingtip port (red) / starboard (green) navigation beacons
    const navLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 0.24),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff4252 : 0x52ff9b }),
    );
    navLight.position.set(side * 3.52, 0, 0.9);
    hullGroup.add(navLight);
  });

  // Canopy glass glint & dorsal cooling radiator
  const glint = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.05, 0.95),
    new THREE.MeshBasicMaterial({ color: 0x9be7ff }),
  );
  glint.position.set(-0.22, 0.72, -0.5);
  hullGroup.add(glint);

  // Rear stabilizer keel
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 1.0), goldMat);
  rudder.position.set(0, -0.52, 2.1);
  hullGroup.add(rudder);

  // Pixel wireframe shield pulse dome (flashes on hit)
  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(4.4, 1),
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
  muzzleLeft.position.set(-3.45, 0, -1.7);
  root.add(muzzleLeft);

  const muzzleRight = new THREE.Object3D();
  muzzleRight.name = 'socket_muzzle_r';
  muzzleRight.position.set(3.45, 0, -1.7);
  root.add(muzzleRight);

  const muzzleFlashL = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), flashMat);
  muzzleFlashL.visible = false;
  muzzleLeft.add(muzzleFlashL);

  const muzzleFlashR = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), flashMat);
  muzzleFlashR.visible = false;
  muzzleRight.add(muzzleFlashR);

  // Camera anchors
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.name = 'anchor_cockpit_cam';
  cockpitAnchor.position.set(0, 0.56, -0.55);
  root.add(cockpitAnchor);

  const chaseAnchor = new THREE.Object3D();
  chaseAnchor.name = 'anchor_chase_cam';
  chaseAnchor.position.set(0, 2.45, 9.2);
  root.add(chaseAnchor);

  // First-person cockpit interior frame + diegetic 3D instrument console
  // Pivoted directly at cockpitAnchor (0, 0.56, -0.55) so camera + cockpit roll rigidly together
  const cockpitGroup = new THREE.Group();
  cockpitGroup.name = 'cockpit_interior';
  cockpitGroup.position.copy(cockpitAnchor.position);
  root.add(cockpitGroup);

  const cOffY = -cockpitAnchor.position.y;
  const cOffZ = -cockpitAnchor.position.z;

  // Brushed titanium cockpit material with readable interior bounce while catching angled sunlight
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xc2d0e2,
    map: textures.cockpitMetal,
    bumpMap: textures.cockpitBump,
    bumpScale: 0.04,
    roughness: 0.48,
    metalness: 0.44,
    emissive: 0x2e4664,
    emissiveIntensity: 0.44,
    envMapIntensity: 1.45,
  });

  // Soft short-range cockpit interior instrument glow so dash & bolsters stay legible when backlit
  const cockpitFillLight = new THREE.PointLight(0x9ad4ff, 1.45, 3.6, 1.4);
  cockpitFillLight.position.set(0, 0.42 + cOffY, -1.02 + cOffZ);
  cockpitGroup.add(cockpitFillLight);

  const cockpitPanel = new CockpitPanel();

  // Sloped lower instrument housing placed cleanly BEHIND screenMesh so zero bottom clipping occurs
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.34, 0.42), frameMat);
  dash.position.set(0, 0.06 + cOffY, -1.68 + cOffZ);
  dash.rotation.x = 0.18;
  cockpitGroup.add(dash);

  // Side console bolsters flanking the screen (catching dramatic angled sunlight)
  [-0.78, 0.78].forEach((x) => {
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.78), frameMat);
    bolster.position.set(x, 0.12 + cOffY, -1.40 + cOffZ);
    bolster.rotation.z = x < 0 ? -0.22 : 0.22;
    cockpitGroup.add(bolster);
  });

  // Live diegetic 3D instrument display plane — exact frustum framing (64%..97% screen Y) so 100% is visible
  const cockpitScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.36),
    new THREE.MeshBasicMaterial({
      map: cockpitPanel.texture,
      fog: false,
    }),
  );
  cockpitScreen.name = 'cockpit_instrument_screen';
  cockpitScreen.position.set(0, 0.22 + cOffY, -1.37 + cOffZ);
  cockpitScreen.rotation.x = -0.10;
  cockpitScreen.renderOrder = 1;
  cockpitGroup.add(cockpitScreen);

  // Diagonal armored canopy struts framing the pilot viewport (beveled to catch sunlight)
  const strutGeo = new THREE.BoxGeometry(0.075, 1.18, 0.075);
  const strutL = new THREE.Mesh(strutGeo, frameMat);
  strutL.position.set(-0.84, 0.54 + cOffY, -1.16 + cOffZ);
  strutL.rotation.z = -0.32;
  cockpitGroup.add(strutL);

  const strutR = new THREE.Mesh(strutGeo, frameMat);
  strutR.position.set(0.84, 0.54 + cOffY, -1.16 + cOffZ);
  strutR.rotation.z = 0.32;
  cockpitGroup.add(strutR);

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.08, 0.09), frameMat);
  topBar.position.set(0, 1.06 + cOffY, -1.15 + cOffZ);
  cockpitGroup.add(topBar);

  // Subtle curved-feel canopy glass reflection tint (low opacity so visibility stays crystal clear)
  const canopyGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.72, 1.02),
    new THREE.MeshStandardMaterial({
      color: 0x99ccff,
      transparent: true,
      opacity: 0.045,
      roughness: 0.06,
      metalness: 0.4,
      depthWrite: false,
      envMapIntensity: 2.0,
    }),
  );
  canopyGlass.position.set(0, 0.58 + cOffY, -1.19 + cOffZ);
  canopyGlass.renderOrder = 0;
  cockpitGroup.add(canopyGlass);

  // Visible sculpted ship nose ahead of the canopy (kept cleanly below the instrument screen)
  const noseCockpit = new THREE.Mesh(noseGeo, hullMat);
  noseCockpit.position.set(0, -0.36 + cOffY, -3.25 + cOffZ);
  cockpitGroup.add(noseCockpit);

  return {
    root,
    hullGroup,
    cockpitGroup,
    cockpitPanel,
    cockpitScreen,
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
  kind: 'fighter' | 'gunboat' | 'elite',
  textures: TexturePack,
): EnemyMeshRig {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.enemyHull,
    bumpMap: textures.enemyBump,
    bumpScale: 0.07,
    roughness: 0.44,
    metalness: 0.68,
    emissive: kind === 'elite' ? 0x3b1f2e : 0x222c42,
    emissiveIntensity: kind === 'elite' ? 0.48 : 0.36,
    envMapIntensity: 1.35,
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: kind === 'elite' ? 0xff2e63 : kind === 'fighter' ? 0xff4252 : 0xffaa2b,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: kind === 'elite' ? 0x30384c : 0x4b5770,
    bumpMap: textures.enemyBump,
    bumpScale: 0.05,
    roughness: 0.46,
    metalness: 0.74,
    emissive: 0x161f30,
    emissiveIntensity: 0.25,
    envMapIntensity: 1.25,
  });

  if (kind === 'fighter') {
    const pod = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), hullMat);
    group.add(pod);

    const wingGeo = new THREE.CylinderGeometry(2.15, 2.15, 0.16, 6);
    wingGeo.rotateZ(Math.PI / 2);

    const wingL = new THREE.Mesh(wingGeo, hullMat);
    wingL.position.set(-2.05, 0, 0);
    group.add(wingL);

    const wingR = new THREE.Mesh(wingGeo, hullMat);
    wingR.position.set(2.05, 0, 0);
    group.add(wingR);

    const strutL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), darkMat);
    strutL.rotation.z = Math.PI / 2;
    strutL.position.set(-1.25, 0, 0);
    group.add(strutL);

    const strutR = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), darkMat);
    strutR.rotation.z = Math.PI / 2;
    strutR.position.set(1.25, 0, 0);
    group.add(strutR);

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.3), glowMat);
    eye.position.set(0, 0.1, -0.82);
    group.add(eye);
  } else if (kind === 'elite') {
    // Larger, aggressive twin-dagger Elite Ace interceptor (~1.55x fighter silhouette)
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6b85c,
      roughness: 0.28,
      metalness: 0.86,
      emissive: 0x3a260a,
      emissiveIntensity: 0.35,
      envMapIntensity: 1.4,
    });
    const corePod = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), hullMat);
    corePod.scale.set(1.1, 0.85, 1.45);
    group.add(corePod);

    const noseBlade = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.8, 6), darkMat);
    noseBlade.rotation.x = -Math.PI / 2;
    noseBlade.position.set(0, 0, -2.55);
    group.add(noseBlade);

    // Bent dagger wings (upper & lower swept blades on both sides)
    [-1, 1].forEach((side) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 1.1), darkMat);
      strut.position.set(side * 1.9, 0, 0.1);
      group.add(strut);

      const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.5, 5.2), hullMat);
      upperBlade.position.set(side * 3.15, 0.95, -0.2);
      upperBlade.rotation.z = side * 0.34;
      group.add(upperBlade);

      const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.5, 5.2), hullMat);
      lowerBlade.position.set(side * 3.15, -0.95, -0.2);
      lowerBlade.rotation.z = side * -0.34;
      group.add(lowerBlade);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 5.4), goldMat);
      trim.position.set(side * 3.45, 0, -0.2);
      group.add(trim);

      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.9, 6), glowMat);
      eng.rotation.x = Math.PI / 2;
      eng.position.set(side * 1.05, 0, 1.85);
      group.add(eng);
    });

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.45), glowMat);
    visor.position.set(0, 0.28, -1.65);
    group.add(visor);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.85, 5.4), hullMat);
    group.add(body);
    const prow = new THREE.Mesh(new THREE.ConeGeometry(1.75, 3.0, 6), hullMat);
    prow.rotation.x = -Math.PI / 2;
    prow.position.set(0, 0, -4.1);
    group.add(prow);
    const wing = new THREE.Mesh(makeSweptWingGeometry(3.6, 2.6, 1.1, 0.28), hullMat);
    wing.position.set(1.8, -0.2, 0.4);
    group.add(wing);
    const wingL = new THREE.Mesh(makeSweptWingGeometry(3.6, 2.6, 1.1, 0.28), hullMat);
    wingL.position.set(-1.8, -0.2, 0.4);
    wingL.scale.x = -1;
    group.add(wingL);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.15, 1.65), darkMat);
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

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.capitalHull,
    bumpMap: textures.capitalBump,
    bumpScale: 0.22,
    roughness: 0.5,
    metalness: 0.64,
    emissive: 0x1d283b,
    emissiveIntensity: 0.3,
    envMapIntensity: 1.35,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x475369,
    bumpMap: textures.capitalBump,
    bumpScale: 0.16,
    roughness: 0.52,
    metalness: 0.72,
    emissive: 0x141c2b,
    emissiveIntensity: 0.22,
    envMapIntensity: 1.25,
  });
  const engineGlow = new THREE.MeshBasicMaterial({ color: 0x62e8ff });
  const navBeacons: THREE.Mesh[] = [];

  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(92, 14, 210), hullMat);
  group.add(mainHull);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(62, 11, 145), hullMat);
  upperDeck.position.set(0, 11, 16);
  group.add(upperDeck);

  const midTier = new THREE.Mesh(new THREE.BoxGeometry(44, 7, 92), hullMat);
  midTier.position.set(0, 18, 28);
  group.add(midTier);

  // Glowing blue side hangar bays
  const hangarMat = new THREE.MeshBasicMaterial({ color: 0x52e8ff });
  [-46.2, 46.2].forEach((x) => {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5.5, 28), hangarMat);
    bay.position.set(x, 0, -18);
    group.add(bay);
  });

  const trench = new THREE.Mesh(new THREE.BoxGeometry(94, 4, 204), darkMat);
  trench.position.set(0, 0, 0);
  group.add(trench);

  const prow = new THREE.Mesh(new THREE.ConeGeometry(46, 110, 4), hullMat);
  prow.rotation.x = -Math.PI / 2;
  prow.rotation.y = Math.PI / 4;
  prow.scale.set(1.0, 1.0, 0.28);
  prow.position.set(0, 0, -155);
  group.add(prow);

  const towerStem = new THREE.Mesh(new THREE.BoxGeometry(20, 26, 26), darkMat);
  towerStem.position.set(0, 28, 56);
  group.add(towerStem);

  const bridgeHead = new THREE.Mesh(new THREE.BoxGeometry(40, 10, 18), hullMat);
  bridgeHead.position.set(0, 44, 56);
  group.add(bridgeHead);

  // Lit bridge viewport strip + dorsal sensor spire
  const bridgeWindow = new THREE.Mesh(
    new THREE.BoxGeometry(32, 2.2, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xfff0b3 }),
  );
  bridgeWindow.position.set(0, 44.5, 46.6);
  group.add(bridgeWindow);

  const spire = new THREE.Mesh(new THREE.BoxGeometry(2.5, 18, 2.5), darkMat);
  spire.position.set(0, 58, 58);
  group.add(spire);

  // Smaller shield domes seated flush on the bridge tower shield pods
  const domeGeo = new THREE.OctahedronGeometry(3.8, 1);
  const shieldDomes: THREE.Mesh[] = [];
  [-15, 15].forEach((x, idx) => {
    const domeMat = new THREE.MeshBasicMaterial({ color: 0xff44aa });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.name = `boss_shield_dome_${idx}`;
    dome.position.set(x, 26.8, 81.2);
    group.add(dome);
    shieldDomes.push(dome);
  });

  // Smaller heavy turrets seated flush along the sloped wedge dorsal deck
  const turrets: THREE.Mesh[] = [];
  const turretCoords: [number, number, number][] = [
    [-20, -2.5, 15],
    [20, -2.5, 15],
    [0, -7.8, -35],
  ];
  turretCoords.forEach(([x, y, z], idx) => {
    const tMat = new THREE.MeshBasicMaterial({ color: 0xffaa2b });
    const turret = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.4, 5.4), tMat);
    turret.name = `boss_turret_${idx}`;
    turret.position.set(x, y, z);
    group.add(turret);
    turrets.push(turret);
  });

  // Reactor core mounted flush under the ventral belly
  const reactorMat = new THREE.MeshBasicMaterial({ color: 0x3be8ff });
  const reactorCore = new THREE.Mesh(new THREE.OctahedronGeometry(8.0, 1), reactorMat);
  reactorCore.name = 'boss_reactor_core';
  reactorCore.position.set(0, -27.5, 10);
  reactorCore.visible = false;
  group.add(reactorCore);

  for (let i = -2; i <= 2; i += 1) {
    const r = i === 0 ? 11.5 : Math.abs(i) === 1 ? 8.5 : 6.2;
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 4.5, 8), engineGlow);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(i * 18, 0, 106);
    group.add(eng);
  }

  // Blinking red nav beacons mounted right on the actual Dreadnought wingtips, bow tip, and bridge crest
  const beaconGeo = new THREE.SphereGeometry(1.6, 10, 8);
  const beaconCoords: [number, number, number][] = [
    [-61.3, -14.6, 93.6],
    [61.3, -14.6, 93.6],
    [0, -17.5, -104.5],
    [0, 27.8, 86.0],
  ];
  beaconCoords.forEach(([x, y, z]) => {
    const b = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: 0xff3b4d }));
    b.position.set(x, y, z);
    group.add(b);
    navBeacons.push(b);
  });

  return { group, shieldDomes, turrets, reactorCore, navBeacons };
}
