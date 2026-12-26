import { ENERGY_PRESETS, type HudSnapshot } from '../config/types';

export class HudRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  public clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  public render(snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Boost radial speed lines
    if (snap.boostActive) {
      this.drawSpeedLines();
    }

    // Shield hit vignette
    if (snap.shieldHitTimer > 0) {
      const alpha = Math.min(0.32, snap.shieldHitTimer * 0.95);
      ctx.strokeStyle = `rgba(77, 255, 136, ${alpha})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, this.width - 8, this.height - 8);
    }

    // Enemy & boss part markers + lead indicators
    this.drawMarkers(snap);

    // Center reticle & weapon heat bar (hidden during 3-2-1 launch countdown)
    if (!snap.countdownText) {
      this.drawReticle(snap);
    }

    // Incoming missile warning indicator
    if (snap.incomingMissile) {
      this.drawIncomingWarning(snap);
    }

    // Arena boundary / altitude / ground proximity warning (clean frameless Ace Combat HUD style)
    if (!snap.countdownText && snap.boundaryWarning) {
      const pulse = Math.sin(performance.now() * 0.018) > -0.25;
      if (pulse) {
        const isPullUp = snap.boundaryWarning === 'PULL UP';
        const warnCol = isPullUp ? '#ff3d4e' : '#ffc845';
        ctx.save();
        ctx.font = `700 ${Math.min(28, Math.max(18, Math.floor(this.width * 0.022)))}px "Chakra Petch", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const wy = this.height * (isPullUp ? 0.66 : 0.2);
        // Clean thin top & bottom HUD hairline bars only (no opaque box)
        ctx.strokeStyle = warnCol;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(this.width * 0.5 - 110, wy - 18);
        ctx.lineTo(this.width * 0.5 + 110, wy - 18);
        ctx.moveTo(this.width * 0.5 - 110, wy + 18);
        ctx.lineTo(this.width * 0.5 + 110, wy + 18);
        ctx.stroke();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.fillText(snap.boundaryWarning, this.width * 0.5 + 1.5, wy + 1.5);
        ctx.fillStyle = warnCol;
        ctx.fillText(snap.boundaryWarning, this.width * 0.5, wy);
        ctx.restore();
      }
    }

    // View-specific HUD overlay
    if (snap.viewBlend < 0.5) {
      this.drawCockpitHud(snap);
    } else {
      this.drawChaseHud(snap);
    }

    // Capital ship boss HP bar
    if (snap.bossStage !== 'NONE') {
      this.drawBossBar(snap);
    }

    // Wave / stage banner (hidden during initial 3-2-1 countdown)
    if (!snap.countdownText && snap.bannerTimer > 0 && snap.bannerText) {
      const isCleared = snap.bannerText.includes('CLEARED');
      const alpha = Math.min(1, snap.bannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (isCleared) {
        const fontSize = Math.min(44, Math.max(26, Math.floor(this.width * 0.036)));
        ctx.font = `700 ${fontSize}px "Chakra Petch", sans-serif`;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.fillText(snap.bannerText, this.width * 0.5 + 2, this.height * 0.42 + 2);
        ctx.fillStyle = '#4dff88';
        ctx.fillText(snap.bannerText, this.width * 0.5, this.height * 0.42);
      } else {
        ctx.font = '700 20px "Chakra Petch", sans-serif';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.fillText(snap.bannerText, this.width * 0.5 + 1.5, this.height * 0.24 + 1.5);
        ctx.fillStyle = '#b8ffd0';
        ctx.fillText(snap.bannerText, this.width * 0.5, this.height * 0.24);
      }
      ctx.restore();
    }

    // Smooth fade-in from pure black at launch
    if (snap.fadeAlpha > 0.005) {
      ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, snap.fadeAlpha)})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 3-2-1-GO! launch countdown overlay
    if (snap.countdownText) {
      const isGo = snap.countdownText === 'GO!';
      ctx.save();
      ctx.font = `700 ${isGo ? 56 : 72}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(snap.countdownText, this.width * 0.5 + 3, this.height * 0.44 + 3);
      ctx.fillStyle = isGo ? '#4dff88' : '#b8ffd0';
      ctx.fillText(snap.countdownText, this.width * 0.5, this.height * 0.44);

      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillStyle = '#4dff88';
      ctx.fillText(isGo ? 'ENGAGE HOSTILES' : 'LAUNCH SEQUENCE', this.width * 0.5, this.height * 0.44 + 50);
      ctx.restore();
    }
  }

  private drawSpeedLines(): void {
    const ctx = this.ctx;
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const maxR = Math.hypot(cx, cy);
    const t = performance.now() * 0.015;
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 255, 165, 0.28)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2 + Math.sin(t * 0.1 + i) * 0.04;
      const inner = maxR * (0.48 + ((i * 7 + t) % 10) * 0.025);
      const outer = maxR * 0.98;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawIncomingWarning(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const cx = Math.round(this.width * snap.reticleX);
    const cy = Math.round(this.height * snap.reticleY);
    const now = performance.now();
    const dist = snap.incomingMissileDist;

    // 3 proximity tiers (all clearly blinking, accelerating as missile closes in):
    // - Far (> 150m): white, slow blink (360ms)
    // - Mid (75m..150m): orange, brisk blink (140ms)
    // - Critical (<= 75m): red, very fast urgent blink (60ms) — ROLL triggers DODGE!
    let color = '#ffffff';
    let visible = Math.floor(now / 360) % 2 === 0;
    if (dist <= 75) {
      color = '#ff2e44';
      visible = Math.floor(now / 60) % 2 === 0;
    } else if (dist <= 150) {
      color = '#ff9f43';
      visible = Math.floor(now / 140) % 2 === 0;
    }

    // Halfway between reticle and top of screen
    const textY = Math.round(cy * 0.5);
    const arrowY = textY + 28;

    ctx.save();
    if (visible) {
      ctx.font = '700 22px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#040a16';
      ctx.fillText('[MISSILE]', cx + 2, textY + 2);
      ctx.fillStyle = color;
      ctx.fillText('[MISSILE]', cx, textY);
    }

    // 2x larger 8-way quantized directional arrow directly under [MISSILE]
    const snappedAngle = Math.round(snap.incomingMissileAngle / (Math.PI / 4)) * (Math.PI / 4);
    ctx.translate(cx, arrowY);
    ctx.rotate(snappedAngle);
    ctx.fillStyle = visible ? color : 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBossBar(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = Math.min(340, this.width * 0.62);
    const x = Math.round((this.width - w) * 0.5);
    const y = 52;

    ctx.save();
    ctx.font = '700 11px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(snap.bossLabel, this.width * 0.5 + 1, y - 4);
    ctx.fillStyle = '#b8ffd0';
    ctx.fillText(snap.bossLabel, this.width * 0.5, y - 5);

    ctx.fillStyle = 'rgba(3, 14, 8, 0.36)';
    ctx.fillRect(x, y, w, 6);

    const barCol =
      snap.bossStage === 'SHIELD_DOMES'
        ? '#4dff88'
        : snap.bossStage === 'TURRETS'
          ? '#ffc845'
          : '#ff3d4e';
    ctx.fillStyle = barCol;
    ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, snap.bossHpRatio))), 6);

    // Subtle end ticks only (no box outline)
    ctx.strokeStyle = 'rgba(77, 255, 136, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 2, y - 2);
    ctx.lineTo(x - 2, y + 8);
    ctx.moveTo(x + w + 2, y - 2);
    ctx.lineTo(x + w + 2, y + 8);
    ctx.stroke();
    ctx.restore();
  }

  private drawMarkers(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    for (const m of snap.markers) {
      const isBoss = m.kind === 'shield_dome' || m.kind === 'turret' || m.kind === 'reactor';
      const px = Math.round(m.x * w);
      const py = Math.round(m.y * h);
      const onScreen = m.inFront && px >= 8 && px <= w - 8 && py >= 8 && py <= h - 8;

      if (!onScreen) {
        // Off-screen enemies: directional arrow pointing toward target (larger when close, smaller when far)
        const dirSign = m.inFront ? 1 : -1;
        const dx = (m.x - 0.5) * dirSign;
        const dy = (m.y - 0.5) * dirSign;
        const angle = Math.atan2(dy, dx);
        const rx = Math.max(18, Math.min(w - 18, w * 0.5 + Math.cos(angle) * Math.min(w * 0.44, 280)));
        const ry = Math.max(22, Math.min(h - 22, h * 0.5 + Math.sin(angle) * Math.min(h * 0.4, 200)));

        // Distance scaling: close (<90m) -> 1.35x, far (>=380m) -> 0.62x
        const distNorm = Math.max(0, Math.min(1, (m.distance - 80) / 300));
        const arrowScale = (isBoss ? 1.25 : 1.0) * (1.35 - distNorm * 0.73);

        ctx.save();
        ctx.translate(Math.round(rx), Math.round(ry));
        ctx.rotate(angle);
        ctx.scale(arrowScale, arrowScale);
        ctx.fillStyle = isBoss ? '#ffaa2b' : m.distance <= 340 ? '#ff9f43' : '#9aa6b8';
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-6, -6);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        continue;
      }

      // On-screen enemy box color states (lock & gun logic untouched):
      // - Outside gun range (>340m): thin grey box around enemy
      // - Inside gun range (<=340m): orange box around enemy
      // - Full missile lock: red box around enemy
      const isMissileLocked = m.isLocked && m.lockProgress >= 0.99;
      const inGunRange = m.distance <= 340;
      const baseColor = isMissileLocked
        ? '#ff384d'
        : inGunRange
          ? '#ff9f43'
          : '#9aa6b8';

      const size = isMissileLocked ? 16 : m.isLocked ? 15 : isBoss ? 14 : 10;
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = isMissileLocked || m.isLocked || isBoss ? 2 : inGunRange ? 1.5 : 1.1;

      const c = 4;
      ctx.beginPath();
      ctx.moveTo(px - size, py - size + c);
      ctx.lineTo(px - size, py - size);
      ctx.lineTo(px - size + c, py - size);
      ctx.moveTo(px + size - c, py - size);
      ctx.lineTo(px + size, py - size);
      ctx.lineTo(px + size, py - size + c);
      ctx.moveTo(px - size, py + size - c);
      ctx.lineTo(px - size, py + size);
      ctx.lineTo(px - size + c, py + size);
      ctx.moveTo(px + size - c, py + size);
      ctx.lineTo(px + size, py + size);
      ctx.lineTo(px + size, py + size - c);
      ctx.stroke();

      // HP bar
      const bw = isBoss ? 28 : 18;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(px - bw / 2, py + size + 3, bw, 3);
      ctx.fillStyle = baseColor;
      ctx.fillRect(px - bw / 2, py + size + 3, Math.round(bw * m.hpRatio), 3);

      // Lead prediction circle
      if (!isBoss && m.distance < 270) {
        const lx = Math.round(m.leadX * w);
        const ly = Math.round(m.leadY * h);
        ctx.strokeStyle = isMissileLocked
          ? '#ff384d'
          : m.isLocked
            ? '#ff9f43'
            : 'rgba(255, 159, 67, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(lx, ly, m.isLocked ? 7 : 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (m.isLocked || isBoss) {
        ctx.save();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isMissileLocked ? '#ff384d' : baseColor;
        const prefix = m.label ? `${m.label} ` : isMissileLocked ? 'LOCK ' : '';
        ctx.fillText(`${prefix}${Math.round(m.distance)}M`, px, py - size - 6);
        ctx.restore();
      }
    }
  }

  private drawReticle(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const cx = Math.round(this.width * snap.reticleX);
    const cy = Math.round(this.height * snap.reticleY);

    // Hit / kill marker X feedback
    if (snap.hitMarkerTimer > 0 || snap.killMarkerTimer > 0) {
      ctx.strokeStyle = snap.killMarkerTimer > 0 ? '#ff4d5e' : '#ffffff';
      ctx.lineWidth = 2;
      const r1 = 5;
      const r2 = snap.killMarkerTimer > 0 ? 12 : 9;
      ctx.beginPath();
      ctx.moveTo(cx - r2, cy - r2);
      ctx.lineTo(cx - r1, cy - r1);
      ctx.moveTo(cx + r2, cy - r2);
      ctx.lineTo(cx + r1, cy - r1);
      ctx.moveTo(cx - r2, cy + r2);
      ctx.lineTo(cx - r1, cy + r1);
      ctx.moveTo(cx + r2, cy + r2);
      ctx.lineTo(cx + r1, cy + r1);
      ctx.stroke();
    }

    const barW = 46;
    const barY = cy + 20;
    ctx.fillStyle = 'rgba(3, 14, 8, 0.34)';
    ctx.fillRect(cx - barW / 2, barY, barW, 3);
    ctx.fillStyle = snap.overheated ? '#ff3d4e' : snap.heat > 0.72 ? '#ffc845' : '#4dff88';
    ctx.fillRect(cx - barW / 2, barY, Math.round(barW * snap.heat), 3);

    // Flanking Ace Combat fighter-style SPD (left) and THR (right) brackets beside center reticle
    ctx.save();
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';

    // Subtle green HUD side brackets
    ctx.strokeStyle = 'rgba(77, 255, 136, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy - 11);
    ctx.lineTo(cx - 28, cy - 11);
    ctx.lineTo(cx - 28, cy + 11);
    ctx.lineTo(cx - 24, cy + 11);
    ctx.moveTo(cx + 24, cy - 11);
    ctx.lineTo(cx + 28, cy - 11);
    ctx.lineTo(cx + 28, cy + 11);
    ctx.lineTo(cx + 24, cy + 11);
    ctx.stroke();

    // Left: SPD
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillText('SPD', cx - 32, cy - 4);
    ctx.fillText(`${Math.round(snap.speed)}`, cx - 32, cy + 7);
    ctx.fillStyle = snap.boostActive ? '#b8ffd0' : '#4dff88';
    ctx.fillText('SPD', cx - 33, cy - 5);
    ctx.fillStyle = '#e6fff0';
    ctx.fillText(`${Math.round(snap.speed)}`, cx - 33, cy + 6);

    // Right: THR
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillText('THR', cx + 34, cy - 4);
    ctx.fillText(`${Math.round(snap.throttle * 100)}%`, cx + 34, cy + 7);
    ctx.fillStyle = snap.driftActive ? '#ffc845' : '#4dff88';
    ctx.fillText('THR', cx + 33, cy - 5);
    ctx.fillStyle = snap.driftActive ? '#ffc845' : '#e6fff0';
    ctx.fillText(`${Math.round(snap.throttle * 100)}%`, cx + 33, cy + 6);
    ctx.restore();
  }

  private drawCockpitHud(snap: HudSnapshot): void {
    // 1P Cockpit relies on the diegetic 3D ship instrument console (CockpitPanel)
    // for radar, SHD/HUL dials, WPN/SHD/ENG bars, and wave/missile status.
    // Only show a minimal maneuver tag below the reticle when active.
    const ctx = this.ctx;
    const cx = Math.round(this.width * 0.5);
    const cy = Math.round(this.height * 0.5);
    if (snap.driftActive || snap.boostActive || snap.rollActive) {
      ctx.save();
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = snap.driftActive ? '#ffc845' : snap.boostActive ? '#b8ffd0' : '#4dff88';
      ctx.fillText(
        snap.driftActive ? 'DRIFT' : snap.boostActive ? 'BOOST' : 'ROLL',
        cx,
        cy + 36,
      );
      ctx.restore();
    }
  }

  private drawChaseHud(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // Top-left 3P radar (moved from top-right & enlarged by 25%; paper-doll removed)
    const radarR = Math.min(48, Math.max(35, Math.floor(Math.min(w, h) * 0.106)));
    const radarX = radarR + 14;
    const radarY = radarR + 14;
    this.drawRadar(radarX, radarY, radarR, snap);

    if (snap.driftActive || snap.boostActive || snap.rollActive) {
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = snap.driftActive ? '#ffc845' : snap.boostActive ? '#b8ffd0' : '#4dff88';
      ctx.fillText(
        snap.driftActive ? 'DRIFT' : snap.boostActive ? 'BOOST' : 'ROLL',
        radarX,
        radarY + radarR + 14,
      );
    }

    const cx = Math.round(w * 0.5);
    const hullRatio = snap.hull / snap.maxHull;
    this.drawGaugeBar(cx - 106, 12, 98, 7, snap.shield / snap.maxShield, '#4dff88', 'SHD');
    this.drawGaugeBar(
      cx + 8,
      12,
      98,
      7,
      hullRatio,
      hullRatio < 0.35 ? '#ff3d4e' : hullRatio < 0.65 ? '#ffc845' : '#4dff88',
      'HUL',
    );
    this.drawEnergyStrip(cx - 84, 27, snap);
  }

  private drawRadar(cx: number, cy: number, r: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 14, 8, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(77, 255, 136, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Clean Ace Combat green 3D wireframe sphere grid
    ctx.strokeStyle = 'rgba(77, 255, 136, 0.28)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.36, r, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy, r * 0.72, r, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy, r, r * 0.32, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy - r * 0.48, r * 0.87, r * 0.16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy + r * 0.48, r * 0.87, r * 0.16, 0, 0, Math.PI * 2);
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    for (const b of snap.radarBlips) {
      const bx = cx + b.x * (r - 5);
      const by = cy - b.y * (r - 5);
      if (b.kind === 'capital') {
        ctx.fillStyle = '#b8ffd0';
        ctx.fillRect(Math.round(bx - 4), Math.round(by - 2), 8, 4);
      } else if (b.kind === 'boss_part') {
        ctx.fillStyle = b.isLocked ? '#ffc845' : '#ff44aa';
        ctx.fillRect(Math.round(bx - 3), Math.round(by - 3), 6, 6);
      } else if (b.kind === 'elite') {
        ctx.fillStyle = b.isLocked ? '#ffc845' : '#ff3d4e';
        ctx.fillRect(Math.round(bx - 3), Math.round(by - 3), 6, 6);
      } else {
        ctx.fillStyle = b.isLocked ? '#ffc845' : b.kind === 'gunboat' ? '#ff9f43' : '#ff3d4e';
        const s = b.kind === 'gunboat' ? 5 : 4;
        ctx.fillRect(Math.round(bx - s / 2), Math.round(by - s / 2), s, s);
      }
    }

    ctx.fillStyle = '#4dff88';
    ctx.fillRect(cx - 2, cy - 2, 4, 4);
    ctx.restore();
  }

  private drawGaugeBar(
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: string,
    label: string,
  ): void {
    const ctx = this.ctx;
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.save();
    // Clean frameless HUD track + thin end ticks
    ctx.fillStyle = 'rgba(3, 14, 8, 0.34)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.round(w * clamped), h);

    ctx.strokeStyle = 'rgba(77, 255, 136, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 1);
    ctx.lineTo(x, y + h + 1);
    ctx.moveTo(x + w, y - 1);
    ctx.lineTo(x + w, y + h + 1);
    ctx.stroke();

    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillText(label, x + 4, y + h);
    ctx.fillStyle = '#e6fff0';
    ctx.fillText(label, x + 3, y + h - 1);
    ctx.restore();
  }

  private drawEnergyStrip(x: number, y: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    const wts = ENERGY_PRESETS[snap.energyPreset];
    const items = [
      { label: 'W', val: wts.wpn / 1.5, col: '#4dff88' },
      { label: 'S', val: wts.shd / 1.5, col: '#b8ffd0' },
      { label: 'E', val: wts.eng / 1.5, col: '#ffc845' },
    ];
    items.forEach((it, idx) => {
      const ix = x + idx * 58;
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(it.label, ix + 1, y + 8);
      ctx.fillStyle = it.col;
      ctx.fillText(it.label, ix, y + 7);
      ctx.fillStyle = 'rgba(3, 14, 8, 0.34)';
      ctx.fillRect(ix + 10, y + 2, 40, 4);
      ctx.fillStyle = it.col;
      ctx.fillRect(ix + 10, y + 2, Math.round(40 * it.val), 4);
    });
  }
}
