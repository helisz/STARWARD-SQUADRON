import * as THREE from 'three';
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
  public readonly asteroids: AsteroidData[] = [];

  public readonly laserMesh: THREE.InstancedMesh;
  public readonly laserCoreMesh: THREE.InstancedMesh;
  public readonly missileMesh: THREE.InstancedMesh;
  public readonly smokeMesh: THREE.InstancedMesh;
  public readonly explosionMesh: THREE.InstancedMesh;
  public readonly shockwaveMesh: THREE.InstancedMesh;
  public readonly dustMesh: THREE.InstancedMesh;
  public readonly asteroidMesh: THREE.InstancedMesh;
  public readonly fxLightA: THREE.PointLight;
  public readonly fxLightB: THREE.PointLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly keyLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.DirectionalLight;

  private readonly fogRef: THREE.FogExp2;
  private readonly enemyRigs = new Map<number, EnemyMeshRig>();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpPos = new THREE.Vector3();
  private readonly dustPositions: THREE.Vector3[] = [];
  private readonly dummyEuler = new THREE.Euler();

  constructor() {
    this.scene = new THREE.Scene();
    this.fogRef = new THREE.FogExp2(0x111d3a, 0.00052);
    this.scene.fog = this.fogRef;

    this.textures = createTexturePack();

    // Skybox dome (nebula + crisp fixed stars, unaffected by fog)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 28, 18),
      new THREE.MeshBasicMaterial({
        map: this.textures.nebulaSky,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.scene.add(sky);

    // Vivid ringed gas-giant planet landmark (unaffected by fog so it never turns dark)
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(155, 24, 18),
      new THREE.MeshToonMaterial({
        map: this.textures.planetBands,
        gradientMap: this.textures.toonGradient,
        emissive: new THREE.Color(0x28456e),
        emissiveMap: this.textures.planetBands,
        emissiveIntensity: 0.65,
        fog: false,
      }),
    );
    planet.position.set(-460, 145, -720);
    planet.rotation.set(0.22, -0.45, 0.14);
    this.scene.add(planet);

    // Soft atmospheric rim glow around planet
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(166, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0x6ecbff,
        transparent: true,
        opacity: 0.16,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    atmo.position.copy(planet.position);
    this.scene.add(atmo);

    const ringInner = new THREE.Mesh(
      new THREE.RingGeometry(195, 232, 36),
      new THREE.MeshBasicMaterial({
        color: 0xd9c2a3,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        fog: false,
      }),
    );
    ringInner.position.copy(planet.position);
    ringInner.rotation.set(1.25, 0.22, 0.35);
    this.scene.add(ringInner);

    const ringOuter = new THREE.Mesh(
      new THREE.RingGeometry(240, 280, 36),
      new THREE.MeshBasicMaterial({
        color: 0x99c4e6,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        fog: false,
      }),
    );
    ringOuter.position.copy(planet.position);
    ringOuter.rotation.set(1.25, 0.22, 0.35);
    this.scene.add(ringOuter);

    // Companion icy moon near the gas giant
    const moon = new THREE.Mesh(
      new THREE.IcosahedronGeometry(34, 2),
      new THREE.MeshToonMaterial({
        color: 0xc2d4eb,
        emissive: 0x26354d,
        emissiveIntensity: 0.5,
        gradientMap: this.textures.toonGradient,
        fog: false,
      }),
    );
    moon.position.set(-230, 215, -620);
    this.scene.add(moon);

    // Distant golden star (key light visual source)
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(52, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff6d6, fog: false }),
    );
    sunCore.position.set(620, 340, -780);
    this.scene.add(sunCore);

    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(86, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffc86b,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        fog: false,
      }),
    );
    sunHalo.position.copy(sunCore.position);
    this.scene.add(sunHalo);

    // Distant majestic spiral galaxy planes anchored deep in the sky dome
    const galaxyMat = new THREE.MeshBasicMaterial({
      map: this.textures.spiralGalaxy,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });

    const galaxyA = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), galaxyMat);
    galaxyA.position.set(280, 210, -1080);
    galaxyA.lookAt(0, 0, 0);
    galaxyA.rotateZ(0.32);
    this.scene.add(galaxyA);

    const galaxyB = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), galaxyMat);
    galaxyB.position.set(-760, -140, 620);
    galaxyB.lookAt(0, 0, 0);
    galaxyB.rotateZ(-0.55);
    this.scene.add(galaxyB);

    // Brighter, high-readability lighting (keeps hulls crisp on all sides)
    this.hemiLight = new THREE.HemisphereLight(0xb8d4ff, 0x453566, 1.35);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5e6, 2.0);
    this.keyLight.position.set(190, 260, 220);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x6bd0ff, 1.05);
    this.rimLight.position.set(-180, 80, -240);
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

    // Asteroids InstancedMesh
    const astGeo = new THREE.DodecahedronGeometry(1, 0);
    const astMat = new THREE.MeshToonMaterial({
      map: this.textures.asteroid,
      gradientMap: this.textures.toonGradient,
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
      opacity: 0.36,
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

    // Pooled expanding shockwave rings
    const ringGeo = new THREE.RingGeometry(0.78, 1.0, 12);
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
  }

  public setDustVisible(visible: boolean): void {
    this.dustMesh.visible = visible;
  }

  public setFogEnabled(enabled: boolean): void {
    this.scene.fog = enabled ? this.fogRef : null;
  }

  public setLightingScale(scale: number): void {
    this.hemiLight.intensity = 1.35 * scale;
    this.keyLight.intensity = 2.0 * scale;
    this.rimLight.intensity = 1.05 * scale;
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

  public ensureEnemyMesh(id: number, kind: 'fighter' | 'gunboat'): EnemyMeshRig {
    let rig = this.enemyRigs.get(id);
    if (!rig) {
      rig = createEnemyMesh(kind, this.textures);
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
}
