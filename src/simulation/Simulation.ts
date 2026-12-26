import * as THREE from 'three';
import {
  ENERGY_PRESETS,
  type BossStage,
  type CameraView,
  type ControlInput,
  type EnergyPreset,
  type GameSettings,
  type HudSnapshot,
  type RadarBlip,
  type ResultData,
  type ScreenMarker,
  type StageId,
  type TargetKind,
  type UpgradeId,
} from '../config/types';
import {
  CITY_ARENA_X,
  CITY_ARENA_Z,
  CITY_GROUND_CLEARANCE,
  CITY_GROUND_Y,
  CITY_MAX_ALT,
  type CityTurretRig,
} from '../render/CityTerrain';
import {
  DESERT_ARENA_X,
  DESERT_ARENA_Z,
  DESERT_GROUND_CLEARANCE,
  DESERT_MAX_ALT,
  getDesertHeight,
} from '../render/DesertTerrain';
import {
  MAX_DEBRIS,
  MAX_EXPLOSIONS,
  MAX_LASERS,
  MAX_MISSILES,
  MAX_SHOCKWAVES,
  MAX_SMOKE,
  TRAIL_POINTS,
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
  smokeTimer: number;
}

interface SmokeParticle {
  active: boolean;
  pos: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface ExplosionParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface ShockwaveRing {
  active: boolean;
  pos: THREE.Vector3;
  age: number;
  maxAge: number;
  maxScale: number;
  color: THREE.Color;
}

interface EnemyShip {
  id: number;
  kind: 'fighter' | 'gunboat' | 'elite';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  quat: THREE.Quaternion;
  hp: number;
  maxHp: number;
  radius: number;
  fireCooldown: number;
  missileCooldown: number;
  orbitPhase: number;
  orbitRadius: number;
  hitFlash: number;
}

interface BossPart {
  id: number;
  kind: 'shield_dome' | 'turret' | 'reactor';
  label: string;
  mesh: THREE.Mesh;
  hp: number;
  maxHp: number;
  radius: number;
  fireCooldown: number;
  hitFlash: number;
  alive: boolean;
}

interface DebrisShard {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  age: number;
  maxAge: number;
  scale: number;
}

const MAX_WAVES = 5;
const LASER_SPEED_PLAYER = 300;
const LASER_SPEED_ENEMY = 150;
const RADAR_RANGE = 380;
const LOCK_RANGE = 340;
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
  private maxHull = 100;
  private shield = 100;
  private maxShield = 100;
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
  private rollDuration = 0.48;
  private rollCooldown = 0;
  private rollDir = 1;
  private rollMode: 'SIDE' | 'BACKFLIP' = 'SIDE';
  private rollSpinAngle = 0;
  private rollPitchAngle = 0;
  private readonly loopBasePos = new THREE.Vector3();
  private readonly loopBaseQuat = new THREE.Quaternion();
  private loopSideSign = 1;
  private readonly tmpCamPos = new THREE.Vector3();
  private readonly tmpCamTarget = new THREE.Vector3();
  private readonly tmpLoopUp = new THREE.Vector3();
  private preRollView: CameraView | null = null;

  private missiles = 6;
  private maxMissiles = 6;
  private empCooldown = 0;
  private maxEmpCooldown = 10;

  // Upgrade multipliers
  private upgFireRate = 1.0;
  private upgSpeedMult = 1.0;
  private upgEmpRadius = 85;
  private upgShieldRegen = 1.0;
  private godMode = false;
  private currentBank = 0;
  private cockpitSwayX = 0;
  private cockpitSwayY = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly tapNdc = new THREE.Vector2();

  private energyPreset: EnergyPreset = 'BAL';

  // Camera dual-view state
  private view: CameraView = 'CHASE';
  private viewBlend = 1.0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;

  // Wave, boss & score state
  private wave = 1;
  private kills = 0;
  private score = 0;
  private elapsed = 0;
  private waveClearDelay = 0;
  private pendingSpawnTimer = 0;
  private pendingSpawnBoss = false;
  private waitingForUpgrade = false;
  private nextEnemyId = 1;
  private hitMarkerTimer = 0;
  private killMarkerTimer = 0;
  private bannerText = '';
  private bannerTimer = 0;
  private lockTargetId: number | null = null;
  private lockProgress = 0;
  private lockTickTimer = 0;
  private warningAudioTimer = 0;
  private menuOrbitTime = 0;
  private beaconTimer = 0;

  // Boss state
  private bossStage: BossStage = 'NONE';
  private bossParts: BossPart[] = [];
  private bossDefeated = false;

  // Pools
  private readonly enemies: EnemyShip[] = [];
  private readonly lasers: LaserBolt[] = [];
  private readonly missilePool: MissileEntity[] = [];
  private readonly smokePool: SmokeParticle[] = [];
  private readonly explosions: ExplosionParticle[] = [];
  private readonly shockwaves: ShockwaveRing[] = [];
  private readonly debrisPool: DebrisShard[] = [];
  private readonly trailPts: THREE.Vector3[][] = [[], [], [], []];
  private trailSampleTimer = 0;
  private readonly tmpTrailTip = new THREE.Vector3();
  private readonly trailSideVec = new THREE.Vector3();

  // Reusable math scratch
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
  private readonly axisZ = new THREE.Vector3(0, 0, 1);

  private readonly colorLaserPlayer = new THREE.Color(0xff4232);
  private readonly colorLaserEnemy = new THREE.Color(0x38ff72);
  private readonly colorExpWhite = new THREE.Color(0xffffff);
  private readonly colorExpOrange = new THREE.Color(0xff8c24);
  private readonly colorExpDark = new THREE.Color(0x3a3e47);
  private readonly colorSmoke = new THREE.Color(0xd2dde8);
  private readonly colorSmokeDark = new THREE.Color(0x525e70);
  private readonly colorRingOrange = new THREE.Color(0xffb84d);
  private readonly colorRingCyan = new THREE.Color(0x48e5ff);
  private readonly colorRingEmp = new THREE.Color(0xc084fc);
  private readonly colorWhite = new THREE.Color(0xffffff);
  private readonly colorEnemyEmissive = new THREE.Color(0x263047);
  private readonly colorDome = new THREE.Color(0xff44aa);
  private readonly colorTurret = new THREE.Color(0xffaa2b);
  private readonly colorReactor = new THREE.Color(0x3be8ff);

  private readonly onResult: (result: ResultData) => void;
  private readonly onRequestUpgrade: (completedWave: number) => void;
  private finished = false;
  private highScore: number;
  private stageId: StageId = 'space';
  private boundaryWarning = '';
  private groundBounceCooldown = 0;
  private levelTimer = 0;
  private readonly levelTargetQuat = new THREE.Quaternion();
  private readonly chaseCamPos = new THREE.Vector3();
  private readonly chaseCamQuat = new THREE.Quaternion();
  private readonly tmpQuatC = new THREE.Quaternion();
  private camSpringInit = false;
  private camLagYaw = 0;
  private camLagPitch = 0;
  private camLagBoost = 0;
  private camLagSpeed = 0;
  private camBuffetTime = 0;
  private cockpitPanelTimer = 0;
  private sandDustTimer = 0;
  private cityTurrets: {
    id: number;
    rig: CityTurretRig;
    hp: number;
    maxHp: number;
    alive: boolean;
    fireCooldown: number;
    hitFlash: number;
  }[] = [];

  constructor(
    space: SpaceScene,
    audio: AudioEngine,
    settings: GameSettings,
    highScore: number,
    onResult: (result: ResultData) => void,
    onRequestUpgrade: (completedWave: number) => void,
  ) {
    this.space = space;
    this.audio = audio;
    this.settings = settings;
    this.highScore = highScore;
    this.onResult = onResult;
    this.onRequestUpgrade = onRequestUpgrade;

    this.camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.25, 9000);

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
        smokeTimer: 0,
      });
    }
    for (let i = 0; i < MAX_SMOKE; i += 1) {
      this.smokePool.push({
        active: false,
        pos: new THREE.Vector3(),
        age: 0,
        maxAge: 0.45,
        baseScale: 1,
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
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      this.shockwaves.push({
        active: false,
        pos: new THREE.Vector3(),
        age: 0,
        maxAge: 0.4,
        maxScale: 12,
        color: new THREE.Color(0xffffff),
      });
    }
    for (let i = 0; i < MAX_DEBRIS; i += 1) {
      this.debrisPool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        age: 0,
        maxAge: 1.4,
        scale: 1,
      });
    }
    for (let t = 0; t < 4; t += 1) {
      for (let i = 0; i < TRAIL_POINTS; i += 1) {
        this.trailPts[t].push(new THREE.Vector3(0, 8, 95));
      }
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
      incomingMissile: false,
      incomingMissileAngle: 0,
      incomingMissileDist: 9999,
      bossStage: 'NONE',
      bossHpRatio: 0,
      bossLabel: '',
      reticleX: 0.5,
      reticleY: 0.5,
      radarBlips: [],
      markers: [],
      bannerText: '',
      bannerTimer: 0,
      countdownText: '',
      fadeAlpha: 0,
      stageId: 'space',
      boundaryWarning: '',
    };

    this.resetRun();
  }

  private getStageCapitalY(stageId: StageId): number {
    if (stageId === 'city') return 265;
    if (stageId === 'desert') return Math.max(105, getDesertHeight(60, -320) + 125);
    return -18;
  }

  private getStagePlayerStartY(stageId: StageId): number {
    if (stageId === 'city') return 46;
    if (stageId === 'desert') return 28;
    return 8;
  }

  private resetCityTurrets(): void {
    this.cityTurrets = this.space.cityEnv.turrets.map((rig, i) => {
      rig.group.visible = true;
      rig.baseMat.emissive.setHex(0x162418);
      rig.baseMat.emissiveIntensity = 0.35;
      return {
        id: 9000 + i,
        rig,
        hp: 75,
        maxHp: 75,
        alive: true,
        fireCooldown: 1.5 + (i % 4) * 0.55,
        hitFlash: 0,
      };
    });
  }

  public setStage(stageId: StageId): void {
    this.stageId = stageId;
    this.boundaryWarning = '';
    this.groundBounceCooldown = 0;
    this.space.setTheme(stageId);
    this.space.capitalShip.position.set(60, this.getStageCapitalY(stageId), -320);
    if (stageId === 'city') {
      this.resetCityTurrets();
    }
  }

  public getStage(): StageId {
    return this.stageId;
  }

  /** Smoothly levels aircraft pitch & roll parallel to the horizon while preserving heading. */
  public triggerLevelHorizon(): void {
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    const horizLen = Math.hypot(this.tmpForward.x, this.tmpForward.z);
    if (horizLen > 0.001) {
      const yaw = Math.atan2(-this.tmpForward.x, -this.tmpForward.z);
      this.levelTargetQuat.setFromAxisAngle(this.axisY, yaw);
    } else {
      this.levelTargetQuat.identity();
    }
    this.levelTimer = 0.52;
    this.audio.playViewToggle(false);
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
  }

  public getView(): CameraView {
    return this.view;
  }

  public handleCockpitTap(normX: number, normY: number): boolean {
    if (this.viewBlend >= 0.5) return false;
    this.tapNdc.set(normX * 2 - 1, -(normY * 2 - 1));
    this.raycaster.setFromCamera(this.tapNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.space.playerRig.cockpitScreen, false);
    if (hits.length === 0 || !hits[0].uv) return false;

    const preset = this.space.playerRig.cockpitPanel.hitTestModeSwitch(hits[0].uv.x, hits[0].uv.y);
    if (!preset) return false;

    this.energyPreset = preset;
    this.audio.playUiClick();
    this.hudSnapshot.energyPreset = preset;
    this.space.playerRig.cockpitPanel.update(this.hudSnapshot);
    return true;
  }

  public applyUpgrade(id: UpgradeId): void {
    if (id === 'rapid_blaster') {
      this.upgFireRate *= 1.25;
    } else if (id === 'overcharged_shield') {
      this.maxShield += 30;
      this.shield = this.maxShield;
      this.upgShieldRegen *= 1.25;
    } else if (id === 'extra_missiles') {
      this.maxMissiles += 2;
      this.missiles = Math.min(this.maxMissiles, this.missiles + 4);
    } else if (id === 'vector_thrusters') {
      this.upgSpeedMult *= 1.18;
    } else if (id === 'emp_amplifier') {
      this.maxEmpCooldown = Math.max(4, this.maxEmpCooldown * 0.65);
      this.upgEmpRadius *= 1.5;
    }

    this.waitingForUpgrade = false;
    this.shield = Math.min(this.maxShield, this.shield + 40);
    this.missiles = Math.min(this.maxMissiles, this.missiles + 2);
    for (const e of this.enemies) this.space.removeEnemyMesh(e.id);
    this.enemies.length = 0;
    for (const l of this.lasers) l.active = false;
    for (const m of this.missilePool) m.active = false;
    if (this.wave < MAX_WAVES) {
      this.wave += 1;
      this.pendingSpawnBoss = this.wave === MAX_WAVES;
    } else {
      this.pendingSpawnBoss = true;
    }
    this.pendingSpawnTimer = 1.0;
    this.bannerText = '';
    this.bannerTimer = 0;
  }

  /**
   * Retries ONLY the current wave/boss stage, preserving wave progress and earned upgrades.
   */
  public retryCurrentStage(): void {
    this.playerPos.set(0, this.getStagePlayerStartY(this.stageId), 95);
    this.space.capitalShip.position.set(60, this.getStageCapitalY(this.stageId), -320);
    this.boundaryWarning = '';
    this.groundBounceCooldown = 0;
    this.camSpringInit = false;
    this.camLagYaw = 0;
    this.camLagPitch = 0;
    this.camLagBoost = 0;
    if (this.stageId === 'city') {
      this.resetCityTurrets();
    }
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
    this.rollPitchAngle = 0;
    this.rollMode = 'SIDE';
    this.preRollView = null;
    this.missiles = this.maxMissiles;
    this.empCooldown = 0;
    this.waveClearDelay = 0;
    this.waitingForUpgrade = false;
    this.hitMarkerTimer = 0;
    this.killMarkerTimer = 0;
    this.lockTargetId = null;
    this.lockProgress = 0;
    this.shakeTimer = 0;
    this.hitstopTimer = 0;
    this.finished = false;
    this.bossStage = 'NONE';
    this.bossParts = [];
    this.bossDefeated = false;

    this.space.capitalRig.shieldDomes.forEach((m) => {
      m.visible = true;
    });
    this.space.capitalRig.turrets.forEach((m) => {
      m.visible = true;
    });
    this.space.capitalRig.reactorCore.visible = false;

    for (const l of this.lasers) l.active = false;
    for (const m of this.missilePool) m.active = false;
    for (const s of this.smokePool) s.active = false;
    for (const e of this.explosions) e.active = false;
    for (const r of this.shockwaves) r.active = false;
    for (const d of this.debrisPool) d.active = false;
    this.resetTrailsToPlayer();
    this.enemies.length = 0;
    this.space.clearEnemyMeshes();

    this.pendingSpawnTimer = 1.0;
    this.pendingSpawnBoss = this.wave >= MAX_WAVES;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.syncPlayerRig(0);
    this.updateCamera(1);
    this.syncPoolsToMeshes();
    this.updateHudSnapshot();
  }

  public isGodMode(): boolean {
    return this.godMode;
  }

  public setGodMode(enabled: boolean): void {
    this.godMode = enabled;
    if (enabled) {
      this.hull = this.maxHull;
      this.shield = this.maxShield;
    }
  }

  public devRefillAll(): void {
    this.hull = this.maxHull;
    this.shield = this.maxShield;
    this.boostEnergy = 1.0;
    this.missiles = this.maxMissiles;
    this.heat = 0;
    this.overheated = false;
    this.empCooldown = 0;
    this.rollCooldown = 0;
    this.bannerText = 'DEV: FULL REFILL';
    this.bannerTimer = 1.2;
  }

  public devClearCurrentEnemies(): void {
    for (const e of this.enemies) {
      this.space.removeEnemyMesh(e.id);
    }
    this.enemies.length = 0;
    this.bannerText = 'DEV: ENEMIES CLEARED';
    this.bannerTimer = 1.2;
  }

  public devJumpToWave(waveNum: number): void {
    for (const e of this.enemies) {
      this.space.removeEnemyMesh(e.id);
    }
    this.enemies.length = 0;
    for (const l of this.lasers) l.active = false;
    for (const m of this.missilePool) m.active = false;
    this.bossStage = 'NONE';
    this.bossParts = [];
    this.bossDefeated = false;
    this.waitingForUpgrade = false;
    this.waveClearDelay = 0;
    this.pendingSpawnTimer = 0;
    this.pendingSpawnBoss = false;
    this.wave = Math.max(1, Math.min(MAX_WAVES, waveNum));
    this.spawnWave(this.wave);
    if (this.wave === MAX_WAVES) {
      this.startCapitalBoss();
    }
    this.updateHudSnapshot();
  }

  public devJumpToBossStage(stage: 'SHIELD_DOMES' | 'TURRETS' | 'REACTOR_CORE'): void {
    for (const e of this.enemies) {
      this.space.removeEnemyMesh(e.id);
    }
    this.enemies.length = 0;
    for (const l of this.lasers) l.active = false;
    for (const m of this.missilePool) m.active = false;
    this.wave = MAX_WAVES;
    this.waitingForUpgrade = false;
    this.waveClearDelay = 0;
    this.pendingSpawnTimer = 0;
    this.pendingSpawnBoss = false;
    this.bossDefeated = false;
    this.startCapitalBoss();

    if (stage === 'TURRETS' || stage === 'REACTOR_CORE') {
      for (const p of this.bossParts) {
        if (p.kind === 'shield_dome') {
          p.alive = false;
          p.hp = 0;
          p.mesh.visible = false;
        }
      }
      this.bossStage = 'TURRETS';
      this.bannerText = 'DEV: BOSS TURRETS';
    }
    if (stage === 'REACTOR_CORE') {
      for (const p of this.bossParts) {
        if (p.kind === 'turret') {
          p.alive = false;
          p.hp = 0;
          p.mesh.visible = false;
        }
      }
      this.bossStage = 'REACTOR_CORE';
      this.space.capitalRig.reactorCore.visible = true;
      this.bannerText = 'DEV: BOSS REACTOR';
    }
    this.bannerTimer = 1.6;
    this.updateHudSnapshot();
  }

  public devTriggerUpgrade(): void {
    this.audio.updateEngine(false, 0, false);
    this.waitingForUpgrade = true;
    this.onRequestUpgrade(this.wave);
  }

  public devToggleView(): void {
    this.view = this.view === 'COCKPIT' ? 'CHASE' : 'COCKPIT';
    this.audio.playViewToggle(this.view === 'CHASE');
  }

  public devFinish(victory: boolean): void {
    this.finishRun(victory);
  }

  public resetRun(): void {
    this.playerPos.set(0, this.getStagePlayerStartY(this.stageId), 95);
    this.space.capitalShip.position.set(60, this.getStageCapitalY(this.stageId), -320);
    this.boundaryWarning = '';
    this.groundBounceCooldown = 0;
    this.camSpringInit = false;
    this.camLagYaw = 0;
    this.camLagPitch = 0;
    this.camLagBoost = 0;
    if (this.stageId === 'city') {
      this.resetCityTurrets();
    }
    this.playerVel.set(0, 0, -45);
    this.playerQuat.identity();
    this.throttle = 0.55;
    this.speed = 45;
    this.maxHull = 100;
    this.hull = 100;
    this.maxShield = 100;
    this.shield = 100;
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
    this.rollPitchAngle = 0;
    this.rollMode = 'SIDE';
    this.preRollView = null;
    this.maxMissiles = 6;
    this.missiles = 6;
    this.maxEmpCooldown = 10;
    this.empCooldown = 0;
    this.upgFireRate = 1.0;
    this.upgSpeedMult = 1.0;
    this.upgEmpRadius = 85;
    this.upgShieldRegen = 1.0;
    this.energyPreset = 'BAL';
    this.wave = 1;
    this.kills = 0;
    this.score = 0;
    this.elapsed = 0;
    this.waveClearDelay = 0;
    this.waitingForUpgrade = false;
    this.hitMarkerTimer = 0;
    this.killMarkerTimer = 0;
    this.lockTargetId = null;
    this.lockProgress = 0;
    this.shakeTimer = 0;
    this.hitstopTimer = 0;
    this.finished = false;
    this.bossStage = 'NONE';
    this.bossParts = [];
    this.bossDefeated = false;

    // Reset capital ship visual nodes
    this.space.capitalRig.shieldDomes.forEach((m) => {
      m.visible = true;
    });
    this.space.capitalRig.turrets.forEach((m) => {
      m.visible = true;
    });
    this.space.capitalRig.reactorCore.visible = false;

    for (const l of this.lasers) l.active = false;
    for (const m of this.missilePool) m.active = false;
    for (const s of this.smokePool) s.active = false;
    for (const e of this.explosions) e.active = false;
    for (const r of this.shockwaves) r.active = false;
    for (const d of this.debrisPool) d.active = false;
    this.resetTrailsToPlayer();
    this.enemies.length = 0;
    this.space.clearEnemyMeshes();

    this.pendingSpawnTimer = 1.0;
    this.pendingSpawnBoss = false;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.syncPlayerRig(0);
    this.updateCamera(1);
    this.syncPoolsToMeshes();
    this.updateHudSnapshot();
  }

  public stepMenuAttract(dt: number): void {
    this.menuOrbitTime += dt * 0.22;
    this.beaconTimer += dt;
    this.updateBeacons();
    const t = this.menuOrbitTime;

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
    this.space.playerRig.shieldDome.visible = false;

    this.tmpVecB.set(14, 5, 19).applyQuaternion(this.playerQuat).add(this.playerPos);
    this.camera.position.copy(this.tmpVecB);
    this.camera.lookAt(60, 4, -320);
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();

    this.space.updateDust(this.playerPos, 0.35);
    this.audio.updateEngine(false, 0, false);
  }

  public stepLaunchCruise(
    dt: number,
    countdownText: string,
    fadeAlpha: number,
    entryProgress = 1,
  ): void {
    const safeDt = Math.min(0.05, dt);
    this.beaconTimer += safeDt;
    this.updateBeacons();
    this.syncPlayerRig(0);

    // Swoop ship / cockpit in from behind the camera into normal play distance
    const clamped = Math.max(0, Math.min(1, entryProgress));
    const easeOut = 1 - Math.pow(1 - clamped, 3);
    const inv = 1 - easeOut;
    this.space.playerRig.hullGroup.position.set(0, -1.4 * inv, 12.5 * inv);
    this.space.playerRig.cockpitGroup.position.set(
      this.space.playerRig.cockpitAnchor.position.x,
      this.space.playerRig.cockpitAnchor.position.y,
      this.space.playerRig.cockpitAnchor.position.z + 1.45 * inv,
    );

    this.updateCamera(safeDt);
    this.space.updateDust(this.playerPos, 0.45 + 0.55 * inv);
    this.syncPoolsToMeshes();
    this.updateHudSnapshot();
    this.hudSnapshot.countdownText = countdownText;
    this.hudSnapshot.fadeAlpha = fadeAlpha;
    if (this.viewBlend < 0.5) {
      this.space.playerRig.cockpitPanel.update(this.hudSnapshot);
    }
    this.audio.updateEngine(true, 0.45 + 0.35 * inv, false);
  }

  public step(dtRaw: number, input: ControlInput): void {
    if (this.finished || this.waitingForUpgrade) return;

    const dt = Math.min(0.05, dtRaw);
    this.beaconTimer += dt;
    this.updateBeacons();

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
      this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.22 * energy.eng);
    }

    // Drift
    this.driftActive = input.drift;

    // Barrel roll (slow->fast->slow ease-in-out, lateral dodge, missile shatter & laser deflect)
    if (this.rollCooldown > 0) {
      this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    }
    if (input.rollPressed && this.rollCooldown <= 0 && this.rollTimer <= 0) {
      this.rollDuration = 1.2;
      this.rollTimer = 1.2;
      this.rollCooldown = 2.6;
      if (Math.abs(input.pitch) > Math.abs(input.yaw) && Math.abs(input.pitch) > 0.15) {
        this.rollMode = 'BACKFLIP';
        this.rollDir = 1;
        this.loopBasePos.copy(this.playerPos);
        this.loopBaseQuat.copy(this.playerQuat);
        this.loopSideSign = input.yaw < 0 ? -1 : 1;
      } else {
        this.rollMode = 'SIDE';
        this.rollDir = input.yaw < 0 ? 1 : -1;
      }
      // Vent 20% weapon heat on evasive roll
      this.heat = Math.max(0, this.heat - 0.2);
      if (this.heat < 0.25) this.overheated = false;
      this.audio.playViewToggle(true);

      if (this.rollMode === 'SIDE' && this.settings.autoChaseOnRoll && this.view === 'COCKPIT') {
        this.preRollView = 'COCKPIT';
        this.view = 'CHASE';
      }

      // Immediately break lock on all incoming missiles
      let evadedMissiles = 0;
      for (const m of this.missilePool) {
        if (m.active && !m.fromPlayer) {
          m.targetId = null;
          if (m.pos.distanceTo(this.playerPos) < 95) {
            m.active = false;
            evadedMissiles += 1;
            this.spawnExplosion(m.pos, 1.1, 12);
            this.spawnShockwave(m.pos, 14, this.colorRingCyan, 0.3);
          }
        }
      }
      if (evadedMissiles > 0) {
        const bonus = evadedMissiles * 75;
        this.score += bonus;
        this.bannerText = `MISSILE EVADED! +${bonus}`;
        this.bannerTimer = 1.4;
        this.audio.playWaveClear();
      }
    }
    const isBackflipLoop = this.rollTimer > 0 && this.rollMode === 'BACKFLIP';
    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      const t = 1 - this.rollTimer / this.rollDuration;
      if (this.rollMode === 'BACKFLIP') {
        // 1.2s Star Fox-style vertical 360° Somersault loop in 3D space
        const smooth = t * t * (3 - 2 * t);
        const eased = t * 0.35 + smooth * 0.65;
        const theta = eased * Math.PI * 2;
        this.rollSpinAngle = 0;
        this.rollPitchAngle = theta;

        const loopRadius = 26;
        const localY = loopRadius * (1 - Math.cos(theta));
        const localZ = -loopRadius * Math.sin(theta) - 22 * t;
        this.tmpVecA.set(0, localY, localZ).applyQuaternion(this.loopBaseQuat);
        this.playerPos.copy(this.loopBasePos).add(this.tmpVecA);
        this.playerQuat.copy(this.loopBaseQuat);
        this.tmpVecB
          .set(0, Math.sin(theta), -Math.cos(theta))
          .applyQuaternion(this.loopBaseQuat)
          .multiplyScalar(Math.max(58, this.speed));
        this.playerVel.copy(this.tmpVecB);
      } else {
        // Smooth cubic ease-in-out (slow -> fast -> slow, unified 1.2s duration)
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.rollPitchAngle = 0;
        this.rollSpinAngle = eased * Math.PI * 2 * this.rollDir;
        // Smooth sideways evasive dodge impulse
        this.tmpRight.set(1, 0, 0).applyQuaternion(this.playerQuat);
        this.playerPos.addScaledVector(
          this.tmpRight,
          -this.rollDir * Math.sin(t * Math.PI) * 18 * dt,
        );
      }

      // Continuously deflect nearby enemy missiles & laser bolts during roll i-frames
      for (const m of this.missilePool) {
        if (m.active && !m.fromPlayer && m.pos.distanceTo(this.playerPos) < 85) {
          m.active = false;
          this.score += 75;
          this.spawnExplosion(m.pos, 1.0, 10);
          this.spawnShockwave(m.pos, 14, this.colorRingCyan, 0.28);
          this.bannerText = 'EVADE! +75';
          this.bannerTimer = 1.2;
          this.audio.playHit();
        }
      }
      for (const l of this.lasers) {
        if (l.active && !l.fromPlayer && l.pos.distanceTo(this.playerPos) < 22) {
          // Deflect laser harmlessly off to the side
          this.tmpRight.set(1, 0, 0).applyQuaternion(this.playerQuat);
          l.vel.reflect(this.tmpRight);
          l.fromPlayer = true;
          l.life = Math.min(l.life, 0.6);
        }
      }

      if (this.rollTimer === 0) {
        this.rollSpinAngle = 0;
        this.rollPitchAngle = 0;
        if (this.preRollView) {
          this.view = this.preRollView;
          this.preRollView = null;
        }
      }
    }

    // Steering (Ace Combat NOVICE vs EXPERT + Horizon Auto-Level)
    if (!isBackflipLoop) {
      const sens = this.settings.sensitivity;
      const invertSign = this.settings.invertY ? -1 : 1;
      const turnRate = (1.58 + (this.driftActive ? 0.55 : 0)) * energy.eng * (0.9 + 0.1 * this.upgSpeedMult);
      const hasSteerInput = Math.abs(input.yaw) > 0.12 || Math.abs(input.pitch) > 0.12;

      if (this.levelTimer > 0) {
        if (hasSteerInput) {
          this.levelTimer = 0;
        } else {
          this.levelTimer = Math.max(0, this.levelTimer - dt);
          this.playerQuat.slerp(this.levelTargetQuat, Math.min(1, dt * 11));
          if (this.levelTimer === 0) {
            this.playerQuat.copy(this.levelTargetQuat);
          }
        }
      }

      if (this.levelTimer <= 0) {
        if (this.settings.flightMode === 'expert') {
          // Ace Combat EXPERT: horizontal input rolls 360° around local Z; vertical input pitches around local X
          const rollRate = (2.35 + (this.driftActive ? 0.45 : 0)) * energy.eng * (0.9 + 0.1 * this.upgSpeedMult);
          const rollDelta = -input.yaw * rollRate * sens * dt;
          const pitchDelta = input.pitch * turnRate * 1.15 * sens * invertSign * dt;

          this.tmpQuatA.setFromAxisAngle(this.axisZ, rollDelta);
          this.tmpQuatB.setFromAxisAngle(this.axisX, pitchDelta);
          this.playerQuat.multiply(this.tmpQuatA).multiply(this.tmpQuatB).normalize();
        } else {
          // Ace Combat NOVICE: horizontal input turns around world Y (horizon-stabilized), vertical pitches & auto-levels roll
          const yawDelta = -input.yaw * turnRate * sens * dt;
          const pitchDelta = input.pitch * turnRate * sens * invertSign * dt;

          this.tmpQuatA.setFromAxisAngle(this.axisY, yawDelta);
          this.playerQuat.premultiply(this.tmpQuatA);
          this.tmpQuatB.setFromAxisAngle(this.axisX, pitchDelta);
          this.playerQuat.multiply(this.tmpQuatB).normalize();

          // Gently auto-level wings parallel to the horizon in NOVICE mode
          this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
          const horiz = Math.hypot(this.tmpForward.x, this.tmpForward.z);
          if (horiz > 0.15) {
            const clampedPitch = Math.max(-1.28, Math.min(1.28, Math.atan2(this.tmpForward.y, horiz)));
            const heading = Math.atan2(-this.tmpForward.x, -this.tmpForward.z);
            this.tmpQuatA.setFromAxisAngle(this.axisY, heading);
            this.tmpQuatB.setFromAxisAngle(this.axisX, clampedPitch);
            this.tmpQuatA.multiply(this.tmpQuatB);
            this.playerQuat.slerp(this.tmpQuatA, Math.min(1, dt * 6.5));
          }
        }
      }
    }

    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.playerQuat);

    if (!isBackflipLoop) {
      const maxSpeed =
        (74 + (this.boostActive ? 48 : 0)) * (0.85 + 0.15 * energy.eng) * this.upgSpeedMult;
      const targetSpeed = this.driftActive ? this.speed * 0.96 : maxSpeed * this.throttle;

      if (!this.driftActive) {
        this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 4.5);
        this.tmpVecA.copy(this.tmpForward).multiplyScalar(this.speed);
        this.playerVel.lerp(this.tmpVecA, Math.min(1, dt * 5.0));
      } else {
        this.playerVel.multiplyScalar(Math.pow(0.86, dt));
        this.playerVel.addScaledVector(this.tmpRight, -input.yaw * 18 * dt);
        this.speed = this.playerVel.length();
      }

      this.playerPos.addScaledVector(this.playerVel, dt);
    }

    // Arena soft boundary & desert ground/sky rules
    this.boundaryWarning = '';
    if (this.groundBounceCooldown > 0) this.groundBounceCooldown -= dt;

    if (this.stageId === 'desert') {
      // Soft bounce perimeter walls (warns & pushes player back without damage)
      const warnMargin = 85;
      let hitWall = false;
      if (this.playerPos.x > DESERT_ARENA_X - warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.x > DESERT_ARENA_X) {
          this.playerPos.x = DESERT_ARENA_X;
          this.playerVel.x = -Math.max(18, Math.abs(this.playerVel.x) * 0.65);
          hitWall = true;
        }
      } else if (this.playerPos.x < -DESERT_ARENA_X + warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.x < -DESERT_ARENA_X) {
          this.playerPos.x = -DESERT_ARENA_X;
          this.playerVel.x = Math.max(18, Math.abs(this.playerVel.x) * 0.65);
          hitWall = true;
        }
      }

      if (this.playerPos.z > DESERT_ARENA_Z - warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.z > DESERT_ARENA_Z) {
          this.playerPos.z = DESERT_ARENA_Z;
          this.playerVel.z = -Math.max(18, Math.abs(this.playerVel.z) * 0.65);
          hitWall = true;
        }
      } else if (this.playerPos.z < -DESERT_ARENA_Z + warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.z < -DESERT_ARENA_Z) {
          this.playerPos.z = -DESERT_ARENA_Z;
          this.playerVel.z = Math.max(18, Math.abs(this.playerVel.z) * 0.65);
          hitWall = true;
        }
      }

      // Upper sky ceiling soft bounce
      if (this.playerPos.y > DESERT_MAX_ALT - 38) {
        this.boundaryWarning = 'ALTITUDE LIMIT';
        if (this.playerPos.y > DESERT_MAX_ALT) {
          this.playerPos.y = DESERT_MAX_ALT;
          this.playerVel.y = -Math.max(14, Math.abs(this.playerVel.y) * 0.55);
          hitWall = true;
        }
      }
      if (hitWall) {
        this.triggerShake(0.12, 0.25);
      }

      // Ground proximity warning & impact (EASY bounces + damage, NORMAL/HARD explodes & fails)
      const groundY = getDesertHeight(this.playerPos.x, this.playerPos.z);
      const agl = this.playerPos.y - groundY;
      if (agl < 18 && !this.boundaryWarning) {
        this.boundaryWarning = 'PULL UP';
      }
      if (agl <= DESERT_GROUND_CLEARANCE) {
        if (this.godMode || this.settings.difficulty === 'easy') {
          this.playerPos.y = groundY + DESERT_GROUND_CLEARANCE + 4.8;
          this.playerVel.y = Math.max(26, Math.abs(this.playerVel.y) * 0.72 + 16);
          if (this.groundBounceCooldown <= 0) {
            this.groundBounceCooldown = 0.55;
            this.spawnExplosion(this.playerPos, 1.35, 16);
            this.spawnShockwave(this.playerPos, 16, this.colorRingOrange, 0.35);
            this.triggerShake(0.28, 0.7);
            this.damagePlayer(22);
          }
        } else {
          this.playerPos.y = groundY + DESERT_GROUND_CLEARANCE;
          this.spawnExplosion(this.playerPos, 3.2, 42);
          this.spawnShockwave(this.playerPos, 36, this.colorRingOrange, 0.55);
          this.audio.playExplosion(true);
          this.finishRun(false);
          return;
        }
      }
    } else if (this.stageId === 'city') {
      // Soft bounce perimeter walls
      const warnMargin = 85;
      let hitWall = false;
      if (this.playerPos.x > CITY_ARENA_X - warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.x > CITY_ARENA_X) {
          this.playerPos.x = CITY_ARENA_X;
          this.playerVel.x = -Math.max(18, Math.abs(this.playerVel.x) * 0.65);
          hitWall = true;
        }
      } else if (this.playerPos.x < -CITY_ARENA_X + warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.x < -CITY_ARENA_X) {
          this.playerPos.x = -CITY_ARENA_X;
          this.playerVel.x = Math.max(18, Math.abs(this.playerVel.x) * 0.65);
          hitWall = true;
        }
      }

      if (this.playerPos.z > CITY_ARENA_Z - warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.z > CITY_ARENA_Z) {
          this.playerPos.z = CITY_ARENA_Z;
          this.playerVel.z = -Math.max(18, Math.abs(this.playerVel.z) * 0.65);
          hitWall = true;
        }
      } else if (this.playerPos.z < -CITY_ARENA_Z + warnMargin) {
        this.boundaryWarning = 'BOUNDARY WARNING';
        if (this.playerPos.z < -CITY_ARENA_Z) {
          this.playerPos.z = -CITY_ARENA_Z;
          this.playerVel.z = Math.max(18, Math.abs(this.playerVel.z) * 0.65);
          hitWall = true;
        }
      }

      // Upper sky ceiling soft bounce
      if (this.playerPos.y > CITY_MAX_ALT - 38) {
        this.boundaryWarning = 'ALTITUDE LIMIT';
        if (this.playerPos.y > CITY_MAX_ALT) {
          this.playerPos.y = CITY_MAX_ALT;
          this.playerVel.y = -Math.max(14, Math.abs(this.playerVel.y) * 0.55);
          hitWall = true;
        }
      }
      if (hitWall) {
        this.triggerShake(0.12, 0.25);
      }

      // City deck ground collision
      const agl = this.playerPos.y - CITY_GROUND_Y;
      if (agl < 22 && !this.boundaryWarning) {
        this.boundaryWarning = 'PULL UP';
      }
      if (agl <= CITY_GROUND_CLEARANCE) {
        if (this.godMode || this.settings.difficulty === 'easy') {
          this.playerPos.y = CITY_GROUND_Y + CITY_GROUND_CLEARANCE + 5.2;
          this.playerVel.y = Math.max(26, Math.abs(this.playerVel.y) * 0.72 + 16);
          if (this.groundBounceCooldown <= 0) {
            this.groundBounceCooldown = 0.55;
            this.spawnExplosion(this.playerPos, 1.35, 16);
            this.spawnShockwave(this.playerPos, 16, this.colorRingOrange, 0.35);
            this.triggerShake(0.28, 0.7);
            this.damagePlayer(22);
          }
        } else {
          this.playerPos.y = CITY_GROUND_Y + CITY_GROUND_CLEARANCE;
          this.spawnExplosion(this.playerPos, 3.2, 42);
          this.spawnShockwave(this.playerPos, 36, this.colorRingOrange, 0.55);
          this.audio.playExplosion(true);
          this.finishRun(false);
          return;
        }
      }

      // Skyscraper & Skybridge AABB collision (EASY bounces + damage, NORMAL/HARD explodes & fails)
      const pRad = 3.2;
      const px = this.playerPos.x;
      const py = this.playerPos.y;
      const pz = this.playerPos.z;
      for (const box of this.space.cityEnv.colliders) {
        if (
          px + pRad < box.minX ||
          px - pRad > box.maxX ||
          py + pRad < box.minY ||
          py - pRad > box.maxY ||
          pz + pRad < box.minZ ||
          pz - pRad > box.maxZ
        ) {
          continue;
        }
        const cx = Math.max(box.minX, Math.min(px, box.maxX));
        const cy = Math.max(box.minY, Math.min(py, box.maxY));
        const cz = Math.max(box.minZ, Math.min(pz, box.maxZ));
        const dx = px - cx;
        const dy = py - cy;
        const dz = pz - cz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < pRad * pRad) {
          if (this.godMode || this.settings.difficulty === 'easy') {
            let nx = 0;
            let ny = 0;
            let nz = 0;
            const dist = Math.sqrt(distSq);
            if (dist > 0.001) {
              nx = dx / dist;
              ny = dy / dist;
              nz = dz / dist;
              const push = pRad - dist + 2.8;
              this.playerPos.set(px + nx * push, py + ny * push, pz + nz * push);
            } else {
              // Deep inside box fallback: push out along shallowest face
              const dL = px - box.minX;
              const dR = box.maxX - px;
              const dB = py - box.minY;
              const dT = box.maxY - py;
              const dF = pz - box.minZ;
              const dK = box.maxZ - pz;
              const m = Math.min(dL, dR, dB, dT, dF, dK);
              if (m === dT) {
                ny = 1;
                this.playerPos.y = box.maxY + pRad + 2.8;
              } else if (m === dB) {
                ny = -1;
                this.playerPos.y = box.minY - pRad - 2.8;
              } else if (m === dL) {
                nx = -1;
                this.playerPos.x = box.minX - pRad - 2.8;
              } else if (m === dR) {
                nx = 1;
                this.playerPos.x = box.maxX + pRad + 2.8;
              } else if (m === dF) {
                nz = -1;
                this.playerPos.z = box.minZ - pRad - 2.8;
              } else {
                nz = 1;
                this.playerPos.z = box.maxZ + pRad + 2.8;
              }
            }
            const vn = this.playerVel.x * nx + this.playerVel.y * ny + this.playerVel.z * nz;
            if (vn < 0) {
              this.playerVel.x -= 1.65 * vn * nx;
              this.playerVel.y -= 1.65 * vn * ny;
              this.playerVel.z -= 1.65 * vn * nz;
            }
            this.playerVel.x += nx * 16;
            this.playerVel.y += ny * 16;
            this.playerVel.z += nz * 16;
            if (this.groundBounceCooldown <= 0) {
              this.groundBounceCooldown = 0.55;
              this.spawnExplosion(this.playerPos, 1.35, 16);
              this.spawnShockwave(this.playerPos, 16, this.colorRingOrange, 0.35);
              this.triggerShake(0.28, 0.7);
              this.damagePlayer(22);
            }
            break;
          } else {
            this.spawnExplosion(this.playerPos, 3.2, 42);
            this.spawnShockwave(this.playerPos, 36, this.colorRingOrange, 0.55);
            this.audio.playExplosion(true);
            this.finishRun(false);
            return;
          }
        }
      }
    } else {
      const sectorCenter = this.tmpVecA.set(60, 0, -210);
      const distFromCenter = this.playerPos.distanceTo(sectorCenter);
      if (distFromCenter > 540) {
        this.tmpVecB.subVectors(sectorCenter, this.playerPos).normalize();
        this.playerPos.addScaledVector(this.tmpVecB, (distFromCenter - 540) * 0.5);
      }

      // Asteroid bump avoidance (space stage only)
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
    }

    // Dreadnought flagship exact triangle-surface collision (follows actual GLB hull with zero air wall)
    if (this.space.capitalCollider) {
      const cap = this.space.capitalShip;
      this.tmpQuatA.copy(cap.quaternion).invert();
      this.tmpVecA.subVectors(this.playerPos, cap.position).applyQuaternion(this.tmpQuatA);
      const res = this.space.capitalCollider.resolveSphere(
        this.tmpVecA.x,
        this.tmpVecA.y,
        this.tmpVecA.z,
        2.8,
      );
      if (res.hit) {
        this.tmpVecA.set(res.x, res.y, res.z).applyQuaternion(cap.quaternion).add(cap.position);
        this.playerPos.copy(this.tmpVecA);
        this.speed = Math.max(18, this.speed * 0.62);
        this.triggerShake(0.22, 0.55);
        if (this.rollTimer <= 0) {
          this.damagePlayer(10);
        }
      }
    }

    // Shield regen
    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay = Math.max(0, this.shieldRegenDelay - dt);
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + dt * 11 * energy.shd * this.upgShieldRegen);
    }
    this.shieldHitTimer = Math.max(0, this.shieldHitTimer - dt);
    this.shieldBreakFlash = Math.max(0, this.shieldBreakFlash - dt);

    // Weapons heat & firing
    const coolRate = (this.overheated ? 0.38 : 0.44) * energy.wpn * this.upgFireRate;
    this.heat = Math.max(0, this.heat - dt * coolRate);
    if (this.overheated && this.heat <= 0.25) {
      this.overheated = false;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);

    if (input.fire && !this.overheated && this.fireCooldown <= 0) {
      this.firePlayerLaser(energy.wpn);
      this.fireCooldown = 0.13 / (energy.wpn * this.upgFireRate);
      this.heat = Math.min(1, this.heat + 0.082 / (energy.wpn * this.upgFireRate));
      if (this.heat >= 1) {
        this.overheated = true;
      }
    }

    // EMP countermeasure
    this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (input.empPressed && this.empCooldown <= 0) {
      this.empCooldown = this.maxEmpCooldown;
      this.audio.playEmp();
      this.spawnExplosion(this.playerPos, 1.9, 20);
      this.spawnShockwave(this.playerPos, 48, this.colorRingEmp, 0.48);
      for (const m of this.missilePool) {
        if (m.active && !m.fromPlayer && m.pos.distanceTo(this.playerPos) < this.upgEmpRadius * 1.4) {
          m.active = false;
        }
      }
      for (const enemy of this.enemies) {
        if (enemy.pos.distanceTo(this.playerPos) < this.upgEmpRadius) {
          enemy.hp -= 16;
          enemy.hitFlash = 0.25;
        }
      }
      if (this.stageId === 'city') {
        for (const t of this.cityTurrets) {
          if (t.alive && t.rig.worldPos.distanceTo(this.playerPos) < this.upgEmpRadius) {
            t.hp -= 30;
            t.hitFlash = 0.25;
            if (t.hp <= 0) this.destroyCityTurret(t);
          }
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
    this.updateCityTurrets(dt);
    this.updateBoss(dt);
    this.updateLasers(dt);
    this.updateMissiles(dt);
    this.updateSmoke(dt);
    this.updateExplosions(dt);
    this.updateShockwaves(dt);
    this.updateDebris(dt);
    this.updateTrails(dt);

    // FX timers
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.killMarkerTimer = Math.max(0, this.killMarkerTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Handle 1s delayed spawn after 3-2-1-GO!
    if (this.pendingSpawnTimer > 0) {
      this.pendingSpawnTimer = Math.max(0, this.pendingSpawnTimer - dt);
      if (this.pendingSpawnTimer === 0) {
        if (this.pendingSpawnBoss) {
          this.pendingSpawnBoss = false;
          this.spawnWave(MAX_WAVES);
          this.startCapitalBoss();
        } else {
          this.spawnWave(this.wave);
        }
      }
    } else if (this.bossStage === 'NONE' && !this.bossDefeated) {
      // Wave completion check -> show big "WAVE X CLEARED" banner first, then blackout 3-card upgrade screen
      if (this.enemies.length === 0) {
        if (this.waveClearDelay === 0) {
          this.audio.playWaveClear();
          this.bannerText = `WAVE ${this.wave} CLEARED`;
          this.bannerTimer = 1.65;
        }
        this.waveClearDelay += dt;
        if (this.waveClearDelay >= 1.65) {
          this.waveClearDelay = 0;
          this.audio.updateEngine(false, 0, false);
          this.waitingForUpgrade = true;
          this.onRequestUpgrade(this.wave);
          return;
        }
      }
    }

    this.syncPlayerRig(input.yaw, input.pitch);
    const camEase = 1 - Math.exp(-6.5 * dt);
    const boostEase = 1 - Math.exp(-5.0 * dt);
    this.camLagYaw += (input.yaw - this.camLagYaw) * camEase;
    this.camLagPitch += (input.pitch - this.camLagPitch) * camEase;
    this.camLagBoost += ((this.boostActive ? 1 : 0) - this.camLagBoost) * boostEase;
    const speedNorm = Math.max(0, Math.min(1, (this.speed - 30) / 90));
    this.camLagSpeed += (speedNorm - this.camLagSpeed) * boostEase;
    this.updateCamera(dt);
    this.space.updateSunShadow(this.playerPos, this.viewBlend < 0.45);
    this.space.updateDust(this.playerPos, this.speed / 120);
    if (this.stageId === 'desert') {
      const yaw = new THREE.Euler().setFromQuaternion(this.playerQuat, 'YXZ').y;
      this.space.updateDesertShadow(this.playerPos, yaw);
      // Low-altitude desert sand kick-up dust plume beneath the fighter
      const gy = getDesertHeight(this.playerPos.x, this.playerPos.z);
      const agl = this.playerPos.y - gy;
      if (agl < 26 && this.speed > 35) {
        this.sandDustTimer -= dt;
        if (this.sandDustTimer <= 0) {
          this.sandDustTimer = 0.055;
          this.tmpVecA.set(this.playerPos.x + (Math.random() - 0.5) * 4, gy + 1.2, this.playerPos.z + (Math.random() - 0.5) * 4);
          this.spawnSmoke(this.tmpVecA, 1.35 + (1 - agl / 26) * 0.9);
        }
      }
    } else if (this.stageId === 'city') {
      this.space.updateCity(dt);
    }
    this.syncPoolsToMeshes();
    this.updateHudSnapshot();
    this.hudSnapshot.countdownText = '';
    this.hudSnapshot.fadeAlpha = 0;
    this.hudSnapshot.stageId = this.stageId;
    this.hudSnapshot.boundaryWarning = this.boundaryWarning;
    if (this.viewBlend < 0.55) {
      // Throttle 1P cockpit 2D canvas GPU texture uploads to 20Hz for rock-solid 1P mobile performance
      this.cockpitPanelTimer -= dt;
      if (this.cockpitPanelTimer <= 0) {
        this.cockpitPanelTimer = 0.05;
        this.space.playerRig.cockpitPanel.update(this.hudSnapshot);
      }
    }

    this.audio.updateEngine(true, this.throttle, this.boostActive);
  }

  private spawnWave(waveNum: number): void {
    // 5-stage campaign roster:
    // W1: 5 fighters
    // W2: 7 fighters + 1 gunboat
    // W3: 6 fighters + 1 gunboat + 2 ELITES
    // W4: 6 fighters + 2 gunboats + 3 ELITES
    // W5: 3 ELITES + DREADNOUGHT BOSS (spawned right after)
    const fighters = waveNum === 1 ? 5 : waveNum === 2 ? 7 : waveNum <= 4 ? 6 : 0;
    const gunboats = waveNum === 2 || waveNum === 3 ? 1 : waveNum === 4 ? 2 : 0;
    const elites = waveNum === 3 ? 2 : waveNum >= 4 ? 3 : 0;
    const baseFighterHp = 38 + waveNum * 8;

    for (let i = 0; i < fighters; i += 1) {
      const angle = (i / Math.max(1, fighters)) * Math.PI * 2;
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
        hp: baseFighterHp,
        maxHp: baseFighterHp,
        radius: 4.5,
        fireCooldown: 1.0 + Math.random() * 1.4,
        missileCooldown: 99,
        orbitPhase: angle,
        orbitRadius: 75 + Math.random() * 40,
        hitFlash: 0,
      });
      this.space.ensureEnemyMesh(id, 'fighter');
    }

    for (let i = 0; i < elites; i += 1) {
      const angle = (i / Math.max(1, elites)) * Math.PI * 2 + 0.5;
      const dist = 125 + Math.random() * 35;
      const pos = new THREE.Vector3(
        this.playerPos.x + Math.cos(angle) * dist,
        this.playerPos.y + 12 + (Math.random() - 0.5) * 32,
        this.playerPos.z - 140 + Math.sin(angle) * dist,
      );
      const id = this.nextEnemyId++;
      // Elite Ace: larger hitbox (6.8), 2x fighter HP, aggressive fire & homing missiles
      const eliteHp = baseFighterHp * 2;
      this.enemies.push({
        id,
        kind: 'elite',
        pos,
        vel: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        hp: eliteHp,
        maxHp: eliteHp,
        radius: 6.8,
        fireCooldown: 0.75 + Math.random() * 0.55,
        missileCooldown: 4.8 + Math.random() * 2.4,
        orbitPhase: angle,
        orbitRadius: 68 + Math.random() * 26,
        hitFlash: 0,
      });
      this.space.ensureEnemyMesh(id, 'elite');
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
        hp: 110 + waveNum * 20,
        maxHp: 110 + waveNum * 20,
        radius: 7.5,
        fireCooldown: 1.6 + Math.random() * 0.8,
        missileCooldown: 5.5 + Math.random() * 2.5,
        orbitPhase: i * 2.1,
        orbitRadius: 115,
        hitFlash: 0,
      });
      this.space.ensureEnemyMesh(id, 'gunboat');
    }

    this.bannerText =
      waveNum === MAX_WAVES ? `WAVE ${waveNum} / ${MAX_WAVES} · FINAL ASSAULT` : `WAVE ${waveNum} / ${MAX_WAVES}`;
    this.bannerTimer = 2.0;
  }

  private startCapitalBoss(): void {
    this.bossStage = 'SHIELD_DOMES';
    this.bossParts = [];
    this.space.capitalRig.shieldDomes.forEach((mesh, idx) => {
      mesh.visible = true;
      this.bossParts.push({
        id: this.nextEnemyId++,
        kind: 'shield_dome',
        label: `SHD DOME ${idx + 1}`,
        mesh,
        hp: 130,
        maxHp: 130,
        radius: 13,
        fireCooldown: 99,
        hitFlash: 0,
        alive: true,
      });
    });
    this.space.capitalRig.turrets.forEach((mesh, idx) => {
      mesh.visible = true;
      this.bossParts.push({
        id: this.nextEnemyId++,
        kind: 'turret',
        label: `TURRET ${idx + 1}`,
        mesh,
        hp: 110,
        maxHp: 110,
        radius: 11,
        fireCooldown: 2.0 + idx * 0.8,
        hitFlash: 0,
        alive: true,
      });
    });
    const core = this.space.capitalRig.reactorCore;
    core.visible = false;
    this.bossParts.push({
      id: this.nextEnemyId++,
      kind: 'reactor',
      label: 'REACTOR CORE',
      mesh: core,
      hp: 220,
      maxHp: 220,
      radius: 16,
      fireCooldown: 99,
      hitFlash: 0,
      alive: true,
    });

    this.bannerText = 'BOSS: DESTROY SHIELD DOMES';
    this.bannerTimer = 2.8;
    this.audio.playWaveClear();
  }

  private updateBoss(dt: number): void {
    if (this.bossStage === 'NONE') return;

    // Spin active reactor core & flash hit parts
    if (this.bossStage === 'REACTOR_CORE') {
      this.space.capitalRig.reactorCore.rotation.y += dt * 2.2;
      this.space.capitalRig.reactorCore.rotation.x += dt * 1.1;
    }

    for (const part of this.bossParts) {
      if (!part.alive) continue;
      part.hitFlash = Math.max(0, part.hitFlash - dt);
      const mat = part.mesh.material as THREE.MeshBasicMaterial;
      if (part.hitFlash > 0) {
        mat.color.copy(this.colorWhite);
      } else {
        if (part.kind === 'shield_dome') mat.color.copy(this.colorDome);
        else if (part.kind === 'turret') mat.color.copy(this.colorTurret);
        else mat.color.copy(this.colorReactor);
      }

      // Check destruction
      if (part.hp <= 0) {
        part.alive = false;
        part.mesh.visible = false;
        part.mesh.getWorldPosition(this.tmpVecA);
        this.kills += 1;
        this.score += part.kind === 'reactor' ? 1500 : 500;
        this.killMarkerTimer = 0.45;
        this.hitstopTimer = 0.06;
        this.triggerShake(0.42, 1.1);
        this.spawnExplosion(this.tmpVecA, 2.8, 38);
        this.spawnShockwave(this.tmpVecA, 40, this.colorRingOrange, 0.55);
        this.audio.playExplosion(true);

        if (part.kind === 'reactor') {
          this.bossDefeated = true;
          this.bossStage = 'NONE';
          this.audio.playWaveClear();
          this.finishRun(true);
          return;
        }
        continue;
      }

      // Dreadnought turrets fire heavy plasma bolts whenever alive (all boss stages) & launch missiles periodically
      if (part.kind === 'turret') {
        part.fireCooldown -= dt;
        if (part.fireCooldown <= 0) {
          part.fireCooldown = this.bossStage === 'TURRETS' ? 1.45 + Math.random() * 0.75 : 2.3 + Math.random() * 1.1;
          part.mesh.getWorldPosition(this.tmpVecA);
          const dist = this.tmpVecA.distanceTo(this.playerPos);
          if (dist < 480) {
            if (Math.random() < 0.28) {
              // Launch tracking missile from Dreadnought turret
              const mSlot = this.missilePool.find((m) => !m.active);
              if (mSlot) {
                mSlot.active = true;
                mSlot.fromPlayer = false;
                mSlot.targetId = -1;
                mSlot.pos.copy(this.tmpVecA);
                this.tmpVecB.subVectors(this.playerPos, this.tmpVecA).normalize().multiplyScalar(82);
                mSlot.vel.copy(this.tmpVecB);
                mSlot.life = 5.5;
                mSlot.smokeTimer = 0;
                this.audio.playMissile();
              }
            } else {
              const bolt = this.lasers.find((l) => !l.active);
              if (bolt) {
                bolt.active = true;
                bolt.fromPlayer = false;
                bolt.pos.copy(this.tmpVecA);
                this.tmpVecB
                  .copy(this.playerPos)
                  .addScaledVector(this.playerVel, 0.28)
                  .sub(this.tmpVecA)
                  .normalize();
                bolt.vel.copy(this.tmpVecB).multiplyScalar(LASER_SPEED_ENEMY * 1.15);
                bolt.life = 3.4;
                bolt.damage = 14;
              }
            }
          }
        }
      }
    }

    // Stage transitions
    if (this.bossStage === 'SHIELD_DOMES') {
      const anyDome = this.bossParts.some((p) => p.kind === 'shield_dome' && p.alive);
      if (!anyDome) {
        this.bossStage = 'TURRETS';
        this.bannerText = 'STAGE 2: DESTROY TURRETS';
        this.bannerTimer = 2.6;
        this.audio.playWaveClear();
      }
    } else if (this.bossStage === 'TURRETS') {
      const anyTurret = this.bossParts.some((p) => p.kind === 'turret' && p.alive);
      if (!anyTurret) {
        this.bossStage = 'REACTOR_CORE';
        this.space.capitalRig.reactorCore.visible = true;
        this.bannerText = 'FINAL: STRIKE REACTOR CORE';
        this.bannerTimer = 2.8;
        this.audio.playWaveClear();
      }
    }
  }

  private isPartTargetable(part: BossPart): boolean {
    if (!part.alive) return false;
    if (this.bossStage === 'SHIELD_DOMES') return part.kind === 'shield_dome';
    if (this.bossStage === 'TURRETS') return part.kind === 'turret';
    if (this.bossStage === 'REACTOR_CORE') return part.kind === 'reactor';
    return false;
  }

  private firePlayerLaser(wpnWeight: number): void {
    const slot = this.lasers.find((l) => !l.active);
    if (!slot) return;

    const muzzleObj = this.fireSideLeft
      ? this.space.playerRig.muzzleLeft
      : this.space.playerRig.muzzleRight;
    this.fireSideLeft = !this.fireSideLeft;

    muzzleObj.getWorldPosition(slot.pos);

    // Converge lasers directly through the active reticle (raised in 1P cockpit, centered in 3P)
    const reticleY = 0.41 + 0.09 * this.viewBlend;
    const ndcY = 1 - reticleY * 2;
    this.tmpVecC.set(0, ndcY, 0.5).unproject(this.camera);
    this.tmpForward.subVectors(this.tmpVecC, this.camera.position).normalize();
    this.tmpVecA.copy(this.camera.position).addScaledVector(this.tmpForward, 195);

    // Touch-friendly aim magnetism toward locked enemy or boss part
    if (this.lockTargetId !== null) {
      const targetPos = this.findTargetPositionById(this.lockTargetId);
      if (targetPos && targetPos.distanceTo(this.playerPos) < LOCK_RANGE) {
        this.tmpVecB.subVectors(targetPos, slot.pos).normalize();
        if (this.tmpVecB.dot(this.tmpForward) > 0.9) {
          this.tmpVecA.copy(targetPos);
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
    this.space.fxLightB.intensity = 12;
    this.audio.playLaser(this.speed / 120);
  }

  private firePlayerMissile(): void {
    const slot = this.missilePool.find((m) => !m.active);
    if (!slot) return;

    this.missiles -= 1;
    slot.active = true;
    slot.fromPlayer = true;
    slot.targetId = this.lockTargetId;
    slot.life = 4.4;
    slot.smokeTimer = 0;
    slot.pos.copy(this.playerPos).addScaledVector(this.tmpRight, this.missiles % 2 === 0 ? -2.2 : 2.2);
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    slot.vel.copy(this.tmpForward).multiplyScalar(Math.max(100, this.speed + 48));
    this.audio.playMissile();
  }

  private findTargetPositionById(id: number): THREE.Vector3 | null {
    const enemy = this.enemies.find((e) => e.id === id);
    if (enemy) return enemy.pos;
    const part = this.bossParts.find((p) => p.id === id && p.alive);
    if (part) {
      part.mesh.getWorldPosition(this.tmpVecC);
      return this.tmpVecC;
    }
    if (this.stageId === 'city') {
      const turret = this.cityTurrets.find((t) => t.id === id && t.alive);
      if (turret) return turret.rig.worldPos;
    }
    return null;
  }

  private updateLockOn(dt: number): void {
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    let bestId: number | null = null;
    let bestScore = -1;

    const consider = (id: number, worldPos: THREE.Vector3) => {
      this.tmpVecA.subVectors(worldPos, this.playerPos);
      const dist = this.tmpVecA.length();
      if (dist > LOCK_RANGE || dist < 10) return;
      this.tmpVecA.divideScalar(dist);
      const dot = this.tmpVecA.dot(this.tmpForward);
      if (dot > 0.86 && dot > bestScore) {
        bestScore = dot;
        bestId = id;
      }
    };

    for (const enemy of this.enemies) {
      consider(enemy.id, enemy.pos);
    }
    for (const part of this.bossParts) {
      if (!this.isPartTargetable(part)) continue;
      part.mesh.getWorldPosition(this.tmpVecB);
      consider(part.id, this.tmpVecB);
    }
    if (this.stageId === 'city') {
      for (const t of this.cityTurrets) {
        if (!t.alive) continue;
        consider(t.id, t.rig.worldPos);
      }
    }

    const prevComplete = this.lockProgress >= 0.99;
    if (bestId !== null && bestId === this.lockTargetId) {
      this.lockProgress = Math.min(1, this.lockProgress + dt * 1.45);
      this.lockTickTimer -= dt;
      if (this.lockProgress >= 0.99 && !prevComplete) {
        this.audio.playLockTick(true);
      } else if (this.lockProgress < 0.99 && this.lockTickTimer <= 0) {
        this.lockTickTimer = 0.28;
        this.audio.playLockTick(false);
      }
    } else if (bestId !== null) {
      this.lockTargetId = bestId;
      this.lockProgress = 0.25;
      this.lockTickTimer = 0.25;
      this.audio.playLockTick(false);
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

      e.orbitPhase += dt * (e.kind === 'elite' ? 0.62 : e.kind === 'fighter' ? 0.45 : 0.22);
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      const isHard = this.settings.difficulty === 'hard';
      let targetPos: THREE.Vector3;
      if (isHard) {
        // Hard difficulty: enemies actively pursue and tail-chase the player
        targetPos = this.tmpVecA.set(
          this.playerPos.x + Math.cos(e.orbitPhase) * e.orbitRadius,
          this.playerPos.y + Math.sin(e.orbitPhase * 1.7) * 26,
          this.playerPos.z + Math.sin(e.orbitPhase) * e.orbitRadius,
        );
      } else {
        // Easy / Normal: enemies fly independent arena patrol / figure-8 routes
        const patrolR =
          this.stageId === 'space'
            ? e.orbitRadius * 2.1
            : e.orbitRadius * 3.4;
        const baseY = this.stageId === 'desert' ? 125 : this.stageId === 'city' ? 155 : 0;
        const altAmp = this.stageId === 'space' ? 58 : 46;
        const anchorZ = this.stageId === 'space' ? -40 : 0;
        targetPos = this.tmpVecA.set(
          Math.cos(e.orbitPhase) * patrolR,
          baseY + Math.sin(e.orbitPhase * 1.7) * altAmp,
          anchorZ + Math.sin(e.orbitPhase * 0.75) * patrolR,
        );
      }

      this.tmpVecB.subVectors(targetPos, e.pos);
      const desiredSpeed = e.kind === 'elite' ? 54 : e.kind === 'fighter' ? 42 : 24;
      if (this.tmpVecB.lengthSq() > 1) {
        this.tmpVecB.normalize().multiplyScalar(desiredSpeed);
        e.vel.lerp(this.tmpVecB, Math.min(1, dt * (isHard ? (e.kind === 'elite' ? 2.5 : 1.8) : 1.35)));
      }
      e.pos.addScaledVector(e.vel, dt);
      if (this.stageId === 'desert') {
        const minAlt = e.kind === 'gunboat' ? 28 : 16;
        const gy = getDesertHeight(e.pos.x, e.pos.z);
        if (e.pos.y < gy + minAlt) {
          e.pos.y = gy + minAlt;
          if (e.vel.y < 0) e.vel.y = Math.abs(e.vel.y) * 0.4 + 4;
        }
        if (e.pos.y > DESERT_MAX_ALT - 12) {
          e.pos.y = DESERT_MAX_ALT - 12;
          if (e.vel.y > 0) e.vel.y = -Math.abs(e.vel.y) * 0.4;
        }
      } else if (this.stageId === 'city') {
        const minY = CITY_GROUND_Y + 24;
        if (e.pos.y < minY) {
          e.pos.y = minY;
          if (e.vel.y < 0) e.vel.y = Math.abs(e.vel.y) * 0.4 + 4;
        }
        if (e.pos.y > CITY_MAX_ALT - 16) {
          e.pos.y = CITY_MAX_ALT - 16;
          if (e.vel.y > 0) e.vel.y = -Math.abs(e.vel.y) * 0.4;
        }
        const pad = e.radius + 5;
        for (const box of this.space.cityEnv.colliders) {
          if (
            e.pos.x + pad > box.minX &&
            e.pos.x - pad < box.maxX &&
            e.pos.y + pad > box.minY &&
            e.pos.y - pad < box.maxY &&
            e.pos.z + pad > box.minZ &&
            e.pos.z - pad < box.maxZ
          ) {
            e.pos.y = box.maxY + pad + 2;
            e.vel.y = Math.max(12, e.vel.y);
          }
        }
      }

      if (isHard || e.vel.lengthSq() < 1) {
        this.tmpMatrix.lookAt(e.pos, this.playerPos, this.axisY);
      } else {
        this.tmpVecC.copy(e.pos).add(e.vel);
        this.tmpMatrix.lookAt(e.pos, this.tmpVecC, this.axisY);
      }
      e.quat.setFromRotationMatrix(this.tmpMatrix);

      const rig = this.space.ensureEnemyMesh(e.id, e.kind);
      rig.group.position.copy(e.pos);
      rig.group.quaternion.copy(e.quat);

      // Hit-flash white emissive feedback (restores bright base glow)
      if (e.hitFlash > 0) {
        rig.hullMat.emissive.copy(this.colorWhite);
        rig.hullMat.emissiveIntensity = 0.9;
      } else {
        rig.hullMat.emissive.copy(this.colorEnemyEmissive);
        rig.hullMat.emissiveIntensity = e.kind === 'elite' ? 0.55 : 0.45;
      }

      // Enemy laser fire (Elites attack much more aggressively)
      e.fireCooldown -= dt;
      const dist = e.pos.distanceTo(this.playerPos);
      if (e.fireCooldown <= 0 && dist < 285) {
        e.fireCooldown =
          e.kind === 'elite'
            ? 0.78 + Math.random() * 0.52
            : e.kind === 'fighter'
              ? 1.8 + Math.random() * 1.2
              : 1.15 + Math.random() * 0.7;
        const bolt = this.lasers.find((l) => !l.active);
        if (bolt) {
          bolt.active = true;
          bolt.fromPlayer = false;
          bolt.pos.copy(e.pos);
          const spread = e.kind === 'elite' ? 9 : 14;
          this.tmpVecC
            .copy(this.playerPos)
            .addScaledVector(this.playerVel, e.kind === 'elite' ? 0.3 : 0.25)
            .add(
              this.tmpVecB.set(
                (Math.random() - 0.5) * spread,
                (Math.random() - 0.5) * (spread - 2),
                (Math.random() - 0.5) * spread,
              ),
            );
          bolt.vel.subVectors(this.tmpVecC, e.pos).normalize().multiplyScalar(LASER_SPEED_ENEMY);
          bolt.life = 2.0;
          bolt.damage = e.kind === 'elite' ? 12 : e.kind === 'fighter' ? 8 : 13;
        }
      }

      // Gunboats & Elite Aces launch homing missiles (dodgeable with ROLL/EMP)
      if (e.kind === 'gunboat' || e.kind === 'elite') {
        e.missileCooldown -= dt;
        if (e.missileCooldown <= 0 && dist < 280) {
          e.missileCooldown = e.kind === 'elite' ? 5.2 + Math.random() * 2.4 : 7.5 + Math.random() * 3.0;
          const slot = this.missilePool.find((m) => !m.active);
          if (slot) {
            slot.active = true;
            slot.fromPlayer = false;
            slot.targetId = -1; // player sentinel
            slot.life = 5.2;
            slot.smokeTimer = 0;
            slot.pos.copy(e.pos);
            slot.vel.subVectors(this.playerPos, e.pos).normalize().multiplyScalar(78);
            this.audio.playMissile();
          }
        }
      }
    }
  }

  private destroyCityTurret(t: {
    id: number;
    rig: CityTurretRig;
    hp: number;
    maxHp: number;
    alive: boolean;
    fireCooldown: number;
    hitFlash: number;
  }): void {
    if (!t.alive) return;
    t.alive = false;
    t.hp = 0;
    t.rig.group.visible = false;
    this.score += 250;
    this.killMarkerTimer = 0.28;
    this.spawnExplosion(t.rig.worldPos, 1.9, 26);
    this.spawnShockwave(t.rig.worldPos, 24, this.colorRingOrange, 0.42);
    this.spawnDebris(t.rig.worldPos, 8, 1.4);
    this.audio.playExplosion(true);
    this.triggerShake(0.2, 0.55);
    if (this.lockTargetId === t.id) {
      this.lockTargetId = null;
      this.lockProgress = 0;
    }
  }

  private updateCityTurrets(dt: number): void {
    if (this.stageId !== 'city') return;
    for (const t of this.cityTurrets) {
      if (!t.alive) continue;
      if (t.hitFlash > 0) {
        t.hitFlash = Math.max(0, t.hitFlash - dt);
        t.rig.baseMat.emissive.copy(this.colorWhite);
        t.rig.baseMat.emissiveIntensity = 0.95;
      } else {
        t.rig.baseMat.emissive.setHex(0x162418);
        t.rig.baseMat.emissiveIntensity = 0.35;
      }

      const toPlayerX = this.playerPos.x - t.rig.worldPos.x;
      const toPlayerY = this.playerPos.y - t.rig.worldPos.y;
      const toPlayerZ = this.playerPos.z - t.rig.worldPos.z;
      const dist = Math.hypot(toPlayerX, toPlayerY, toPlayerZ);

      // Rotate turret head (yaw) and barrels (pitch) smoothly toward player
      const horiz = Math.max(0.001, Math.hypot(toPlayerX, toPlayerZ));
      t.rig.head.rotation.y = Math.atan2(-toPlayerX, -toPlayerZ);
      const targetPitch = Math.max(-0.18, Math.min(1.15, Math.atan2(toPlayerY, horiz)));
      t.rig.barrel.rotation.x = targetPitch;

      // Fire twin green AA plasma bolts when player is in range
      t.fireCooldown -= dt;
      if (t.fireCooldown <= 0 && dist < 360 && dist > 26) {
        t.fireCooldown = 1.65 + Math.random() * 1.1;
        for (const side of [-2.1, 2.1]) {
          const bolt = this.lasers.find((l) => !l.active);
          if (!bolt) break;
          bolt.active = true;
          bolt.fromPlayer = false;
          const yaw = t.rig.head.rotation.y;
          bolt.pos.set(
            t.rig.worldPos.x + Math.cos(yaw) * side,
            t.rig.worldPos.y + 1.2,
            t.rig.worldPos.z - Math.sin(yaw) * side,
          );
          this.tmpVecC
            .copy(this.playerPos)
            .addScaledVector(this.playerVel, 0.22)
            .add(
              this.tmpVecB.set(
                (Math.random() - 0.5) * 14,
                (Math.random() - 0.5) * 12,
                (Math.random() - 0.5) * 14,
              ),
            );
          bolt.vel.subVectors(this.tmpVecC, bolt.pos).normalize().multiplyScalar(LASER_SPEED_ENEMY * 1.08);
          bolt.life = 2.4;
          bolt.damage = 10;
        }
      }
    }
  }

  private pointHitsCityObstacle(p: THREE.Vector3): boolean {
    if (p.y <= CITY_GROUND_Y) return true;
    for (const box of this.space.cityEnv.colliders) {
      if (
        p.x >= box.minX &&
        p.x <= box.maxX &&
        p.y >= box.minY &&
        p.y <= box.maxY &&
        p.z >= box.minZ &&
        p.z <= box.maxZ
      ) {
        return true;
      }
    }
    return false;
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
      if (this.stageId === 'desert' && l.pos.y <= getDesertHeight(l.pos.x, l.pos.z)) {
        this.spawnExplosion(l.pos, 0.45, 4);
        l.active = false;
        continue;
      }
      if (this.stageId === 'city' && this.pointHitsCityObstacle(l.pos)) {
        this.spawnExplosion(l.pos, 0.45, 4);
        l.active = false;
        continue;
      }

      if (l.fromPlayer) {
        let hit = false;
        for (const e of this.enemies) {
          if (l.pos.distanceTo(e.pos) < e.radius + 2.4) {
            e.hp -= l.damage;
            e.hitFlash = 0.14;
            l.active = false;
            this.hitMarkerTimer = 0.16;
            this.audio.playHit();
            this.spawnExplosion(l.pos, 0.55, 6);
            hit = true;
            break;
          }
        }
        if (!hit && this.stageId === 'city') {
          for (const t of this.cityTurrets) {
            if (!t.alive) continue;
            if (l.pos.distanceTo(t.rig.worldPos) < 9.5) {
              t.hp -= l.damage;
              t.hitFlash = 0.14;
              l.active = false;
              this.hitMarkerTimer = 0.16;
              this.audio.playHit();
              this.spawnExplosion(l.pos, 0.65, 6);
              if (t.hp <= 0) this.destroyCityTurret(t);
              hit = true;
              break;
            }
          }
        }
        if (!hit && this.bossStage !== 'NONE') {
          for (const part of this.bossParts) {
            if (!this.isPartTargetable(part)) continue;
            part.mesh.getWorldPosition(this.tmpVecA);
            if (l.pos.distanceTo(this.tmpVecA) < part.radius + 3.0) {
              part.hp -= l.damage;
              part.hitFlash = 0.12;
              l.active = false;
              this.hitMarkerTimer = 0.16;
              this.audio.playHit();
              this.spawnExplosion(l.pos, 0.7, 7);
              break;
            }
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
    let incoming = false;
    let incomingAngle = 0;
    let closestDist = Infinity;
    const invQuat = this.tmpQuatB.copy(this.playerQuat).invert();

    for (const m of this.missilePool) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) {
        m.active = false;
        continue;
      }

      if (m.fromPlayer && m.targetId !== null) {
        const targetPos = this.findTargetPositionById(m.targetId);
        if (targetPos) {
          this.tmpVecA.subVectors(targetPos, m.pos).normalize().multiplyScalar(165);
          m.vel.lerp(this.tmpVecA, Math.min(1, dt * 6.5));
        }
      } else if (!m.fromPlayer && m.targetId === -1) {
        this.tmpVecA.subVectors(this.playerPos, m.pos).normalize().multiplyScalar(84);
        m.vel.lerp(this.tmpVecA, Math.min(1, dt * 2.1));

        const d = m.pos.distanceTo(this.playerPos);
        if (d < closestDist) {
          closestDist = d;
          incoming = true;
          const rel = this.tmpVecB.subVectors(m.pos, this.playerPos).applyQuaternion(invQuat);
          incomingAngle = Math.atan2(-rel.y, rel.x);
        }
      }

      m.pos.addScaledVector(m.vel, dt);
      if (this.stageId === 'city' && this.pointHitsCityObstacle(m.pos)) {
        this.spawnExplosion(m.pos, 1.1, 14);
        m.active = false;
        continue;
      }

      // Emit pixel smoke trail
      m.smokeTimer -= dt;
      if (m.smokeTimer <= 0) {
        m.smokeTimer = 0.032;
        this.spawnSmoke(m.pos, m.fromPlayer ? 0.9 : 1.15);
      }

      if (m.fromPlayer) {
        let hit = false;
        for (const e of this.enemies) {
          if (m.pos.distanceTo(e.pos) < e.radius + 4.8) {
            e.hp -= 72;
            m.active = false;
            this.hitMarkerTimer = 0.25;
            this.spawnExplosion(m.pos, 1.5, 22);
            this.spawnShockwave(m.pos, 16, this.colorRingOrange, 0.35);
            this.audio.playExplosion(true);
            this.triggerShake(0.22, 0.7);
            hit = true;
            break;
          }
        }
        if (!hit && this.stageId === 'city') {
          for (const t of this.cityTurrets) {
            if (!t.alive) continue;
            if (m.pos.distanceTo(t.rig.worldPos) < 12.5) {
              t.hp -= 80;
              t.hitFlash = 0.18;
              m.active = false;
              this.hitMarkerTimer = 0.25;
              this.spawnExplosion(m.pos, 1.6, 22);
              this.spawnShockwave(m.pos, 18, this.colorRingOrange, 0.35);
              this.audio.playExplosion(true);
              this.triggerShake(0.22, 0.65);
              if (t.hp <= 0) this.destroyCityTurret(t);
              hit = true;
              break;
            }
          }
        }
        if (!hit && this.bossStage !== 'NONE') {
          for (const part of this.bossParts) {
            if (!this.isPartTargetable(part)) continue;
            part.mesh.getWorldPosition(this.tmpVecA);
            if (m.pos.distanceTo(this.tmpVecA) < part.radius + 6.0) {
              part.hp -= 72;
              part.hitFlash = 0.18;
              m.active = false;
              this.hitMarkerTimer = 0.25;
              this.spawnExplosion(m.pos, 1.8, 24);
              this.spawnShockwave(m.pos, 22, this.colorRingCyan, 0.4);
              this.audio.playExplosion(true);
              this.triggerShake(0.28, 0.85);
              break;
            }
          }
        }
      } else if (m.pos.distanceTo(this.playerPos) < 5.5) {
        m.active = false;
        if (this.rollTimer <= 0) {
          this.damagePlayer(22);
        }
        this.spawnExplosion(m.pos, 1.4, 18);
        this.spawnShockwave(m.pos, 14, this.colorRingOrange, 0.32);
      }
    }

    this.hudSnapshot.incomingMissile = incoming;
    this.hudSnapshot.incomingMissileAngle = incomingAngle;
    this.hudSnapshot.incomingMissileDist = incoming ? closestDist : 9999;
    if (incoming) {
      // Escalate RWR beep frequency & pitch smoothly across White (>150m) -> Orange (75..150m) -> Red (<=75m)
      let interval: number;
      let urgency: number;
      if (closestDist <= 75) {
        const k = Math.max(0, Math.min(1, 1 - closestDist / 75));
        interval = 0.115 - k * 0.045;
        urgency = 0.72 + k * 0.28;
      } else if (closestDist <= 150) {
        const k = Math.max(0, Math.min(1, (150 - closestDist) / 75));
        interval = 0.24 - k * 0.09;
        urgency = 0.35 + k * 0.35;
      } else {
        const k = Math.max(0, Math.min(1, (260 - closestDist) / 110));
        interval = 0.5 - k * 0.14;
        urgency = k * 0.3;
      }
      this.warningAudioTimer = Math.min(this.warningAudioTimer, interval);
      this.warningAudioTimer -= dt;
      if (this.warningAudioTimer <= 0) {
        this.warningAudioTimer = interval;
        this.audio.playIncomingWarning(urgency);
      }
    } else {
      this.warningAudioTimer = 0;
    }
  }

  private updateSmoke(dt: number): void {
    for (const s of this.smokePool) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) s.active = false;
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

  private updateShockwaves(dt: number): void {
    for (const r of this.shockwaves) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) r.active = false;
    }
  }

  private updateDebris(dt: number): void {
    for (const d of this.debrisPool) {
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.maxAge) {
        d.active = false;
        continue;
      }
      d.pos.addScaledVector(d.vel, dt);
      d.vel.multiplyScalar(Math.pow(0.82, dt));
      d.rot.x += d.rotVel.x * dt;
      d.rot.y += d.rotVel.y * dt;
      d.rot.z += d.rotVel.z * dt;
    }
  }

  private spawnDebris(origin: THREE.Vector3, count: number, baseScale: number): void {
    let spawned = 0;
    for (const d of this.debrisPool) {
      if (d.active) continue;
      d.active = true;
      d.pos.copy(origin);
      const speed = 18 + Math.random() * 44;
      d.vel
        .set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        .normalize()
        .multiplyScalar(speed);
      d.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      d.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );
      d.age = 0;
      d.maxAge = 0.85 + Math.random() * 0.8;
      d.scale = baseScale * (0.55 + Math.random() * 0.9);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private resetTrailsToPlayer(): void {
    for (let t = 0; t < 4; t += 1) {
      const pts = this.trailPts[t];
      for (let i = 0; i < TRAIL_POINTS; i += 1) {
        pts[i].copy(this.playerPos);
      }
      this.updateTrailRibbonMesh(this.space.trailRibbons[t], pts, 0.01);
    }
  }

  private updateTrails(dt: number): void {
    const showTrails = this.viewBlend > 0.35;
    for (let t = 0; t < 4; t += 1) {
      this.space.trailRibbons[t].visible = showTrails;
    }

    const hull = this.space.playerRig.hullGroup;
    hull.updateWorldMatrix(true, false);

    this.trailSampleTimer += dt;
    const shiftHistory = this.trailSampleTimer >= 0.018;
    if (shiftHistory) {
      this.trailSampleTimer = 0;
    }

    const wingWidth = this.rollTimer > 0 || this.boostActive ? 0.105 : 0.06;

    for (let t = 0; t < 4; t += 1) {
      const pts = this.trailPts[t];
      if (shiftHistory) {
        for (let i = TRAIL_POINTS - 1; i > 0; i -= 1) {
          pts[i].copy(pts[i - 1]);
        }
      }
      this.tmpTrailTip.copy(this.space.wingTipLocals[t]).applyMatrix4(hull.matrixWorld);
      pts[0].copy(this.tmpTrailTip);
      if (showTrails) {
        this.updateTrailRibbonMesh(this.space.trailRibbons[t], pts, wingWidth);
      }
    }
  }

  private updateTrailRibbonMesh(mesh: THREE.Mesh, pts: THREE.Vector3[], baseWidth: number): void {
    const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const colArr = colAttr.array as Float32Array;

    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const p = pts[i];
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(TRAIL_POINTS - 1, i + 1)];
      this.tmpVecA.subVectors(pPrev, pNext);
      if (this.tmpVecA.lengthSq() < 0.0001) {
        this.tmpVecA.set(0, 0, -1);
      } else {
        this.tmpVecA.normalize();
      }
      this.tmpVecB.subVectors(this.camera.position, p).normalize();
      this.trailSideVec.crossVectors(this.tmpVecA, this.tmpVecB);
      if (this.trailSideVec.lengthSq() < 0.0001) {
        this.trailSideVec.set(1, 0, 0);
      } else {
        this.trailSideVec.normalize();
      }

      const life = 1 - i / (TRAIL_POINTS - 1);
      const halfW = baseWidth * life;
      const vi = i * 6;
      posArr[vi] = p.x + this.trailSideVec.x * halfW;
      posArr[vi + 1] = p.y + this.trailSideVec.y * halfW;
      posArr[vi + 2] = p.z + this.trailSideVec.z * halfW;
      posArr[vi + 3] = p.x - this.trailSideVec.x * halfW;
      posArr[vi + 4] = p.y - this.trailSideVec.y * halfW;
      posArr[vi + 5] = p.z - this.trailSideVec.z * halfW;

      const fade = life * life;
      colArr[vi] = fade;
      colArr[vi + 1] = fade;
      colArr[vi + 2] = fade;
      colArr[vi + 3] = fade;
      colArr[vi + 4] = fade;
      colArr[vi + 5] = fade;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  private handleEnemyDestroyed(enemy: EnemyShip, index: number): void {
    this.space.removeEnemyMesh(enemy.id);
    this.enemies.splice(index, 1);

    this.kills += 1;
    this.score += enemy.kind === 'gunboat' ? 350 : enemy.kind === 'elite' ? 260 : 120;
    this.killMarkerTimer = 0.35;
    this.hitstopTimer = enemy.kind === 'fighter' ? 0.035 : 0.055;
    this.triggerShake(enemy.kind === 'fighter' ? 0.2 : 0.35, enemy.kind === 'fighter' ? 0.45 : 0.85);
    this.spawnExplosion(
      enemy.pos,
      enemy.kind === 'gunboat' ? 2.4 : enemy.kind === 'elite' ? 1.9 : 1.35,
      enemy.kind === 'fighter' ? 20 : 32,
    );
    this.spawnDebris(
      enemy.pos,
      enemy.kind === 'fighter' ? 8 : enemy.kind === 'elite' ? 12 : 16,
      enemy.kind === 'gunboat' ? 1.45 : 1.0,
    );
    this.spawnShockwave(enemy.pos, enemy.kind === 'fighter' ? 12 : 22, this.colorRingOrange, 0.38);
    this.space.fxLightA.position.copy(enemy.pos);
    this.space.fxLightA.intensity = 24;
    this.audio.playExplosion(enemy.kind !== 'fighter');

    if (this.lockTargetId === enemy.id) {
      this.lockTargetId = null;
      this.lockProgress = 0;
    }
  }

  private damagePlayer(amount: number): void {
    if (this.godMode) return;
    const energy = ENERGY_PRESETS[this.energyPreset];
    const diffMult =
      this.settings.difficulty === 'easy'
        ? 0.5
        : this.settings.difficulty === 'hard'
          ? 1.35
          : 1.0;
    const scaled = amount * diffMult * (this.energyPreset === 'SHD' ? 0.72 : 1.0);
    this.shieldRegenDelay = 2.6 / (energy.shd * this.upgShieldRegen);

    if (this.shield > 0) {
      this.shield = Math.max(0, this.shield - scaled);
      this.shieldHitTimer = 0.32;
      if (this.shield === 0) {
        this.shieldBreakFlash = 0.07;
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
        this.spawnShockwave(this.playerPos, 28, this.colorRingOrange, 0.5);
        this.audio.playExplosion(true);
        this.finishRun(false);
      }
    }
  }

  private spawnSmoke(origin: THREE.Vector3, baseScale: number): void {
    const slot = this.smokePool.find((s) => !s.active);
    if (!slot) return;
    slot.active = true;
    slot.pos.copy(origin);
    slot.age = 0;
    slot.maxAge = 0.42;
    slot.baseScale = baseScale;
  }

  private spawnShockwave(
    origin: THREE.Vector3,
    maxScale: number,
    color: THREE.Color,
    maxAge: number,
  ): void {
    const slot = this.shockwaves.find((r) => !r.active);
    if (!slot) return;
    slot.active = true;
    slot.pos.copy(origin);
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.maxScale = maxScale;
    slot.color.copy(color);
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

  private updateBeacons(): void {
    const blink = Math.floor(this.beaconTimer * 2.5) % 2 === 0;
    for (const b of this.space.capitalRig.navBeacons) {
      b.visible = blink;
    }
  }

  private syncPlayerRig(yawInput: number, pitchInput = 0): void {
    this.space.playerRig.root.position.copy(this.playerPos);
    this.space.playerRig.root.quaternion.copy(this.playerQuat);
    this.space.playerRig.hullGroup.position.set(0, 0, 0);

    // Smooth 1P cockpit inertia sway when steering (shifts opposite turn/pitch direction)
    const targetSwayX = this.rollTimer > 0 ? 0 : -yawInput * 0.065;
    const targetSwayY = this.rollTimer > 0 ? 0 : pitchInput * 0.042;
    this.cockpitSwayX += (targetSwayX - this.cockpitSwayX) * 0.14;
    this.cockpitSwayY += (targetSwayY - this.cockpitSwayY) * 0.14;
    this.space.playerRig.cockpitGroup.position.set(
      this.space.playerRig.cockpitAnchor.position.x + this.cockpitSwayX,
      this.space.playerRig.cockpitAnchor.position.y + this.cockpitSwayY,
      this.space.playerRig.cockpitAnchor.position.z,
    );

    // +Z points toward the chase camera behind the ship:
    // positive rotation.z dips the LEFT wing, negative dips the RIGHT wing.
    // In EXPERT mode playerQuat already rolls directly, so skip artificial visual banking.
    const targetBank = this.settings.flightMode === 'expert' ? 0 : -yawInput * 0.44;
    this.currentBank += (targetBank - this.currentBank) * 0.16;
    const isRolling = this.rollTimer > 0;
    this.space.playerRig.hullGroup.rotation.z =
      isRolling && this.rollMode === 'SIDE' ? this.rollSpinAngle : this.currentBank;
    this.space.playerRig.hullGroup.rotation.x =
      isRolling && this.rollMode === 'BACKFLIP' ? this.rollPitchAngle : 0;

    // Cockpit leans noticeably with steering, and rolls/flips rigidly 360 during ROLL
    this.space.playerRig.cockpitGroup.rotation.z =
      isRolling && this.rollMode === 'SIDE' ? this.rollSpinAngle : this.currentBank * 0.48;
    this.space.playerRig.cockpitGroup.rotation.x =
      isRolling && this.rollMode === 'BACKFLIP' ? this.rollPitchAngle : 0;

    // Thruster flame + white inner core flicker
    const flicker = 0.92 + Math.random() * 0.22;
    const flameScale = (0.68 + this.throttle * 0.92 + (this.boostActive ? 1.55 : 0)) * flicker;
    for (const flame of this.space.playerRig.thrusterFlames) {
      flame.scale.set(1, 1, flameScale);
    }
    for (const core of this.space.playerRig.thrusterCores) {
      core.scale.set(1, 1, flameScale * 0.9);
    }

    // Wireframe shield hit pulse dome
    const sd = this.space.playerRig.shieldDome;
    if (this.shieldHitTimer > 0 && this.viewBlend > 0.45) {
      sd.visible = true;
      sd.rotation.y += 0.08;
      (sd.material as THREE.MeshBasicMaterial).opacity = Math.min(0.65, this.shieldHitTimer * 2.4);
    } else {
      sd.visible = false;
    }

    // Muzzle flash
    const flashOn = this.muzzleFlashTimer > 0;
    this.space.playerRig.muzzleFlashL.visible = flashOn && !this.fireSideLeft;
    this.space.playerRig.muzzleFlashR.visible = flashOn && this.fireSideLeft;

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
    // Cubic smoothstep for organic 1P <-> 3P camera transition instead of rigid linear step
    const smoothBlend = this.viewBlend * this.viewBlend * (3 - 2 * this.viewBlend);

    const showCockpit = smoothBlend < 0.45;
    this.space.playerRig.cockpitGroup.visible = showCockpit;
    this.space.playerRig.hullGroup.visible = !showCockpit;

    this.space.playerRig.cockpitAnchor.getWorldPosition(this.tmpVecA);

    // Subtle 1P G-force head inertia (head dips slightly in high-G pitch & pulls back slightly on boost)
    if (showCockpit && this.rollTimer <= 0) {
      this.tmpVecC
        .set(-this.camLagYaw * 0.032, -this.camLagPitch * 0.036, this.camLagBoost * 0.048)
        .applyQuaternion(this.playerQuat);
      this.tmpVecA.add(this.tmpVecC);
    }

    // Ideal Ace Combat 3P chase camera position in ship local space:
    // swings slightly wide during turns, drops slightly on high-G pull-ups, pulls back on boost
    const chaseBase = this.space.playerRig.chaseAnchor.position;
    const dynX = chaseBase.x - this.camLagYaw * 2.45;
    const dynY = chaseBase.y - this.camLagPitch * 1.45;
    const dynZ = chaseBase.z + this.camLagBoost * 3.4 + (this.driftActive ? -1.4 : 0);
    this.tmpVecB.set(dynX, dynY, dynZ).applyQuaternion(this.playerQuat).add(this.playerPos);

    // Target chase orientation: aims ahead of the fighter's flight path so banking & pitching feel weighty
    this.tmpForward.set(0, 0, -1).applyQuaternion(this.playerQuat);
    this.tmpLoopUp.set(0, 1, 0).applyQuaternion(this.playerQuat);
    this.tmpCamTarget.copy(this.playerPos).addScaledVector(this.tmpForward, 58);
    this.tmpMatrix.lookAt(this.tmpVecB, this.tmpCamTarget, this.tmpLoopUp);
    this.tmpQuatC.setFromRotationMatrix(this.tmpMatrix);

    if (!this.camSpringInit) {
      this.chaseCamPos.copy(this.tmpVecB);
      this.chaseCamQuat.copy(this.tmpQuatC);
      this.camSpringInit = true;
    }

    const isBackflipLoop = this.rollTimer > 0 && this.rollMode === 'BACKFLIP';
    let backflipFovBoost = 0;

    if (isBackflipLoop && smoothBlend > 0.01) {
      // Star Fox 64-style 3rd-person Somersault camera:
      // Pulls back & slightly to the side, stays upright, and pans up to track the looping fighter
      const t = 1 - this.rollTimer / this.rollDuration;
      const env = Math.pow(Math.sin(t * Math.PI), 0.78);
      backflipFovBoost = 8 * env * smoothBlend;

      this.tmpCamPos
        .set(this.loopSideSign * 19, 11, 52 - 18 * t)
        .applyQuaternion(this.loopBaseQuat)
        .add(this.loopBasePos);
      this.tmpVecB.lerp(this.tmpCamPos, env);
      this.chaseCamPos.lerp(this.tmpVecB, 1 - Math.exp(-12 * dt));

      this.camera.position.lerpVectors(this.tmpVecA, this.chaseCamPos, smoothBlend);

      // Upright tracking orientation for 3P
      this.tmpLoopUp.set(0, 1, 0).applyQuaternion(this.loopBaseQuat);
      this.tmpCamTarget.copy(this.playerPos);
      this.tmpMatrix.lookAt(this.chaseCamPos, this.tmpCamTarget, this.tmpLoopUp);
      this.tmpQuatB.setFromRotationMatrix(this.tmpMatrix);
      this.tmpQuatB.slerpQuaternions(this.loopBaseQuat, this.tmpQuatB, env);
      this.chaseCamQuat.slerp(this.tmpQuatB, 1 - Math.exp(-10 * dt));

      // Normal 1P cockpit orientation (pitches with the fighter through the loop)
      this.tmpQuatA.setFromAxisAngle(this.axisX, this.rollPitchAngle);
      this.camera.quaternion.copy(this.playerQuat).multiply(this.tmpQuatA);
      this.camera.quaternion.slerp(this.chaseCamQuat, smoothBlend);
    } else {
      // Framerate-independent exponential spring damping (organic Ace Combat inertia & angular trail)
      const posDamp = 1 - Math.exp(-11.5 * dt);
      const rotDamp = 1 - Math.exp(-7.8 * dt);
      this.chaseCamPos.lerp(this.tmpVecB, posDamp);
      this.chaseCamQuat.slerp(this.tmpQuatC, rotDamp);

      this.camera.position.lerpVectors(this.tmpVecA, this.chaseCamPos, smoothBlend);

      // 1P cockpit orientation (rigidly tracks roll/backflip + light bank)
      this.tmpQuatB.copy(this.playerQuat);
      if (isBackflipLoop) {
        this.tmpQuatA.setFromAxisAngle(this.axisX, this.rollPitchAngle);
        this.tmpQuatB.multiply(this.tmpQuatA);
      } else {
        const camRoll = this.rollTimer > 0 ? this.rollSpinAngle : this.currentBank * 0.14;
        this.tmpQuatA.setFromAxisAngle(this.axisZ, camRoll);
        this.tmpQuatB.multiply(this.tmpQuatA);
      }

      this.camera.quaternion.slerpQuaternions(this.tmpQuatB, this.chaseCamQuat, smoothBlend);
    }

    // Subtle organic afterburner / high-G aerodynamic micro-buffet (non-mechanical feel)
    this.camBuffetTime += dt * (18 + this.camLagBoost * 16);
    const gLoad = Math.min(1, Math.hypot(this.camLagYaw, this.camLagPitch));
    const buffetAmp = (this.camLagBoost * 0.055 + gLoad * 0.025) * (0.35 + 0.65 * smoothBlend);
    if (buffetAmp > 0.002) {
      const bx = Math.sin(this.camBuffetTime * 1.13) * buffetAmp;
      const by = Math.cos(this.camBuffetTime * 1.71) * buffetAmp * 0.85;
      this.tmpVecC.set(bx, by, 0).applyQuaternion(this.camera.quaternion);
      this.camera.position.add(this.tmpVecC);
    }

    if (this.shakeTimer > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 0.55;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.55;
    }

    const baseFov = this.settings.fov;
    const targetFov =
      baseFov +
      smoothBlend * 4 +
      this.camLagSpeed * 4.2 +
      this.camLagBoost * 11.5 +
      backflipFovBoost;
    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6.5 * dt));
    this.camera.updateProjectionMatrix();
  }

  private syncPoolsToMeshes(): void {
    // Dual-layer lasers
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
      this.space.laserCoreMesh.setMatrixAt(laserIdx, this.tmpMatrix);
      laserIdx += 1;
    }
    this.space.laserMesh.count = laserIdx;
    this.space.laserCoreMesh.count = laserIdx;
    this.space.laserMesh.instanceMatrix.needsUpdate = true;
    this.space.laserCoreMesh.instanceMatrix.needsUpdate = true;
    if (this.space.laserMesh.instanceColor) {
      this.space.laserMesh.instanceColor.needsUpdate = true;
    }

    // Missiles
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

    // Smoke cubes
    let smokeIdx = 0;
    for (const s of this.smokePool) {
      if (!s.active) continue;
      const t = s.age / s.maxAge;
      const sc = s.baseScale * (1 - t * 0.72);
      this.tmpScale.set(sc, sc, sc);
      this.tmpQuatA.identity();
      this.tmpMatrix.compose(s.pos, this.tmpQuatA, this.tmpScale);
      this.space.smokeMesh.setMatrixAt(smokeIdx, this.tmpMatrix);
      this.space.smokeMesh.setColorAt(smokeIdx, t < 0.45 ? this.colorSmoke : this.colorSmokeDark);
      smokeIdx += 1;
    }
    this.space.smokeMesh.count = smokeIdx;
    this.space.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.space.smokeMesh.instanceColor) {
      this.space.smokeMesh.instanceColor.needsUpdate = true;
    }

    // 3-stage explosions
    let expIdx = 0;
    for (const p of this.explosions) {
      if (!p.active) continue;
      const t = p.age / p.maxAge;
      const s = p.baseScale * (t < 0.25 ? 1.15 : 1.0 - t * 0.62);
      this.tmpScale.set(s, s, s);
      this.tmpQuatA.identity();
      this.tmpMatrix.compose(p.pos, this.tmpQuatA, this.tmpScale);
      this.space.explosionMesh.setMatrixAt(expIdx, this.tmpMatrix);
      if (t < 0.22) this.tmpColor.copy(this.colorExpWhite);
      else if (t < 0.62) this.tmpColor.copy(this.colorExpOrange);
      else this.tmpColor.copy(this.colorExpDark);
      this.space.explosionMesh.setColorAt(expIdx, this.tmpColor);
      expIdx += 1;
    }
    this.space.explosionMesh.count = expIdx;
    this.space.explosionMesh.instanceMatrix.needsUpdate = true;
    if (this.space.explosionMesh.instanceColor) {
      this.space.explosionMesh.instanceColor.needsUpdate = true;
    }

    // Shockwave rings facing camera
    let ringIdx = 0;
    for (const r of this.shockwaves) {
      if (!r.active) continue;
      const t = r.age / r.maxAge;
      const sc = 0.5 + t * r.maxScale;
      this.tmpScale.set(sc, sc, sc);
      this.tmpMatrix.compose(r.pos, this.camera.quaternion, this.tmpScale);
      this.space.shockwaveMesh.setMatrixAt(ringIdx, this.tmpMatrix);
      this.space.shockwaveMesh.setColorAt(ringIdx, r.color);
      ringIdx += 1;
    }
    this.space.shockwaveMesh.count = ringIdx;
    this.space.shockwaveMesh.instanceMatrix.needsUpdate = true;
    if (this.space.shockwaveMesh.instanceColor) {
      this.space.shockwaveMesh.instanceColor.needsUpdate = true;
    }

    // Tumbling metallic debris shards
    let debIdx = 0;
    for (const d of this.debrisPool) {
      if (!d.active) continue;
      const t = d.age / d.maxAge;
      const sc = d.scale * (1 - t * 0.65);
      this.tmpScale.set(sc, sc, sc);
      this.tmpQuatA.setFromEuler(d.rot);
      this.tmpMatrix.compose(d.pos, this.tmpQuatA, this.tmpScale);
      this.space.debrisMesh.setMatrixAt(debIdx, this.tmpMatrix);
      debIdx += 1;
    }
    this.space.debrisMesh.count = debIdx;
    this.space.debrisMesh.instanceMatrix.needsUpdate = true;
  }

  private updateHudSnapshot(): void {
    const h = this.hudSnapshot;
    h.view = this.view;
    h.viewBlend = this.viewBlend;
    h.speed = this.speed;
    h.maxSpeed = 122 * this.upgSpeedMult;
    h.throttle = this.throttle;
    h.boostActive = this.boostActive;
    h.driftActive = this.driftActive;
    h.rollActive = this.rollTimer > 0;
    h.rollCooldownRatio = this.rollCooldown / 2.4;
    h.hull = this.hull;
    h.maxHull = this.maxHull;
    h.shield = this.shield;
    h.maxShield = this.maxShield;
    h.shieldHitTimer = this.shieldHitTimer;
    h.heat = this.heat;
    h.overheated = this.overheated;
    h.boostEnergy = this.boostEnergy;
    h.missiles = this.missiles;
    h.maxMissiles = this.maxMissiles;
    h.empReady = this.empCooldown <= 0;
    h.empCooldownRatio = this.empCooldown / this.maxEmpCooldown;
    h.energyPreset = this.energyPreset;
    h.wave = this.wave;
    h.kills = this.kills;
    h.enemiesRemaining =
      this.bossStage !== 'NONE'
        ? this.bossParts.filter((p) => this.isPartTargetable(p)).length
        : this.enemies.length;
    h.score = this.score;
    h.elapsed = this.elapsed;
    h.hitMarkerTimer = this.hitMarkerTimer;
    h.killMarkerTimer = this.killMarkerTimer;
    h.shieldBreakFlash = this.shieldBreakFlash;
    h.lockTargetId = this.lockTargetId;
    h.lockProgress = this.lockProgress;
    h.bannerText = this.bannerText;
    h.bannerTimer = this.bannerTimer;
    h.reticleX = 0.5;
    h.reticleY = 0.41 + 0.09 * this.viewBlend;

    // Boss HUD bar state
    h.bossStage = this.bossStage;
    if (this.bossStage !== 'NONE') {
      const stageParts = this.bossParts.filter((p) => this.isPartTargetable(p));
      const curHp = stageParts.reduce((s, p) => s + Math.max(0, p.hp), 0);
      const maxHp = stageParts.reduce((s, p) => s + p.maxHp, 0) || 1;
      h.bossHpRatio = curHp / maxHp;
      h.bossLabel =
        this.bossStage === 'SHIELD_DOMES'
          ? 'DREADNOUGHT · SHIELD DOMES'
          : this.bossStage === 'TURRETS'
            ? 'DREADNOUGHT · TURRET ARRAY'
            : 'DREADNOUGHT · REACTOR CORE';
    } else {
      h.bossHpRatio = 0;
      h.bossLabel = '';
    }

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

    const pushTarget = (
      id: number,
      worldPos: THREE.Vector3,
      vel: THREE.Vector3 | null,
      hpRatio: number,
      kind: TargetKind,
      label?: string,
    ) => {
      this.tmpVecA.subVectors(worldPos, this.playerPos);
      const dist = this.tmpVecA.length();
      const rel = this.tmpVecB.copy(this.tmpVecA).applyQuaternion(invQuat);
      blips.push({
        x: Math.max(-1, Math.min(1, rel.x / RADAR_RANGE)),
        y: Math.max(-1, Math.min(1, -rel.z / RADAR_RANGE)),
        z: Math.max(-1, Math.min(1, rel.y / RADAR_RANGE)),
        kind:
          kind === 'fighter' || kind === 'gunboat' || kind === 'elite' ? kind : 'boss_part',
        isLocked: id === this.lockTargetId,
      });

      const proj = this.tmpVecC.copy(worldPos).project(this.camera);
      const inFront = proj.z >= -1 && proj.z <= 1;
      const sx = proj.x * 0.5 + 0.5;
      const sy = -proj.y * 0.5 + 0.5;

      let lx = sx;
      let ly = sy;
      if (vel) {
        const tof = dist / LASER_SPEED_PLAYER;
        const leadProj = this.tmpVecA.copy(worldPos).addScaledVector(vel, tof).project(this.camera);
        lx = leadProj.x * 0.5 + 0.5;
        ly = -leadProj.y * 0.5 + 0.5;
      }

      markers.push({
        x: sx,
        y: sy,
        leadX: lx,
        leadY: ly,
        inFront,
        distance: dist,
        hpRatio: Math.max(0, hpRatio),
        kind,
        isLocked: id === this.lockTargetId,
        lockProgress: id === this.lockTargetId ? this.lockProgress : 0,
        label,
      });
    };

    for (const e of this.enemies) {
      pushTarget(e.id, e.pos, e.vel, e.hp / e.maxHp, e.kind);
    }
    for (const p of this.bossParts) {
      if (!this.isPartTargetable(p)) continue;
      p.mesh.getWorldPosition(this.tmpVecA);
      pushTarget(p.id, this.tmpVecA.clone(), null, p.hp / p.maxHp, p.kind, p.label);
    }
    if (this.stageId === 'city') {
      for (const t of this.cityTurrets) {
        if (!t.alive) continue;
        pushTarget(t.id, t.rig.worldPos, null, t.hp / t.maxHp, 'turret', 'AA TURRET');
      }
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
