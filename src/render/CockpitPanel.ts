import * as THREE from 'three';
import { ENERGY_PRESETS, type HudSnapshot } from '../config/types';

/**
 * High-contrast 1024x512 diegetic 3D cockpit dashboard screen (NearestFilter).
 * Designed for instant at-a-glance readability in 1P cockpit view:
 * - Bold large typography & numeric percentages
 * - Deep obsidian instrument recesses with bright neon gauges
 * - Crisp large 3D wireframe sphere radar with glowing target pips
 */
export class CockpitPanel {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 512;
    const ctx = this.canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  public update(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = 1024;
    const h = 512;

    // Brighter metallic bezel surround
    ctx.fillStyle = '#242e40';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#6d83a6';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.strokeStyle = '#090e17';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    // === TOP STATUS BAR (Bold, high-contrast telemetry) ===
    ctx.fillStyle = '#050a14';
    ctx.fillRect(22, 20, w - 44, 62);
    ctx.strokeStyle = '#4e678c';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 20, w - 44, 62);

    // Left status LEDs + EMP pill
    const leds = [
      snap.shield > 20 ? '#38f0ff' : '#ff384d',
      snap.hull > 30 ? '#52ff9b' : '#ff384d',
      snap.overheated ? '#ff384d' : '#ffd166',
    ];
    leds.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(38 + i * 28, 39, 18, 22);
    });

    // EMP readiness badge
    ctx.fillStyle = snap.empReady ? '#c084fc' : '#2a3347';
    ctx.fillRect(132, 34, 96, 32);
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = snap.empReady ? '#090612' : '#7b8ba6';
    ctx.fillText('EMP', 180, 51);

    // Center Wave / Boss readout
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe066';
    const modeStr =
      snap.bossStage !== 'NONE'
        ? `BOSS: ${snap.bossStage.replace('_', ' ')}`
        : `WAVE ${snap.wave}/${snap.maxWaves}  ·  TGT ${snap.enemiesRemaining}`;
    ctx.fillText(modeStr, w * 0.52, 52);

    // Right Missile & Kill count
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = snap.missiles > 0 ? '#ffaa38' : '#ff384d';
    ctx.fillText(`MSL ${snap.missiles}`, w - 165, 52);
    ctx.fillStyle = '#52ff9b';
    ctx.fillText(`K ${snap.kills}`, w - 38, 52);

    // === LEFT MODULE: Big Bold SHD / HUL / WPN Bars with Percentages ===
    this.drawModuleBox(22, 96, 304, 394);
    const shdPct = Math.round((snap.shield / snap.maxShield) * 100);
    const hulPct = Math.round((snap.hull / snap.maxHull) * 100);
    const heatPct = Math.round((1 - snap.heat) * 100);

    this.drawBigMeter(
      40,
      118,
      268,
      82,
      snap.shield / snap.maxShield,
      snap.shieldHitTimer > 0 ? '#ffffff' : '#38f0ff',
      'SHIELD',
      `${shdPct}%`,
    );
    this.drawBigMeter(
      40,
      244,
      268,
      82,
      snap.hull / snap.maxHull,
      hulPct > 35 ? '#ff9f43' : '#ff384d',
      'HULL',
      `${hulPct}%`,
    );
    this.drawBigMeter(
      40,
      370,
      268,
      82,
      1 - snap.heat,
      snap.overheated ? '#ff384d' : '#52ff9b',
      snap.overheated ? 'OVERHEAT' : 'BLASTER',
      snap.overheated ? 'HOT!' : `${heatPct}%`,
    );

    // === CENTER MODULE: Large High-Contrast 3D Wireframe Sphere Radar ===
    this.drawModuleBox(340, 96, 344, 394);
    this.drawSphereRadar(512, 293, 158, snap);

    // === RIGHT MODULE: Chunky WPN / SHD / ENG Columns + BOOST Meter ===
    this.drawModuleBox(698, 96, 304, 394);
    const wts = ENERGY_PRESETS[snap.energyPreset];
    this.drawEnergyColumn(
      724,
      126,
      74,
      206,
      wts.wpn / 1.5,
      '#52ff9b',
      'WPN',
      snap.energyPreset === 'WPN',
    );
    this.drawEnergyColumn(
      813,
      126,
      74,
      206,
      wts.shd / 1.5,
      '#38f0ff',
      'SHD',
      snap.energyPreset === 'SHD',
    );
    this.drawEnergyColumn(
      902,
      126,
      74,
      206,
      wts.eng / 1.5,
      '#ffd166',
      'ENG',
      snap.energyPreset === 'ENG',
    );

    // Bottom boost meter inside right module
    this.drawBigMeter(
      718,
      382,
      264,
      74,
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

    // Crisp large header row
    ctx.font = 'bold 24px monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(valueText, x + w, y);

    // Chunky high-contrast segmented bar
    const barY = y + 32;
    const barH = h - 38;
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
    const gap = 5;
    const pad = 6;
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

    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = highlighted ? '#ffffff' : color;
    ctx.fillText(label, x + w * 0.5, y + h + 10);
  }

  private drawSphereRadar(cx: number, cy: number, r: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.save();

    // Deep teal radar globe
    ctx.fillStyle = '#041624';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Bright outer ring
    ctx.strokeStyle = '#48ffe8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Crisp 3D wireframe sphere latitude & longitude lines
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

    // High-visibility blips with bright center dot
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
            : b.kind === 'gunboat'
              ? '#ffaa38'
              : '#ff9f43';
        const s = b.isLocked ? 18 : b.kind === 'gunboat' || b.kind === 'boss_part' ? 16 : 13;
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(bx - s * 0.5), Math.round(by - s * 0.5), s, s);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(bx - 2), Math.round(by - 2), 4, 4);
      }
    }

    // Center player chevron
    ctx.fillStyle = '#52ff9b';
    ctx.fillRect(cx - 7, cy - 7, 14, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 2, cy - 2, 4, 4);
    ctx.restore();
  }
}
