import * as THREE from 'three';
import {
  ENERGY_PRESETS,
  type CameraView,
  type ControlInput,
  type EnergyPreset,
  type GameSettings,
  type HudSnapshot,
  type RadarBlip,
  type ResultData,
  type ScreenMarker,
} from '../config/types';
import {
  MAX_EXPLOSIONS,
  MAX_LASERS,
  MAX_MISSILES,
  type SpaceScene,
} from '../render/SpaceScene';
import type { AudioEngine } from '../audio/AudioEngine';

interface LaserBolt {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  fromPlayer: boolean;
}

interface MissileEntity {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  targetId: number | null;
  fromPlayer: boolean;
}

interface ExplosionParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface EnemyShip {
  id: number;
  kind: 'fighter' | 'gunboat';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  quat: THREE.Quaternion;
  hp: number;
  maxHp: number;
  radius: number;
  fireCooldown: number;
  orbitPhase: number;
  orbitRadius: number;
  hitFlash: number;
}

const MAX_WAVES = 3;
const LASER_SPEED_PLAYER = 290;
const LASER_SPEED_ENEMY = 145;
const RADAR_RANGE = 320;
const LOCK_RANGE = 290;
const VIEW_TRANSITION_DURATION = 0.17;

export class Simulation {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly hudSnapshot: HudSnapshot;

  private readonly space: SpaceScene;
  private readonly audio: AudioEngine;
  private settings: GameSettings;

  // Player state
  private readonly playerPos = new THREE.Vector3(0, 8, 95);
  private readonly playerVel = new THREE.Vector3(0, 0, -45);
  private readonly playerQuat = new THREE.Quaternion();
  private throttle = 0.55;
  private speed = 45;
  private hull = 100;
  private readonly maxHull = 100;
  private shield = 100;
  private readonly maxShield = 100;
  private shieldRegenDelay = 0;
  private shieldHitTimer = 0;
  private shieldBreakFlash = 0;

  private heat = 0;
  private overheated = false;
  private fireCooldown = 0;
  private fireSideLeft = true;
  private muzzleFlashTimer = 0;

  private boostEnergy = 1.0;
  private boostActive = false;
  private driftActive = false;

  private rollTimer = 0;
  private rollCooldown = 0;
  private rollDir = 1;
  private rollSpinAngle = 0;
  private preRollView: CameraView | null = null;

  private missiles = 6;
  private readonly maxMissiles = 6;
  private empCooldown = 0;
  private readonly maxEmpCooldown = 10;

  private energyPreset: EnergyPreset = 'BAL';

  // Camera dual-view state
  private view: CameraView = 'CHASE';
  private viewBlend = 1.0; // 0 cockpit, 1 chase
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;

  // Wave & score state
  private wave = 1;
  private kills = 0;
  private score = 0;
  private elapsed = 0;
  private waveClearDelay = 0;
  private nextEnemyId = 1;
  private hitMarkerTimer = 0;
  private killMarkerTimer = 0;
  private bannerText = '';
  private bannerTimer = 0;
  private lockTargetId: number | null = null;
  private lockProgress = 0;
  private menuOrbitTime = 0;

  // Pools
  private readonly enemies: EnemyShip[] = [];
  private readonly lasers: LaserBolt[] = [];
  private readonly missilePool: MissileEntity[] = [];
  private readonly explosions: ExplosionParticle[] = [];

  // Reusable math scratch (no per-frame allocations)
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpQuatA = new THREE.Quaternion();
  private readonly tmpQuatB = new THREE.Quaternion();
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpScale = new THREE.Vector3();
  private readonly axisX = new THREE.Vector3(1, 0, 0);
  private readonly axisY = new THREE.Vector3(0, 1, 0);

  private readonly colorLaserPlayer = new THREE.Color(0x52ff9b);
  private readonly colorLaserEnemy = new THREE.Color(0xff4252);
  private readonly colorExpWhite = new THREE.Color(0xffffff);
  private readonly colorExpOrange = new THREE.Color(0xff8c24);
  private readonly colorExpDark = new THREE.Color(0x3a3e47);

  private readonly onResult: (result: ResultData) => void;
  private finished = false;
  private highScore: number;

  constructor(
    space: SpaceScene,
    audio: AudioEngine,
    settings: GameSettings,
    highScore: number,
    onResult: (result: ResultData) => void,
  ) {
    this.space = space;
    this.audio = audio;
    this.settings = settings;
    this.highScore = highScore;
    this.onResult = onResult;

    this.camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.25, 2200);

    for (let i = 0; i < MAX_LASERS; i += 1) {
      this.lasers.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        damage: 10,
        fromPlayer: true,
      });
    }
    for (let i = 0; i < MAX_MISSILES; i += 1) {
      this.missilePool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        targetId: null,
        fromPlayer: true,
      });
    }
    for (let i = 0; i < MAX_EXPLOSIONS; i += 1) {
      this.explosions.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.6,
        baseScale: 1,
      });
    }

    this.hudSnapshot = {
      view: this.view,
      viewBlend: this.viewBlend,
      speed: this.speed,
      maxSpeed: 88,
      throttle: this.throttle,
      boostActive: false,
      driftActive: false,
      rollActive: false,
      rollCooldownRatio: 0,
      hull: this.hull,
      maxHull: this.maxHull,
      shield: this.shield,
      maxShield: this.maxShield,
      shieldHitTimer: 0,
      heat: 0,
      overheated: false,
      boostEnergy: 1,
      missiles: this.missiles,
      maxMissiles: this.maxMissiles,
      empReady: true,
      empCooldownRatio: 0,
      energyPreset: this.energyPreset,
      wave: this.wave,
      maxWaves: MAX_WAVES,
      kills: 0,
      enemiesRemaining: 0,
      score: 0,
      elapsed: 0,
      hitMarkerTimer: 0,
      killMarkerTimer: 0,
      shieldBreakFlash: 0,
      lockTargetId: null,
      lockProgress: 0,
      reticleX: 0.5,
      reticleY: 0.5,
      radarBlips: [],
      markers: [],
      bannerText: '',
      bannerTimer: 0,
    };

    this.resetRun();
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  public getView(): CameraView {
    return this.view;
  }

  public resetRun(): void {
    this.playerPos.set(0, 8, 95);
    this.playerVel.set(0, 0, -45);
    this.playerQuat.identity();
    this.throttle = 0.55;
    this.speed = 45;
    this.hull = this.maxHull;
    this.shield = this.maxShield;
    this.shieldRegenDelay = 0;
    this.shieldHitTimer = 0;
    this.shieldBreakFlash = 0;
    this.heat = 0;
    this.overheated = false;
    this.fireCooldown = 0;
    this.boostEnergy = 1.0;
    this.boostActive = false;
    this.driftActive = false;
    this.rollTimer = 0;
    this.rollCooldown = 0;
    this.rollSpinAngle = 0;
    this.preRollView = null;
    this.missiles = this.maxMissiles;
    this.empCooldown = 0;
    this.energyPreset = 'BAL';
    this.wave = 1;
    this.kills = 0;
    this.score = 0;
    this.elapsed = 0;
    this.waveClearDelay = 0;
    this.hitMarkerTimer = 0;
    this.killMarkerTimer = 0;
    this.lockTargetId = null;
    this.lockProgress = 0;
    this.shakeTimer = 0;
    this.hitstopTimer = 0;
    this.finished = false;

    for (const l of this.lasers) l.active = false;
    for (const m of this.missilePool) m.active = false;
    for (const e of this.explosions) e.active = false;
    this.enemies.length = 0;
    this.space.clearEnemyMeshes();

    this.spawnWave(1);
    this.syncPlayerRig(0);
    this.updateCamera(1);
    this.syncPoolsToMeshes();
    this.updateHudSnapshot();
  }

  public stepMenuAttract(dt: number): void {
    this.menuOrbitTime += dt * 0.22;
    const t = this.menuOrbitTime;

    // Gentle flyby around the capital ship for the live pixel main menu
    this.playerPos.set(
      60 + Math.cos(t) * 145,
      14 + Math.sin(t * 1.4) * 18,
      -320 + Math.sin(t) * 195,
    );
    const lookX = 60 + Math.cos(t + 0.25) * 145;
    const lookY = 14 + Math.sin((t + 0.25) * 1.4) * 18;
    const lookZ = -320 + Math.sin(t + 0.25) * 195;

    this.tmpMatrix.lookAt(
      this.playerPos,
      this.tmpVecA.set(lookX, lookY, lookZ),
      this.axisY,
    );
    this.playerQuat.setFromRotationMatrix(this.tmpMatrix);
    this.space.playerRig.root.position.copy(this.playerPos);
    this.space.playerRig.root.quaternion.copy(this.playerQuat);
    this.space.playerRig.cockpitGroup.visible = false;
    this.space.playerRig.hullGroup.visible = true;

    this.tmpVecB.set(14, 5, 19).applyQuaternion(this.playerQuat).add(this.playerPos);
    this.camera.position.copy(this.tmpVecB);
    this.camera.lookAt(60, 4, -320);
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();

    this.space.updateDust(this.playerPos, 0.35);
    this.audio.updateEngine(false, 0, false);
  }

  public step(dtRaw: number, input: ControlInput): void {
    if (this.finished) return;

    const dt = Math.min(0.05, dtRaw);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCamera(dt);
      return;
    }

    this.elapsed += dt;

    // View toggle
    if (input.viewTogglePressed) {
      this.view = this.view === 'COCKPIT' ? 'CHASE' : 'COCKPIT';
      this.preRollView = null;
      this.audio.playViewToggle(this.view === 'CHASE');
    }

    // Energy preset
    if (input.energySelect) {
      this.energyPreset = input.energySelect;
      this.audio.playUiClick();
    }

    const energy = ENERGY_PRESETS[this.energyPreset];

    // Throttle control
    if (input.throttleDelta !== 0) {
      this.throttle = Math.max(0.18, Math.min(1.0, this.throttle + input.throttleDelta * dt * 0.9));
    }

    // Boost
    this.boostActive = input.boost && this.boostEnergy > 0.05;
    if (this.boostActive) {
      this.boostEnergy = Math.max(0, this.boostEnergy - dt * 0.42);
    } else {
      this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.2 * energy.eng);
    }

    // Drift (cuts forward thrust while keeping angular momentum)
    this.driftActive = input.drift;

    // Barrel roll
    if (this.rollCooldown > 0) {
      this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    }
    if (input.rollPressed && this.rollCooldown <= 0 && this.rollTimer <= 0) {
      this.rollTimer = 0.48;
      this.rollCooldown = 2.4;
      this.rollDir = input.yaw >= 0 ? -1 : 1;
      if (this.settings.autoChaseOnRoll && this.view === 'COCKPIT') {
        this.preRollView = 'COCKPIT';
        this.view = 'CHASE';
      }
      // Probability to break incoming enemy lock/missiles
      for (const m of this.missilePool) {
        if (m.active && !m.fromPlayer && Math.random() < 0.75) {
          m.targetId = null;
        }
      }
    }
    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      const t = 1 - this.rollTimer / 0.48;
      this.rollSpinAngle = t * Math.PI * 2 * this.rollDir;
      if (this.rollTimer === 0) {
        this.rollSpinAngle = 0;
        if (this.preRollView) {
          this.view = this.preRollView;
          this.preRollView = null;
        }
      }
    }

    // Steering (arcade quaternion flight)
    const sens = this.settings.sensitivity;
    const invertSign = this.settings.invertY ? -1 : 1;
    const turnRate = (1.55 + (this.driftActive ? 0.55 : 0)) * energy.eng;
    const yawDelta = -input.yaw * turnRate * sens * dt;
    const pitchDelta = input.pitch * turnRate * sens * invertSign * dt;

    this.tmpQuatA.setFromAxisAngle(this.axisY, yawDelta);
    this.tmpQuatB.setFromAxisAngle(this.axisX, pitchDelta);
    this.playerQuat.multiply(this.tmpQuatA).multiply(this.tmpQuatB).normalize();

    // Gentle auto-leveling bank visual handled in syncPlayerRig
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.playerQuat);

    const maxSpeed = (74 + (this.boostActive ? 46 : 0)) * (0.85 + 0.15 * energy.eng);
    const targetSpeed = this.driftActive ? this.speed * 0.96 : maxSpeed * this.throttle;

    if (!this.driftActive) {
      this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4.5);
      this.tmpVecA.copy(this.tmpForward).multiplyScalar(this.speed);
      this.playerVel.lerp(this.tmpVecA, Math.min(1, dt * 5.0));
    } else {
      // Drift keeps momentum with slight lateral turn kick
      this.playerVel.multiplyScalar(Math.pow(0.86, dt));
      this.playerVel.addScaledVector(this.tmpRight, -input.yaw * 18 * dt);
      this.speed = this.playerVel.length();
    }

    this.playerPos.addScaledVector(this.playerVel, dt);

    // Soft arena boundary back toward capital ship battle sector
    const sectorCenter = this.tmpVecA.set(60, 0, -140);
    const distFromCenter = this.playerPos.distanceTo(sectorCenter);
    if (distFromCenter > 480) {
      this.tmpVecB.subVectors(sectorCenter, this.playerPos).normalize();
      this.playerPos.addScaledVector(this.tmpVecB, (distFromCenter - 480) * 0.5);
    }

    // Asteroid bump avoidance
    for (const ast of this.space.asteroids) {
      const dist = this.playerPos.distanceTo(ast.position);
      const minDist = ast.radius + 4.5;
      if (dist < minDist) {
        this.tmpVecB.subVectors(this.playerPos, ast.position).normalize();
        this.playerPos.copy(ast.position).addScaledVector(this.tmpVecB, minDist);
        if (this.rollTimer <= 0) {
          this.damagePlayer(8);
        }
      }
    }

    // Shield regeneration
    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay = Math.max(0, this.shieldRegenDelay - dt);
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + dt * 11 * energy.shd);
    }
    this.shieldHitTimer = Math.max(0, this.shieldHitTimer - dt);
    this.shieldBreakFlash = Math.max(0, this.shieldBreakFlash - dt);

    // Weapons heat & firing
    const coolRate = (this.overheated ? 0.36 : 0.42) * energy.wpn;
    this.heat = Math.max(0, this.heat - dt * coolRate);
    if (this.overheated && this.heat <= 0.25) {
      this.overheated = false;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);

    if (input.fire && !this.overheated && this.fireCooldown <= 0) {
      this.firePlayerLaser(energy.wpn);
      this.fireCooldown = 0.13 / energy.wpn;
      this.heat = Math.min(1, this.heat + 0.085 / energy.wpn);
      if (this.heat >= 1) {
        this.overheated = true;
      }
    }

    // EMP countermeasure
    this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (input.empPressed && this.empCooldown <= 0) {
      this.empCooldown = this.maxEmpCooldown;
      this.audio.playEmp();
      this.spawnExplosion(this.playerPos, 1.8, 18);
      for (const m of this.missilePool) {
        if (m.active && !m.fromPlayer && m.pos.distanceTo(this.playerPos) < 120) {
          m.active = false;
        }
      }
      for (const enemy of this.enemies) {
        if (enemy.pos.distanceTo(this.playerPos) < 85) {
          enemy.hp -= 12;
          enemy.hitFlash = 0.25;
        }
      }
    }

    // Target lock-on
    this.updateLockOn(dt);

    // Fire missile
    if (input.missilePressed && this.missiles > 0) {
      this.firePlayerMissile();
    }

    // Update entities
    this.updateEnemies(dt);
    this.updateLasers(dt);
    this.updateMissiles(dt);
    this.updateExplosions(dt);

    // FX timers
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.killMarkerTimer = Math.max(0, this.killMarkerTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Check wave completion
    if (this.enemies.length === 0) {
      this.waveClearDelay += dt;
      if (this.waveClearDelay >= 1.8) {
        this.waveClearDelay = 0;
        if (this.wave < MAX_WAVES) {
          this.wave += 1;
          this.missiles = Math.min(this.maxMissiles, this.missiles + 2);
          this.shield = Math.min(this.maxShield, this.shield + 35);
          this.spawnWave(this.wave);
        } else {
          this.finishRun(true);
          return;
        }
      }
    }

    // Visual sync
    this.syncPlayerRig(input.yaw);
    this.updateCamera(dt);
    this.space.updateDust(this.playerPos, this.speed / 120);
    this.syncPoolsToMeshes();
    this.updateHudSnapshot();

    // Dynamic engine hum
    this.audio.updateEngine(true, this.throttle, this.boostActive);
  }

  public getInternalResolution(): { width: number; height: number } {
    return { width: 640, height: 360 };
  }

  private spawnWave(waveNum: number): void {
    const fighters = 3 + waveNum * 2;
    const gunboats = waveNum >= 2 ? waveNum - 1 : 0;

    for (let i = 0; i < fighters; i += 1) {
      const angle = (i / fighters) * Math.PI * 2;
      const dist = 115 + Math.random() * 55;
      const pos = new THREE.Vector3(
        this.playerPos.x + Math.cos(angle) * dist,
        this.playerPos.y + (Math.random() - 0.5) * 40,
        this.playerPos.z - 120 + Math.sin(angle) * dist,
      );
      const id = this.nextEnemyId++;
      this.enemies.push({
        id,
        kind: 'fighter',
        pos,
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        hp: 40 + waveNum * 8,
        maxHp: 40 + waveNum * 8,
        radius: 4.5,
        fireCooldown: 1.0 + Math.random() * 1.4,
        orbitPhase: angle,
        orbitRadius: 75 + Math.random() * 40,
        hitFlash: 0,
      });
      this.space.ensureEnemyMesh(id, 'fighter');
    }

    for (let i = 0; i < gunboats; i += 1) {
      const pos = new THREE.Vector3(
        (i - (gunboats - 1) * 0.5) * 85,
        10 + Math.random() * 20,
        this.playerPos.z - 180,
      );
      const id = this.nextEnemyId++;
      this.enemies.push({
        id,
        kind: 'gunboat',
        pos,
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        hp: 115 + waveNum * 20,
        maxHp: 115 + waveNum * 20,
        radius: 7.5,
        fireCooldown: 1.8 + Math.random() * 1.0,
        orbitPhase: i * 2.1,
        orbitRadius: 110,
        hitFlash: 0,
      });
      this.space.ensureEnemyMesh(id, 'gunboat');
    }

    this.bannerText = `WAVE ${waveNum} / ${MAX_WAVES}`;
    this.bannerTimer = 2.0;
  }

  private firePlayerLaser(wpnWeight: number): void {
    const slot = this.lasers.find((l) => !l.active);
    if (!slot) return;

    const muzzleObj = this.fireSideLeft
      ? this.space.playerRig.muzzleLeft
      : this.space.playerRig.muzzleRight;
    this.fireSideLeft = !this.fireSideLeft;

    muzzleObj.getWorldPosition(slot.pos);

    // Convergence aim point along forward axis / camera reticle (fixes 3P parallax)
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    this.tmpVecA.copy(this.playerPos).addScaledVector(this.tmpForward, 180);
    if (this.lockTargetId !== null) {
      const target = this.enemies.find((e) => e.id === this.lockTargetId);
      if (target && target.pos.distanceTo(this.playerPos) < LOCK_RANGE) {
        // Gentle magnetism toward locked target center
        this.tmpVecB.subVectors(target.pos, slot.pos).normalize();
        if (this.tmpVecB.dot(this.tmpForward) > 0.94) {
          this.tmpVecA.copy(target.pos);
        }
      }
    }

    this.tmpVecB.subVectors(this.tmpVecA, slot.pos).normalize();
    slot.vel.copy(this.tmpVecB).multiplyScalar(LASER_SPEED_PLAYER);
    slot.life = 1.6;
    slot.damage = 14 * (0.85 + 0.15 * wpnWeight);
    slot.fromPlayer = true;
    slot.active = true;

    this.muzzleFlashTimer = 0.055;
    this.space.fxLightB.position.copy(slot.pos);
    this.space.fxLightB.intensity = 10;
    this.audio.playLaser(this.speed / 120);
  }

  private firePlayerMissile(): void {
    const slot = this.missilePool.find((m) => !m.active);
    if (!slot) return;

    this.missiles -= 1;
    slot.active = true;
    slot.fromPlayer = true;
    slot.targetId = this.lockTargetId;
    slot.life = 4.2;
    slot.pos.copy(this.playerPos).addScaledVector(this.tmpRight, this.missiles % 2 === 0 ? -2.2 : 2.2);
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    slot.vel.copy(this.tmpForward).multiplyScalar(Math.max(95, this.speed + 45));
    this.audio.playMissile();
  }

  private updateLockOn(dt: number): void {
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    let bestId: number | null = null;
    let bestScore = -1;

    for (const enemy of this.enemies) {
      this.tmpVecA.subVectors(enemy.pos, this.playerPos);
      const dist = this.tmpVecA.length();
      if (dist > LOCK_RANGE || dist < 10) continue;
      this.tmpVecA.divideScalar(dist);
      const dot = this.tmpVecA.dot(this.tmpForward);
      if (dot > 0.88 && dot > bestScore) {
        bestScore = dot;
        bestId = enemy.id;
      }
    }

    if (bestId !== null && bestId === this.lockTargetId) {
      this.lockProgress = Math.min(1, this.lockProgress + dt * 1.4);
    } else if (bestId !== null) {
      this.lockTargetId = bestId;
      this.lockProgress = 0.25;
    } else {
      this.lockTargetId = null;
      this.lockProgress = Math.max(0, this.lockProgress - dt * 2.5);
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.handleEnemyDestroyed(e, i);
        continue;
      }

      e.orbitPhase += dt * (e.kind === 'fighter' ? 0.65 : 0.28);
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      // Desired orbit point around player
      const targetPos = this.tmpVecA.set(
        this.playerPos.x + Math.cos(e.orbitPhase) * e.orbitRadius,
        this.playerPos.y + Math.sin(e.orbitPhase * 1.7) * 26,
        this.playerPos.z + Math.sin(e.orbitPhase) * e.orbitRadius,
      );

      this.tmpVecB.subVectors(targetPos, e.pos);
      const desiredSpeed = e.kind === 'fighter' ? 42 : 24;
      if (this.tmpVecB.lengthSq() > 1) {
        this.tmpVecB.normalize().multiplyScalar(desiredSpeed);
        e.vel.lerp(this.tmpVecB, Math.min(1, dt * 1.8));
      }
      e.pos.addScaledVector(e.vel, dt);

      // Orient toward player
      this.tmpMatrix.lookAt(e.pos, this.playerPos, this.axisY);
      e.quat.setFromRotationMatrix(this.tmpMatrix);

      const mesh = this.space.ensureEnemyMesh(e.id, e.kind);
      mesh.position.copy(e.pos);
      mesh.quaternion.copy(e.quat);

      // Fire back periodically
      e.fireCooldown -= dt;
      const dist = e.pos.distanceTo(this.playerPos);
      if (e.fireCooldown <= 0 && dist < 240) {
        e.fireCooldown = e.kind === 'fighter' ? 1.8 + Math.random() * 1.2 : 1.15 + Math.random() * 0.7;
        const bolt = this.lasers.find((l) => !l.active);
        if (bolt) {
          bolt.active = true;
          bolt.fromPlayer = false;
          bolt.pos.copy(e.pos);
          // Slight inaccuracy so dogfighting feels fair
          this.tmpVecC
            .copy(this.playerPos)
            .addScaledVector(this.playerVel, 0.25)
            .add(
              this.tmpVecB.set(
                (Math.random() - 0.5) * 14,
                (Math.random() - 0.5) * 12,
                (Math.random() - 0.5) * 14,
              ),
            );
          bolt.vel.subVectors(this.tmpVecC, e.pos).normalize().multiplyScalar(LASER_SPEED_ENEMY);
          bolt.life = 2.0;
          bolt.damage = e.kind === 'fighter' ? 8 : 13;
        }
      }
    }
  }

  private updateLasers(dt: number): void {
    for (const l of this.lasers) {
      if (!l.active) continue;
      l.pos.addScaledVector(l.vel, dt);
      l.life -= dt;
      if (l.life <= 0) {
        l.active = false;
        continue;
      }

      if (l.fromPlayer) {
        for (const e of this.enemies) {
          if (l.pos.distanceTo(e.pos) < e.radius + 2.2) {
            e.hp -= l.damage;
            e.hitFlash = 0.14;
            l.active = false;
            this.hitMarkerTimer = 0.16;
            this.audio.playHit();
            this.spawnExplosion(l.pos, 0.55, 6);
            break;
          }
        }
      } else if (l.pos.distanceTo(this.playerPos) < 4.0) {
        l.active = false;
        if (this.rollTimer <= 0) {
          this.damagePlayer(l.damage);
        }
      }
    }
  }

  private updateMissiles(dt: number): void {
    for (const m of this.missilePool) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) {
        m.active = false;
        continue;
      }

      if (m.fromPlayer && m.targetId !== null) {
        const target = this.enemies.find((e) => e.id === m.targetId);
        if (target) {
          this.tmpVecA.subVectors(target.pos, m.pos).normalize().multiplyScalar(155);
          m.vel.lerp(this.tmpVecA, Math.min(1, dt * 6.0));
        }
      }

      m.pos.addScaledVector(m.vel, dt);

      if (m.fromPlayer) {
        for (const e of this.enemies) {
          if (m.pos.distanceTo(e.pos) < e.radius + 4.5) {
            e.hp -= 68;
            m.active = false;
            this.hitMarkerTimer = 0.25;
            this.spawnExplosion(m.pos, 1.5, 22);
            this.audio.playExplosion(true);
            this.triggerShake(0.22, 0.7);
            break;
          }
        }
      }
    }
  }

  private updateExplosions(dt: number): void {
    for (const p of this.explosions) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.pow(0.4, dt));
    }
  }

  private handleEnemyDestroyed(enemy: EnemyShip, index: number): void {
    this.space.removeEnemyMesh(enemy.id);
    this.enemies.splice(index, 1);

    this.kills += 1;
    this.score += enemy.kind === 'gunboat' ? 350 : 120;
    this.killMarkerTimer = 0.35;
    this.hitstopTimer = enemy.kind === 'gunboat' ? 0.055 : 0.035;
    this.triggerShake(enemy.kind === 'gunboat' ? 0.35 : 0.2, enemy.kind === 'gunboat' ? 0.9 : 0.45);
    this.spawnExplosion(enemy.pos, enemy.kind === 'gunboat' ? 2.4 : 1.35, enemy.kind === 'gunboat' ? 34 : 20);
    this.space.fxLightA.position.copy(enemy.pos);
    this.space.fxLightA.intensity = 22;
    this.audio.playExplosion(enemy.kind === 'gunboat');

    if (this.lockTargetId === enemy.id) {
      this.lockTargetId = null;
      this.lockProgress = 0;
    }
  }

  private damagePlayer(amount: number): void {
    const energy = ENERGY_PRESETS[this.energyPreset];
    const scaled = amount * (this.energyPreset === 'SHD' ? 0.72 : 1.0);
    this.shieldRegenDelay = 2.6 / energy.shd;

    if (this.shield > 0) {
      this.shield = Math.max(0, this.shield - scaled);
      this.shieldHitTimer = 0.28;
      if (this.shield === 0) {
        this.shieldBreakFlash = 0.07; // ~2 frames invert flash
        this.triggerShake(0.32, 0.95);
        this.audio.playShieldHit(true);
      } else {
        this.triggerShake(0.14, 0.38);
        this.audio.playShieldHit(false);
      }
    } else {
      this.hull = Math.max(0, this.hull - scaled * 0.9);
      this.triggerShake(0.22, 0.65);
      this.audio.playShieldHit(false);
      if (this.hull <= 0) {
        this.spawnExplosion(this.playerPos, 2.5, 36);
        this.audio.playExplosion(true);
        this.finishRun(false);
      }
    }
  }

  private spawnExplosion(origin: THREE.Vector3, scale: number, count: number): void {
    let spawned = 0;
    for (const p of this.explosions) {
      if (p.active) continue;
      p.active = true;
      p.pos.copy(origin);
      p.vel
        .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .normalize()
        .multiplyScalar((18 + Math.random() * 44) * scale);
      p.age = 0;
      p.maxAge = 0.28 + Math.random() * 0.42;
      p.baseScale = (0.65 + Math.random() * 1.45) * scale;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private syncPlayerRig(yawInput: number): void {
    this.space.playerRig.root.position.copy(this.playerPos);
    this.space.playerRig.root.quaternion.copy(this.playerQuat);

    // Visual banking + barrel roll spin on exterior hull
    const bank = yawInput * 0.38;
    this.space.playerRig.hullGroup.rotation.z = this.rollTimer > 0 ? this.rollSpinAngle : bank;

    // Thruster flame scaling
    const flameScale = 0.65 + this.throttle * 0.9 + (this.boostActive ? 1.45 : 0);
    for (const flame of this.space.playerRig.thrusterFlames) {
      flame.scale.set(1, 1, flameScale);
    }

    // Muzzle flash
    const flashOn = this.muzzleFlashTimer > 0;
    this.space.playerRig.muzzleFlashL.visible = flashOn && !this.fireSideLeft;
    this.space.playerRig.muzzleFlashR.visible = flashOn && this.fireSideLeft;

    // Decay dynamic FX lights
    this.space.fxLightA.intensity = Math.max(0, this.space.fxLightA.intensity - 1.5);
    this.space.fxLightB.intensity = Math.max(0, this.space.fxLightB.intensity - 1.2);
  }

  private updateCamera(dt: number): void {
    const targetBlend = this.view === 'CHASE' ? 1 : 0;
    const step = dt / VIEW_TRANSITION_DURATION;
    if (this.viewBlend < targetBlend) {
      this.viewBlend = Math.min(targetBlend, this.viewBlend + step);
    } else if (this.viewBlend > targetBlend) {
      this.viewBlend = Math.max(targetBlend, this.viewBlend - step);
    }

    // Toggle cockpit interior vs exterior hull visibility at midpoint
    const showCockpit = this.viewBlend < 0.45;
    this.space.playerRig.cockpitGroup.visible = showCockpit;
    this.space.playerRig.hullGroup.visible = !showCockpit;

    this.space.playerRig.cockpitAnchor.getWorldPosition(this.tmpVecA);
    this.space.playerRig.chaseAnchor.getWorldPosition(this.tmpVecB);
    this.camera.position.lerpVectors(this.tmpVecA, this.tmpVecB, this.viewBlend);

    // Subtle shake
    if (this.shakeTimer > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 0.55;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.55;
    }

    // Orientation slerp between cockpit look and chase look-ahead
    this.camera.quaternion.copy(this.playerQuat);

    // FOV micro-zoom on boost & view blend
    const targetFov = 68 + this.viewBlend * 4 + (this.boostActive ? 10 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
    this.camera.updateProjectionMatrix();
  }

  private syncPoolsToMeshes(): void {
    let laserIdx = 0;
    for (const l of this.lasers) {
      if (!l.active) continue;
      this.tmpVecA.copy(l.pos).add(l.vel);
      this.tmpMatrix.lookAt(l.pos, this.tmpVecA, this.axisY);
      this.tmpQuatA.setFromRotationMatrix(this.tmpMatrix);
      this.tmpScale.set(1, 1, 1);
      this.tmpMatrix.compose(l.pos, this.tmpQuatA, this.tmpScale);
      this.space.laserMesh.setMatrixAt(laserIdx, this.tmpMatrix);
      this.space.laserMesh.setColorAt(
        laserIdx,
        l.fromPlayer ? this.colorLaserPlayer : this.colorLaserEnemy,
      );
      laserIdx += 1;
    }
    this.space.laserMesh.count = laserIdx;
    this.space.laserMesh.instanceMatrix.needsUpdate = true;
    if (this.space.laserMesh.instanceColor) {
      this.space.laserMesh.instanceColor.needsUpdate = true;
    }

    let mslIdx = 0;
    for (const m of this.missilePool) {
      if (!m.active) continue;
      this.tmpVecA.copy(m.pos).add(m.vel);
      this.tmpMatrix.lookAt(m.pos, this.tmpVecA, this.axisY);
      this.tmpQuatA.setFromRotationMatrix(this.tmpMatrix);
      this.tmpScale.set(1, 1, 1);
      this.tmpMatrix.compose(m.pos, this.tmpQuatA, this.tmpScale);
      this.space.missileMesh.setMatrixAt(mslIdx, this.tmpMatrix);
      mslIdx += 1;
    }
    this.space.missileMesh.count = mslIdx;
    this.space.missileMesh.instanceMatrix.needsUpdate = true;

    let expIdx = 0;
    for (const p of this.explosions) {
      if (!p.active) continue;
      const t = p.age / p.maxAge;
      const s = p.baseScale * (t < 0.25 ? 1.1 : 1.0 - t * 0.6);
      this.tmpScale.set(s, s, s);
      this.tmpQuatA.identity();
      this.tmpMatrix.compose(p.pos, this.tmpQuatA, this.tmpScale);
      this.space.explosionMesh.setMatrixAt(expIdx, this.tmpMatrix);

      // 3-stage pixel explosion (white core -> bright orange -> dark grey debris)
      if (t < 0.22) {
        this.tmpColor.copy(this.colorExpWhite);
      } else if (t < 0.62) {
        this.tmpColor.copy(this.colorExpOrange);
      } else {
        this.tmpColor.copy(this.colorExpDark);
      }
      this.space.explosionMesh.setColorAt(expIdx, this.tmpColor);
      expIdx += 1;
    }
    this.space.explosionMesh.count = expIdx;
    this.space.explosionMesh.instanceMatrix.needsUpdate = true;
    if (this.space.explosionMesh.instanceColor) {
      this.space.explosionMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateHudSnapshot(): void {
    const h = this.hudSnapshot;
    h.view = this.view;
    h.viewBlend = this.viewBlend;
    h.speed = this.speed;
    h.maxSpeed = 120;
    h.throttle = this.throttle;
    h.boostActive = this.boostActive;
    h.driftActive = this.driftActive;
    h.rollActive = this.rollTimer > 0;
    h.rollCooldownRatio = this.rollCooldown / 2.4;
    h.hull = this.hull;
    h.shield = this.shield;
    h.shieldHitTimer = this.shieldHitTimer;
    h.heat = this.heat;
    h.overheated = this.overheated;
    h.boostEnergy = this.boostEnergy;
    h.missiles = this.missiles;
    h.empReady = this.empCooldown <= 0;
    h.empCooldownRatio = this.empCooldown / this.maxEmpCooldown;
    h.energyPreset = this.energyPreset;
    h.wave = this.wave;
    h.kills = this.kills;
    h.enemiesRemaining = this.enemies.length;
    h.score = this.score;
    h.elapsed = this.elapsed;
    h.hitMarkerTimer = this.hitMarkerTimer;
    h.killMarkerTimer = this.killMarkerTimer;
    h.shieldBreakFlash = this.shieldBreakFlash;
    h.lockTargetId = this.lockTargetId;
    h.lockProgress = this.lockProgress;
    h.bannerText = this.bannerText;
    h.bannerTimer = this.bannerTimer;

    // Radar blips + screen markers
    const invQuat = this.tmpQuatB.copy(this.playerQuat).invert();
    const blips: RadarBlip[] = h.radarBlips;
    const markers: ScreenMarker[] = h.markers;
    blips.length = 0;
    markers.length = 0;

    // Capital ship radar landmark
    this.tmpVecA
      .subVectors(this.space.capitalShip.position, this.playerPos)
      .applyQuaternion(invQuat);
    blips.push({
      x: Math.max(-1, Math.min(1, this.tmpVecA.x / RADAR_RANGE)),
      y: Math.max(-1, Math.min(1, -this.tmpVecA.z / RADAR_RANGE)),
      z: Math.max(-1, Math.min(1, this.tmpVecA.y / RADAR_RANGE)),
      kind: 'capital',
      isLocked: false,
    });

    for (const e of this.enemies) {
      this.tmpVecA.subVectors(e.pos, this.playerPos);
      const dist = this.tmpVecA.length();
      const rel = this.tmpVecB.copy(this.tmpVecA).applyQuaternion(invQuat);

      blips.push({
        x: Math.max(-1, Math.min(1, rel.x / RADAR_RANGE)),
        y: Math.max(-1, Math.min(1, -rel.z / RADAR_RANGE)),
        z: Math.max(-1, Math.min(1, rel.y / RADAR_RANGE)),
        kind: e.kind,
        isLocked: e.id === this.lockTargetId,
      });

      // Screen projection
      const proj = this.tmpVecC.copy(e.pos).project(this.camera);
      const inFront = proj.z >= -1 && proj.z <= 1;
      const sx = (proj.x * 0.5 + 0.5);
      const sy = (-proj.y * 0.5 + 0.5);

      // Lead indicator projection
      const tof = dist / LASER_SPEED_PLAYER;
      const leadWorld = this.tmpVecA.copy(e.pos).addScaledVector(e.vel, tof);
      const leadProj = leadWorld.project(this.camera);

      markers.push({
        x: sx,
        y: sy,
        leadX: leadProj.x * 0.5 + 0.5,
        leadY: -leadProj.y * 0.5 + 0.5,
        inFront,
        distance: dist,
        hpRatio: Math.max(0, e.hp / e.maxHp),
        kind: e.kind,
        isLocked: e.id === this.lockTargetId,
        lockProgress: e.id === this.lockTargetId ? this.lockProgress : 0,
      });
    }
  }

  private finishRun(victory: boolean): void {
    this.finished = true;
    this.audio.updateEngine(false, 0, false);
    const isNewBest = this.score > this.highScore;
    if (isNewBest) {
      this.highScore = this.score;
    }
    this.onResult({
      victory,
      kills: this.kills,
      wave: this.wave,
      maxWaves: MAX_WAVES,
      elapsed: this.elapsed,
      score: this.score,
      highScore: this.highScore,
      isNewBest,
    });
  }
}
