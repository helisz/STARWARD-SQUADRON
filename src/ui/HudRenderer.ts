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

    // Shield hit vignette
    if (snap.shieldHitTimer > 0) {
      const alpha = Math.min(0.28, snap.shieldHitTimer * 0.9);
      ctx.strokeStyle = `rgba(82, 232, 255, ${alpha})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, this.width - 10, this.height - 10);
    }

    // Enemy screen markers + lead indicators
    this.drawMarkers(snap);

    // Center reticle & weapon heat arc
    this.drawReticle(snap);

    // View-specific HUD overlay
    if (snap.viewBlend < 0.5) {
      this.drawCockpitHud(snap);
    } else {
      this.drawChaseHud(snap);
    }

    // Wave banner
    if (snap.bannerTimer > 0 && snap.bannerText) {
      const alpha = Math.min(1, snap.bannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 16px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#07111f';
      ctx.fillText(snap.bannerText, this.width * 0.5 + 2, this.height * 0.24 + 2);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(snap.bannerText, this.width * 0.5, this.height * 0.24);
      ctx.restore();
    }
  }

  private drawMarkers(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    for (const m of snap.markers) {
      if (!m.inFront) {
        // Off-screen directional pip clamped to edge
        const dx = (m.x - 0.5) * -1;
        const dy = (m.y - 0.5) * -1;
        const angle = Math.atan2(dy, dx);
        const rx = w * 0.5 + Math.cos(angle) * Math.min(w * 0.42, 220);
        const ry = h * 0.5 + Math.sin(angle) * Math.min(h * 0.36, 160);
        ctx.fillStyle = m.kind === 'gunboat' ? '#ffaa2b' : '#ff4d5e';
        ctx.fillRect(Math.round(rx - 3), Math.round(ry - 3), 6, 6);
        continue;
      }

      const px = Math.round(m.x * w);
      const py = Math.round(m.y * h);
      if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;

      const size = m.isLocked ? 15 : 10;
      ctx.strokeStyle = m.isLocked ? '#ffdd57' : m.kind === 'gunboat' ? '#ff9f43' : '#ff4d5e';
      ctx.lineWidth = m.isLocked ? 2 : 1.5;

      // Bracket box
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

      // Tiny HP bar
      const bw = 18;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(px - bw / 2, py + size + 3, bw, 3);
      ctx.fillStyle = m.kind === 'gunboat' ? '#ffaa2b' : '#ff4d5e';
      ctx.fillRect(px - bw / 2, py + size + 3, Math.round(bw * m.hpRatio), 3);

      // Lead prediction circle
      if (m.distance < 260) {
        const lx = Math.round(m.leadX * w);
        const ly = Math.round(m.leadY * h);
        ctx.strokeStyle = m.isLocked ? '#52ff9b' : 'rgba(82, 255, 155, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(lx, ly, m.isLocked ? 7 : 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Lock-on diamond + distance text
      if (m.isLocked) {
        ctx.save();
        ctx.font = '8px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = m.lockProgress >= 0.99 ? '#52ff9b' : '#ffdd57';
        const tag = m.lockProgress >= 0.99 ? `LOCK ${Math.round(m.distance)}M` : `${Math.round(m.distance)}M`;
        ctx.fillText(tag, px, py - size - 6);
        ctx.restore();
      }
    }
  }

  private drawReticle(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const cx = Math.round(this.width * 0.5);
    const cy = Math.round(this.height * 0.5);

    ctx.strokeStyle = snap.overheated ? '#ff4d5e' : '#52ff9b';
    ctx.lineWidth = 2;

    // Crosshair arms
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx - 6, cy);
    ctx.moveTo(cx + 6, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx, cy - 5);
    ctx.moveTo(cx, cy + 5);
    ctx.lineTo(cx, cy + 12);
    ctx.stroke();

    // Center pip
    ctx.fillStyle = snap.lockTargetId !== null ? '#ffdd57' : '#ffffff';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);

    // Hit / kill marker X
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

    // Weapon heat arc under reticle
    const barW = 46;
    const barY = cy + 20;
    ctx.fillStyle = 'rgba(6, 14, 28, 0.72)';
    ctx.fillRect(cx - barW / 2, barY, barW, 4);
    ctx.fillStyle = snap.overheated ? '#ff4d5e' : snap.heat > 0.72 ? '#ffaa2b' : '#52e8ff';
    ctx.fillRect(cx - barW / 2, barY, Math.round(barW * snap.heat), 4);
  }

  private drawCockpitHud(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = Math.round(w * 0.5);

    // Top hard-edged metallic frame strip
    ctx.fillStyle = 'rgba(12, 22, 38, 0.72)';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = '#385170';
    ctx.fillRect(0, 26, w, 2);

    ctx.font = '9px "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9be7ff';
    ctx.fillText(
      `1P COCKPIT  |  SPD ${Math.round(snap.speed)}  |  THR ${Math.round(snap.throttle * 100)}%`,
      cx,
      16,
    );

    // Center high-res circular radar aligned above lower 3D dashboard and clear of energy strip
    const radarR = Math.min(44, Math.max(32, Math.floor(h * 0.082)));
    const radarX = cx;
    const radarY = h - radarR - 58;
    this.drawRadar(radarX, radarY, radarR, snap);

    // Left / right status gauges flanking the cockpit radar
    this.drawGaugeBar(radarX - radarR - 108, radarY - 16, 94, 9, snap.shield / snap.maxShield, '#48e5ff', 'SHD');
    this.drawGaugeBar(radarX - radarR - 108, radarY + 4, 94, 9, snap.hull / snap.maxHull, '#ff9f43', 'HUL');

    this.drawGaugeBar(radarX + radarR + 14, radarY - 16, 94, 9, snap.boostEnergy, '#ffe066', 'ENG');
    this.drawGaugeBar(radarX + radarR + 14, radarY + 4, 94, 9, 1 - snap.heat, snap.overheated ? '#ff4d5e' : '#52ff9b', 'WPN');
  }

  private drawChaseHud(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    // Top-left compact telemetry
    ctx.font = '9px "Silkscreen", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9be7ff';
    ctx.fillText(`SPD ${Math.round(snap.speed)}  THR ${Math.round(snap.throttle * 100)}%`, 12, 20);
    if (snap.driftActive) {
      ctx.fillStyle = '#ffe066';
      ctx.fillText('DRIFT', 12, 34);
    } else if (snap.boostActive) {
      ctx.fillStyle = '#52e8ff';
      ctx.fillText('BOOST', 12, 34);
    } else if (snap.rollActive) {
      ctx.fillStyle = '#52ff9b';
      ctx.fillText('ROLL', 12, 34);
    }

    // Top-center compact ship bars (away from bottom touch controls)
    const cx = Math.round(w * 0.5);
    this.drawGaugeBar(cx - 106, 12, 98, 8, snap.shield / snap.maxShield, '#48e5ff', 'SHD');
    this.drawGaugeBar(cx + 8, 12, 98, 8, snap.hull / snap.maxHull, '#ff9f43', 'HUL');

    // Upper-right mini radar (clear below wave counter text)
    const radarR = Math.min(38, Math.max(28, Math.floor(Math.min(w, h) * 0.085)));
    const radarX = w - radarR - 14;
    const radarY = radarR + 72;
    this.drawRadar(radarX, radarY, radarR, snap);

    // Mini energy indicator below top bars
    this.drawEnergyStrip(cx - 84, 28, snap);
  }

  private drawRadar(cx: number, cy: number, r: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 18, 32, 0.8)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#38d2ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Inner range ring + cross
    ctx.strokeStyle = 'rgba(56, 210, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.52, 0, Math.PI * 2);
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    // Blips
    for (const b of snap.radarBlips) {
      const bx = cx + b.x * (r - 5);
      const by = cy - b.y * (r - 5);
      if (b.kind === 'capital') {
        ctx.fillStyle = '#a0b9d6';
        ctx.fillRect(Math.round(bx - 3), Math.round(by - 2), 6, 4);
      } else {
        ctx.fillStyle = b.isLocked ? '#ffdd57' : b.kind === 'gunboat' ? '#ff9f43' : '#ff4d5e';
        const s = b.kind === 'gunboat' ? 5 : 4;
        ctx.fillRect(Math.round(bx - s / 2), Math.round(by - s / 2), s, s);
      }
    }

    // Player center chevron
    ctx.fillStyle = '#52ff9b';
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
    ctx.fillStyle = 'rgba(5, 12, 24, 0.8)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(155, 231, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, Math.round((w - 2) * clamped), h - 2);

    ctx.font = '7px "Silkscreen", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + 3, y + h - 1);
  }

  private drawEnergyStrip(x: number, y: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    const wts = ENERGY_PRESETS[snap.energyPreset];
    const items = [
      { label: 'W', val: wts.wpn / 1.5, col: '#ff6b6b' },
      { label: 'S', val: wts.shd / 1.5, col: '#48e5ff' },
      { label: 'E', val: wts.eng / 1.5, col: '#ffe066' },
    ];
    items.forEach((it, idx) => {
      const ix = x + idx * 58;
      ctx.font = '7px "Silkscreen", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = it.col;
      ctx.fillText(it.label, ix, y + 7);
      ctx.fillStyle = 'rgba(8, 16, 30, 0.78)';
      ctx.fillRect(ix + 10, y + 1, 40, 6);
      ctx.fillStyle = it.col;
      ctx.fillRect(ix + 11, y + 2, Math.round(38 * it.val), 4);
    });
  }
}
