import {
  UPGRADE_POOL,
  type Difficulty,
  type GameScreen,
  type GameSettings,
  type HudSnapshot,
  type ResultData,
  type StageId,
  type UpgradeId,
  type UpgradeOption,
} from '../config/types';
import { TouchControls } from './TouchControls';

export interface DevActions {
  isGodMode: () => boolean;
  onToggleGodMode: () => void;
  onRefillAll: () => void;
  onKillAll: () => void;
  onJumpWave: (wave: number) => void;
  onJumpBoss: (stage: 'SHIELD_DOMES' | 'TURRETS' | 'REACTOR_CORE') => void;
  onTriggerUpgrade: () => void;
  onToggleView: () => void;
  onFinish: (victory: boolean) => void;
}

export interface UIActions {
  onOpenStageSelect: () => void;
  onPlay: (stageId: StageId) => void;
  onResume: () => void;
  onRestart: () => void;
  onPause: () => void;
  onMainMenu: () => void;
  onToggleMute: () => void;
  onLevelHorizon: () => void;
  onSettingsChange: (next: GameSettings, skipSettingsRender?: boolean) => void;
  onUnlockAudio: () => void;
  onUiClick: () => void;
  onPickUpgrade: (id: UpgradeId) => void;
  dev: DevActions;
}

export class UIManager {
  public readonly touchControls: TouchControls;

  private readonly root: HTMLElement;
  private readonly actions: UIActions;
  private settings: GameSettings;
  private screen: GameScreen = 'BOOT';
  private modalOpen: 'NONE' | 'SETTINGS' | 'CONTROLS' = 'NONE';
  private devOpen = false;
  private fsFallbackTimer = 0;

  // Persistent overlays
  private readonly topUtility: HTMLDivElement;
  private readonly audioBtn: HTMLButtonElement;
  private readonly fsBtn: HTMLButtonElement;
  private readonly flightModeBtn: HTMLButtonElement;
  private readonly levelBtn: HTMLButtonElement;
  private readonly devBtn: HTMLButtonElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly cacheBtn: HTMLButtonElement;
  private readonly versionBadge: HTMLDivElement;
  private readonly hudStats: HTMLDivElement;
  private readonly controlHintsEl: HTMLDivElement;
  private activeCtrlTab: 'TOUCH' | 'GAMEPAD' | 'KEYBOARD' = 'TOUCH';
  private gpFocusIdx = 0;
  private readonly toastEl: HTMLDivElement;
  private readonly devDrawer: HTMLDivElement;

  // Screens
  private readonly bootEl: HTMLDivElement;
  private readonly bootBarFill: HTMLDivElement;
  private readonly bootStatusEl: HTMLSpanElement;
  private readonly bootPctEl: HTMLSpanElement;
  private readonly mainMenuEl: HTMLDivElement;
  private readonly stageSelectEl: HTMLDivElement;
  private readonly pauseMenuEl: HTMLDivElement;
  private readonly upgradeEl: HTMLDivElement;
  private readonly resultEl: HTMLDivElement;
  private readonly settingsModal: HTMLDivElement;
  private readonly controlsModal: HTMLDivElement;

  constructor(root: HTMLElement, settings: GameSettings, actions: UIActions) {
    this.root = root;
    this.settings = { ...settings };
    this.actions = actions;

    // Touch / Xbox Gamepad controls layer (manual switch in Settings, no toast spam)
    this.touchControls = new TouchControls();
    this.touchControls.setInputMode(this.settings.inputMode);
    this.touchControls.setDeviceChangeListener(() => {
      this.syncControlHints();
    });
    this.root.appendChild(this.touchControls.element);

    // Compact bottom control hints for Gamepad & Keyboard modes
    this.controlHintsEl = document.createElement('div');
    this.controlHintsEl.className = 'control-hints hidden';
    this.root.appendChild(this.controlHintsEl);

    // Apply initial UI scale
    document.documentElement.style.setProperty('--ui-scale', String(this.settings.uiScale));

    // Compact top-right combat wave/kill counter
    this.hudStats = document.createElement('div');
    this.hudStats.className = 'hud-stats hidden';
    this.root.appendChild(this.hudStats);

    // Global top-right quick utility bar (AUDIO / FULLSCREEN / PAUSE)
    this.topUtility = document.createElement('div');
    this.topUtility.className = 'top-utility';

    this.audioBtn = document.createElement('button');
    this.audioBtn.type = 'button';
    this.audioBtn.className = 'icon-btn';
    this.audioBtn.title = 'Toggle Audio (M)';
    this.audioBtn.addEventListener('click', () => {
      this.actions.onUnlockAudio();
      this.actions.onToggleMute();
    });

    this.fsBtn = document.createElement('button');
    this.fsBtn.type = 'button';
    this.fsBtn.className = 'icon-btn';
    this.fsBtn.title = 'Toggle Fullscreen';
    this.fsBtn.addEventListener('click', () => this.toggleFullscreen());

    this.flightModeBtn = document.createElement('button');
    this.flightModeBtn.type = 'button';
    this.flightModeBtn.className = 'icon-btn hidden';
    this.flightModeBtn.title = 'Toggle Flight Mode (NOVICE / EXPERT)';
    this.flightModeBtn.addEventListener('click', () => {
      this.actions.onUnlockAudio();
      this.actions.onUiClick();
      this.settings.flightMode = this.settings.flightMode === 'novice' ? 'expert' : 'novice';
      this.actions.onSettingsChange({ ...this.settings }, true);
      this.showToast(`FLIGHT CONTROL: ${this.settings.flightMode.toUpperCase()}`);
    });

    this.levelBtn = document.createElement('button');
    this.levelBtn.type = 'button';
    this.levelBtn.className = 'icon-btn hidden';
    this.levelBtn.textContent = 'LVL';
    this.levelBtn.title = 'Level Aircraft to Horizon (L)';
    this.levelBtn.addEventListener('click', () => {
      this.actions.onUnlockAudio();
      this.actions.onLevelHorizon();
    });

    this.devBtn = document.createElement('button');
    this.devBtn.type = 'button';
    this.devBtn.className = 'icon-btn dev-toggle hidden';
    this.devBtn.textContent = 'DEV';
    this.devBtn.title = 'Developer Panel (` / F9)';
    this.devBtn.addEventListener('click', () => {
      this.actions.onUnlockAudio();
      this.toggleDevPanel();
    });

    this.pauseBtn = document.createElement('button');
    this.pauseBtn.type = 'button';
    this.pauseBtn.className = 'icon-btn hidden';
    this.pauseBtn.textContent = 'II';
    this.pauseBtn.title = 'Pause (Esc / P)';
    this.pauseBtn.addEventListener('click', () => {
      this.actions.onUnlockAudio();
      this.actions.onPause();
    });

    this.topUtility.append(
      this.audioBtn,
      this.fsBtn,
      this.flightModeBtn,
      this.levelBtn,
      this.devBtn,
      this.pauseBtn,
    );
    this.root.appendChild(this.topUtility);

    // Bottom-left clear cache & hard refresh button (main menu only)
    this.cacheBtn = document.createElement('button');
    this.cacheBtn.type = 'button';
    this.cacheBtn.className = 'icon-btn cache-btn';
    this.cacheBtn.textContent = '↻ CLR CACHE';
    this.cacheBtn.title = 'Clear Cache & Force Reload';
    this.cacheBtn.addEventListener('click', () => void this.clearCacheAndReload());
    this.root.appendChild(this.cacheBtn);

    // Version badge with YYMMDD.HHMM build stamp
    this.versionBadge = document.createElement('div');
    this.versionBadge.className = 'version-badge';
    this.versionBadge.textContent = `v${__APP_VERSION__} · ${__BUILD_TIME__}`;
    this.root.appendChild(this.versionBadge);

    // Floating in-game developer panel (rendered lazily when opened)
    this.devDrawer = document.createElement('div');
    this.devDrawer.className = 'dev-drawer hidden';
    this.root.appendChild(this.devDrawer);

    // Toast for fullscreen / cache fallback notice
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'toast hidden';
    this.root.appendChild(this.toastEl);

    // BOOT screen (real 3D asset preload progress bar)
    this.bootEl = document.createElement('div');
    this.bootEl.className = 'overlay-screen';
    this.bootEl.innerHTML = `
      <div class="panel boot-panel">
        <div class="title-sub">INITIALIZING FLIGHT SYSTEMS</div>
        <div class="title-main">STARWARD<br/>SQUADRON</div>
        <div class="boot-bar"><div class="boot-bar-fill"></div></div>
        <div class="boot-meta">
          <span class="boot-status">LOADING 3D FLEET ASSETS...</span>
          <span class="boot-pct">0%</span>
        </div>
      </div>
    `;
    this.bootBarFill = this.bootEl.querySelector('.boot-bar-fill') as HTMLDivElement;
    this.bootStatusEl = this.bootEl.querySelector('.boot-status') as HTMLSpanElement;
    this.bootPctEl = this.bootEl.querySelector('.boot-pct') as HTMLSpanElement;
    this.root.appendChild(this.bootEl);

    // MAIN_MENU screen
    this.mainMenuEl = document.createElement('div');
    this.mainMenuEl.className = 'overlay-screen menu-transparent hidden';
    this.mainMenuEl.innerHTML = `
      <div class="menu-stack">
        <div class="title-tag">ORBITAL INTERCEPTOR COMMAND</div>
        <h1 class="title-hero">STARWARD<br/>SQUADRON</h1>
        <div class="title-divider"></div>
        <div class="menu-buttons">
          <button type="button" class="tac-btn primary" data-action="sortie">SORTIE</button>
          <button type="button" class="tac-btn" data-action="settings">SETTINGS</button>
          <button type="button" class="tac-btn" data-action="controls">CONTROLS</button>
        </div>
        <div class="menu-hint">TOUCH-FIRST · 1P COCKPIT / 3P CHASE</div>
      </div>
    `;
    this.mainMenuEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null;
      if (!btn) return;
      this.actions.onUnlockAudio();
      this.actions.onUiClick();
      const act = btn.dataset.action;
      if (act === 'sortie') this.actions.onOpenStageSelect();
      if (act === 'settings') this.openModal('SETTINGS');
      if (act === 'controls') this.openModal('CONTROLS');
    });
    this.root.appendChild(this.mainMenuEl);

    // STAGE_SELECT screen (Operation 01 open, future operations locked) + Difficulty selector
    this.stageSelectEl = document.createElement('div');
    this.stageSelectEl.className = 'overlay-screen hidden';
    this.stageSelectEl.innerHTML = `
      <div class="panel stage-panel">
        <div class="stage-header">
          <div class="stage-header-left">
            <div class="stage-kicker">CAMPAIGN THEATER</div>
            <h2 class="panel-title">SELECT OPERATION</h2>
          </div>
          <button type="button" class="icon-btn" data-stage-action="back">← BACK</button>
        </div>
        <div class="diff-bar">
          <button type="button" class="diff-btn ${this.settings.difficulty === 'easy' ? 'active' : ''}" data-diff="easy">
            <strong>EASY</strong>
            <span>-50% DMG</span>
          </button>
          <button type="button" class="diff-btn ${this.settings.difficulty === 'normal' ? 'active' : ''}" data-diff="normal">
            <strong>NORMAL</strong>
            <span>STANDARD</span>
          </button>
          <button type="button" class="diff-btn ${this.settings.difficulty === 'hard' ? 'active' : ''}" data-diff="hard">
            <strong>HARD</strong>
            <span>+35% DMG</span>
          </button>
        </div>
        <div class="stage-grid">
          <button type="button" class="stage-card unlocked" data-stage="1">
            <div class="stage-card-top">
              <span class="stage-code">OPERATION 01</span>
              <span class="stage-status">AVAILABLE</span>
            </div>
            <div class="stage-name">VANGUARD BELT</div>
            <div class="stage-desc">Clear 5 hostile waves, intercept Elite Aces, and dismantle the Dreadnought Flagship.</div>
            <div class="stage-footer">
              <span>5 WAVES · BOSS</span>
              <span class="stage-deploy-cta">DEPLOY →</span>
            </div>
          </button>

          <button type="button" class="stage-card unlocked" data-stage="2">
            <div class="stage-card-top">
              <span class="stage-code">OPERATION 02</span>
              <span class="stage-status">AVAILABLE</span>
            </div>
            <div class="stage-name">SUNBURST CANYON</div>
            <div class="stage-desc">Daylight twin-sun desert skirmish over rolling dunes. Avoid crashing into the sand!</div>
            <div class="stage-footer">
              <span>5 WAVES · BOSS</span>
              <span class="stage-deploy-cta">DEPLOY →</span>
            </div>
          </button>

          <button type="button" class="stage-card unlocked" data-stage="3">
            <div class="stage-card-top">
              <span class="stage-code">OPERATION 03</span>
              <span class="stage-status">AVAILABLE</span>
            </div>
            <div class="stage-name">ECLIPSE CITADEL</div>
            <div class="stage-desc">Dusk megacity dogfight among skyscrapers, skybridges, active rooftop AA turrets, and an overhead Dreadnought.</div>
            <div class="stage-footer">
              <span>5 WAVES · AA · BOSS</span>
              <span class="stage-deploy-cta">DEPLOY →</span>
            </div>
          </button>

          <button type="button" class="stage-card locked" data-locked="true">
            <div class="stage-card-top">
              <span class="stage-code">OPERATION 04</span>
              <span class="stage-status">LOCKED</span>
            </div>
            <div class="stage-name">SINGULARITY CORE</div>
            <div class="stage-desc">Final deep-space armada assault around a collapsing gravity well.</div>
            <div class="stage-footer">
              <span>SECTOR CLASSIFIED</span>
              <span>COMING SOON</span>
            </div>
          </button>
        </div>
      </div>
    `;
    this.stageSelectEl.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const diffBtn = target.closest('button[data-diff]') as HTMLButtonElement | null;
      if (diffBtn) {
        this.actions.onUnlockAudio();
        this.actions.onUiClick();
        const nextDiff = diffBtn.dataset.diff as Difficulty;
        this.settings.difficulty = nextDiff;
        this.stageSelectEl.querySelectorAll('button[data-diff]').forEach((el) => {
          el.classList.toggle('active', (el as HTMLButtonElement).dataset.diff === nextDiff);
        });
        this.actions.onSettingsChange({ ...this.settings }, true);
        return;
      }
      const backBtn = target.closest('[data-stage-action="back"]');
      if (backBtn) {
        this.actions.onUnlockAudio();
        this.actions.onMainMenu();
        return;
      }
      const card = target.closest('button.stage-card') as HTMLButtonElement | null;
      if (!card) return;
      this.actions.onUnlockAudio();
      if (card.dataset.locked === 'true') {
        card.classList.remove('shake-locked');
        void card.offsetWidth;
        card.classList.add('shake-locked');
        this.showToast('OPERATION LOCKED · COMING SOON');
        return;
      }
      if (card.dataset.stage === '1') {
        this.actions.onPlay('space');
      } else if (card.dataset.stage === '2') {
        this.actions.onPlay('desert');
      } else if (card.dataset.stage === '3') {
        this.actions.onPlay('city');
      }
    });
    this.root.appendChild(this.stageSelectEl);

    // PAUSE_MENU screen
    this.pauseMenuEl = document.createElement('div');
    this.pauseMenuEl.className = 'overlay-screen hidden';
    this.pauseMenuEl.innerHTML = `
      <div class="panel menu-panel">
        <div class="title-tag" style="margin-bottom: 8px; display: inline-block;">SYSTEM STANDBY</div>
        <h2 class="panel-title">PAUSED</h2>
        <div class="menu-buttons">
          <button type="button" class="tac-btn primary" data-action="resume">RESUME</button>
          <button type="button" class="tac-btn" data-action="restart">RETRY WAVE</button>
          <button type="button" class="tac-btn" data-action="controls">CONTROLS</button>
          <button type="button" class="tac-btn" data-action="settings">SETTINGS</button>
          <button type="button" class="tac-btn" data-action="menu">MAIN MENU</button>
        </div>
      </div>
    `;
    this.pauseMenuEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button[data-action]') as HTMLButtonElement | null;
      if (!btn) return;
      const act = btn.dataset.action;
      if (act === 'resume') this.actions.onResume();
      if (act === 'restart') this.actions.onRestart();
      if (act === 'controls') {
        this.actions.onUiClick();
        this.openModal('CONTROLS');
      }
      if (act === 'settings') {
        this.actions.onUiClick();
        this.openModal('SETTINGS');
      }
      if (act === 'menu') this.actions.onMainMenu();
    });
    this.root.appendChild(this.pauseMenuEl);

    // UPGRADE screen (full blackout with 3 pop-in upgrade cards)
    this.upgradeEl = document.createElement('div');
    this.upgradeEl.className = 'overlay-screen upgrade-blackout hidden';
    this.root.appendChild(this.upgradeEl);

    // RESULT screen
    this.resultEl = document.createElement('div');
    this.resultEl.className = 'overlay-screen hidden';
    this.root.appendChild(this.resultEl);

    // SETTINGS modal
    this.settingsModal = document.createElement('div');
    this.settingsModal.className = 'overlay-screen modal-layer hidden';
    this.root.appendChild(this.settingsModal);

    // 3-Tab CONTROLS modal (TOUCH / GAMEPAD / KEYBOARD)
    this.controlsModal = document.createElement('div');
    this.controlsModal.className = 'overlay-screen modal-layer hidden';
    this.root.appendChild(this.controlsModal);
    this.renderControlsModal();

    // Sync fullscreen icon on change
    document.addEventListener('fullscreenchange', () => this.syncUtilityIcons());
    document.addEventListener('webkitfullscreenchange', () => this.syncUtilityIcons());

    this.syncUtilityIcons();
    this.renderSettingsModal();
  }

  public setBootProgress(ratio: number, statusText: string): void {
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    this.bootBarFill.style.width = `${pct}%`;
    this.bootStatusEl.textContent = statusText;
    this.bootPctEl.textContent = `${pct}%`;
  }

  public updateSettings(settings: GameSettings, skipSettingsRender = false): void {
    this.settings = { ...settings };
    this.touchControls.setInputMode(this.settings.inputMode);
    document.documentElement.style.setProperty('--ui-scale', String(this.settings.uiScale));
    this.stageSelectEl.querySelectorAll('button[data-diff]').forEach((el) => {
      el.classList.toggle(
        'active',
        (el as HTMLButtonElement).dataset.diff === this.settings.difficulty,
      );
    });
    this.syncControlHints();
    this.syncUtilityIcons();
    if (!skipSettingsRender) {
      this.renderSettingsModal();
    }
  }

  public pollGamepadUI(): void {
    // Only navigate UI when NOT actively flying
    if (this.screen === 'IN_GAME_HUD' && this.modalOpen === 'NONE') {
      this.clearGamepadFocus();
      return;
    }
    const nav = this.touchControls.pollMenuInput();
    const container = this.getActiveUiContainer();
    if (!container) return;

    // LB / RB tab switch inside CONTROLS modal
    if (this.modalOpen === 'CONTROLS' && nav.tabDelta !== 0) {
      const order: ('TOUCH' | 'GAMEPAD' | 'KEYBOARD')[] = ['TOUCH', 'GAMEPAD', 'KEYBOARD'];
      const cur = order.indexOf(this.activeCtrlTab);
      this.activeCtrlTab = order[(cur + nav.tabDelta + 3) % 3];
      this.actions.onUiClick();
      this.renderControlsModal();
      this.gpFocusIdx = 0;
    }

    // Back button (B) closes modals or goes back to main menu / resumes game
    if (nav.back) {
      this.actions.onUiClick();
      if (this.modalOpen !== 'NONE') {
        this.openModal('NONE');
      } else if (this.screen === 'STAGE_SELECT') {
        this.actions.onMainMenu();
      } else if (this.screen === 'PAUSE_MENU') {
        this.actions.onResume();
      }
      return;
    }

    const focusables = Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:not(.hidden):not([disabled]), input[type="range"]',
      ),
    ).filter((el) => el.offsetParent !== null);

    if (focusables.length === 0) return;

    const currentEl = focusables[Math.min(this.gpFocusIdx, focusables.length - 1)];

    // If a range slider is focused, D-Pad Left/Right adjusts its value smoothly
    if (currentEl instanceof HTMLInputElement && currentEl.type === 'range' && nav.moveX !== 0) {
      const step = Math.max(1, Math.round((Number(currentEl.max) - Number(currentEl.min)) / 20));
      const nextVal = Math.max(
        Number(currentEl.min),
        Math.min(Number(currentEl.max), Number(currentEl.value) + nav.moveX * step),
      );
      currentEl.value = String(nextVal);
      currentEl.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    if (nav.moveY !== 0 || nav.moveX !== 0) {
      const delta = nav.moveY !== 0 ? nav.moveY : nav.moveX;
      this.gpFocusIdx = (this.gpFocusIdx + delta + focusables.length) % focusables.length;
      const target = focusables[this.gpFocusIdx];
      this.applyGamepadFocus(target);
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      this.actions.onUiClick();
    } else if (this.touchControls.isGamepadConnected()) {
      this.applyGamepadFocus(currentEl);
    }

    if (nav.confirm) {
      if (currentEl instanceof HTMLButtonElement) {
        currentEl.click();
      }
    }
  }

  private getActiveUiContainer(): HTMLElement | null {
    if (this.modalOpen === 'SETTINGS') return this.settingsModal;
    if (this.modalOpen === 'CONTROLS') return this.controlsModal;
    if (this.screen === 'MAIN_MENU') return this.mainMenuEl;
    if (this.screen === 'STAGE_SELECT') return this.stageSelectEl;
    if (this.screen === 'PAUSE_MENU') return this.pauseMenuEl;
    if (this.screen === 'UPGRADE') return this.upgradeEl;
    if (this.screen === 'RESULT') return this.resultEl;
    return null;
  }

  private clearGamepadFocus(): void {
    this.root.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  }

  private applyGamepadFocus(el: HTMLElement): void {
    this.clearGamepadFocus();
    el.classList.add('gp-focus');
  }

  private renderControlsModal(): void {
    const tab = this.activeCtrlTab;
    let body = '';
    if (tab === 'TOUCH') {
      body = `
        <div class="controls-grid">
          <div class="ctrl-head">TOUCH FLIGHT GUIDE</div>
          <div>LEFT STICK</div><div>DRAG ANYWHERE LEFT TO STEER</div>
          <div>THR+ / THR-</div><div>INCREASE / REDUCE THROTTLE</div>
          <div>FIRE (HOLD)</div><div>TWIN BLASTER CANNON</div>
          <div>MSL (TAP)</div><div>FIRE LOCK-ON MISSILE</div>
          <div>BST (HOLD)</div><div>AFTERBURNER BOOST</div>
          <div>DRF (HOLD)</div><div>HIGH-G DRIFT TURN</div>
          <div>ROLL (TAP)</div><div>4-WAY ROLL / LOOP &amp; DODGE</div>
          <div>EMP (TAP)</div><div>SHOCKWAVE DISABLE PULSE</div>
          <div>1P / 3P</div><div>SWITCH COCKPIT / CHASE VIEW</div>
          <div>BAL/WPN/SHD/ENG</div><div>POWER ALLOCATION (3D IN 1P)</div>
        </div>
      `;
    } else if (tab === 'GAMEPAD') {
      body = `
        <div class="controls-grid">
          <div class="ctrl-head">XBOX CONTROLLER GUIDE</div>
          <div>LEFT STICK</div><div>STEER YAW / PITCH</div>
          <div>L3 (PRESS LS)</div><div>SWITCH 1P / 3P CAMERA</div>
          <div>RIGHT STICK Y</div><div>THROTTLE + / -</div>
          <div>RT (HOLD)</div><div>FIRE BLASTER CANNON</div>
          <div>RB (TAP)</div><div>FIRE LOCK-ON MISSILE</div>
          <div>LT (HOLD)</div><div>AFTERBURNER BOOST</div>
          <div>LB (HOLD)</div><div>HIGH-G DRIFT TURN</div>
          <div>A (TAP)</div><div>4-WAY ROLL / LOOP &amp; DODGE</div>
          <div>B (HOLD)</div><div>AIRBRAKE (THR-)</div>
          <div>X / Y</div><div>EMP PULSE / 1P-3P VIEW</div>
          <div>D-PAD ↑→↓←</div><div>BAL / WPN / SHD / ENG</div>
          <div>MENU</div><div>PAUSE / RESUME</div>
        </div>
      `;
    } else {
      body = `
        <div class="controls-grid">
          <div class="ctrl-head">KEYBOARD GUIDE</div>
          <div>WASD / ARROWS</div><div>STEER YAW / PITCH</div>
          <div>E / Q</div><div>THROTTLE + / -</div>
          <div>SPACE (HOLD)</div><div>FIRE BLASTER CANNON</div>
          <div>F (TAP)</div><div>FIRE LOCK-ON MISSILE</div>
          <div>SHIFT (HOLD)</div><div>AFTERBURNER BOOST</div>
          <div>X (HOLD)</div><div>HIGH-G DRIFT TURN</div>
          <div>R (TAP)</div><div>4-WAY ROLL / LOOP &amp; DODGE</div>
          <div>G (TAP)</div><div>EMP PULSE</div>
          <div>V / C</div><div>SWITCH 1P / 3P CAMERA</div>
          <div>1 / 2 / 3 / 4</div><div>BAL / WPN / SHD / ENG</div>
          <div>ESC / P / M</div><div>PAUSE / MUTE AUDIO</div>
        </div>
      `;
    }

    this.controlsModal.innerHTML = `
      <div class="panel modal-panel">
        <h2 class="panel-title">FLIGHT CONTROLS</h2>
        <div class="ctrl-tabs">
          <button type="button" class="ctrl-tab ${tab === 'TOUCH' ? 'active' : ''}" data-tab="TOUCH">TOUCH</button>
          <button type="button" class="ctrl-tab ${tab === 'GAMEPAD' ? 'active' : ''}" data-tab="GAMEPAD">GAMEPAD</button>
          <button type="button" class="ctrl-tab ${tab === 'KEYBOARD' ? 'active' : ''}" data-tab="KEYBOARD">KEYBOARD</button>
        </div>
        ${body}
        <button type="button" class="tac-btn primary" data-close>CLOSE</button>
      </div>
    `;

    this.controlsModal.querySelectorAll('button[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        this.activeCtrlTab = (btn as HTMLButtonElement).dataset.tab as 'TOUCH' | 'GAMEPAD' | 'KEYBOARD';
        this.renderControlsModal();
      });
    });

    this.controlsModal.querySelector('[data-close]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.openModal('NONE');
    });
  }

  private syncControlHints(): void {
    const dev = this.touchControls.getActiveDevice();
    const show = this.screen === 'IN_GAME_HUD' && dev === 'gamepad';
    this.controlHintsEl.classList.toggle('hidden', !show);
    if (!show) return;
    this.controlHintsEl.textContent =
      'LS STEER · L3/Y VIEW · RS THR · RT FIRE · RB MSL · LT BST · LB DRF · A ROLL · X EMP · D-PAD PWR';
  }

  public setScreen(screen: GameScreen): void {
    this.screen = screen;
    this.modalOpen = 'NONE';
    this.settingsModal.classList.add('hidden');
    this.controlsModal.classList.add('hidden');

    this.bootEl.classList.toggle('hidden', screen !== 'BOOT');
    this.mainMenuEl.classList.toggle('hidden', screen !== 'MAIN_MENU');
    this.stageSelectEl.classList.toggle('hidden', screen !== 'STAGE_SELECT');
    this.pauseMenuEl.classList.toggle('hidden', screen !== 'PAUSE_MENU');
    this.upgradeEl.classList.toggle('hidden', screen !== 'UPGRADE');
    this.resultEl.classList.toggle('hidden', screen !== 'RESULT');

    const inGame = screen === 'IN_GAME_HUD';
    const showUtility = screen === 'MAIN_MENU' || screen === 'PAUSE_MENU';
    this.audioBtn.classList.toggle('hidden', !showUtility);
    this.fsBtn.classList.toggle('hidden', !showUtility);
    this.touchControls.setVisible(inGame);
    this.flightModeBtn.classList.toggle('hidden', !inGame);
    this.levelBtn.classList.toggle('hidden', !inGame);
    this.pauseBtn.classList.toggle('hidden', !inGame);
    this.devBtn.classList.toggle('hidden', !inGame);
    this.hudStats.classList.toggle('hidden', !inGame);
    this.versionBadge.classList.toggle('hidden', screen !== 'MAIN_MENU' && screen !== 'STAGE_SELECT');
    this.cacheBtn.classList.toggle('hidden', screen !== 'MAIN_MENU');
    this.syncControlHints();
    if (!inGame) {
      this.devOpen = false;
      this.devDrawer.classList.add('hidden');
      this.devBtn.classList.remove('active');
    }
  }

  private getUpgradeIconSvg(id: UpgradeId): string {
    switch (id) {
      case 'rapid_blaster':
        // Twin blaster bolts + muzzle flare (16x16 pixel grid)
        return `<svg class="upgrade-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="2" y="10" width="3" height="4" fill="#5b6d85"/>
          <rect x="11" y="10" width="3" height="4" fill="#5b6d85"/>
          <rect x="3" y="2" width="1" height="8" fill="#52ff9b"/>
          <rect x="2" y="4" width="3" height="4" fill="#52ff9b"/>
          <rect x="3" y="4" width="1" height="4" fill="#ffffff"/>
          <rect x="12" y="2" width="1" height="8" fill="#52ff9b"/>
          <rect x="11" y="4" width="3" height="4" fill="#52ff9b"/>
          <rect x="12" y="4" width="1" height="4" fill="#ffffff"/>
          <rect x="7" y="1" width="2" height="9" fill="#52ff9b"/>
          <rect x="7" y="3" width="2" height="5" fill="#ffffff"/>
        </svg>`;
      case 'overcharged_shield':
        // Glowing hex energy shield + plus core
        return `<svg class="upgrade-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="4" y="1" width="8" height="2" fill="#48e5ff"/>
          <rect x="2" y="3" width="12" height="7" fill="#133d5c"/>
          <rect x="2" y="3" width="2" height="7" fill="#48e5ff"/>
          <rect x="12" y="3" width="2" height="7" fill="#48e5ff"/>
          <rect x="4" y="10" width="8" height="2" fill="#133d5c"/>
          <rect x="3" y="10" width="2" height="2" fill="#48e5ff"/>
          <rect x="11" y="10" width="2" height="2" fill="#48e5ff"/>
          <rect x="5" y="12" width="6" height="2" fill="#48e5ff"/>
          <rect x="7" y="14" width="2" height="1" fill="#48e5ff"/>
          <rect x="7" y="4" width="2" height="6" fill="#ffffff"/>
          <rect x="5" y="6" width="6" height="2" fill="#ffffff"/>
        </svg>`;
      case 'extra_missiles':
        // Twin red-tipped homing missiles with exhaust
        return `<svg class="upgrade-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="4" y="1" width="2" height="2" fill="#ff4d5e"/>
          <rect x="3" y="3" width="4" height="7" fill="#d8e2f0"/>
          <rect x="2" y="8" width="6" height="2" fill="#ffbe3b"/>
          <rect x="4" y="10" width="2" height="3" fill="#ff9f43"/>
          <rect x="4" y="13" width="2" height="2" fill="#fff2c2"/>
          <rect x="10" y="2" width="2" height="2" fill="#ff4d5e"/>
          <rect x="9" y="4" width="4" height="7" fill="#d8e2f0"/>
          <rect x="8" y="9" width="6" height="2" fill="#ffbe3b"/>
          <rect x="10" y="11" width="2" height="2" fill="#ff9f43"/>
          <rect x="10" y="13" width="2" height="2" fill="#fff2c2"/>
        </svg>`;
      case 'vector_thrusters':
        // Afterburner twin chevron jet + bright exhaust
        return `<svg class="upgrade-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="7" y="1" width="2" height="2" fill="#ff9f43"/>
          <rect x="5" y="3" width="6" height="2" fill="#ff9f43"/>
          <rect x="3" y="5" width="3" height="2" fill="#ff9f43"/>
          <rect x="10" y="5" width="3" height="2" fill="#ff9f43"/>
          <rect x="7" y="6" width="2" height="2" fill="#ffd166"/>
          <rect x="5" y="8" width="6" height="2" fill="#ffd166"/>
          <rect x="3" y="10" width="3" height="2" fill="#ffd166"/>
          <rect x="10" y="10" width="3" height="2" fill="#ffd166"/>
          <rect x="6" y="12" width="4" height="2" fill="#ffffff"/>
          <rect x="7" y="14" width="2" height="1" fill="#48e5ff"/>
        </svg>`;
      case 'emp_amplifier':
        // Purple EMP shockwave ring + lightning bolt
        return `<svg class="upgrade-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="5" y="1" width="6" height="1" fill="#c084fc"/>
          <rect x="2" y="3" width="2" height="2" fill="#c084fc"/>
          <rect x="12" y="3" width="2" height="2" fill="#c084fc"/>
          <rect x="1" y="5" width="1" height="6" fill="#c084fc"/>
          <rect x="14" y="5" width="1" height="6" fill="#c084fc"/>
          <rect x="2" y="11" width="2" height="2" fill="#c084fc"/>
          <rect x="12" y="11" width="2" height="2" fill="#c084fc"/>
          <rect x="5" y="14" width="6" height="1" fill="#c084fc"/>
          <rect x="8" y="3" width="3" height="2" fill="#ffffff"/>
          <rect x="6" y="5" width="4" height="2" fill="#ffffff"/>
          <rect x="5" y="7" width="6" height="2" fill="#e9d5ff"/>
          <rect x="7" y="9" width="3" height="2" fill="#ffffff"/>
          <rect x="6" y="11" width="2" height="2" fill="#ffffff"/>
        </svg>`;
    }
  }

  public showUpgrades(completedWave: number): void {
    // Pick 3 random upgrades from UPGRADE_POOL
    const shuffled = [...UPGRADE_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
    const cardsHtml = shuffled
      .map(
        (u: UpgradeOption) => `
          <button type="button" class="upgrade-card" data-upgrade="${u.id}" style="background: ${u.accent}">
            <div class="upgrade-icon-wrap" style="background: ${u.accent}">${this.getUpgradeIconSvg(u.id)}</div>
            <strong style="color: ${u.accent}">${u.title}</strong>
            <span>${u.desc}</span>
          </button>
        `,
      )
      .join('');

    this.upgradeEl.innerHTML = `
      <div class="panel upgrade-panel">
        <div class="title-tag">WAVE ${completedWave} CLEARED</div>
        <h2 class="panel-title">SELECT UPGRADE</h2>
        <div class="upgrade-cards">${cardsHtml}</div>
      </div>
    `;
    this.upgradeEl.querySelectorAll('button[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLButtonElement).dataset.upgrade as UpgradeId;
        this.actions.onUnlockAudio();
        this.actions.onPickUpgrade(id);
      });
    });
    this.setScreen('UPGRADE');
  }

  public showResult(data: ResultData): void {
    const mins = Math.floor(data.elapsed / 60);
    const secs = Math.floor(data.elapsed % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.resultEl.innerHTML = `
      <div class="panel menu-panel">
        <h2 class="panel-title ${data.victory ? 'win-text' : 'loss-text'}">
          ${data.victory ? 'VICTORY' : 'HULL BREACHED'}
        </h2>
        <div class="result-stats">
          <div><span>SCORE</span><strong>${data.score}${data.isNewBest ? ' ★' : ''}</strong></div>
          <div><span>BEST</span><strong>${data.highScore}</strong></div>
          <div><span>KILLS</span><strong>${data.kills}</strong></div>
          <div><span>WAVE</span><strong>${data.wave} / ${data.maxWaves}</strong></div>
          <div><span>TIME</span><strong>${timeStr}</strong></div>
        </div>
        <div class="menu-buttons">
          <button type="button" class="tac-btn primary" data-action="retry">RETRY</button>
          <button type="button" class="tac-btn" data-action="menu">MAIN MENU</button>
        </div>
      </div>
    `;
    this.resultEl.querySelector('[data-action="retry"]')?.addEventListener('click', () => {
      this.actions.onRestart();
    });
    this.resultEl.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.actions.onMainMenu();
    });
    this.setScreen('RESULT');
  }

  public updateHud(snap: HudSnapshot): void {
    if (this.screen !== 'IN_GAME_HUD') return;
    this.touchControls.updateFromSnapshot(snap);
    this.syncControlHints();
    const inCockpit = snap.viewBlend < 0.5;
    this.hudStats.classList.toggle('hidden', inCockpit);
    if (!inCockpit) {
      this.hudStats.textContent = `W${snap.wave}/${snap.maxWaves} · TGT ${snap.enemiesRemaining} · K ${snap.kills}`;
    }
  }

  public tickToast(dt: number): void {
    if (this.fsFallbackTimer > 0) {
      this.fsFallbackTimer = Math.max(0, this.fsFallbackTimer - dt);
      if (this.fsFallbackTimer === 0) {
        this.toastEl.classList.add('hidden');
      }
    }
  }

  public isModalOpen(): boolean {
    return this.modalOpen !== 'NONE';
  }

  public closeModal(): void {
    this.openModal('NONE');
  }

  private openModal(modal: 'NONE' | 'SETTINGS' | 'CONTROLS'): void {
    this.modalOpen = modal;
    this.settingsModal.classList.toggle('hidden', modal !== 'SETTINGS');
    this.controlsModal.classList.toggle('hidden', modal !== 'CONTROLS');
  }

  private syncUtilityIcons(): void {
    this.audioBtn.textContent = this.settings.muted ? 'SFX OFF' : 'SFX ON';
    this.audioBtn.classList.toggle('muted', this.settings.muted);
    const fsActive = Boolean(
      document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement,
    );
    this.fsBtn.textContent = fsActive ? 'EXIT FS' : 'FULL';
    this.flightModeBtn.textContent = this.settings.flightMode === 'expert' ? 'EXPERT' : 'NOVICE';
    this.flightModeBtn.classList.toggle('active', this.settings.flightMode === 'expert');
  }

  private renderSettingsModal(): void {
    const prevList = this.settingsModal.querySelector('.settings-list') as HTMLElement | null;
    const savedScroll = prevList ? prevList.scrollTop : 0;
    const s = this.settings;
    this.settingsModal.innerHTML = `
      <div class="panel modal-panel">
        <h2 class="panel-title">SETTINGS</h2>
        <div class="settings-list">
          <label class="setting-row">
            <span>VOLUME (${Math.round(s.volume * 100)}%)</span>
            <input type="range" min="0" max="100" value="${Math.round(s.volume * 100)}" data-key="volume" />
          </label>
          <div class="setting-row">
            <span>AUDIO</span>
            <button type="button" class="toggle-btn ${s.muted ? '' : 'on'}" data-toggle="muted">
              ${s.muted ? 'MUTED' : 'ON'}
            </button>
          </div>
          <div class="setting-row">
            <span>RESOLUTION</span>
            <button type="button" class="toggle-btn on" data-toggle="resolution">
              ${s.resolution === 'native' ? 'NATIVE' : s.resolution === '1080p' ? '1920x1080' : '1280x720'}
            </button>
          </div>
          <div class="setting-row">
            <span>ANTI-ALIASING</span>
            <button type="button" class="toggle-btn ${s.antialias ? 'on' : ''}" data-toggle="antialias">
              ${s.antialias ? 'MSAA 4X' : 'OFF'}
            </button>
          </div>
          <div class="setting-row">
            <span>RETRO DITHER</span>
            <button type="button" class="toggle-btn ${s.dither ? 'on' : ''}" data-toggle="dither">
              ${s.dither ? 'ON' : 'OFF'}
            </button>
          </div>
          <label class="setting-row">
            <span>BRIGHTNESS (${Math.round(s.brightness * 100)}%)</span>
            <input type="range" min="80" max="180" value="${Math.round(s.brightness * 100)}" data-key="brightness" />
          </label>
          <label class="setting-row">
            <span>FOV (${Math.round(s.fov)}°)</span>
            <input type="range" min="50" max="100" value="${Math.round(s.fov)}" data-key="fov" />
          </label>
          <div class="setting-row">
            <span>SPACE DUST</span>
            <button type="button" class="toggle-btn ${s.dust ? 'on' : ''}" data-toggle="dust">
              ${s.dust ? 'ON' : 'OFF'}
            </button>
          </div>
          <div class="setting-row">
            <span>SPACE FOG</span>
            <button type="button" class="toggle-btn ${s.fog ? 'on' : ''}" data-toggle="fog">
              ${s.fog ? 'ON' : 'OFF'}
            </button>
          </div>
          <div class="setting-row">
            <span>SHADOWS</span>
            <button type="button" class="toggle-btn ${s.shadows ? 'on' : ''}" data-toggle="shadows">
              ${s.shadows ? 'ON' : 'OFF'}
            </button>
          </div>
          <label class="setting-row">
            <span>SENSITIVITY (${s.sensitivity.toFixed(1)})</span>
            <input type="range" min="40" max="200" value="${Math.round(s.sensitivity * 100)}" data-key="sensitivity" />
          </label>
          <div class="setting-row">
            <span>INVERT Y</span>
            <button type="button" class="toggle-btn ${s.invertY ? 'on' : ''}" data-toggle="invertY">
              ${s.invertY ? 'ON' : 'OFF'}
            </button>
          </div>
          <label class="setting-row">
            <span>UI SCALE (${Math.round(s.uiScale * 100)}%)</span>
            <input type="range" min="75" max="125" value="${Math.round(s.uiScale * 100)}" data-key="uiScale" />
          </label>
          <div class="setting-row">
            <span>INPUT MODE</span>
            <button type="button" class="toggle-btn on" data-toggle="inputMode">
              ${s.inputMode.toUpperCase()}
            </button>
          </div>
          <div class="setting-row">
            <span>AUTO 3P ON ROLL</span>
            <button type="button" class="toggle-btn ${s.autoChaseOnRoll ? 'on' : ''}" data-toggle="autoChaseOnRoll">
              ${s.autoChaseOnRoll ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
        <button type="button" class="tac-btn primary" data-close>DONE</button>
      </div>
    `;

    const newList = this.settingsModal.querySelector('.settings-list') as HTMLElement | null;
    if (newList && savedScroll > 0) {
      newList.scrollTop = savedScroll;
    }

    this.settingsModal.querySelector('[data-key="volume"]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.settings.volume = val;
      const label = (e.target as HTMLElement).previousElementSibling;
      if (label) label.textContent = `VOLUME (${Math.round(val * 100)}%)`;
      this.actions.onSettingsChange({ ...this.settings }, true);
    });

    this.settingsModal.querySelector('[data-key="brightness"]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.settings.brightness = val;
      const label = (e.target as HTMLElement).previousElementSibling;
      if (label) label.textContent = `BRIGHTNESS (${Math.round(val * 100)}%)`;
      this.actions.onSettingsChange({ ...this.settings }, true);
    });

    this.settingsModal.querySelector('[data-key="fov"]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.settings.fov = val;
      const label = (e.target as HTMLElement).previousElementSibling;
      if (label) label.textContent = `FOV (${Math.round(val)}°)`;
      this.actions.onSettingsChange({ ...this.settings }, true);
    });

    this.settingsModal.querySelector('[data-key="uiScale"]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.settings.uiScale = Number(val.toFixed(2));
      const label = (e.target as HTMLElement).previousElementSibling;
      if (label) label.textContent = `UI SCALE (${Math.round(val * 100)}%)`;
      this.actions.onSettingsChange({ ...this.settings }, true);
    });

    this.settingsModal.querySelector('[data-key="sensitivity"]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value) / 100;
      this.settings.sensitivity = val;
      const label = (e.target as HTMLElement).previousElementSibling;
      if (label) label.textContent = `SENSITIVITY (${val.toFixed(1)})`;
      this.actions.onSettingsChange({ ...this.settings }, true);
    });

    this.settingsModal.querySelectorAll('button[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.actions.onUiClick();
        const key = (btn as HTMLButtonElement).dataset.toggle;
        if (key === 'muted') this.settings.muted = !this.settings.muted;
        if (key === 'resolution') {
          this.settings.resolution =
            this.settings.resolution === 'native'
              ? '1080p'
              : this.settings.resolution === '1080p'
                ? '720p'
                : 'native';
        }
        if (key === 'antialias') this.settings.antialias = !this.settings.antialias;
        if (key === 'dither') this.settings.dither = !this.settings.dither;
        if (key === 'dust') this.settings.dust = !this.settings.dust;
        if (key === 'fog') this.settings.fog = !this.settings.fog;
        if (key === 'shadows') this.settings.shadows = !this.settings.shadows;
        if (key === 'invertY') this.settings.invertY = !this.settings.invertY;
        if (key === 'inputMode') {
          this.settings.inputMode = this.settings.inputMode === 'touch' ? 'gamepad' : 'touch';
        }
        if (key === 'flightMode') {
          this.settings.flightMode = this.settings.flightMode === 'novice' ? 'expert' : 'novice';
        }
        if (key === 'autoChaseOnRoll') {
          this.settings.autoChaseOnRoll = !this.settings.autoChaseOnRoll;
        }
        this.actions.onSettingsChange({ ...this.settings }, false);
      });
    });

    this.settingsModal.querySelector('[data-close]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.openModal('NONE');
    });
  }

  private async toggleFullscreen(): Promise<void> {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else {
        this.showToast('FULLSCREEN NOT SUPPORTED');
      }
    } catch {
      this.showToast('FULLSCREEN UNAVAILABLE');
    }
    this.syncUtilityIcons();
  }

  public toggleDevPanel(): void {
    if (this.screen !== 'IN_GAME_HUD') return;
    this.devOpen = !this.devOpen;
    this.devBtn.classList.toggle('active', this.devOpen);
    this.devDrawer.classList.toggle('hidden', !this.devOpen);
    if (this.devOpen) {
      this.renderDevDrawer();
    }
  }

  private renderDevDrawer(): void {
    const god = this.actions.dev.isGodMode();
    this.devDrawer.innerHTML = `
      <div class="dev-title">DEV CONSOLE</div>
      <div class="dev-row">
        <button type="button" class="dev-btn ${god ? 'on' : ''}" data-dev="god">
          GOD: ${god ? 'ON' : 'OFF'}
        </button>
        <button type="button" class="dev-btn" data-dev="refill">REFILL</button>
      </div>
      <div class="dev-row">
        <button type="button" class="dev-btn" data-dev="killall">KILL ALL</button>
        <button type="button" class="dev-btn" data-dev="upgrade">UPGRADE</button>
      </div>
      <div class="dev-sub">JUMP WAVE</div>
      <div class="dev-row">
        <button type="button" class="dev-btn" data-dev="w1">W1</button>
        <button type="button" class="dev-btn" data-dev="w2">W2</button>
        <button type="button" class="dev-btn" data-dev="w3">W3</button>
        <button type="button" class="dev-btn" data-dev="w4">W4</button>
        <button type="button" class="dev-btn" data-dev="w5">W5</button>
      </div>
      <div class="dev-sub">JUMP BOSS</div>
      <div class="dev-row">
        <button type="button" class="dev-btn" data-dev="b1">SHD</button>
        <button type="button" class="dev-btn" data-dev="b2">TUR</button>
        <button type="button" class="dev-btn" data-dev="b3">CORE</button>
      </div>
      <div class="dev-sub">VISUALS (${Math.round(this.settings.brightness * 100)}%)</div>
      <div class="dev-row">
        <button type="button" class="dev-btn" data-dev="br-dn">BRT-</button>
        <button type="button" class="dev-btn" data-dev="br-up">BRT+</button>
        <button type="button" class="dev-btn ${this.settings.dust ? 'on' : ''}" data-dev="dust">
          DUST
        </button>
        <button type="button" class="dev-btn ${this.settings.fog ? 'on' : ''}" data-dev="fog">
          FOG
        </button>
      </div>
      <div class="dev-sub">QUICK</div>
      <div class="dev-row">
        <button type="button" class="dev-btn" data-dev="view">1P/3P</button>
        <button type="button" class="dev-btn" data-dev="win">WIN</button>
        <button type="button" class="dev-btn" data-dev="lose">LOSE</button>
      </div>
    `;

    this.devDrawer.querySelectorAll('button[data-dev]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const act = (btn as HTMLButtonElement).dataset.dev;
        if (act === 'god') {
          this.actions.dev.onToggleGodMode();
          this.renderDevDrawer();
        } else if (act === 'refill') {
          this.actions.dev.onRefillAll();
        } else if (act === 'killall') {
          this.actions.dev.onKillAll();
        } else if (act === 'upgrade') {
          this.toggleDevPanel();
          this.actions.dev.onTriggerUpgrade();
        } else if (act === 'w1') {
          this.actions.dev.onJumpWave(1);
        } else if (act === 'w2') {
          this.actions.dev.onJumpWave(2);
        } else if (act === 'w3') {
          this.actions.dev.onJumpWave(3);
        } else if (act === 'w4') {
          this.actions.dev.onJumpWave(4);
        } else if (act === 'w5') {
          this.actions.dev.onJumpWave(5);
        } else if (act === 'b1') {
          this.actions.dev.onJumpBoss('SHIELD_DOMES');
        } else if (act === 'b2') {
          this.actions.dev.onJumpBoss('TURRETS');
        } else if (act === 'b3') {
          this.actions.dev.onJumpBoss('REACTOR_CORE');
        } else if (act === 'br-dn') {
          this.settings.brightness = Math.max(0.8, Number((this.settings.brightness - 0.1).toFixed(2)));
          this.actions.onSettingsChange({ ...this.settings });
          this.renderDevDrawer();
        } else if (act === 'br-up') {
          this.settings.brightness = Math.min(1.8, Number((this.settings.brightness + 0.1).toFixed(2)));
          this.actions.onSettingsChange({ ...this.settings });
          this.renderDevDrawer();
        } else if (act === 'dust') {
          this.settings.dust = !this.settings.dust;
          this.actions.onSettingsChange({ ...this.settings });
          this.renderDevDrawer();
        } else if (act === 'fog') {
          this.settings.fog = !this.settings.fog;
          this.actions.onSettingsChange({ ...this.settings });
          this.renderDevDrawer();
        } else if (act === 'view') {
          this.actions.dev.onToggleView();
        } else if (act === 'win') {
          this.actions.dev.onFinish(true);
        } else if (act === 'lose') {
          this.actions.dev.onFinish(false);
        }
      });
    });
  }

  private async clearCacheAndReload(): Promise<void> {
    this.showToast('CLEARING CACHE...');
    try {
      localStorage.removeItem('starward_squadron_settings_v1');
      localStorage.removeItem('starward_squadron_highscore_v1');
    } catch {
      // ignore storage failures
    }
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // ignore cache API failures
    }
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  }

  private showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    this.fsFallbackTimer = 2.4;
  }
}
