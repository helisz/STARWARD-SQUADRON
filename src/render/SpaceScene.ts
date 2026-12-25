import * as THREE from 'three';
import { createTexturePack, type TexturePack } from './ProceduralTextures';
import {
  createCapitalShip,
  createEnemyMesh,
  createPlayerShip,
  type PlayerShipRig,
} from './ShipFactory';

export const MAX_LASERS = 160;
export const MAX_MISSILES = 24;
export const MAX_EXPLOSIONS = 280;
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
  public readonly capitalShip: THREE.Group;
  public readonly asteroids: AsteroidData[] = [];

  public readonly laserMesh: THREE.InstancedMesh;
  public readonly missileMesh: THREE.InstancedMesh;
  public readonly explosionMesh: THREE.InstancedMesh;
  public readonly dustMesh: THREE.InstancedMesh;
  public readonly asteroidMesh: THREE.InstancedMesh;
  public readonly fxLightA: THREE.PointLight;
  public readonly fxLightB: THREE.PointLight;

  private readonly enemyMeshes = new Map<number, THREE.Group>();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpPos = new THREE.Vector3();
  private readonly dustPositions: THREE.Vector3[] = [];
  private readonly dummyEuler = new THREE.Euler();

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060a18, 0.0011);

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
      new THREE.MeshLambertMaterial({ color: 0x3b638f }),
    );
    planet.position.set(-540, 180, -760);
    this.scene.add(planet);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(190, 260, 24),
      new THREE.MeshBasicMaterial({
        color: 0x8ea9cc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      }),
    );
    ring.position.copy(planet.position);
    ring.rotation.set(1.25, 0.2, 0.35);
    this.scene.add(ring);

    // Hard-edged retro lighting (GDD rule #4)
    const hemi = new THREE.HemisphereLight(0x88b4ff, 0x261838, 0.95);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff1dc, 1.55);
    dir.position.set(180, 260, 140);
    this.scene.add(dir);

    this.fxLightA = new THREE.PointLight(0xffaa55, 0, 55, 1.5);
    this.fxLightB = new THREE.PointLight(0x55e8ff, 0, 40, 1.5);
    this.scene.add(this.fxLightA, this.fxLightB);

    // Player rig
    this.playerRig = createPlayerShip(this.textures);
    this.scene.add(this.playerRig.root);

    // Capital ship landmark
    this.capitalShip = createCapitalShip(this.textures);
    this.capitalShip.position.set(60, -18, -320);
    this.capitalShip.rotation.set(0.05, 0.42, -0.06);
    this.scene.add(this.capitalShip);

    // Asteroids InstancedMesh
    const astGeo = new THREE.DodecahedronGeometry(1, 0);
    const astMat = new THREE.MeshLambertMaterial({ map: this.textures.asteroid });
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

    // Pooled laser bolts
    const laserGeo = new THREE.BoxGeometry(0.24, 0.24, 6.2);
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.laserMesh = new THREE.InstancedMesh(laserGeo, laserMat, MAX_LASERS);
    this.laserMesh.frustumCulled = false;
    this.laserMesh.count = 0;
    this.scene.add(this.laserMesh);

    // Pooled missiles
    const mslGeo = new THREE.BoxGeometry(0.45, 0.45, 2.2);
    const mslMat = new THREE.MeshBasicMaterial({ color: 0xffd15c });
    this.missileMesh = new THREE.InstancedMesh(mslGeo, mslMat, MAX_MISSILES);
    this.missileMesh.frustumCulled = false;
    this.missileMesh.count = 0;
    this.scene.add(this.missileMesh);

    // Pooled 3-stage pixel explosion cubes
    const expGeo = new THREE.BoxGeometry(1, 1, 1);
    const expMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.explosionMesh = new THREE.InstancedMesh(expGeo, expMat, MAX_EXPLOSIONS);
    this.explosionMesh.frustumCulled = false;
    this.explosionMesh.count = 0;
    this.scene.add(this.explosionMesh);
  }

  public updateDust(center: THREE.Vector3, speedRatio: number): void {
    const streak = 0.7 + speedRatio * 3.8;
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

  public ensureEnemyMesh(id: number, kind: 'fighter' | 'gunboat'): THREE.Group {
    let mesh = this.enemyMeshes.get(id);
    if (!mesh) {
      mesh = createEnemyMesh(kind, this.textures);
      this.enemyMeshes.set(id, mesh);
      this.scene.add(mesh);
    }
    return mesh;
  }

  public removeEnemyMesh(id: number): void {
    const mesh = this.enemyMeshes.get(id);
    if (mesh) {
      this.scene.remove(mesh);
      this.enemyMeshes.delete(id);
    }
  }

  public clearEnemyMeshes(): void {
    for (const mesh of this.enemyMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.enemyMeshes.clear();
  }

  private populateAsteroids(): void {
    for (let i = 0; i < ASTEROID_COUNT; i += 1) {
      const angle = (i / ASTEROID_COUNT) * Math.PI * 2 + (i % 5) * 0.14;
      const dist = 120 + ((i * 47) % 340);
      const x = Math.cos(angle) * dist + (Math.sin(i * 1.7) * 45);
      const y = ((i * 31) % 140) - 70;
      const z = Math.sin(angle) * dist - 140;
      const radius = 5 + ((i * 13) % 16);

      // Keep spawn zone clear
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
