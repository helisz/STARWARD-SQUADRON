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

    // Brushed metallic avionics bezel surround
    ctx.fillStyle = '#1b2434';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#6480a8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = '#080e18';
    ctx.lineWidth = 3;
    ctx.strokeRect(11, 11, w - 22, h - 22);

    // === ROW 1 (TOP EDGE): 4 CLICKABLE MODE SWITCHES (BAL / WPN / SHD / ENG) ===
    const modes: { id: EnergyPreset; label: string; color: string }[] = [
      { id: 'BAL', label: 'BAL', color: '#ffd166' },
      { id: 'WPN', label: 'WPN', color: '#3ef2a8' },
      { id: 'SHD', label: 'SHD', color: '#44d2ff' },
      { id: 'ENG', label: 'ENG', color: '#ff9f43' },
    ];
    const swGap = 14;
    const swMargin = 22;
    const swW = Math.floor((w - swMargin * 2 - swGap * 3) / 4);
    const swY = 18;
    const swH = 56;

    modes.forEach((m, idx) => {
      const x = swMargin + idx * (swW + swGap);
      const active = snap.energyPreset === m.id;

      ctx.fillStyle = active ? m.color : '#0a1324';
      ctx.fillRect(x, swY, swW, swH);

      ctx.strokeStyle = active ? '#ffffff' : '#4a658c';
      ctx.lineWidth = active ? 3.5 : 2;
      ctx.strokeRect(x, swY, swW, swH);

      // Physical switch indicator LED on left of button
      ctx.fillStyle = active ? '#06101e' : m.color;
      ctx.fillRect(x + 14, swY + 18, 12, 20);

      ctx.font = '700 28px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#050b16' : m.color;
      ctx.fillText(m.label, x + swW * 0.54, swY + swH * 0.53);
    });

    // === ROW 2: COMPACT TELEMETRY STRIP ===
    ctx.fillStyle = '#050b16';
    ctx.fillRect(22, 84, w - 44, 46);
    ctx.strokeStyle = '#47628a';
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 84, w - 44, 46);

    // EMP badge
    ctx.fillStyle = snap.empReady ? '#b78cff' : '#263145';
    ctx.fillRect(34, 93, 86, 28);
    ctx.font = '700 18px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = snap.empReady ? '#090612' : '#7b8ba6';
    ctx.fillText('EMP', 77, 108);

    // Center Wave / Boss readout
    ctx.font = '700 23px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe066';
    const modeStr =
      snap.bossStage !== 'NONE'
        ? `BOSS: ${snap.bossStage.replace('_', ' ')}`
        : `WAVE ${snap.wave}/${snap.maxWaves}  ·  TGT ${snap.enemiesRemaining}`;
    ctx.fillText(modeStr, w * 0.49, 108);

    // Right Missile & Kill count
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = snap.missiles > 0 ? '#ffaa38' : '#ff384d';
    ctx.fillText(`MSL ${snap.missiles}`, w - 155, 108);
    ctx.fillStyle = '#3ef2a8';
    ctx.fillText(`K ${snap.kills}`, w - 34, 108);

    // === MAIN INSTRUMENT ROW (y = 140..492, height = 352) ===
    const rowY = 140;
    const rowH = 352;

    // LEFT MODULE: Bold SHD / HUL / BLASTER bars
    this.drawModuleBox(22, rowY, 304, rowH);
    const shdPct = Math.round((snap.shield / snap.maxShield) * 100);
    const hulPct = Math.round((snap.hull / snap.maxHull) * 100);
    const heatPct = Math.round((1 - snap.heat) * 100);

    this.drawBigMeter(
      38,
      rowY + 18,
      272,
      78,
      snap.shield / snap.maxShield,
      snap.shieldHitTimer > 0 ? '#ffffff' : '#38f0ff',
      'SHIELD',
      `${shdPct}%`,
    );
    this.drawBigMeter(
      38,
      rowY + 132,
      272,
      78,
      snap.hull / snap.maxHull,
      hulPct > 35 ? '#ff9f43' : '#ff384d',
      'HULL',
      `${hulPct}%`,
    );
    this.drawBigMeter(
      38,
      rowY + 246,
      272,
      78,
      1 - snap.heat,
      snap.overheated ? '#ff384d' : '#52ff9b',
      snap.overheated ? 'OVERHEAT' : 'BLASTER',
      snap.overheated ? 'HOT!' : `${heatPct}%`,
    );

    // CENTER MODULE: Large High-Contrast 3D Wireframe Sphere Radar
    this.drawModuleBox(340, rowY, 344, rowH);
    this.drawSphereRadar(512, rowY + rowH * 0.5, 148, snap);

    // RIGHT MODULE: Chunky WPN / SHD / ENG Columns + BOOST Meter
    this.drawModuleBox(698, rowY, 304, rowH);
    const wts = ENERGY_PRESETS[snap.energyPreset];
    this.drawEnergyColumn(
      724,
      rowY + 20,
      74,
      180,
      wts.wpn / 1.5,
      '#52ff9b',
      'WPN',
      snap.energyPreset === 'WPN',
    );
    this.drawEnergyColumn(
      813,
      rowY + 20,
      74,
      180,
      wts.shd / 1.5,
      '#38f0ff',
      'SHD',
      snap.energyPreset === 'SHD',
    );
    this.drawEnergyColumn(
      902,
      rowY + 20,
      74,
      180,
      wts.eng / 1.5,
      '#ffd166',
      'ENG',
      snap.energyPreset === 'ENG',
    );

    this.drawBigMeter(
      718,
      rowY + 252,
      264,
      72,
      snap.boostEnergy,
      snap.boostActive ? '#ffffff' : '#ff8838',
      'BOOST',
      `${Math.round(snap.boostEnergy * 100)}%`,
    );

    this.texture.needsUpdate = true;
  }

  private drawModuleBox(x: number, y: number, w: number, h: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#040812';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#587299';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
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
    ctx.fillStyle = '#ffffff';
    ctx.fillText(valueText, x + w, y);

    const barY = y + 30;
    const barH = h - 34;
    ctx.fillStyle = '#0c1526';
    ctx.fillRect(x, barY, w, barH);
    ctx.strokeStyle = '#405678';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, barY, w, barH);

    const segs = 10;
    const gap = 4;
    const pad = 4;
    const segW = Math.floor((w - pad * 2 - (segs - 1) * gap) / segs);
    const lit = Math.round(clamped * segs);

    for (let i = 0; i < segs; i += 1) {
      ctx.fillStyle = i < lit ? color : '#182438';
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

    ctx.fillStyle = '#0a1222';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = highlighted ? '#ffffff' : '#465e82';
    ctx.lineWidth = highlighted ? 4 : 2;
    ctx.strokeRect(x, y, w, h);

    for (let i = 0; i < segs; i += 1) {
      const sy = y + h - pad - (i + 1) * segH - i * gap;
      ctx.fillStyle = i < lit ? color : '#182438';
      ctx.fillRect(x + pad, sy, w - pad * 2, segH);
    }

    ctx.font = '700 22px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = highlighted ? '#ffffff' : color;
    ctx.fillText(label, x + w * 0.5, y + h + 8);
  }

  private drawSphereRadar(cx: number, cy: number, r: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.save();

    ctx.fillStyle = '#041624';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#48ffe8';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(72, 255, 232, 0.45)';
    ctx.lineWidth = 2;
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
        ctx.fillStyle = '#c5dcf5';
        ctx.fillRect(Math.round(bx - 12), Math.round(by - 5), 24, 10);
      } else {
        const col = b.isLocked
          ? '#ff384d'
          : b.kind === 'boss_part'
            ? '#ff44aa'
            : b.kind === 'elite'
              ? '#ff2e63'
              : b.kind === 'gunboat'
                ? '#ffaa38'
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

    ctx.fillStyle = '#52ff9b';
    ctx.fillRect(cx - 7, cy - 7, 14, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2, cy - 2, 4, 4);
    ctx.restore();
  }
}
