import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { StageId } from '../config/types';
import { buildCityEnvironment, type CityEnvironment } from './CityTerrain';
import {
  buildDesertEnvironment,
  getDesertHeight,
  type DesertEnvironment,
} from './DesertTerrain';
import { LocalMeshCollider } from './MeshCollider';
import { createTexturePack, type TexturePack } from './ProceduralTextures';
import {
  createCapitalShip,
  createEnemyMesh,
  createPlayerShip,
  type CapitalShipRig,
  type EnemyMeshRig,
  type PlayerShipRig,
} from './ShipFactory';

export const MAX_LASERS = 160;
export const MAX_MISSILES = 28;
export const MAX_EXPLOSIONS = 300;
export const MAX_SMOKE = 220;
export const MAX_SHOCKWAVES = 16;
export const MAX_DEBRIS = 96;
export const TRAIL_POINTS = 34;
export const DUST_COUNT = 160;
export const ASTEROID_COUNT = 68;

export interface AsteroidData {
  position: THREE.Vector3;
  radius: number;
}

export class SpaceScene {
  public readonly scene: THREE.Scene;
  public readonly textures: TexturePack;
  public readonly playerRig: PlayerShipRig;
  public readonly capitalRig: CapitalShipRig;
  public readonly capitalShip: THREE.Group;
  public capitalCollider: LocalMeshCollider | null = null;
  public readonly asteroids: AsteroidData[] = [];
  public readonly sunPos = new THREE.Vector3(2170, 1190, -2730);
  public readonly wingTipLocals: THREE.Vector3[] = [
    new THREE.Vector3(-3.39, 0.77, 2.37),
    new THREE.Vector3(3.39, 0.77, 2.37),
    new THREE.Vector3(-3.37, -0.53, 2.08),
    new THREE.Vector3(3.37, -0.53, 2.08),
  ];

  public readonly laserMesh: THREE.InstancedMesh;
  public readonly laserCoreMesh: THREE.InstancedMesh;
  public readonly missileMesh: THREE.InstancedMesh;
  public readonly smokeMesh: THREE.InstancedMesh;
  public readonly explosionMesh: THREE.InstancedMesh;
  public readonly debrisMesh: THREE.InstancedMesh;
  public readonly shockwaveMesh: THREE.InstancedMesh;
  public readonly dustMesh: THREE.InstancedMesh;
  public readonly asteroidMesh: THREE.InstancedMesh;
  public readonly trailRibbons: THREE.Mesh[];
  public readonly fxLightA: THREE.PointLight;
  public readonly fxLightB: THREE.PointLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly keyLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.DirectionalLight;

  public readonly cityEnv: CityEnvironment;

  private readonly fogRef: THREE.FogExp2;
  private readonly desertFogRef: THREE.FogExp2;
  private readonly cityFogRef: THREE.FogExp2;
  private readonly spaceBackdrop: THREE.Group;
  private readonly desertEnv: DesertEnvironment;
  private readonly spaceSunPos = new THREE.Vector3(2170, 1190, -2730);
  private theme: StageId = 'space';
  private dustEnabled = true;
  private readonly enemyRigs = new Map<number, EnemyMeshRig>();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpPos = new THREE.Vector3();
  private readonly dustPositions: THREE.Vector3[] = [];
  private readonly dummyEuler = new THREE.Euler();
  private readonly sunDirNorm = new THREE.Vector3();
  private shadowsEnabled = true;
  private envSpace: THREE.WebGLRenderTarget | null = null;
  private envDesert: THREE.WebGLRenderTarget | null = null;
  private envCity: THREE.WebGLRenderTarget | null = null;
  private canopyGlassMat: THREE.ShaderMaterial | null = null;

  constructor() {
    this.scene = new THREE.Scene();
    this.fogRef = new THREE.FogExp2(0x0b152b, 0.00046);
    this.desertFogRef = new THREE.FogExp2(0xdab789, 0.00024);
    this.cityFogRef = new THREE.FogExp2(0x523142, 0.00028);
    this.scene.fog = this.fogRef;

    this.spaceBackdrop = new THREE.Group();
    this.scene.add(this.spaceBackdrop);

    this.desertEnv = buildDesertEnvironment();
    this.scene.add(this.desertEnv.group);

    this.cityEnv = buildCityEnvironment();
    this.scene.add(this.cityEnv.group);

    this.textures = createTexturePack();

    // Skybox dome (scaled to 5200 so distant celestial bodies stay cleanly inside)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(5200, 32, 20),
      new THREE.MeshBasicMaterial({
        map: this.textures.nebulaSky,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.spaceBackdrop.add(sky);

    // Natural 3D clustered starfield (non-uniform galactic band + clusters + empty dark voids)
    this.buildClusteredStarfield();

    // Unreachable distant ringed gas-giant (3.5x farther & 3.5x larger -> identical apparent size, 48x36 detail)
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(542, 48, 36),
      new THREE.MeshStandardMaterial({
        map: this.textures.planetBands,
        roughness: 0.92,
        metalness: 0.0,
        emissive: new THREE.Color(0x3a3733),
        emissiveMap: this.textures.planetBands,
        emissiveIntensity: 0.42,
        fog: false,
      }),
    );
    planet.position.set(-1610, 508, -2520);
    planet.rotation.set(0.22, -0.45, 0.14);
    this.scene.add(planet);

    // Realistic Fresnel atmospheric limb-scattering halo lit by the golden star
    const sunDirWorld = this.sunPos.clone().sub(planet.position).normalize();
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(568, 48, 36),
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: sunDirWorld },
          uColorCool: { value: new THREE.Color(0x6ea8e8) },
          uColorWarm: { value: new THREE.Color(0xffcfa0) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uSunDir;
          uniform vec3 uColorCool;
          uniform vec3 uColorWarm;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            float rim = clamp(1.0 - max(0.0, dot(-vWorldNormal, viewDir)), 0.0, 1.0);
            float glow = pow(rim, 3.2);
            float sunSide = smoothstep(-0.35, 0.75, dot(vWorldNormal, uSunDir));
            vec3 col = mix(uColorCool, uColorWarm, sunSide * 0.45);
            float alpha = glow * (0.18 + sunSide * 0.62);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    atmo.position.copy(planet.position);
    this.spaceBackdrop.add(atmo);

    // Muted dusty ice-champagne planetary rings (64 segments for crisp silhouette)
    const ringInner = new THREE.Mesh(
      new THREE.RingGeometry(682, 812, 64),
      new THREE.MeshBasicMaterial({
        color: 0xbdb5a6,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.48,
        fog: false,
      }),
    );
    ringInner.position.copy(planet.position);
    ringInner.rotation.set(1.25, 0.22, 0.35);
    this.spaceBackdrop.add(ringInner);

    const ringOuter = new THREE.Mesh(
      new THREE.RingGeometry(840, 980, 64),
      new THREE.MeshBasicMaterial({
        color: 0x8f97a3,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.34,
        fog: false,
      }),
    );
    ringOuter.position.copy(planet.position);
    ringOuter.rotation.set(1.25, 0.22, 0.35);
    this.spaceBackdrop.add(ringOuter);

    // Companion dusty moon near the gas giant
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(118, 24, 18),
      new THREE.MeshStandardMaterial({
        color: 0xaeb4bd,
        roughness: 0.95,
        metalness: 0.0,
        emissive: 0x22262e,
        emissiveIntensity: 0.35,
        fog: false,
      }),
    );
    moon.position.set(-805, 752, -2170);
    this.spaceBackdrop.add(moon);

    // Distant golden star (key light visual source, scaled to match sky dome)
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(182, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff6d6, fog: false }),
    );
    sunCore.position.set(2170, 1190, -2730);
    this.spaceBackdrop.add(sunCore);

    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(300, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffc86b,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        fog: false,
      }),
    );
    sunHalo.position.copy(sunCore.position);
    this.spaceBackdrop.add(sunHalo);

    // Distant majestic spiral galaxy planes anchored deep in the sky dome (brightened)
    const galaxyMat = new THREE.MeshBasicMaterial({
      map: this.textures.spiralGalaxy,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });

    const galaxyA = new THREE.Mesh(new THREE.PlaneGeometry(2310, 2310), galaxyMat);
    galaxyA.position.set(910, 770, -3710);
    galaxyA.lookAt(0, 0, 0);
    galaxyA.rotateZ(0.32);
    this.spaceBackdrop.add(galaxyA);

    const galaxyB = new THREE.Mesh(new THREE.PlaneGeometry(1820, 1820), galaxyMat);
    galaxyB.position.set(-2590, -420, 2100);
    galaxyB.lookAt(0, 0, 0);
    galaxyB.rotateZ(-0.55);
    this.spaceBackdrop.add(galaxyB);

    // Global directional sunlight anchored to the visible golden star
    // Strong directional contrast so 1P cockpit interior and 3P hull clearly shift light/shadow by angle
    this.hemiLight = new THREE.HemisphereLight(0x9bb8eb, 0x261d40, 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff0c4, 3.45);
    this.keyLight.position.copy(sunCore.position);
    this.keyLight.castShadow = false;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 680;
    this.keyLight.shadow.camera.left = -130;
    this.keyLight.shadow.camera.right = 130;
    this.keyLight.shadow.camera.top = 130;
    this.keyLight.shadow.camera.bottom = -130;
    this.keyLight.shadow.bias = -0.00075;
    this.keyLight.shadow.normalBias = 0.42;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Subtle cool-blue cosmic bounce light from the ringed planet / nebula side
    this.rimLight = new THREE.DirectionalLight(0x5ebfff, 0.68);
    this.rimLight.position.copy(planet.position);
    this.scene.add(this.rimLight);

    this.fxLightA = new THREE.PointLight(0xffaa55, 0, 65, 1.5);
    this.fxLightB = new THREE.PointLight(0x55e8ff, 0, 45, 1.5);
    this.scene.add(this.fxLightA, this.fxLightB);

    // Player rig
    this.playerRig = createPlayerShip(this.textures);
    this.scene.add(this.playerRig.root);

    // Capital ship landmark & boss
    this.capitalRig = createCapitalShip(this.textures);
    this.capitalShip = this.capitalRig.group;
    this.capitalShip.position.set(60, -18, -320);
    this.capitalShip.rotation.set(0.05, 0.42, -0.06);
    this.scene.add(this.capitalShip);

    // High-detail sculpted rocky asteroids (Icosahedron detail=2 with organic ridge displacement)
    const astGeo = new THREE.IcosahedronGeometry(1, 2);
    const astPosAttr = astGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < astPosAttr.count; i += 1) {
      const vx = astPosAttr.getX(i);
      const vy = astPosAttr.getY(i);
      const vz = astPosAttr.getZ(i);
      const disp =
        0.88 +
        0.14 * Math.sin(vx * 3.7 + vy * 2.1) +
        0.1 * Math.cos(vz * 4.3 - vx * 1.9) +
        0.06 * Math.sin(vy * 6.2 + vz * 3.4);
      astPosAttr.setXYZ(i, vx * disp, vy * disp, vz * disp);
    }
    astGeo.computeVertexNormals();
    const astMat = new THREE.MeshStandardMaterial({
      map: this.textures.asteroid,
      bumpMap: this.textures.asteroidBump,
      bumpScale: 0.28,
      roughness: 0.9,
      metalness: 0.08,
    });
    this.asteroidMesh = new THREE.InstancedMesh(astGeo, astMat, ASTEROID_COUNT);
    this.asteroidMesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    this.populateAsteroids();
    this.scene.add(this.asteroidMesh);

    // Fine, subtle dust motes (no heavy raindrop streaks)
    const dustGeo = new THREE.BoxGeometry(0.055, 0.055, 0.28);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xaad4ff,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, DUST_COUNT);
    this.dustMesh.frustumCulled = false;
    for (let i = 0; i < DUST_COUNT; i += 1) {
      const p = new THREE.Vector3(
        (Math.random() - 0.5) * 140,
        (Math.random() - 0.5) * 100,
        (Math.random() - 0.5) * 160,
      );
      this.dustPositions.push(p);
      this.tmpMatrix.makeTranslation(p.x, p.y, p.z);
      this.dustMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.dustMesh);

    // Dual-layer high-contrast laser bolts (colored sheath + bright white core)
    const laserGeo = new THREE.BoxGeometry(0.32, 0.32, 6.8);
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.laserMesh = new THREE.InstancedMesh(laserGeo, laserMat, MAX_LASERS);
    this.laserMesh.frustumCulled = false;
    this.laserMesh.count = 0;
    this.scene.add(this.laserMesh);

    const laserCoreGeo = new THREE.BoxGeometry(0.14, 0.14, 5.6);
    const laserCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.laserCoreMesh = new THREE.InstancedMesh(laserCoreGeo, laserCoreMat, MAX_LASERS);
    this.laserCoreMesh.frustumCulled = false;
    this.laserCoreMesh.count = 0;
    this.scene.add(this.laserCoreMesh);

    // Pooled missiles
    const mslGeo = new THREE.BoxGeometry(0.5, 0.5, 2.4);
    const mslMat = new THREE.MeshBasicMaterial({ color: 0xffd15c });
    this.missileMesh = new THREE.InstancedMesh(mslGeo, mslMat, MAX_MISSILES);
    this.missileMesh.frustumCulled = false;
    this.missileMesh.count = 0;
    this.scene.add(this.missileMesh);

    // Pooled missile smoke cubes
    const smokeGeo = new THREE.BoxGeometry(0.7, 0.7, 0.7);
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.count = 0;
    this.scene.add(this.smokeMesh);

    // Pooled 3-stage pixel explosion cubes
    const expGeo = new THREE.BoxGeometry(1, 1, 1);
    const expMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.explosionMesh = new THREE.InstancedMesh(expGeo, expMat, MAX_EXPLOSIONS);
    this.explosionMesh.frustumCulled = false;
    this.explosionMesh.count = 0;
    this.scene.add(this.explosionMesh);

    // Pooled tumbling metallic debris shards for multi-layer explosions
    const debrisGeo = new THREE.BoxGeometry(0.9, 0.22, 1.35);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0xb0bed4,
      roughness: 0.45,
      metalness: 0.75,
      emissive: 0x331c10,
      emissiveIntensity: 0.35,
    });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.count = 0;
    this.scene.add(this.debrisMesh);

    // Pooled expanding shockwave rings
    const ringGeo = new THREE.RingGeometry(0.78, 1.0, 16);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.shockwaveMesh = new THREE.InstancedMesh(ringGeo, ringMat, MAX_SHOCKWAVES);
    this.shockwaveMesh.frustumCulled = false;
    this.shockwaveMesh.count = 0;
    this.scene.add(this.shockwaveMesh);

    // 4 ultra-thin, subtle translucent wingtip contrails (no floating center trail)
    this.trailRibbons = [
      this.createTrailRibbon(0xb8ebff, 0.22),
      this.createTrailRibbon(0xb8ebff, 0.22),
      this.createTrailRibbon(0xb8ebff, 0.22),
      this.createTrailRibbon(0xb8ebff, 0.22),
    ];
    this.scene.add(...this.trailRibbons);
  }

  private enhanceGlbMaterials(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.envMapIntensity = 1.28;
            if (m.map) {
              m.map.minFilter = THREE.LinearMipmapLinearFilter;
              m.map.magFilter = THREE.LinearFilter;
              m.map.generateMipmaps = true;
              m.map.anisotropy = 4;
              m.map.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  public loadCustomModels(
    onProgress?: (ratio: number, status: string) => void,
  ): Promise<void> {
    const loader = new GLTFLoader();
    const base = import.meta.env.BASE_URL || './';
    const expected = [6835204, 6651200, 6395912];
    const progress = [0, 0, 0];

    const emitProgress = (status: string) => {
      const avg = (progress[0] + progress[1] + progress[2]) / 3;
      onProgress?.(Math.max(0, Math.min(1, avg)), status);
    };

    emitProgress('LOADING 3D FLEET ASSETS...');

    // 1. Player X-Fighter GLB
    const loadFighter = new Promise<void>((resolve) => {
      loader.load(
        `${base}models/xfighter.glb`,
        (gltf) => {
          const model = gltf.scene;
          this.enhanceGlbMaterials(model);

          // Rotate -90 deg Y so nose points forward along -Z and thrusters face +Z
          model.rotation.y = -Math.PI / 2;
          model.updateMatrixWorld(true);

          const rawBox = new THREE.Box3().setFromObject(model);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const targetSpan = 7.4;
          const scale = targetSpan / Math.max(0.01, rawSize.x);
          model.scale.setScalar(scale);
          model.updateMatrixWorld(true);

          // Center model on hullGroup origin
          const scaledBox = new THREE.Box3().setFromObject(model);
          const center = scaledBox.getCenter(new THREE.Vector3());
          model.position.sub(center);
          model.updateMatrixWorld(true);

          // Clear procedural hull meshes & thruster lists
          while (this.playerRig.hullGroup.children.length > 0) {
            this.playerRig.hullGroup.remove(this.playerRig.hullGroup.children[0]);
          }
          this.playerRig.thrusterFlames.length = 0;
          this.playerRig.thrusterCores.length = 0;

          model.traverse((node) => {
            if ((node as THREE.Mesh).isMesh) {
              node.castShadow = true;
            }
          });
          this.playerRig.hullGroup.add(model);

          // Exact vertex-measured 4 engine nozzle centers & openings (radius ~0.175)
          const flameOuterMat = new THREE.MeshBasicMaterial({
            color: 0xff7b2e,
            transparent: true,
            opacity: 0.9,
          });
          const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });

          const nozzleCoords: [number, number, number][] = [
            [-0.776, 0.63, 3.32],
            [0.776, 0.631, 3.32],
            [-0.774, -0.409, 3.32],
            [0.774, -0.407, 3.32],
          ];
          nozzleCoords.forEach(([nx, ny, nz], idx) => {
            const socket = new THREE.Object3D();
            socket.name = `socket_thruster_0${idx + 1}`;
            socket.position.set(nx, ny, nz);
            this.playerRig.hullGroup.add(socket);

            const flameGeo = new THREE.ConeGeometry(0.17, 1.38, 10);
            flameGeo.rotateX(Math.PI / 2);
            const flame = new THREE.Mesh(flameGeo, flameOuterMat);
            flame.position.set(0, 0, 0.69);
            socket.add(flame);
            this.playerRig.thrusterFlames.push(flame);

            const coreGeo = new THREE.ConeGeometry(0.09, 0.88, 10);
            coreGeo.rotateX(Math.PI / 2);
            const core = new THREE.Mesh(coreGeo, flameCoreMat);
            core.position.set(0, 0, 0.44);
            socket.add(core);
            this.playerRig.thrusterCores.push(core);
          });

          // Exact vertex-measured 4 X-wing trailing wingtip contrail anchors
          this.wingTipLocals[0].set(-3.39, 0.77, 2.37);
          this.wingTipLocals[1].set(3.39, 0.77, 2.37);
          this.wingTipLocals[2].set(-3.37, -0.53, 2.08);
          this.wingTipLocals[3].set(3.37, -0.53, 2.08);

          progress[0] = 1;
          emitProgress('INTERCEPTOR ONLINE');
          resolve();
        },
        (evt) => {
          const total = evt.lengthComputable && evt.total > 0 ? evt.total : expected[0];
          progress[0] = Math.min(0.98, evt.loaded / total);
          emitProgress('LOADING INTERCEPTOR MODEL...');
        },
        () => {
          progress[0] = 1;
          emitProgress('USING FALLBACK HULL');
          resolve();
        },
      );
    });

    // 2. Dreadnought Capital Ship GLB + Option A 7-Nozzle Star Destroyer Stern Array
    const loadDreadnought = new Promise<void>((resolve) => {
      loader.load(
        `${base}models/dreadnought.glb`,
        (gltf) => {
          const model = gltf.scene;
          this.enhanceGlbMaterials(model);

          // Rotate -90 deg Y so bow points forward along -Z and stern faces +Z
          model.rotation.y = -Math.PI / 2;
          model.updateMatrixWorld(true);

          const rawBox = new THREE.Box3().setFromObject(model);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const targetLength = 210;
          const scale = targetLength / Math.max(0.01, rawSize.z);
          model.scale.setScalar(scale);
          model.updateMatrixWorld(true);

          const scaledBox = new THREE.Box3().setFromObject(model);
          const center = scaledBox.getCenter(new THREE.Vector3());
          model.position.sub(center);
          model.updateMatrixWorld(true);

          // Hide only old procedural hull meshes, keeping boss interactive parts & beacons
          const keep = new Set<THREE.Object3D>([
            ...this.capitalRig.shieldDomes,
            ...this.capitalRig.turrets,
            this.capitalRig.reactorCore,
            ...this.capitalRig.navBeacons,
          ]);
          for (const child of this.capitalRig.group.children) {
            if (!keep.has(child)) {
              child.visible = false;
            }
          }

          this.capitalRig.group.add(model);
          this.capitalCollider = new LocalMeshCollider(model, this.capitalRig.group);

          // Option A: Classic 3 Giant Main + 4 Flanking Secondary Thrusters embedded flush in the V-shaped stern
          const nozzleMetal = new THREE.MeshStandardMaterial({
            color: 0x3b485e,
            roughness: 0.36,
            metalness: 0.84,
            envMapIntensity: 1.45,
          });
          const rimGlowMat = new THREE.MeshBasicMaterial({ color: 0x52e8ff });
          const coreGlowMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff });
          const plumeMat = new THREE.MeshBasicMaterial({
            color: 0x38d2ff,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });

          const nozzleLayout: { x: number; y: number; z: number; r: number }[] = [
            // 3 Giant Main Thrusters
            { x: 0, y: -9.5, z: 103.5, r: 9.5 },
            { x: -20.5, y: -10.0, z: 102.0, r: 8.5 },
            { x: 20.5, y: -10.0, z: 102.0, r: 8.5 },
            // 4 Secondary Flanking Thrusters (inner-lower pair + outer V-taper pair)
            { x: -10.5, y: -16.5, z: 103.0, r: 4.2 },
            { x: 10.5, y: -16.5, z: 103.0, r: 4.2 },
            { x: -36.5, y: -11.0, z: 99.5, r: 5.0 },
            { x: 36.5, y: -11.0, z: 99.5, r: 5.0 },
          ];

          for (const n of nozzleLayout) {
            const pod = new THREE.Group();
            pod.position.set(n.x, n.y, n.z);

            // Heavy armored bell nozzle recessed cleanly into the stern bulkhead
            const bellGeo = new THREE.CylinderGeometry(n.r * 0.78, n.r, n.r * 0.9, 18);
            bellGeo.rotateX(Math.PI / 2);
            const bell = new THREE.Mesh(bellGeo, nozzleMetal);
            bell.position.z = n.r * 0.25;
            pod.add(bell);

            // Glowing cyan plasma inner ring
            const ringGeo = new THREE.CylinderGeometry(n.r * 0.74, n.r * 0.74, 1.4, 18);
            ringGeo.rotateX(Math.PI / 2);
            const ring = new THREE.Mesh(ringGeo, rimGlowMat);
            ring.position.z = n.r * 0.66;
            pod.add(ring);

            // Hot white-cyan core disc
            const coreGeo = new THREE.CircleGeometry(n.r * 0.54, 18);
            const core = new THREE.Mesh(coreGeo, coreGlowMat);
            core.position.z = n.r * 0.76;
            pod.add(core);

            // Giant additive plasma exhaust cone pointing along +Z
            const plumeGeo = new THREE.ConeGeometry(n.r * 0.72, n.r * 3.6, 18);
            plumeGeo.rotateX(Math.PI / 2);
            const plume = new THREE.Mesh(plumeGeo, plumeMat);
            plume.position.z = n.r * 0.76 + n.r * 1.8;
            pod.add(plume);

            this.capitalRig.group.add(pod);
          }

          progress[1] = 1;
          emitProgress('DREADNOUGHT ONLINE');
          resolve();
        },
        (evt) => {
          const total = evt.lengthComputable && evt.total > 0 ? evt.total : expected[1];
          progress[1] = Math.min(0.98, evt.loaded / total);
          emitProgress('LOADING DREADNOUGHT MODEL...');
        },
        () => {
          progress[1] = 1;
          emitProgress('USING FALLBACK FLAGSHIP');
          resolve();
        },
      );
    });

    // 3. First-Person Cockpit Interior GLB (oriented -Z forward, aligned to live cockpitScreen)
    const loadCockpit = new Promise<void>((resolve) => {
      loader.load(
        `${base}models/cockpit.glb`,
        (gltf) => {
          const model = gltf.scene;
          this.enhanceGlbMaterials(model);
          model.traverse((node) => {
            if ((node as THREE.Mesh).isMesh) {
              const mesh = node as THREE.Mesh;
              mesh.castShadow = false;
              mesh.receiveShadow = false;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.emissive.setHex(0x283c56);
                  m.emissiveIntensity = 0.34;
                  m.envMapIntensity = 1.45;
                  m.roughness = Math.max(0.32, Math.min(0.75, m.roughness));
                  m.metalness = Math.min(0.65, m.metalness);
                  m.needsUpdate = true;
                }
              }
            }
          });

          // Scale 3.2x and position pilot eye cleanly above nose & behind canopy struts
          const s = 3.2;
          model.scale.setScalar(s);
          model.position.set(0, -0.295 * s, -0.58 * s);
          model.updateMatrixWorld(true);

          // Hide old procedural cockpit frame meshes while keeping live cockpitScreen & fill light
          for (const child of this.playerRig.cockpitGroup.children) {
            if (child === this.playerRig.cockpitScreen) continue;
            if ((child as THREE.Light).isLight) continue;
            child.visible = false;
          }

          // Align live 3D instrument screen slightly outward (toward pilot) so 100% is unobstructed & clickable
          this.playerRig.cockpitScreen.position.set(0, -0.525, -1.245);
          this.playerRig.cockpitScreen.rotation.set(-0.20, 0, 0);
          this.playerRig.cockpitScreen.scale.set(1.20, 1.16, 1);

          this.playerRig.cockpitGroup.add(model);

          // High-FOV wrap-around cockpit depth extension (prevents edge cut-off / clipping up to FOV 100°)
          const extGroup = new THREE.Group();
          extGroup.name = 'cockpit_depth_extension';
          const extMat = new THREE.MeshStandardMaterial({
            color: 0x9aa8bc,
            map: this.textures.cockpitMetal,
            bumpMap: this.textures.cockpitBump,
            bumpScale: 0.035,
            roughness: 0.52,
            metalness: 0.48,
            emissive: 0x22344c,
            emissiveIntensity: 0.34,
            envMapIntensity: 1.35,
          });
          const recessMat = new THREE.MeshStandardMaterial({
            color: 0x3b4656,
            map: this.textures.cockpitMetal,
            bumpMap: this.textures.cockpitBump,
            bumpScale: 0.025,
            roughness: 0.72,
            metalness: 0.38,
            emissive: 0x101a28,
            emissiveIntensity: 0.25,
            envMapIntensity: 0.9,
          });
          const suitFabricMat = new THREE.MeshStandardMaterial({
            color: 0x2b3442,
            roughness: 0.86,
            metalness: 0.08,
            emissive: 0x0e1520,
            emissiveIntensity: 0.22,
            envMapIntensity: 0.65,
          });
          const gSuitStrapMat = new THREE.MeshStandardMaterial({
            color: 0x4b5868,
            roughness: 0.68,
            metalness: 0.22,
            emissive: 0x141d28,
            emissiveIntensity: 0.2,
            envMapIntensity: 0.85,
          });
          const bootMat = new THREE.MeshStandardMaterial({
            color: 0x1c2129,
            roughness: 0.58,
            metalness: 0.25,
            envMapIntensity: 0.8,
          });
          const trimGlowCyan = new THREE.MeshBasicMaterial({ color: 0x48e5ff });
          const trimGlowAmber = new THREE.MeshBasicMaterial({ color: 0xffb84d });
          const trimGlowRed = new THREE.MeshBasicMaterial({ color: 0xff4040 });

          // Sleek backing bezel right behind the pulled-out instrument screen so it mounts cleanly
          const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.46, 0.035), recessMat);
          screenBezel.position.set(0, -0.528, -1.268);
          screenBezel.rotation.x = -0.20;
          extGroup.add(screenBezel);

          // Recessed lower cockpit footwell cavity (sits well below & behind cockpitScreen, never obstructing it)
          const floorExt = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 2.85), recessMat);
          floorExt.position.set(0, -1.16, -0.48);
          extGroup.add(floorExt);

          // Deep forward footwell firewall behind the pedals
          const footwellBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.78, 0.16), recessMat);
          footwellBack.position.set(0, -0.92, -1.82);
          extGroup.add(footwellBack);

          // Recessed lower under-console lip (strictly below screen bottom edge y=-0.730) framing the knee recess
          const dashUnderside = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.055, 0.44), extMat);
          dashUnderside.position.set(0, -0.775, -1.44);
          dashUnderside.rotation.x = 0.08;
          extGroup.add(dashUnderside);

          // Left & right angled footwell recess cheeks channeling down into the knee trough
          for (const side of [-1, 1]) {
            const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.92), recessMat);
            cheek.position.set(side * 0.58, -0.96, -1.36);
            cheek.rotation.z = side * 0.14;
            extGroup.add(cheek);

            // Subtle ambient footwell recess guide strip
            const footGlow = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.46), trimGlowCyan);
            footGlow.position.set(side * 0.50, -0.83, -1.32);
            extGroup.add(footGlow);

            // Anti-slip floor rail + angled rudder pedal inside the footwell
            const pedalRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.52), extMat);
            pedalRail.position.set(side * 0.24, -1.08, -1.42);
            extGroup.add(pedalRail);

            const pedalPad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.035), extMat);
            pedalPad.position.set(side * 0.24, -1.01, -1.56);
            pedalPad.rotation.x = -0.35;
            extGroup.add(pedalPad);
          }

          // Center pedestal tunnel & HOTAS flight stick (sits cleanly below screen sightline)
          const centerSpine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.72), recessMat);
          centerSpine.position.set(0, -1.02, -0.98);
          extGroup.add(centerSpine);

          const stickBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.082, 0.11, 12), bootMat);
          stickBoot.position.set(0, -0.89, -0.92);
          extGroup.add(stickBoot);

          const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.17, 10), extMat);
          stickShaft.position.set(0, -0.78, -0.91);
          stickShaft.rotation.x = 0.14;
          extGroup.add(stickShaft);

          const stickGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.12, 10), bootMat);
          stickGrip.position.set(0, -0.69, -0.89);
          stickGrip.rotation.x = 0.18;
          extGroup.add(stickGrip);

          const stickHead = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.042, 0.055), recessMat);
          stickHead.position.set(0, -0.64, -0.885);
          stickHead.rotation.x = 0.18;
          extGroup.add(stickHead);

          const stickPickle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 8), trimGlowRed);
          stickPickle.position.set(0.016, -0.628, -0.87);
          stickPickle.rotation.x = Math.PI / 2;
          extGroup.add(stickPickle);

          // Seated pilot ejection-seat bolster & G-suit legs extending into the recessed footwell
          const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.56), bootMat);
          seatCushion.position.set(0, -1.03, -0.18);
          extGroup.add(seatCushion);

          const harnessBuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.028, 12), extMat);
          harnessBuckle.position.set(0, -0.86, -0.40);
          harnessBuckle.rotation.x = 0.55;
          extGroup.add(harnessBuckle);

          for (const side of [-1, 1]) {
            const legGroup = new THREE.Group();

            // Upper thigh in tactical flight suit
            const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.44, 6, 12), suitFabricMat);
            thigh.position.set(side * 0.21, -0.88, -0.50);
            thigh.rotation.set(Math.PI / 2 - 0.12, side * -0.09, 0);
            legGroup.add(thigh);

            // G-suit compression cuff / thigh strap
            const gStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.092, 0.12, 12), gSuitStrapMat);
            gStrap.position.set(side * 0.22, -0.86, -0.56);
            gStrap.rotation.set(Math.PI / 2 - 0.12, side * -0.09, 0);
            legGroup.add(gStrap);

            // Kneeboard pad on right thigh / utility pouch on left thigh
            const kneeboard = new THREE.Mesh(
              new THREE.BoxGeometry(0.095, 0.018, 0.13),
              side > 0 ? recessMat : gSuitStrapMat,
            );
            kneeboard.position.set(side * 0.22, -0.785, -0.57);
            kneeboard.rotation.set(-0.12, side * -0.09, side * -0.14);
            legGroup.add(kneeboard);

            // Molded knee guard cap
            const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), gSuitStrapMat);
            kneePad.scale.set(0.95, 0.82, 1.08);
            kneePad.position.set(side * 0.24, -0.84, -0.79);
            legGroup.add(kneePad);

            // Lower shin angling forward & down into the recessed footwell toward the rudder pedals
            const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.42, 6, 12), suitFabricMat);
            shin.position.set(side * 0.24, -0.96, -1.06);
            shin.rotation.set(Math.PI / 2 + 0.42, 0, 0);
            legGroup.add(shin);

            // Armored flight boot resting against the rudder pedal
            const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.22), bootMat);
            boot.position.set(side * 0.24, -1.04, -1.42);
            boot.rotation.x = 0.28;
            legGroup.add(boot);

            extGroup.add(legGroup);
          }

          // Extended left & right armored cockpit sidewalls / side-consoles wrapping past z=+0.75
          for (const side of [-1, 1]) {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.24, 2.55), extMat);
            wall.position.set(side * 1.44, -0.60, -0.42);
            wall.rotation.z = side * 0.16;
            extGroup.add(wall);

            // Upper side-sill ledge & subtle illuminated flight-deck indicator strips
            const sill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 2.35), extMat);
            sill.position.set(side * 1.24, -0.14, -0.38);
            sill.rotation.z = side * -0.12;
            extGroup.add(sill);

            const stripA = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.55), trimGlowCyan);
            stripA.position.set(side * 1.15, -0.12, -0.78);
            extGroup.add(stripA);

            const stripB = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.28), trimGlowAmber);
            stripB.position.set(side * 1.15, -0.12, -0.25);
            extGroup.add(stripB);

            // Extended rear canopy rails sweeping back behind the pilot head
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 1.85), extMat);
            rail.position.set(side * 1.04, 0.62, -0.05);
            rail.rotation.y = side * -0.18;
            rail.rotation.x = 0.08;
            extGroup.add(rail);
          }

          // Rear cockpit bulkhead behind camera so even extreme roll/FOV never sees behind the tub
          const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.9, 0.18), extMat);
          rearBulkhead.position.set(0, -0.15, 0.85);
          extGroup.add(rearBulkhead);

          // Overhead rear canopy arch
          const topArch = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.12, 0.22), extMat);
          topArch.position.set(0, 0.72, -0.25);
          extGroup.add(topArch);

          this.playerRig.cockpitGroup.add(extGroup);

          // Sun-reactive Fresnel + specular glare canopy glass (upper-front, left, right openings)
          const sunDirInit = this.sunPos.clone().normalize();
          const glassMat = new THREE.ShaderMaterial({
            uniforms: {
              uSunDir: { value: sunDirInit },
              uSunColor: { value: new THREE.Color(0xffe8b8) },
              uTintColor: { value: new THREE.Color(0x7acbff) },
            },
            vertexShader: /* glsl */ `
              varying vec3 vWorldPos;
              varying vec3 vWorldNormal;
              varying vec2 vUv;
              void main() {
                vUv = uv;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vWorldPos = wp.xyz;
                vWorldNormal = normalize(mat3(modelMatrix) * normal);
                gl_Position = projectionMatrix * viewMatrix * wp;
              }
            `,
            fragmentShader: /* glsl */ `
              uniform vec3 uSunDir;
              uniform vec3 uSunColor;
              uniform vec3 uTintColor;
              varying vec3 vWorldPos;
              varying vec3 vWorldNormal;
              varying vec2 vUv;
              void main() {
                vec3 N = normalize(vWorldNormal);
                vec3 V = normalize(cameraPosition - vWorldPos);
                // Ensure normal faces the viewer for double-sided canopy panes
                if (dot(N, V) < 0.0) N = -N;

                // Subtle Fresnel glass edge sheen (keeps center crystal clear)
                float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.8);
                float edgeMask = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x)
                               * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);

                // Real-time directional sun specular glare + warm solar canopy reflection
                vec3 H = normalize(uSunDir + V);
                float ndh = max(0.0, dot(N, H));
                float tightSpec = pow(ndh, 42.0) * 0.62;
                float broadGlare = pow(ndh, 7.0) * 0.18;

                // Subtle diagonal canopy reflection sheen streak when sun grazes the glass
                float sunFacing = max(0.0, dot(N, uSunDir));
                float streak = exp(-abs((vUv.x * 0.85 + vUv.y * 0.55) - 0.72) * 14.0) * sunFacing * 0.16;

                vec3 col = uTintColor * (fresnel * 0.22 + 0.025)
                         + uSunColor * (tightSpec + broadGlare + streak);
                float alpha = clamp((fresnel * 0.24 + tightSpec * 0.85 + broadGlare * 0.65 + streak + 0.025) * edgeMask, 0.0, 0.52);
                gl_FragColor = vec4(col, alpha);
              }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            fog: false,
          });
          this.canopyGlassMat = glassMat;

          const glassGroup = new THREE.Group();
          glassGroup.name = 'cockpit_canopy_glass';

          // Upper-front windshield glass pane
          const topGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.25), glassMat);
          topGlass.position.set(0, 0.42, -1.24);
          topGlass.rotation.x = 0.52;
          topGlass.renderOrder = 2;
          glassGroup.add(topGlass);

          // Left & right angled side-canopy glass panes (fill upper-left & upper-right openings)
          for (const side of [-1, 1]) {
            const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.05), glassMat);
            sideGlass.position.set(side * 1.08, 0.24, -0.62);
            sideGlass.rotation.set(0.14, side * (-Math.PI / 2 + 0.28), side * -0.18);
            sideGlass.renderOrder = 2;
            glassGroup.add(sideGlass);
          }

          this.playerRig.cockpitGroup.add(glassGroup);

          progress[2] = 1;
          emitProgress('COCKPIT ONLINE');
          resolve();
        },
        (evt) => {
          const total = evt.lengthComputable && evt.total > 0 ? evt.total : expected[2];
          progress[2] = Math.min(0.98, evt.loaded / total);
          emitProgress('LOADING COCKPIT MODEL...');
        },
        () => {
          progress[2] = 1;
          emitProgress('USING FALLBACK COCKPIT');
          resolve();
        },
      );
    });

    return Promise.all([loadFighter, loadDreadnought, loadCockpit]).then(() => {
      onProgress?.(1, 'ALL SYSTEMS READY');
    });
  }

  private createTrailRibbon(colorHex: number, opacity: number): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(TRAIL_POINTS * 2 * 3);
    const colors = new Float32Array(TRAIL_POINTS * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_POINTS - 1; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * Bakes 3 distinct procedural PMREM reflection environments (Space, Daylight Desert, Dusk City)
   * once at boot so PBR metals, weathered armor, and glass reflect authentic stage lighting at zero per-frame cost.
   */
  public initEnvironment(renderer: THREE.WebGLRenderer): void {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    // 1. Deep Space IBL
    const spaceEnv = new THREE.Scene();
    spaceEnv.background = new THREE.Color(0x0b162e);
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe9b5 }),
    );
    sunOrb.position.set(14, 8, -18);
    spaceEnv.add(sunOrb);
    const planetOrb = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0x6ea6e0 }),
    );
    planetOrb.position.set(-14, 4, -18);
    spaceEnv.add(planetOrb);
    const rimBand = new THREE.Mesh(
      new THREE.BoxGeometry(36, 4, 2),
      new THREE.MeshBasicMaterial({ color: 0x2a4575 }),
    );
    rimBand.position.set(0, -10, 12);
    spaceEnv.add(rimBand);
    this.envSpace = pmrem.fromScene(spaceEnv, 0.04);

    // 2. Twin-Sun Daylight Desert IBL (warm sky zenith + blazing twin suns + bright ochre sand bounce)
    const desertEnv = new THREE.Scene();
    desertEnv.background = new THREE.Color(0xc8b294);
    const desertSkyDome = new THREE.Mesh(
      new THREE.SphereGeometry(24, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x9ab8d4, side: THREE.BackSide }),
    );
    desertEnv.add(desertSkyDome);
    const desertFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshBasicMaterial({ color: 0xd9a86c, side: THREE.DoubleSide }),
    );
    desertFloor.rotation.x = -Math.PI / 2;
    desertFloor.position.y = -6;
    desertEnv.add(desertFloor);
    const dSunA = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
    );
    dSunA.position.set(-13, 9, -18);
    const dSunB = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe2a8 }),
    );
    dSunB.position.set(-9, 5, -19);
    desertEnv.add(dSunA, dSunB);
    this.envDesert = pmrem.fromScene(desertEnv, 0.04);

    // 3. Dusk Coruscant Megacity IBL (violet twilight zenith + burning sunset horizon + warm city lights bounce)
    const cityEnv = new THREE.Scene();
    cityEnv.background = new THREE.Color(0x4c2d42);
    const citySunset = new THREE.Mesh(
      new THREE.BoxGeometry(44, 12, 2),
      new THREE.MeshBasicMaterial({ color: 0xff9b4a }),
    );
    citySunset.position.set(10, 3, -20);
    cityEnv.add(citySunset);
    const cityFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshBasicMaterial({ color: 0x7c4832, side: THREE.DoubleSide }),
    );
    cityFloor.rotation.x = -Math.PI / 2;
    cityFloor.position.y = -6;
    cityEnv.add(cityFloor);
    const cityNeon = new THREE.Mesh(
      new THREE.BoxGeometry(14, 5, 2),
      new THREE.MeshBasicMaterial({ color: 0x48c8ff }),
    );
    cityNeon.position.set(-16, 1, 14);
    cityEnv.add(cityNeon);
    this.envCity = pmrem.fromScene(cityEnv, 0.04);

    this.scene.environment = this.envSpace.texture;
    pmrem.dispose();
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsEnabled = enabled;
    this.keyLight.castShadow = enabled && this.theme !== 'space';
  }

  /**
   * Moves the directional sun shadow frustum smoothly with the player in Desert/City stages,
   * snapping to shadow texel increments to prevent edge shimmer and keeping 1P cockpit fast.
   */
  public updateSunShadow(focusPos: THREE.Vector3, isCockpitView: boolean): void {
    const active = this.shadowsEnabled && this.theme !== 'space';
    this.keyLight.castShadow = active;
    if (!active) return;

    // In 1P view the 3P hull is invisible — keep its shadow casting off for extra mobile headroom
    this.playerRig.hullGroup.visible = !isCockpitView;

    this.sunDirNorm.copy(this.sunPos).normalize();
    const texelSize = (130 * 2) / 1024;
    const snapX = Math.round(focusPos.x / texelSize) * texelSize;
    const snapY = Math.round(focusPos.y / texelSize) * texelSize;
    const snapZ = Math.round(focusPos.z / texelSize) * texelSize;

    this.keyLight.target.position.set(snapX, snapY, snapZ);
    this.keyLight.position
      .set(snapX, snapY, snapZ)
      .addScaledVector(this.sunDirNorm, 260);
    this.keyLight.target.updateMatrixWorld();
  }

  public setDustVisible(visible: boolean): void {
    this.dustEnabled = visible;
    this.dustMesh.visible = visible && this.theme === 'space';
  }

  public setFogEnabled(enabled: boolean): void {
    if (!enabled) {
      this.scene.fog = null;
    } else if (this.theme === 'desert') {
      this.scene.fog = this.desertFogRef;
    } else if (this.theme === 'city') {
      this.scene.fog = this.cityFogRef;
    } else {
      this.scene.fog = this.fogRef;
    }
  }

  public setTheme(theme: StageId): void {
    this.theme = theme;
    const isSpace = theme === 'space';
    const isDesert = theme === 'desert';
    const isCity = theme === 'city';
    this.spaceBackdrop.visible = isSpace;
    this.asteroidMesh.visible = isSpace;
    this.desertEnv.group.visible = isDesert;
    this.cityEnv.group.visible = isCity;
    this.dustMesh.visible = isSpace && this.dustEnabled;
    this.keyLight.castShadow = this.shadowsEnabled && !isSpace;

    if (this.scene.fog !== null) {
      this.scene.fog = isDesert ? this.desertFogRef : isCity ? this.cityFogRef : this.fogRef;
    }

    if (isDesert) {
      if (this.envDesert) this.scene.environment = this.envDesert.texture;
      this.sunPos.copy(this.desertEnv.sunPos);
      this.hemiLight.color.setHex(0xa8cbe8);
      this.hemiLight.groundColor.setHex(0xc99862);
      this.hemiLight.intensity = 1.1;
      this.keyLight.color.setHex(0xffe9ba);
      this.keyLight.position.copy(this.desertEnv.sunPos);
      this.keyLight.intensity = 2.85;
      this.rimLight.color.setHex(0xf2ba84);
      this.rimLight.position.set(1600, 320, 1400);
      this.rimLight.intensity = 0.52;
    } else if (isCity) {
      if (this.envCity) this.scene.environment = this.envCity.texture;
      this.sunPos.copy(this.cityEnv.sunPos);
      this.hemiLight.color.setHex(0x88649e);
      this.hemiLight.groundColor.setHex(0x5a3428);
      this.hemiLight.intensity = 1.0;
      this.keyLight.color.setHex(0xffa058);
      this.keyLight.position.copy(this.cityEnv.sunPos);
      this.keyLight.intensity = 3.1;
      this.rimLight.color.setHex(0x52c8ff);
      this.rimLight.position.set(-1400, 280, 1200);
      this.rimLight.intensity = 0.68;
    } else {
      if (this.envSpace) this.scene.environment = this.envSpace.texture;
      this.sunPos.copy(this.spaceSunPos);
      this.hemiLight.color.setHex(0x9bb8eb);
      this.hemiLight.groundColor.setHex(0x261d40);
      this.hemiLight.intensity = 0.78;
      this.keyLight.color.setHex(0xfff0c4);
      this.keyLight.position.copy(this.spaceSunPos);
      this.keyLight.intensity = 3.45;
      this.rimLight.color.setHex(0x5ebfff);
      this.rimLight.position.set(-1610, 508, -2520);
      this.rimLight.intensity = 0.68;
      this.keyLight.target.position.set(0, 0, 0);
      this.keyLight.target.updateMatrixWorld();
    }

    if (this.canopyGlassMat) {
      (this.canopyGlassMat.uniforms.uSunDir.value as THREE.Vector3)
        .copy(this.sunPos)
        .normalize();
      (this.canopyGlassMat.uniforms.uSunColor.value as THREE.Color).setHex(
        isCity ? 0xffa65c : isDesert ? 0xfff0c2 : 0xffe8b8,
      );
    }
  }

  public getTheme(): StageId {
    return this.theme;
  }

  public updateCity(dt: number): void {
    if (this.theme !== 'city') return;
    this.cityEnv.update(dt);
  }

  public updateDesertShadow(playerPos: THREE.Vector3, playerYaw: number): void {
    if (this.theme !== 'desert') return;
    const gy = getDesertHeight(playerPos.x, playerPos.z);
    const alt = Math.max(0, playerPos.y - gy);
    this.desertEnv.shadowMesh.position.set(playerPos.x, gy + 0.45, playerPos.z);
    this.desertEnv.shadowMesh.rotation.z = -playerYaw;
    const s = Math.max(0.6, Math.min(2.2, 0.9 + alt * 0.015));
    this.desertEnv.shadowMesh.scale.set(s, s, 1);
    const mat = this.desertEnv.shadowMesh.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0.08, 0.72 * Math.exp(-alt * 0.018));
  }

  public setLightingScale(scale: number): void {
    if (this.theme === 'desert') {
      this.hemiLight.intensity = 1.15 * scale;
      this.keyLight.intensity = 2.65 * scale;
      this.rimLight.intensity = 0.55 * scale;
    } else if (this.theme === 'city') {
      this.hemiLight.intensity = 1.05 * scale;
      this.keyLight.intensity = 2.85 * scale;
      this.rimLight.intensity = 0.65 * scale;
    } else {
      this.hemiLight.intensity = 1.35 * scale;
      this.keyLight.intensity = 2.0 * scale;
      this.rimLight.intensity = 1.05 * scale;
    }
  }

  public updateDust(center: THREE.Vector3, speedRatio: number): void {
    if (!this.dustMesh.visible) return;
    // Keep dust fine and subtle instead of heavy raindrop streaks
    const streak = 0.8 + speedRatio * 1.4;
    this.tmpScale.set(1, 1, streak);
    for (let i = 0; i < DUST_COUNT; i += 1) {
      const p = this.dustPositions[i];
      if (p.x - center.x > 70) p.x -= 140;
      else if (p.x - center.x < -70) p.x += 140;
      if (p.y - center.y > 50) p.y -= 100;
      else if (p.y - center.y < -50) p.y += 100;
      if (p.z - center.z > 80) p.z -= 160;
      else if (p.z - center.z < -80) p.z += 160;

      this.tmpMatrix.compose(p, this.tmpQuat.identity(), this.tmpScale);
      this.dustMesh.setMatrixAt(i, this.tmpMatrix);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
  }

  public ensureEnemyMesh(id: number, kind: 'fighter' | 'gunboat' | 'elite'): EnemyMeshRig {
    let rig = this.enemyRigs.get(id);
    if (!rig) {
      rig = createEnemyMesh(kind, this.textures);
      rig.group.traverse((n) => {
        if ((n as THREE.Mesh).isMesh) n.castShadow = true;
      });
      this.enemyRigs.set(id, rig);
      this.scene.add(rig.group);
    }
    return rig;
  }

  public removeEnemyMesh(id: number): void {
    const rig = this.enemyRigs.get(id);
    if (rig) {
      this.scene.remove(rig.group);
      this.enemyRigs.delete(id);
    }
  }

  public clearEnemyMeshes(): void {
    for (const rig of this.enemyRigs.values()) {
      this.scene.remove(rig.group);
    }
    this.enemyRigs.clear();
  }

  private populateAsteroids(): void {
    for (let i = 0; i < ASTEROID_COUNT; i += 1) {
      const angle = (i / ASTEROID_COUNT) * Math.PI * 2 + (i % 5) * 0.14;
      const dist = 120 + ((i * 47) % 340);
      const x = Math.cos(angle) * dist + Math.sin(i * 1.7) * 45;
      const y = ((i * 31) % 140) - 70;
      const z = Math.sin(angle) * dist - 140;
      const radius = 5 + ((i * 13) % 16);

      if (Math.hypot(x, y, z) < 55) continue;

      this.tmpPos.set(x, y, z);
      this.dummyEuler.set(i * 0.6, i * 1.1, i * 0.3);
      this.tmpQuat.setFromEuler(this.dummyEuler);
      this.tmpScale.set(radius * 1.1, radius * 0.88, radius);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.asteroidMesh.setMatrixAt(i, this.tmpMatrix);

      this.asteroids.push({
        position: this.tmpPos.clone(),
        radius: radius * 0.95,
      });
    }
    this.asteroidMesh.instanceMatrix.needsUpdate = true;
  }

  private buildClusteredStarfield(): void {
    // Seeded RNG for repeatable organic sky
    let seed = 88421;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const randomUnitVec = (): THREE.Vector3 => {
      const z = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      return new THREE.Vector3(r * Math.cos(theta), z, r * Math.sin(theta));
    };

    // Define 5 dark void centers where stars are mostly excluded for realistic contrast
    const voids = [
      { dir: new THREE.Vector3(0.55, 0.65, -0.52).normalize(), cosAng: 0.86 },
      { dir: new THREE.Vector3(-0.72, -0.45, -0.52).normalize(), cosAng: 0.88 },
      { dir: new THREE.Vector3(0.35, -0.75, 0.56).normalize(), cosAng: 0.85 },
      { dir: new THREE.Vector3(-0.25, 0.82, 0.51).normalize(), cosAng: 0.88 },
      { dir: new THREE.Vector3(0.84, -0.15, -0.52).normalize(), cosAng: 0.9 },
    ];

    // Define 14 irregular star clusters across the sky
    const clusters = Array.from({ length: 14 }, () => ({
      dir: randomUnitVec(),
      spread: 0.08 + rand() * 0.16,
      tint: rand(),
    }));

    // Tilted galactic plane normal
    const bandNormal = new THREE.Vector3(0.28, 0.88, -0.38).normalize();

    const createLayer = (count: number, size: number, brightBoost: number) => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const tmp = new THREE.Vector3();
      const col = new THREE.Color();

      let placed = 0;
      let attempts = 0;
      while (placed < count && attempts < count * 8) {
        attempts += 1;
        const mode = rand();
        if (mode < 0.42) {
          // Galactic band star (clustered loosely near tilted plane)
          const v = randomUnitVec();
          const proj = v.dot(bandNormal);
          // Pull toward plane with organic gaussian-like spread
          const pull = (rand() + rand() - 1) * 0.22;
          v.addScaledVector(bandNormal, pull - proj * 0.78).normalize();
          tmp.copy(v);
        } else if (mode < 0.78) {
          // Tight organic star cluster
          const cl = clusters[Math.floor(rand() * clusters.length)];
          const offset = randomUnitVec().multiplyScalar(Math.pow(rand(), 1.6) * cl.spread);
          tmp.copy(cl.dir).add(offset).normalize();
        } else {
          // Sparse background field star
          tmp.copy(randomUnitVec());
        }

        // Reject stars inside dark void pockets (leave ~10% very dim)
        let inVoid = false;
        for (const vd of voids) {
          if (tmp.dot(vd.dir) > vd.cosAng) {
            inVoid = true;
            break;
          }
        }
        if (inVoid && rand() > 0.08) continue;

        const radius = 4400 + rand() * 450;
        positions[placed * 3] = tmp.x * radius;
        positions[placed * 3 + 1] = tmp.y * radius;
        positions[placed * 3 + 2] = tmp.z * radius;

        const hue = rand();
        const mag = (0.32 + Math.pow(rand(), 1.8) * 0.68) * brightBoost;
        if (hue < 0.22) col.setRGB(0.68 * mag, 0.86 * mag, 1.0 * mag);
        else if (hue < 0.38) col.setRGB(1.0 * mag, 0.86 * mag, 0.68 * mag);
        else if (hue < 0.45) col.setRGB(1.0 * mag, 0.72 * mag, 0.84 * mag);
        else col.setRGB(0.92 * mag, 0.95 * mag, 1.0 * mag);

        colors[placed * 3] = col.r;
        colors[placed * 3 + 1] = col.g;
        colors[placed * 3 + 2] = col.b;
        placed += 1;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, placed * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors.subarray(0, placed * 3), 3));
      const mat = new THREE.PointsMaterial({
        size,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        fog: false,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      this.spaceBackdrop.add(pts);
    };

    // Three organic magnitude tiers (dim pinpoints, mid stars, rare bright beacons)
    createLayer(1350, 1.0, 0.65);
    createLayer(420, 1.8, 0.95);
    createLayer(85, 2.8, 1.15);
  }
}
