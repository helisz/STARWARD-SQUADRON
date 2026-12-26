export type GameScreen =
  | 'BOOT'
  | 'MAIN_MENU'
  | 'STAGE_SELECT'
  | 'IN_GAME_HUD'
  | 'UPGRADE'
  | 'PAUSE_MENU'
  | 'RESULT';

export type CameraView = 'COCKPIT' | 'CHASE';

export type EnergyPreset = 'BAL' | 'WPN' | 'SHD' | 'ENG';

export type ResolutionTier = 'native' | '1080p' | '720p';

export type InputMode = 'touch' | 'gamepad';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type StageId = 'space' | 'desert' | 'city';

export type FlightMode = 'novice' | 'expert';

export type UpgradeId =
  | 'rapid_blaster'
  | 'overcharged_shield'
  | 'extra_missiles'
  | 'vector_thrusters'
  | 'emp_amplifier';

export interface UpgradeOption {
  id: UpgradeId;
  title: string;
  desc: string;
  accent: string;
}

export const UPGRADE_POOL: UpgradeOption[] = [
  {
    id: 'rapid_blaster',
    title: 'RAPID BLASTER',
    desc: '+25% FIRE RATE & COOLING',
    accent: '#52ff9b',
  },
  {
    id: 'overcharged_shield',
    title: 'SHIELD BOOST',
    desc: '+30 MAX SHIELD & FULL CHARGE',
    accent: '#48e5ff',
  },
  {
    id: 'extra_missiles',
    title: 'MISSILE POD',
    desc: '+2 MAX MSL & RELOAD +4',
    accent: '#ffbe3b',
  },
  {
    id: 'vector_thrusters',
    title: 'VECTOR THRUST',
    desc: '+18% SPEED & TURN AGILITY',
    accent: '#ff9f43',
  },
  {
    id: 'emp_amplifier',
    title: 'EMP OVERDRIVE',
    desc: '-35% EMP CD & +50% BLAST',
    accent: '#c084fc',
  },
];

export type BossStage = 'NONE' | 'SHIELD_DOMES' | 'TURRETS' | 'REACTOR_CORE';

export interface GameSettings {
  muted: boolean;
  volume: number; // 0..1
  resolution: ResolutionTier;
  antialias: boolean;
  dither: boolean;
  brightness: number; // 0.8..1.8
  fov: number; // 50..100 (default 68)
  dust: boolean;
  fog: boolean;
  shadows: boolean;
  sensitivity: number; // 0.4..2.0
  invertY: boolean;
  autoChaseOnRoll: boolean;
  inputMode: InputMode;
  flightMode: FlightMode;
  difficulty: Difficulty;
  uiScale: number; // 0.75..1.25 (default 1.0)
}

export interface EnergyWeights {
  wpn: number;
  shd: number;
  eng: number;
}

export const ENERGY_PRESETS: Record<EnergyPreset, EnergyWeights> = {
  BAL: { wpn: 1.0, shd: 1.0, eng: 1.0 },
  WPN: { wpn: 1.45, shd: 0.78, eng: 0.85 },
  SHD: { wpn: 0.78, shd: 1.5, eng: 0.8 },
  ENG: { wpn: 0.82, shd: 0.78, eng: 1.48 },
};

export interface RadarBlip {
  x: number; // normalized -1..1 relative right
  y: number; // normalized -1..1 relative forward
  z: number; // normalized -1..1 relative up
  kind: 'fighter' | 'gunboat' | 'elite' | 'capital' | 'missile' | 'boss_part';
  isLocked: boolean;
}

export type TargetKind = 'fighter' | 'gunboat' | 'elite' | 'shield_dome' | 'turret' | 'reactor';

export interface ScreenMarker {
  x: number; // 0..1 screen normalized
  y: number; // 0..1 screen normalized
  leadX: number; // 0..1
  leadY: number; // 0..1
  inFront: boolean;
  distance: number;
  hpRatio: number;
  kind: TargetKind;
  isLocked: boolean;
  lockProgress: number; // 0..1
  label?: string;
}

export interface HudSnapshot {
  view: CameraView;
  viewBlend: number; // 0 cockpit, 1 chase
  speed: number;
  maxSpeed: number;
  throttle: number; // 0..1
  boostActive: boolean;
  driftActive: boolean;
  rollActive: boolean;
  rollCooldownRatio: number; // 0 ready, 1 cooling
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  shieldHitTimer: number;
  heat: number; // 0..1
  overheated: boolean;
  boostEnergy: number; // 0..1
  missiles: number;
  maxMissiles: number;
  empReady: boolean;
  empCooldownRatio: number;
  energyPreset: EnergyPreset;
  wave: number;
  maxWaves: number;
  kills: number;
  enemiesRemaining: number;
  score: number;
  elapsed: number;
  hitMarkerTimer: number;
  killMarkerTimer: number;
  shieldBreakFlash: number;
  lockTargetId: number | null;
  lockProgress: number;
  incomingMissile: boolean;
  incomingMissileAngle: number; // radians from screen center
  incomingMissileDist: number; // distance in meters to closest incoming missile
  bossStage: BossStage;
  bossHpRatio: number; // 0..1 current stage HP
  bossLabel: string;
  reticleX: number; // 0..1
  reticleY: number; // 0..1
  radarBlips: RadarBlip[];
  markers: ScreenMarker[];
  bannerText: string;
  bannerTimer: number;
  countdownText: string;
  fadeAlpha: number; // 0 transparent, 1 full black
  stageId: StageId;
  boundaryWarning: string; // '' | 'BOUNDARY WARNING' | 'ALTITUDE LIMIT' | 'PULL UP'
}

export interface ResultData {
  victory: boolean;
  kills: number;
  wave: number;
  maxWaves: number;
  elapsed: number;
  score: number;
  highScore: number;
  isNewBest: boolean;
}

export interface ControlInput {
  yaw: number; // -1..1
  pitch: number; // -1..1
  throttleDelta: number; // -1..1
  fire: boolean;
  boost: boolean;
  drift: boolean;
  rollPressed: boolean;
  missilePressed: boolean;
  empPressed: boolean;
  viewTogglePressed: boolean;
  energySelect: EnergyPreset | null;
}
