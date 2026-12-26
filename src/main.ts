import './style.css';
import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import { loadHighScore, loadSettings, saveHighScore, saveSettings } from './config/settings';
import type { GameScreen, GameSettings, StageId } from './config/types';
import { PixelPipeline } from './render/PixelPipeline';
import { SpaceScene } from './render/SpaceScene';
import { Simulation } from './simulation/Simulation';
import { HudRenderer } from './ui/HudRenderer';
import { UIManager } from './ui/UIManager';

const gameCanvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudCanvas = document.getElementById('hud-canvas') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui-root') as HTMLDivElement;

let settings: GameSettings = loadSettings();
let highScore = loadHighScore();
let screen: GameScreen = 'BOOT';

const audio = new AudioEngine(settings);
const pipeline = new PixelPipeline(
  gameCanvas,
  settings.resolution,
  settings.antialias,
  settings.dither,
  settings.brightness,
);
const space = new SpaceScene();
space.initEnvironment(pipeline.renderer);
space.setDustVisible(settings.dust);
space.setFogEnabled(settings.fog);
space.setShadowsEnabled(settings.shadows);
const hud = new HudRenderer(hudCanvas);
const sunProjVec = new THREE.Vector3();

function updatePostFx(boostFactor: number, dangerFactor: number): void {
  sunProjVec.copy(space.sunPos).project(sim.camera);
  if (sunProjVec.z >= -1 && sunProjVec.z <= 1) {
    const sx = sunProjVec.x * 0.5 + 0.5;
    const sy = sunProjVec.y * 0.5 + 0.5;
    const offEdge = Math.max(Math.abs(sunProjVec.x), Math.abs(sunProjVec.y));
    const vis = Math.max(0, Math.min(1, 1.35 - offEdge * 0.85));
    pipeline.setSunFlare(sx, sy, vis);
  } else {
    pipeline.setSunFlare(0.5, 0.5, 0);
  }
  pipeline.setDynamicFx(boostFactor, dangerFactor);
}

const ui = new UIManager(uiRoot, settings, {
  onUnlockAudio: () => audio.unlock(),
  onUiClick: () => audio.playUiClick(),
  onOpenStageSelect: () => {
    screen = 'STAGE_SELECT';
    ui.setScreen(screen);
  },
  onPlay: (stageId) => startGame(stageId),
  onResume: () => resumeGame(),
  onRestart: () => restartGame(),
  onPause: () => pauseGame(),
  onMainMenu: () => returnToMenu(),
  onToggleMute: () => toggleMute(),
  onLevelHorizon: () => sim.triggerLevelHorizon(),
  onSettingsChange: (next, skipSettingsRender) => applySettings(next, skipSettingsRender),
  onPickUpgrade: (id) => {
    audio.playUiClick();
    sim.applyUpgrade(id);
    beginLaunchCountdown();
    screen = 'IN_GAME_HUD';
    ui.setScreen(screen);
  },
  dev: {
    isGodMode: () => sim.isGodMode(),
    onToggleGodMode: () => sim.setGodMode(!sim.isGodMode()),
    onRefillAll: () => sim.devRefillAll(),
    onKillAll: () => sim.devClearCurrentEnemies(),
    onJumpWave: (w) => sim.devJumpToWave(w),
    onJumpBoss: (stage) => sim.devJumpToBossStage(stage),
    onTriggerUpgrade: () => sim.devTriggerUpgrade(),
    onToggleView: () => sim.devToggleView(),
    onFinish: (victory) => sim.devFinish(victory),
  },
});

const sim = new Simulation(
  space,
  audio,
  settings,
  highScore,
  (result) => {
    lastRunVictory = result.victory;
    if (result.isNewBest) {
      highScore = result.highScore;
      saveHighScore(highScore);
    }
    screen = 'RESULT';
    ui.showResult(result);
  },
  (completedWave) => {
    screen = 'UPGRADE';
    ui.showUpgrades(completedWave);
  },
);

function resizeAll(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  pipeline.resize(w, h);
  hud.resize(w, h);
  sim.camera.aspect = w / Math.max(1, h);
  sim.camera.updateProjectionMatrix();
}

function applySettings(next: GameSettings, skipSettingsRender = false): void {
  settings = { ...next };
  saveSettings(settings);
  audio.setMuted(settings.muted);
  audio.setVolume(settings.volume);
  pipeline.setAntialias(settings.antialias);
  pipeline.setDither(settings.dither);
  pipeline.setBrightness(settings.brightness);
  pipeline.setTier(settings.resolution, window.innerWidth, window.innerHeight);
  space.setDustVisible(settings.dust);
  space.setFogEnabled(settings.fog);
  space.setShadowsEnabled(settings.shadows);
  sim.updateSettings(settings);
  ui.updateSettings(settings, skipSettingsRender);
}

function toggleMute(): void {
  applySettings({ ...settings, muted: !settings.muted });
}

let launchTimer = 0;
let lastCountdownStep = -1;

function beginLaunchCountdown(): void {
  launchTimer = 2.75;
  lastCountdownStep = 4;
}

let lastRunVictory = false;

function startGame(stageId: StageId): void {
  audio.unlock();
  audio.playUiClick();
  lastRunVictory = false;
  sim.setStage(stageId);
  if (stageId === 'desert') {
    pipeline.setBloomProfile(0.92, 0.16);
  } else if (stageId === 'city') {
    pipeline.setBloomProfile(0.80, 0.42);
  } else {
    pipeline.setBloomProfile(0.72, 0.78);
  }
  sim.resetRun();
  beginLaunchCountdown();
  screen = 'IN_GAME_HUD';
  ui.setScreen(screen);
}

function pauseGame(): void {
  if (screen !== 'IN_GAME_HUD') return;
  audio.playUiClick();
  audio.updateEngine(false, 0, false);
  screen = 'PAUSE_MENU';
  ui.setScreen(screen);
}

function resumeGame(): void {
  if (screen !== 'PAUSE_MENU') return;
  audio.playUiClick();
  screen = 'IN_GAME_HUD';
  ui.setScreen(screen);
}

function restartGame(): void {
  audio.unlock();
  audio.playUiClick();
  if (lastRunVictory) {
    lastRunVictory = false;
    sim.resetRun();
  } else {
    sim.retryCurrentStage();
  }
  beginLaunchCountdown();
  screen = 'IN_GAME_HUD';
  ui.setScreen(screen);
}

function returnToMenu(): void {
  audio.playUiClick();
  audio.updateEngine(false, 0, false);
  launchTimer = 0;
  sim.setStage('space');
  pipeline.setBloomProfile(0.72, 0.78);
  screen = 'MAIN_MENU';
  hud.clear();
  ui.setScreen(screen);
}

// Global keyboard shortcuts (pause, mute, dev panel)
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyM') {
    audio.unlock();
    toggleMute();
  }
  if (e.code === 'KeyL' && screen === 'IN_GAME_HUD' && launchTimer <= 0) {
    audio.unlock();
    sim.triggerLevelHorizon();
  }
  if (e.code === 'Backquote' || e.code === 'F9') {
    e.preventDefault();
    ui.toggleDevPanel();
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (ui.isModalOpen()) {
      ui.closeModal();
      return;
    }
    if (screen === 'STAGE_SELECT') returnToMenu();
    else if (screen === 'IN_GAME_HUD') pauseGame();
    else if (screen === 'PAUSE_MENU') resumeGame();
  }
});

// Auto-pause on tab hide
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'IN_GAME_HUD') {
    pauseGame();
  }
});

// First user gesture unlocks AudioContext
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// Allow tapping/clicking directly on the 3D 1P cockpit panel's 4 mode switches (BAL/WPN/SHD/ENG)
window.addEventListener('pointerdown', (e) => {
  if (screen !== 'IN_GAME_HUD' || launchTimer > 0) return;
  const target = e.target as HTMLElement | null;
  if (target && target.closest('button, input, .dev-drawer, .stick-zone')) return;
  const nx = e.clientX / Math.max(1, window.innerWidth);
  const ny = e.clientY / Math.max(1, window.innerHeight);
  if (sim.handleCockpitTap(nx, ny)) {
    audio.unlock();
  }
});

window.addEventListener('resize', resizeAll);
resizeAll();

// BOOT preload: load all 3D GLB models with live progress bar, then prewarm shaders & open MAIN_MENU
ui.setScreen('BOOT');
ui.setBootProgress(0.04, 'LOADING 3D FLEET ASSETS...');
void space
  .loadCustomModels((ratio, status) => {
    ui.setBootProgress(0.04 + ratio * 0.9, status);
  })
  .then(() => {
    ui.setBootProgress(0.96, 'COMPILING SHADERS...');
    pipeline.prewarm(space.scene, sim.camera);
    ui.setBootProgress(1.0, 'ALL SYSTEMS READY');
    window.setTimeout(() => {
      if (screen === 'BOOT') {
        screen = 'MAIN_MENU';
        ui.setScreen('MAIN_MENU');
      }
    }, 220);
  });

// Main RAF loop
let lastTime = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  ui.tickToast(dt);

  if (ui.touchControls.consumePausePressed()) {
    if (screen === 'IN_GAME_HUD') pauseGame();
    else if (screen === 'PAUSE_MENU') resumeGame();
  }

  ui.pollGamepadUI();

  if (screen === 'BOOT') {
    // Pure black loading screen — do not render 3D scene until all models finish loading
  } else if (screen === 'MAIN_MENU' || screen === 'STAGE_SELECT') {
    sim.stepMenuAttract(dt);
    pipeline.setInvertFlash(false);
    updatePostFx(0, 0);
    pipeline.render(space.scene, sim.camera);
  } else if (screen === 'IN_GAME_HUD') {
    if (launchTimer > 0) {
      launchTimer = Math.max(0, launchTimer - dt);
      // 2.75..1.95 -> "3", 1.95..1.15 -> "2", 1.15..0.35 -> "1", 0.35..0 -> "GO!"
      const stepIdx = launchTimer > 1.95 ? 3 : launchTimer > 1.15 ? 2 : launchTimer > 0.35 ? 1 : 0;
      if (stepIdx !== lastCountdownStep) {
        lastCountdownStep = stepIdx;
        audio.playCountdownBeep(stepIdx === 0);
      }
      const label = stepIdx > 0 ? String(stepIdx) : 'GO!';
      // Smooth fade-in from pure black across the first ~1.5s
      const fadeAlpha = Math.max(0, Math.min(1, (launchTimer - 1.15) / 1.6));
      // Smoothly swoop ship/cockpit forward from behind the camera over the 3-2-1 countdown
      const entryProgress = Math.max(0, Math.min(1, (2.75 - launchTimer) / 2.35));
      // Flush input queue so held buttons don't fire stale taps after countdown
      ui.touchControls.consumeInput();
      sim.stepLaunchCruise(dt, label, fadeAlpha, entryProgress);
      pipeline.setInvertFlash(false);
      updatePostFx(0.35, 0);
      pipeline.render(space.scene, sim.camera);
      hud.render(sim.hudSnapshot);
      ui.updateHud(sim.hudSnapshot);
    } else {
      const input = ui.touchControls.consumeInput();
      sim.step(dt, input);
      const snap = sim.hudSnapshot;
      const boostFx = snap.boostActive ? 1.0 : 0.0;
      const dangerFx =
        snap.incomingMissile && snap.incomingMissileDist <= 95
          ? 0.5 + 0.5 * Math.sin(now * 0.025)
          : 0.0;
      pipeline.setInvertFlash(snap.shieldBreakFlash > 0);
      updatePostFx(boostFx, dangerFx);
      pipeline.render(space.scene, sim.camera);
      hud.render(snap);
      ui.updateHud(snap);
    }
  } else {
    // PAUSE_MENU / UPGRADE / RESULT: keep frozen last frame visible
    pipeline.setInvertFlash(false);
    updatePostFx(0, 0);
    pipeline.render(space.scene, sim.camera);
    if (screen === 'PAUSE_MENU') {
      hud.render(sim.hudSnapshot);
    }
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
