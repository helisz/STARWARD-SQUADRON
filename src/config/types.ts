export type GameScreen = 'BOOT' | 'MAIN_MENU' | 'IN_GAME_HUD' | 'PAUSE_MENU' | 'RESULT';

export type CameraView = 'COCKPIT' | 'CHASE';

export type EnergyPreset = 'BAL' | 'WPN' | 'SHD' | 'ENG';

export type ResolutionTier = '270p' | '360p';

export interface GameSettings {
  muted: boolean;
  volume: number; // 0..1
  resolution: ResolutionTier;
  dither: boolean;
  sensitivity: number; // 0.4..2.0
  invertY: boolean;
  autoChaseOnRoll: boolean;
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
  kind: 'fighter' | 'gunboat' | 'capital' | 'missile';
  isLocked: boolean;
}

export interface ScreenMarker {
  x: number; // 0..1 screen normalized
  y: number; // 0..1 screen normalized
  leadX: number; // 0..1
  leadY: number; // 0..1
  inFront: boolean;
  distance: number;
  hpRatio: number;
  kind: 'fighter' | 'gunboat';
  isLocked: boolean;
  lockProgress: number; // 0..1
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
  reticleX: number; // 0..1
  reticleY: number; // 0..1
  radarBlips: RadarBlip[];
  markers: ScreenMarker[];
  bannerText: string;
  bannerTimer: number;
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
