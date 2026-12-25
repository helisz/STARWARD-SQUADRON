import * as THREE from 'three';
import type { ResolutionTier } from '../config/types';

const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const POST_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uDither;
  uniform float uColorLevels;
  uniform float uInvertFlash;
  uniform float uBrightness;
  varying vec2 vUv;

  float bayer4x4(vec2 pos) {
    int x = int(mod(pos.x, 4.0));
    int y = int(mod(pos.y, 4.0));
    int idx = x + y * 4;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec4 col = texture2D(tDiffuse, vUv);
    vec3 c = col.rgb * uBrightness;
    // Preserve deep cosmic blacks while keeping lit hulls & nebulae punchy
    c = max(c - vec3(0.012), vec3(0.0));
    c = pow(c, vec3(0.94));

    if (uDither > 0.5) {
      float b = bayer4x4(floor(vUv * uResolution)) - 0.5;
      c += b * (0.75 / uColorLevels);
    }

    c = clamp(c, 0.0, 1.0);
    c = floor(c * uColorLevels + 0.5) / uColorLevels;

    if (uInvertFlash > 0.5) {
      c = vec3(1.0) - c;
    }

    gl_FragColor = vec4(c, 1.0);
  }
`;

export class PixelPipeline {
  public readonly renderer: THREE.WebGLRenderer;
  private target: THREE.WebGLRenderTarget;
  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly postMaterial: THREE.ShaderMaterial;
  private tier: ResolutionTier = '360p';
  private renderWidth = 640;
  private renderHeight = 360;

  constructor(canvas: HTMLCanvasElement, tier: ResolutionTier, dither: boolean, brightness = 1.18) {
    this.tier = tier;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.target = this.createTarget(this.renderWidth, this.renderHeight);

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uResolution: { value: new THREE.Vector2(this.renderWidth, this.renderHeight) },
        uDither: { value: dither ? 1.0 : 0.0 },
        uColorLevels: { value: 40.0 },
        uInvertFlash: { value: 0.0 },
        uBrightness: { value: brightness },
      },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial);
    this.postScene.add(quad);
  }

  public setTier(tier: ResolutionTier, viewportWidth: number, viewportHeight: number): void {
    this.tier = tier;
    this.resize(viewportWidth, viewportHeight);
  }

  public setDither(enabled: boolean): void {
    this.postMaterial.uniforms.uDither.value = enabled ? 1.0 : 0.0;
  }

  public setBrightness(val: number): void {
    this.postMaterial.uniforms.uBrightness.value = Math.max(0.6, Math.min(2.0, val));
  }

  public setInvertFlash(active: boolean): void {
    this.postMaterial.uniforms.uInvertFlash.value = active ? 1.0 : 0.0;
  }

  public getInternalResolution(): { width: number; height: number } {
    return { width: this.renderWidth, height: this.renderHeight };
  }

  public resize(viewportWidth: number, viewportHeight: number): void {
    const safeW = Math.max(1, Math.floor(viewportWidth));
    const safeH = Math.max(1, Math.floor(viewportHeight));
    const aspect = safeW / safeH;

    // Fill viewport cleanly (no black bars) while keeping crisp pixel buffer
    const baseHeight =
      this.tier === '270p'
        ? 270
        : this.tier === '360p'
          ? 360
          : this.tier === '540p'
            ? 540
            : this.tier === '720p'
              ? 720
              : 1080;
    if (aspect >= 1) {
      this.renderHeight = baseHeight;
      this.renderWidth = Math.max(240, Math.round(baseHeight * aspect));
    } else {
      // Portrait mobile fallback: keep horizontal pixels crisp enough
      this.renderWidth = Math.round(baseHeight * 0.85);
      this.renderHeight = Math.max(320, Math.round(this.renderWidth / aspect));
    }

    this.renderer.setSize(safeW, safeH, false);

    if (this.target.width !== this.renderWidth || this.target.height !== this.renderHeight) {
      this.target.dispose();
      this.target = this.createTarget(this.renderWidth, this.renderHeight);
      this.postMaterial.uniforms.tDiffuse.value = this.target.texture;
      (this.postMaterial.uniforms.uResolution.value as THREE.Vector2).set(
        this.renderWidth,
        this.renderHeight,
      );
    }
  }

  public prewarm(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.renderer.compile(scene, camera);
    this.render(scene, camera);
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  public dispose(): void {
    this.target.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
  }

  private createTarget(width: number, height: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
      samples: 0,
    });
  }
}
