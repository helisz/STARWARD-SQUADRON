import type { GameSettings } from './types';

const SETTINGS_KEY = 'starward_squadron_settings_v1';
const HIGH_SCORE_KEY = 'starward_squadron_highscore_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  muted: false,
  volume: 0.7,
  resolution: 'native',
  antialias: true,
  dither: false,
  brightness: 1.24,
  fov: 68,
  dust: true,
  fog: true,
  shadows: true,
  sensitivity: 1.0,
  invertY: false,
  autoChaseOnRoll: false,
  inputMode: 'touch',
  flightMode: 'novice',
  difficulty: 'normal',
  uiScale: 1.0,
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_SETTINGS.volume,
      resolution:
        parsed.resolution === 'native' ||
        parsed.resolution === '1080p' ||
        parsed.resolution === '720p'
          ? parsed.resolution
          : DEFAULT_SETTINGS.resolution,
      antialias:
        typeof parsed.antialias === 'boolean' ? parsed.antialias : DEFAULT_SETTINGS.antialias,
      dither: typeof parsed.dither === 'boolean' ? parsed.dither : DEFAULT_SETTINGS.dither,
      brightness:
        typeof parsed.brightness === 'number'
          ? Math.max(0.8, Math.min(1.8, parsed.brightness))
          : DEFAULT_SETTINGS.brightness,
      fov:
        typeof parsed.fov === 'number'
          ? Math.max(50, Math.min(100, Math.round(parsed.fov)))
          : DEFAULT_SETTINGS.fov,
      dust: typeof parsed.dust === 'boolean' ? parsed.dust : DEFAULT_SETTINGS.dust,
      fog: typeof parsed.fog === 'boolean' ? parsed.fog : DEFAULT_SETTINGS.fog,
      shadows: typeof parsed.shadows === 'boolean' ? parsed.shadows : DEFAULT_SETTINGS.shadows,
      sensitivity:
        typeof parsed.sensitivity === 'number'
          ? Math.max(0.4, Math.min(2.0, parsed.sensitivity))
          : DEFAULT_SETTINGS.sensitivity,
      invertY: typeof parsed.invertY === 'boolean' ? parsed.invertY : DEFAULT_SETTINGS.invertY,
      autoChaseOnRoll:
        typeof parsed.autoChaseOnRoll === 'boolean'
          ? parsed.autoChaseOnRoll
          : DEFAULT_SETTINGS.autoChaseOnRoll,
      inputMode:
        parsed.inputMode === 'touch' || parsed.inputMode === 'gamepad'
          ? parsed.inputMode
          : DEFAULT_SETTINGS.inputMode,
      flightMode:
        parsed.flightMode === 'novice' || parsed.flightMode === 'expert'
          ? parsed.flightMode
          : DEFAULT_SETTINGS.flightMode,
      difficulty:
        parsed.difficulty === 'easy' ||
        parsed.difficulty === 'normal' ||
        parsed.difficulty === 'hard'
          ? parsed.difficulty
          : DEFAULT_SETTINGS.difficulty,
      uiScale:
        typeof parsed.uiScale === 'number'
          ? Math.max(0.75, Math.min(1.25, Number(parsed.uiScale.toFixed(2))))
          : DEFAULT_SETTINGS.uiScale,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    if (!raw) return 0;
    const val = Number.parseInt(raw, 10);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(Math.max(0, Math.floor(score))));
  } catch {
    // Ignore storage errors
  }
}
