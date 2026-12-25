import type { ControlInput, EnergyPreset, HudSnapshot, InputMode } from '../config/types';

export class TouchControls {
  public readonly element: HTMLDivElement;

  private readonly input: ControlInput = {
    yaw: 0,
    pitch: 0,
    throttleDelta: 0,
    fire: false,
    boost: false,
    drift: false,
    rollPressed: false,
    missilePressed: false,
    empPressed: false,
    viewTogglePressed: false,
    energySelect: null,
  };

  // Multi-touch joystick state
  private stickPointerId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickYaw = 0;
  private stickPitch = 0;
  private readonly stickKnob: HTMLDivElement;
  private readonly stickBase: HTMLDivElement;

  // Hold button states
  private touchFire = false;
  private touchBoost = false;
  private touchDrift = false;
  private touchThrUp = false;
  private touchThrDown = false;

  // Keyboard fallback states
  private readonly keys = new Set<string>();

  // Xbox standard gamepad state
  private inputMode: InputMode = 'auto';
  private activeDevice: 'touch' | 'gamepad' | 'keyboard' = 'touch';
  private prevButtons: boolean[] = [];
  private pausePressed = false;
  private onDeviceChange: ((device: 'touch' | 'gamepad' | 'keyboard') => void) | null = null;

  // Dynamic UI refs
  private readonly mslBtn: HTMLButtonElement;
  private readonly empBtn: HTMLButtonElement;
  private readonly rollBtn: HTMLButtonElement;
  private readonly viewBtn: HTMLButtonElement;
  private readonly energyStrip: HTMLDivElement;
  private readonly energyButtons: Record<EnergyPreset, HTMLButtonElement>;

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'touch-controls hidden';

    // Left virtual stick zone
    const stickZone = document.createElement('div');
    stickZone.className = 'stick-zone';
    this.stickBase = document.createElement('div');
    this.stickBase.className = 'stick-base';
    this.stickKnob = document.createElement('div');
    this.stickKnob.className = 'stick-knob';
    this.stickBase.appendChild(this.stickKnob);
    stickZone.appendChild(this.stickBase);
    this.element.appendChild(stickZone);

    // Throttle micro-controls (left-mid edge)
    const thrGroup = document.createElement('div');
    thrGroup.className = 'throttle-group';
    const thrUp = this.makeHoldBtn('THR+', 'btn-mini', (v) => {
      this.touchThrUp = v;
    });
    const thrDown = this.makeHoldBtn('THR-', 'btn-mini', (v) => {
      this.touchThrDown = v;
    });
    thrGroup.append(thrUp, thrDown);
    this.element.appendChild(thrGroup);

    // Bottom-center one-tap energy allocation strip (shown in 3P; 1P uses 3D cockpit panel switches)
    const energyStrip = document.createElement('div');
    energyStrip.className = 'energy-strip';
    this.energyStrip = energyStrip;
    const presets: EnergyPreset[] = ['BAL', 'WPN', 'SHD', 'ENG'];
    this.energyButtons = {} as Record<EnergyPreset, HTMLButtonElement>;
    for (const p of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'energy-btn';
      btn.textContent = p;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.input.energySelect = p;
      });
      this.energyButtons[p] = btn;
      energyStrip.appendChild(btn);
    }
    this.element.appendChild(energyStrip);

    // Right-side action cluster
    const actions = document.createElement('div');
    actions.className = 'action-cluster';

    const fireBtn = this.makeHoldBtn('FIRE', 'btn-fire', (v) => {
      this.touchFire = v;
    });
    this.mslBtn = this.makeTapBtn('MSL 6', 'btn-act btn-msl', () => {
      this.input.missilePressed = true;
    });
    const boostBtn = this.makeHoldBtn('BST', 'btn-act btn-boost', (v) => {
      this.touchBoost = v;
    });
    const driftBtn = this.makeHoldBtn('DRF', 'btn-act btn-drift', (v) => {
      this.touchDrift = v;
    });
    this.rollBtn = this.makeTapBtn('ROLL', 'btn-act btn-roll', () => {
      this.input.rollPressed = true;
    });
    this.empBtn = this.makeTapBtn('EMP', 'btn-act btn-emp', () => {
      this.input.empPressed = true;
    });
    this.viewBtn = this.makeTapBtn('1P/3P', 'btn-act btn-view', () => {
      this.input.viewTogglePressed = true;
    });

    const rowTop = document.createElement('div');
    rowTop.className = 'action-row';
    rowTop.append(this.viewBtn, this.empBtn);

    const rowMid = document.createElement('div');
    rowMid.className = 'action-row';
    rowMid.append(this.rollBtn, this.mslBtn);

    const rowBot = document.createElement('div');
    rowBot.className = 'action-row';
    rowBot.append(driftBtn, boostBtn);

    actions.append(rowTop, rowMid, rowBot, fireBtn);
    this.element.appendChild(actions);

    // Joystick pointer listeners
    stickZone.addEventListener('pointerdown', this.onStickDown);
    window.addEventListener('pointermove', this.onStickMove);
    window.addEventListener('pointerup', this.onStickUp);
    window.addEventListener('pointercancel', this.onStickUp);

    // Keyboard fallback
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    // Auto-switch listeners for Xbox gamepad & touch
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    window.addEventListener('pointerdown', this.onAnyPointerDown, { passive: true });
  }

  public setDeviceChangeListener(cb: (device: 'touch' | 'gamepad' | 'keyboard') => void): void {
    this.onDeviceChange = cb;
  }

  public setInputMode(mode: InputMode): void {
    this.inputMode = mode;
    if (mode === 'touch') {
      this.setActiveDevice('touch', false);
    } else if (mode === 'gamepad') {
      this.setActiveDevice('gamepad', false);
    } else {
      this.setActiveDevice(this.findGamepad() ? 'gamepad' : 'touch', false);
    }
  }

  public getActiveDevice(): 'touch' | 'gamepad' | 'keyboard' {
    return this.activeDevice;
  }

  public isGamepadConnected(): boolean {
    return this.findGamepad() !== null;
  }

  public consumePausePressed(): boolean {
    const gp = this.findGamepad();
    if (gp && this.inputMode !== 'touch') {
      const pressed = Boolean(gp.buttons[9]?.pressed);
      const wasPressed = Boolean(this.prevButtons[9]);
      if (pressed && !wasPressed) {
        this.pausePressed = true;
      }
      // Keep pause edge synced even while paused
      this.prevButtons[9] = pressed;
    }
    const out = this.pausePressed;
    this.pausePressed = false;
    return out;
  }

  private setActiveDevice(device: 'touch' | 'gamepad' | 'keyboard', notify: boolean): void {
    const changed = this.activeDevice !== device;
    this.activeDevice = device;
    this.element.classList.toggle('gamepad-active', device === 'gamepad' || device === 'keyboard');
    if (changed && notify) {
      this.onDeviceChange?.(device);
    }
  }

  private findGamepad(): Gamepad | null {
    if (typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i += 1) {
      const gp = pads[i];
      if (gp && gp.connected) return gp;
    }
    return null;
  }

  private readonly onGamepadConnected = (): void => {
    if (this.inputMode === 'auto') {
      this.setActiveDevice('gamepad', true);
    }
  };

  private readonly onGamepadDisconnected = (): void => {
    if (this.inputMode === 'auto' && !this.findGamepad()) {
      this.setActiveDevice('touch', true);
    }
  };

  private readonly onAnyPointerDown = (e: PointerEvent): void => {
    if (this.inputMode === 'auto' && e.pointerType === 'touch' && this.activeDevice !== 'touch') {
      this.setActiveDevice('touch', true);
    }
  };

  public setVisible(visible: boolean): void {
    this.element.classList.toggle('hidden', !visible);
    if (!visible) {
      this.resetStates();
    }
  }

  public updateFromSnapshot(snap: HudSnapshot): void {
    this.mslBtn.textContent = `MSL ${snap.missiles}`;
    this.mslBtn.classList.toggle('depleted', snap.missiles <= 0);
    this.empBtn.classList.toggle('cooldown', !snap.empReady);
    this.rollBtn.classList.toggle('cooldown', snap.rollCooldownRatio > 0);
    this.viewBtn.textContent = snap.view === 'CHASE' ? '3P->1P' : '1P->3P';
    this.energyStrip.classList.toggle('hidden', snap.viewBlend < 0.5);

    (Object.keys(this.energyButtons) as EnergyPreset[]).forEach((p) => {
      this.energyButtons[p].classList.toggle('active', snap.energyPreset === p);
    });
  }

  public consumeInput(): ControlInput {
    // Combine touch + keyboard
    let keyYaw = 0;
    let keyPitch = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) keyYaw -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) keyYaw += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) keyPitch -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) keyPitch += 1;

    let thr = 0;
    if (this.touchThrUp || this.keys.has('KeyE')) thr += 1;
    if (this.touchThrDown || this.keys.has('KeyQ')) thr -= 1;

    let gpYaw = 0;
    let gpPitch = 0;
    let gpThr = 0;
    let gpFire = false;
    let gpBoost = false;
    let gpDrift = false;

    const gp = this.inputMode !== 'touch' ? this.findGamepad() : null;
    if (gp) {
      const dead = 0.14;
      const axX = gp.axes[0] ?? 0;
      const axY = gp.axes[1] ?? 0;
      const rsY = gp.axes[3] ?? 0;

      if (Math.abs(axX) > dead) {
        gpYaw = (Math.abs(axX) - dead) / (1 - dead) * Math.sign(axX);
      }
      if (Math.abs(axY) > dead) {
        gpPitch = (Math.abs(axY) - dead) / (1 - dead) * Math.sign(axY);
      }
      if (Math.abs(rsY) > dead) {
        gpThr = -rsY;
      }

      const btn = (idx: number): boolean => Boolean(gp.buttons[idx]?.pressed);
      const val = (idx: number): number => gp.buttons[idx]?.value ?? 0;
      const tapped = (idx: number): boolean => btn(idx) && !this.prevButtons[idx];

      gpFire = val(7) > 0.25 || btn(7); // RT: Fire
      gpBoost = val(6) > 0.25 || btn(6); // LT: Boost
      gpDrift = btn(4); // LB: Drift / High-G
      if (btn(1)) gpThr -= 1; // B: Airbrake (throttle down)

      if (tapped(5)) this.input.missilePressed = true; // RB: Missile
      if (tapped(0)) this.input.rollPressed = true; // A: 4-way Roll / Loop
      if (tapped(2)) this.input.empPressed = true; // X: EMP
      if (tapped(3) || tapped(10)) this.input.viewTogglePressed = true; // Y / L3: 1P/3P
      if (tapped(9)) this.pausePressed = true; // Menu: Pause

      // D-Pad Power Allocation (Up: BAL, Right: WPN, Down: SHD, Left: ENG)
      if (tapped(12)) this.input.energySelect = 'BAL';
      if (tapped(15)) this.input.energySelect = 'WPN';
      if (tapped(13)) this.input.energySelect = 'SHD';
      if (tapped(14)) this.input.energySelect = 'ENG';

      const anyActivity =
        Math.abs(gpYaw) > 0 ||
        Math.abs(gpPitch) > 0 ||
        Math.abs(gpThr) > 0 ||
        gpFire ||
        gpBoost ||
        gpDrift ||
        gp.buttons.some((b) => b.pressed);
      if (this.inputMode === 'auto' && anyActivity && this.activeDevice !== 'gamepad') {
        this.setActiveDevice('gamepad', true);
      }

      this.prevButtons = gp.buttons.map((b) => b.pressed);
    } else if (this.prevButtons.length > 0) {
      this.prevButtons = [];
    }

    this.input.yaw = Math.max(-1, Math.min(1, this.stickYaw + keyYaw + gpYaw));
    this.input.pitch = Math.max(-1, Math.min(1, this.stickPitch + keyPitch + gpPitch));
    this.input.throttleDelta = Math.max(-1, Math.min(1, thr + gpThr));
    this.input.fire = this.touchFire || this.keys.has('Space') || gpFire;
    this.input.boost =
      this.touchBoost || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || gpBoost;
    this.input.drift = this.touchDrift || this.keys.has('KeyX') || gpDrift;

    const snapshot: ControlInput = { ...this.input };

    // Reset one-shot triggers
    this.input.rollPressed = false;
    this.input.missilePressed = false;
    this.input.empPressed = false;
    this.input.viewTogglePressed = false;
    this.input.energySelect = null;

    return snapshot;
  }

  public resetStates(): void {
    this.stickPointerId = null;
    this.stickYaw = 0;
    this.stickPitch = 0;
    this.stickKnob.style.transform = 'translate(-50%, -50%)';
    this.touchFire = false;
    this.touchBoost = false;
    this.touchDrift = false;
    this.touchThrUp = false;
    this.touchThrDown = false;
    this.keys.clear();
  }

  private makeHoldBtn(
    label: string,
    className: string,
    onChange: (pressed: boolean) => void,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    const set = (v: boolean, e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      btn.classList.toggle('pressed', v);
      onChange(v);
    };
    btn.addEventListener('pointerdown', (e) => {
      btn.setPointerCapture(e.pointerId);
      set(true, e);
    });
    btn.addEventListener('pointerup', (e) => set(false, e));
    btn.addEventListener('pointercancel', (e) => set(false, e));
    btn.addEventListener('lostpointercapture', () => {
      btn.classList.remove('pressed');
      onChange(false);
    });
    return btn;
  }

  private makeTapBtn(
    label: string,
    className: string,
    onTap: () => void,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      btn.classList.add('pressed');
      onTap();
    });
    const clear = () => btn.classList.remove('pressed');
    btn.addEventListener('pointerup', clear);
    btn.addEventListener('pointercancel', clear);
    return btn;
  }

  private readonly onStickDown = (e: PointerEvent): void => {
    if (this.stickPointerId !== null) return;
    e.preventDefault();
    this.stickPointerId = e.pointerId;
    this.stickOriginX = e.clientX;
    this.stickOriginY = e.clientY;
    this.stickBase.style.left = `${e.clientX}px`;
    this.stickBase.style.top = `${e.clientY}px`;
    this.stickBase.style.position = 'fixed';
    this.stickBase.style.margin = '0';
    this.stickBase.style.transform = 'translate(-50%, -50%)';
    this.stickBase.classList.add('active');
    this.updateStick(e.clientX, e.clientY);
  };

  private readonly onStickMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.stickPointerId) return;
    e.preventDefault();
    this.updateStick(e.clientX, e.clientY);
  };

  private readonly onStickUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.stickPointerId) return;
    this.stickPointerId = null;
    this.stickYaw = 0;
    this.stickPitch = 0;
    this.stickKnob.style.transform = 'translate(-50%, -50%)';
    this.stickBase.classList.remove('active');
    this.stickBase.style.position = '';
    this.stickBase.style.left = '';
    this.stickBase.style.top = '';
    this.stickBase.style.margin = '';
    this.stickBase.style.transform = '';
  };

  private updateStick(clientX: number, clientY: number): void {
    const maxR = 46;
    const dx = clientX - this.stickOriginX;
    const dy = clientY - this.stickOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;

    const nx = ox / maxR;
    const ny = oy / maxR;
    const deadzone = 0.08;
    this.stickYaw = Math.abs(nx) < deadzone ? 0 : nx;
    this.stickPitch = Math.abs(ny) < deadzone ? 0 : ny;
    this.stickKnob.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.keys.add(e.code);
    if (
      this.inputMode === 'auto' &&
      this.activeDevice !== 'keyboard' &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
        e.code,
      )
    ) {
      this.setActiveDevice('keyboard', false);
    }

    if (e.code === 'KeyV' || e.code === 'KeyC') this.input.viewTogglePressed = true;
    if (e.code === 'KeyF') this.input.missilePressed = true;
    if (e.code === 'KeyR') this.input.rollPressed = true;
    if (e.code === 'KeyG') this.input.empPressed = true;
    if (e.code === 'Digit1') this.input.energySelect = 'BAL';
    if (e.code === 'Digit2') this.input.energySelect = 'WPN';
    if (e.code === 'Digit3') this.input.energySelect = 'SHD';
    if (e.code === 'Digit4') this.input.energySelect = 'ENG';
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };
}
