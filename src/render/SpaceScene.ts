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
export const DUST_COUNT = 220;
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

  private readonly enemyRigs = new Map<number, EnemyMeshRig>();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpPos = new THREE.Vector3();
  private readonly dustPositions: THREE.Vector3[] = [];
  private readonly dummyEuler = new THREE.Euler();

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060a18, 0.00105);

    this.textures = createTexturePack();

    // Skybox dome (nebula + stars)
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 20, 14),
      new THREE.MeshBasicMaterial({
        map: this.textures.nebulaSky,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.scene.add(sky);

    // Distant ringed planet landmark for anti-disorientation reference
    const planet = new THREE.Mesh(
      new THREE.IcosahedronGeometry(145, 2),
      new THREE.MeshToonMaterial({
        color: 0x3b638f,
        gradientMap: this.textures.toonGradient,
      }),
    );
    planet.position.set(-540, 180, -760);
    this.scene.add(planet);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(190, 265, 28),
      new THREE.MeshBasicMaterial({
        color: 0x99b8dc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.48,
      }),
    );
    ring.position.copy(planet.position);
    ring.rotation.set(1.25, 0.2, 0.35);
    this.scene.add(ring);

    // Hard-edged retro lighting + cool back rim light
    const hemi = new THREE.HemisphereLight(0x88b8ff, 0x261838, 0.95);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff1dc, 1.6);
    dir.position.set(180, 260, 140);
    this.scene.add(dir);

    const rim = new THREE.DirectionalLight(0x4cb8ff, 0.65);
    rim.position.set(-160, 60, -240);
    this.scene.add(rim);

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

    // Dust stream InstancedMesh (anti-motion-sickness speed reference)
    const dustGeo = new THREE.BoxGeometry(0.18, 0.18, 0.9);
    const dustMat = new THREE.MeshBasicMaterial({ color: 0xb9d8ff });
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

  public updateDust(center: THREE.Vector3, speedRatio: number): void {
    const streak = 0.7 + speedRatio * 4.2;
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
