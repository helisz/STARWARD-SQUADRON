import * as THREE from 'three';
import { ENERGY_PRESETS, type EnergyPreset, type HudSnapshot } from '../config/types';

/**
 * High-DPI 2048x1024 (2x supersampled) diegetic 3D cockpit avionics display.
 * Includes 4 clickable physical mode switches (BAL / WPN / SHD / ENG) along the top edge
 * so 1P view replaces the floating bottom energy strip with real cockpit switches.
 */
export class CockpitPanel {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 2048;
    this.canvas.height = 1024;
    const ctx = this.canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.anisotropy = 8;
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  /**
   * Maps a UV hit on screenMesh (u: 0..1 left->right, v: 0..1 bottom->top)
   * to one of the 4 top-row mode switches, or null if outside the switch bar.
   */
  public hitTestModeSwitch(u: number, v: number): EnergyPreset | null {
    // Top switch bar occupies logical y = 14..78 -> v = 1 - y/512 => v in [0.82, 1.0]
    if (v < 0.78 || u < 0.02 || u > 0.98) return null;
    const presets: EnergyPreset[] = ['BAL', 'WPN', 'SHD', 'ENG'];
    const idx = Math.min(3, Math.max(0, Math.floor(((u - 0.02) / 0.96) * 4)));
    return presets[idx];
  }

  public update(snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const w = 1024;
    const h = 512;

    // Clean dark green-black OLED avionics background (minimal outer hairline)
    ctx.fillStyle = '#040e08';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(77, 255, 136, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    // === ROW 1 (TOP EDGE): 4 CLICKABLE MODE SWITCHES (BAL / WPN / SHD / ENG) ===
    const modes: { id: EnergyPreset; label: string; color: string }[] = [
      { id: 'BAL', label: 'BAL', color: '#4dff88' },
      { id: 'WPN', label: 'WPN', color: '#4dff88' },
      { id: 'SHD', label: 'SHD', color: '#4dff88' },
      { id: 'ENG', label: 'ENG', color: '#ffc845' },
    ];
    const swGap = 14;
    const swMargin = 22;
    const swW = Math.floor((w - swMargin * 2 - swGap * 3) / 4);
    const swY = 18;
    const swH = 54;

    modes.forEach((m, idx) => {
      const x = swMargin + idx * (swW + swGap);
      const active = snap.energyPreset === m.id;

      ctx.fillStyle = active ? m.color : 'rgba(77, 255, 136, 0.06)';
      ctx.fillRect(x, swY, swW, swH);

      ctx.strokeStyle = active ? '#b8ffd0' : 'rgba(77, 255, 136, 0.38)';
      ctx.lineWidth = active ? 3 : 1.5;
      ctx.strokeRect(x, swY, swW, swH);

      // Indicator LED on left of button
      ctx.fillStyle = active ? '#031208' : m.color;
      ctx.fillRect(x + 14, swY + 17, 10, 20);

      ctx.font = '700 27px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#031208' : m.color;
      ctx.fillText(m.label, x + swW * 0.54, swY + swH * 0.53);
    });

    // === ROW 2: COMPACT TELEMETRY STRIP (clean hairline separator only) ===
    ctx.strokeStyle = 'rgba(77, 255, 136, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(22, 84);
    ctx.lineTo(w - 22, 84);
    ctx.moveTo(22, 130);
    ctx.lineTo(w - 22, 130);
    ctx.stroke();

    // EMP badge
    ctx.fillStyle = snap.empReady ? '#4dff88' : 'rgba(77, 255, 136, 0.1)';
    ctx.fillRect(28, 93, 84, 28);
    ctx.font = '700 18px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = snap.empReady ? '#031208' : 'rgba(130, 210, 160, 0.45)';
    ctx.fillText('EMP', 70, 108);

    // Center Wave / Boss readout
    ctx.font = '700 23px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b8ffd0';
    const modeStr =
      snap.bossStage !== 'NONE'
        ? `BOSS: ${snap.bossStage.replace('_', ' ')}`
        : `WAVE ${snap.wave}/${snap.maxWaves}  ·  TGT ${snap.enemiesRemaining}`;
    ctx.fillText(modeStr, w * 0.49, 108);

    // Right Missile & Kill count
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = snap.missiles > 0 ? '#ffc845' : '#ff3d4e';
    ctx.fillText(`MSL ${snap.missiles}`, w - 155, 108);
    ctx.fillStyle = '#4dff88';
    ctx.fillText(`K ${snap.kills}`, w - 28, 108);

    // === MAIN INSTRUMENT ROW (y = 140..492, height = 352) ===
    const rowY = 140;
    const rowH = 352;

    // Clean vertical hairline dividers instead of heavy module boxes
    ctx.strokeStyle = 'rgba(77, 255, 136, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(334, rowY + 10);
    ctx.lineTo(334, rowY + rowH - 10);
    ctx.moveTo(690, rowY + 10);
    ctx.lineTo(690, rowY + rowH - 10);
    ctx.stroke();

    // LEFT MODULE: Bold SHD / HUL / BLASTER bars
    const shdPct = Math.round((snap.shield / snap.maxShield) * 100);
    const hulPct = Math.round((snap.hull / snap.maxHull) * 100);
    const heatPct = Math.round((1 - snap.heat) * 100);

    this.drawBigMeter(
      34,
      rowY + 18,
      280,
      78,
      snap.shield / snap.maxShield,
      snap.shieldHitTimer > 0 ? '#ffffff' : '#4dff88',
      'SHIELD',
      `${shdPct}%`,
    );
    this.drawBigMeter(
      34,
      rowY + 132,
      280,
      78,
      snap.hull / snap.maxHull,
      hulPct > 35 ? '#4dff88' : '#ff3d4e',
      'HULL',
      `${hulPct}%`,
    );
    this.drawBigMeter(
      34,
      rowY + 246,
      280,
      78,
      1 - snap.heat,
      snap.overheated ? '#ff3d4e' : '#b8ffd0',
      snap.overheated ? 'OVERHEAT' : 'BLASTER',
      snap.overheated ? 'HOT!' : `${heatPct}%`,
    );

    // CENTER MODULE: Large High-Contrast 3D Wireframe Sphere Radar
    this.drawSphereRadar(512, rowY + rowH * 0.5, 148, snap);

    // RIGHT MODULE: Clean WPN / SHD / ENG Columns + BOOST Meter
    const wts = ENERGY_PRESETS[snap.energyPreset];
    this.drawEnergyColumn(
      718,
      rowY + 20,
      76,
      180,
      wts.wpn / 1.5,
      '#4dff88',
      'WPN',
      snap.energyPreset === 'WPN',
    );
    this.drawEnergyColumn(
      809,
      rowY + 20,
      76,
      180,
      wts.shd / 1.5,
      '#4dff88',
      'SHD',
      snap.energyPreset === 'SHD',
    );
    this.drawEnergyColumn(
      900,
      rowY + 20,
      76,
      180,
      wts.eng / 1.5,
      '#ffc845',
      'ENG',
      snap.energyPreset === 'ENG',
    );

    this.drawBigMeter(
      714,
      rowY + 252,
      276,
      72,
      snap.boostEnergy,
      snap.boostActive ? '#ffffff' : '#4dff88',
      'BOOST',
      `${Math.round(snap.boostEnergy * 100)}%`,
    );

    this.texture.needsUpdate = true;
  }

  private drawBigMeter(
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: string,
    label: string,
    valueText: string,
  ): void {
    const ctx = this.ctx;
    const clamped = Math.max(0, Math.min(1, ratio));

    ctx.font = '700 22px "Chakra Petch", sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);

    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e6fff0';
    ctx.fillText(valueText, x + w, y);

    const barY = y + 30;
    const barH = h - 34;
    ctx.fillStyle = 'rgba(77, 255, 136, 0.06)';
    ctx.fillRect(x, barY, w, barH);
    ctx.strokeStyle = 'rgba(77, 255, 136, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, barY, w, barH);

    const segs = 10;
    const gap = 4;
    const pad = 4;
    const segW = Math.floor((w - pad * 2 - (segs - 1) * gap) / segs);
    const lit = Math.round(clamped * segs);

    for (let i = 0; i < segs; i += 1) {
      ctx.fillStyle = i < lit ? color : 'rgba(77, 255, 136, 0.12)';
      ctx.fillRect(x + pad + i * (segW + gap), barY + pad, segW, barH - pad * 2);
    }
  }

  private drawEnergyColumn(
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: string,
    label: string,
    highlighted: boolean,
  ): void {
    const ctx = this.ctx;
    const clamped = Math.max(0, Math.min(1, ratio));
    const segs = 8;
    const gap = 4;
    const pad = 5;
    const segH = Math.floor((h - pad * 2 - (segs - 1) * gap) / segs);
    const lit = Math.round(clamped * segs);

    ctx.fillStyle = 'rgba(77, 255, 136, 0.05)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = highlighted ? '#b8ffd0' : 'rgba(77, 255, 136, 0.34)';
    ctx.lineWidth = highlighted ? 3 : 1.5;
    ctx.strokeRect(x, y, w, h);

    for (let i = 0; i < segs; i += 1) {
      const sy = y + h - pad - (i + 1) * segH - i * gap;
      ctx.fillStyle = i < lit ? color : 'rgba(77, 255, 136, 0.12)';
      ctx.fillRect(x + pad, sy, w - pad * 2, segH);
    }

    ctx.font = '700 22px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = highlighted ? '#e6fff0' : color;
    ctx.fillText(label, x + w * 0.5, y + h + 8);
  }

  private drawSphereRadar(cx: number, cy: number, r: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.save();

    ctx.fillStyle = 'rgba(6, 28, 15, 0.58)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#4dff88';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(77, 255, 136, 0.38)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.34, r, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy, r * 0.68, r, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy, r, r * 0.3, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy - r * 0.48, r * 0.86, r * 0.16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx, cy + r * 0.48, r * 0.86, r * 0.16, 0, 0, Math.PI * 2);
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    for (const b of snap.radarBlips) {
      const bx = cx + b.x * (r - 16);
      const by = cy - b.y * (r - 16);
      if (b.kind === 'capital') {
        ctx.fillStyle = '#b8ffd0';
        ctx.fillRect(Math.round(bx - 12), Math.round(by - 5), 24, 10);
      } else {
        const col = b.isLocked
          ? '#ff3d4e'
          : b.kind === 'boss_part'
            ? '#ff44aa'
            : b.kind === 'elite'
              ? '#ff3d4e'
              : b.kind === 'gunboat'
                ? '#ffc845'
                : '#ff9f43';
        const s =
          b.isLocked
            ? 18
            : b.kind === 'gunboat' || b.kind === 'boss_part' || b.kind === 'elite'
              ? 16
              : 13;
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(bx - s * 0.5), Math.round(by - s * 0.5), s, s);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(bx - 2), Math.round(by - 2), 4, 4);
      }
    }

    ctx.fillStyle = '#4dff88';
    ctx.fillRect(cx - 7, cy - 7, 14, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2, cy - 2, 4, 4);
    ctx.restore();
  }
}
