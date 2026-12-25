import * as THREE from 'three';
import { ENERGY_PRESETS, type HudSnapshot } from '../config/types';

/**
 * Diegetic 3D cockpit dashboard screen (512x256 NearestFilter CanvasTexture).
 * Renders the central 3D sphere radar, left SHD/HUL dials, and right WPN/SHD/ENG
 * energy bars directly onto the ship's physical instrument console in 1P view.
 */
export class CockpitPanel {
  public readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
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
    const w = 512;
    const h = 256;

    // Metallic console housing background
    ctx.fillStyle = '#181e29';
    ctx.fillRect(0, 0, w, h);

    // Outer metallic bevel & rivets
    ctx.strokeStyle = '#47556b';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = '#0c1018';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Top status LED strip (wave / targets / missile / EMP)
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(16, 14, w - 32, 26);
    ctx.strokeStyle = '#334259';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 14, w - 32, 26);

    // Left tiny status LEDs
    const leds = [
      snap.shield > 20 ? '#38e8ff' : '#ff4252',
      snap.hull > 30 ? '#52ff9b' : '#ff4252',
      snap.overheated ? '#ff4252' : '#ffbe3b',
      snap.empReady ? '#c084fc' : '#3a4254',
    ];
    leds.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(24 + i * 16, 22, 10, 10);
    });

    // Center telemetry readout on console top bar
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    const modeStr =
      snap.bossStage !== 'NONE'
        ? `BOSS · ${snap.bossStage.replace('_', ' ')}`
        : `WAVE ${snap.wave}/${snap.maxWaves}  ·  TGT ${snap.enemiesRemaining}`;
    ctx.fillText(modeStr, w * 0.5, 32);

    // Right missile & kill count
    ctx.textAlign = 'right';
    ctx.fillStyle = snap.missiles > 0 ? '#ffaa44' : '#ff4252';
    ctx.fillText(`MSL ${snap.missiles}  K ${snap.kills}`, w - 24, 32);

    // === LEFT MODULE: SHD & HUL Dials + Bars ===
    this.drawModuleBox(16, 48, 146, 192);
    this.drawDial(58, 98, 28, snap.shield / snap.maxShield, '#38e8ff', 'SHD');
    this.drawDial(122, 98, 28, snap.hull / snap.maxHull, '#ff9f43', 'HUL');

    this.drawSegmentedBar(26, 144, 126, 16, snap.shield / snap.maxShield, '#38e8ff', 'SHIELD');
    this.drawSegmentedBar(26, 174, 126, 16, snap.hull / snap.maxHull, '#ff9f43', 'HULL');
    this.drawSegmentedBar(
      26,
      204,
      126,
      16,
      1 - snap.heat,
      snap.overheated ? '#ff4252' : '#52ff9b',
      snap.overheated ? 'OVERHEAT' : 'BLASTER',
    );

    // === CENTER MODULE: 3D Wireframe Sphere Radar ===
    this.drawModuleBox(170, 48, 172, 192);
    this.drawSphereRadar(256, 144, 72, snap);

    // === RIGHT MODULE: WPN / SHD / ENG Vertical Columns + Boost/EMP ===
    this.drawModuleBox(350, 48, 146, 192);
    const wts = ENERGY_PRESETS[snap.energyPreset];
    this.drawEnergyColumn(364, 62, 32, 120, wts.wpn / 1.5, '#52ff9b', 'WPN');
    this.drawEnergyColumn(407, 62, 32, 120, wts.shd / 1.5, '#38e8ff', 'SHD');
    this.drawEnergyColumn(450, 62, 32, 120, wts.eng / 1.5, '#ffbe3b', 'ENG');

    // Bottom boost bar inside right module
    this.drawSegmentedBar(360, 206, 126, 16, snap.boostEnergy, '#ff8838', 'BOOST');

    this.texture.needsUpdate = true;
  }

  private drawModuleBox(x: number, y: number, w: number, h: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0d131f';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#3b4a62';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  private drawDial(
    cx: number,
    cy: number,
    r: number,
    ratio: number,
    color: string,
    label: string,
  ): void {
    const ctx = this.ctx;
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.save();
    ctx.fillStyle = '#070b14';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2d3b52';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clamped);
    ctx.stroke();

    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(label, cx, cy + 4);
    ctx.restore();
  }

  private drawSegmentedBar(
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
    const segs = 12;
    const lit = Math.round(clamped * segs);
    const segW = Math.floor((w - (segs - 1) * 2) / segs);

    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9bb2cc';
    ctx.fillText(label, x, y - 3);

    for (let i = 0; i < segs; i += 1) {
      ctx.fillStyle = i < lit ? color : '#1c2536';
      ctx.fillRect(x + i * (segW + 2), y, segW, h - 4);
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
  ): void {
    const ctx = this.ctx;
    const clamped = Math.max(0, Math.min(1, ratio));
    const segs = 10;
    const lit = Math.round(clamped * segs);
    const segH = Math.floor((h - (segs - 1) * 3) / segs);

    ctx.fillStyle = '#070b14';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.strokeStyle = '#334259';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);

    for (let i = 0; i < segs; i += 1) {
      const sy = y + h - (i + 1) * segH - i * 3;
      ctx.fillStyle = i < lit ? color : '#1a2334';
      ctx.fillRect(x + 2, sy, w - 4, segH);
    }

    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(label, x + w * 0.5, y + h + 16);
  }

  private drawSphereRadar(cx: number, cy: number, r: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    ctx.save();

    ctx.fillStyle = '#051521';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#38e8d8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3D wireframe sphere latitude & longitude lines
    ctx.strokeStyle = 'rgba(56, 232, 216, 0.38)';
    ctx.lineWidth = 1.2;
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

    // Blips with vertical elevation stalks (true 3D radar feel)
    for (const b of snap.radarBlips) {
      const bx = cx + b.x * (r - 8);
      const by = cy - b.y * (r - 8);
      if (b.kind === 'capital') {
        ctx.fillStyle = '#a0b9d6';
        ctx.fillRect(Math.round(bx - 6), Math.round(by - 3), 12, 6);
      } else {
        ctx.fillStyle =
          b.isLocked
            ? '#ffdd57'
            : b.kind === 'boss_part'
              ? '#ff44aa'
              : b.kind === 'gunboat'
                ? '#ff9f43'
                : '#ff4252';
        const s = b.kind === 'gunboat' || b.kind === 'boss_part' ? 8 : 6;
        ctx.fillRect(Math.round(bx - s * 0.5), Math.round(by - s * 0.5), s, s);
      }
    }

    // Center player blip
    ctx.fillStyle = '#52ff9b';
    ctx.fillRect(cx - 4, cy - 4, 8, 8);
    ctx.restore();
  }
}
