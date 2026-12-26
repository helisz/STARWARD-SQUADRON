import * as THREE from 'three';
import type { ResolutionTier } from '../config/types';

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Extract bright highlights (lasers, engine flames, sun, explosions, beacons) for restrained bloom
const BLOOM_EXTRACT_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  varying vec2 vUv;

  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float soft = clamp((lum - uThreshold + 0.16) / 0.32, 0.0, 1.0);
    float contrib = max(lum - uThreshold, 0.0) + soft * soft * 0.14;
    vec3 bloom = c * (contrib / max(lum, 0.0001));
    gl_FragColor = vec4(clamp(bloom, 0.0, 3.0), 1.0);
  }
`;

// Separable 9-tap Gaussian blur
const BLUR_FRAG = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
    sum += texture2D(tInput, vUv + uDirection * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv - uDirection * 1.384615).rgb * 0.316216;
    sum += texture2D(tInput, vUv + uDirection * 3.230769).rgb * 0.070270;
    sum += texture2D(tInput, vUv - uDirection * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

// Ace Combat-inspired composite pass: ACES filmic tone map, selective bloom,
// anamorphic sun lens flare, subtle boost aberration & vignette, gentle ordered dither.
const POST_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tBloom;
  uniform vec2 uResolution;
  uniform float uDither;
  uniform float uColorLevels;
  uniform float uInvertFlash;
  uniform float uBrightness;
  uniform float uBloomStrength;
  uniform vec2 uSunPos;
  uniform float uSunVisible;
  uniform float uBoostFx;
  uniform float uDangerFx;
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

  vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec2 centered = vUv - vec2(0.5);
    float edgeDist = length(centered);

    // Subtle edge chromatic aberration during high-G boost or incoming critical missile
    float caAmount = (uBoostFx * 0.0022 + uDangerFx * 0.0028) * edgeDist;
    vec2 caOffset = centered * caAmount;
    vec3 sceneCol;
    if (caAmount > 0.00015) {
      sceneCol.r = texture2D(tDiffuse, vUv + caOffset).r;
      sceneCol.g = texture2D(tDiffuse, vUv).g;
      sceneCol.b = texture2D(tDiffuse, vUv - caOffset).b;
    } else {
      sceneCol = texture2D(tDiffuse, vUv).rgb;
    }

    vec3 bloomCol = texture2D(tBloom, vUv).rgb;
    vec3 c = (sceneCol + bloomCol * uBloomStrength) * uBrightness;

    // Cinematic anamorphic sun lens flare & ghost discs
    if (uSunVisible > 0.01) {
      float aspect = uResolution.x / max(1.0, uResolution.y);
      vec2 sunDelta = (vUv - uSunPos) * vec2(aspect, 1.0);
      float sunDist = length(sunDelta);

      // Soft warm solar corona glow
      float corona = exp(-sunDist * 4.5) * 0.34;
      // Sleek horizontal anamorphic lens streak (Ace Combat signature look)
      float streakY = exp(-abs(vUv.y - uSunPos.y) * 58.0);
      float streakX = exp(-abs(vUv.x - uSunPos.x) * 2.1);
      float streak = streakY * streakX * 0.42;

      // Subtle cool/amber lens ghost orbs opposite sun through screen center
      vec2 ghostDir = vec2(0.5) - uSunPos;
      float g1 = exp(-length((vUv - (uSunPos + ghostDir * 0.65)) * vec2(aspect, 1.0)) * 18.0) * 0.14;
      float g2 = exp(-length((vUv - (uSunPos + ghostDir * 1.25)) * vec2(aspect, 1.0)) * 28.0) * 0.11;
      float g3 = exp(-length((vUv - (uSunPos + ghostDir * 1.75)) * vec2(aspect, 1.0)) * 12.0) * 0.08;

      c += vec3(1.0, 0.86, 0.62) * (corona * uSunVisible);
      c += vec3(0.68, 0.86, 1.0) * (streak * uSunVisible);
      c += vec3(0.45, 0.82, 1.0) * (g1 * uSunVisible);
      c += vec3(1.0, 0.72, 0.42) * (g2 * uSunVisible);
      c += vec3(0.65, 0.75, 1.0) * (g3 * uSunVisible);
    }

    // ACES filmic tone mapping for crisp metallic highlights & deep cosmic blacks
    c = acesFilm(max(c - vec3(0.006), vec3(0.0)));

    // Slight cool-shadow / warm-highlight military-cinematic color grade
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c * vec3(0.95, 0.99, 1.05), c * vec3(1.03, 1.01, 0.97), smoothstep(0.25, 0.85, luma));

    // Restrained cinematic vignette + subtle red warning edge pulse
    float vig = smoothstep(0.96, 0.38, edgeDist);
    c *= mix(0.84, 1.0, vig);
    if (uDangerFx > 0.01) {
      float edgeMask = smoothstep(0.35, 0.82, edgeDist);
      c += vec3(0.38, 0.03, 0.05) * edgeMask * uDangerFx;
    }

    // Optional retro dither & quantization (disabled by default for full smooth HD color)
    if (uDither > 0.5) {
      float b = bayer4x4(floor(vUv * uResolution)) - 0.5;
      c += b * (0.55 / uColorLevels);
      c = clamp(c, 0.0, 1.0);
      c = floor(c * uColorLevels + 0.5) / uColorLevels;
    } else {
      c = clamp(c, 0.0, 1.0);
    }

    if (uInvertFlash > 0.5) {
      c = vec3(1.0) - c;
    }

    gl_FragColor = vec4(c, 1.0);
  }
`;

export class PixelPipeline {
  public readonly renderer: THREE.WebGLRenderer;
  private target: THREE.WebGLRenderTarget;
  private bloomA: THREE.WebGLRenderTarget;
  private bloomB: THREE.WebGLRenderTarget;
  private readonly quadGeo: THREE.PlaneGeometry;
  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly extractMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly postMaterial: THREE.ShaderMaterial;
  private readonly quadMesh: THREE.Mesh;
  private tier: ResolutionTier = 'native';
  private antialias = true;
  private renderWidth = 1920;
  private renderHeight = 1080;

  constructor(
    canvas: HTMLCanvasElement,
    tier: ResolutionTier,
    antialias: boolean,
    dither: boolean,
    brightness = 1.18,
  ) {
    this.tier = tier;
    this.antialias = antialias;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.target = this.createSceneTarget(this.renderWidth, this.renderHeight);
    const bw = Math.max(120, Math.floor(this.renderWidth / 4));
    const bh = Math.max(68, Math.floor(this.renderHeight / 4));
    this.bloomA = this.createBloomTarget(bw, bh);
    this.bloomB = this.createBloomTarget(bw, bh);

    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.extractMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uThreshold: { value: 0.72 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_EXTRACT_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: this.bloomA.texture },
        uDirection: { value: new THREE.Vector2(1 / bw, 0) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        tBloom: { value: this.bloomA.texture },
        uResolution: { value: new THREE.Vector2(this.renderWidth, this.renderHeight) },
        uDither: { value: dither ? 1.0 : 0.0 },
        uColorLevels: { value: 64.0 },
        uInvertFlash: { value: 0.0 },
        uBrightness: { value: brightness },
        uBloomStrength: { value: 0.78 },
        uSunPos: { value: new THREE.Vector2(0.8, 0.8) },
        uSunVisible: { value: 0.0 },
        uBoostFx: { value: 0.0 },
        uDangerFx: { value: 0.0 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.postMaterial);
    this.postScene.add(this.quadMesh);
  }

  public setTier(tier: ResolutionTier, viewportWidth: number, viewportHeight: number): void {
    this.tier = tier;
    this.resize(viewportWidth, viewportHeight);
  }

  public setAntialias(enabled: boolean): void {
    if (this.antialias === enabled) return;
    this.antialias = enabled;
    this.target.dispose();
    this.target = this.createSceneTarget(this.renderWidth, this.renderHeight);
    this.extractMat.uniforms.tDiffuse.value = this.target.texture;
    this.postMaterial.uniforms.tDiffuse.value = this.target.texture;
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

  public setSunFlare(screenX: number, screenY: number, visibility: number): void {
    (this.postMaterial.uniforms.uSunPos.value as THREE.Vector2).set(screenX, screenY);
    this.postMaterial.uniforms.uSunVisible.value = Math.max(0, Math.min(1, visibility));
  }

  public setBloomProfile(threshold: number, strength: number): void {
    this.extractMat.uniforms.uThreshold.value = threshold;
    this.postMaterial.uniforms.uBloomStrength.value = strength;
  }

  public setDynamicFx(boostFactor: number, dangerFactor: number): void {
    this.postMaterial.uniforms.uBoostFx.value = Math.max(0, Math.min(1, boostFactor));
    this.postMaterial.uniforms.uDangerFx.value = Math.max(0, Math.min(1, dangerFactor));
  }

  public getInternalResolution(): { width: number; height: number } {
    return { width: this.renderWidth, height: this.renderHeight };
  }

  public resize(viewportWidth: number, viewportHeight: number): void {
    const safeW = Math.max(1, Math.floor(viewportWidth));
    const safeH = Math.max(1, Math.floor(viewportHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nativeW = Math.max(320, Math.round(safeW * dpr));
    const nativeH = Math.max(240, Math.round(safeH * dpr));

    if (this.tier === 'native') {
      this.renderWidth = nativeW;
      this.renderHeight = nativeH;
    } else {
      const capHeight = this.tier === '720p' ? 720 : 1080;
      const scale = Math.min(1, capHeight / Math.max(1, nativeH));
      this.renderWidth = Math.max(320, Math.round(nativeW * scale));
      this.renderHeight = Math.max(240, Math.round(nativeH * scale));
    }

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(safeW, safeH, false);

    if (this.target.width !== this.renderWidth || this.target.height !== this.renderHeight) {
      this.target.dispose();
      this.bloomA.dispose();
      this.bloomB.dispose();

      this.target = this.createSceneTarget(this.renderWidth, this.renderHeight);
      const bw = Math.max(120, Math.floor(this.renderWidth / 4));
      const bh = Math.max(68, Math.floor(this.renderHeight / 4));
      this.bloomA = this.createBloomTarget(bw, bh);
      this.bloomB = this.createBloomTarget(bw, bh);

      this.extractMat.uniforms.tDiffuse.value = this.target.texture;
      this.postMaterial.uniforms.tDiffuse.value = this.target.texture;
      this.postMaterial.uniforms.tBloom.value = this.bloomA.texture;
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
    // 1. Render main 3D scene
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);

    // 2. Extract bright regions into quarter-res bloom buffer A
    this.quadMesh.material = this.extractMat;
    this.renderer.setRenderTarget(this.bloomA);
    this.renderer.render(this.postScene, this.postCamera);

    // 3. Two-iteration separable Gaussian blur for silky Ace Combat glow
    const dx = 1.65 / this.bloomA.width;
    const dy = 1.65 / this.bloomA.height;
    this.quadMesh.material = this.blurMat;

    // Horizontal pass 1
    this.blurMat.uniforms.tInput.value = this.bloomA.texture;
    (this.blurMat.uniforms.uDirection.value as THREE.Vector2).set(dx, 0);
    this.renderer.setRenderTarget(this.bloomB);
    this.renderer.render(this.postScene, this.postCamera);

    // Vertical pass 1
    this.blurMat.uniforms.tInput.value = this.bloomB.texture;
    (this.blurMat.uniforms.uDirection.value as THREE.Vector2).set(0, dy);
    this.renderer.setRenderTarget(this.bloomA);
    this.renderer.render(this.postScene, this.postCamera);

    // Wider horizontal pass 2
    this.blurMat.uniforms.tInput.value = this.bloomA.texture;
    (this.blurMat.uniforms.uDirection.value as THREE.Vector2).set(dx * 2.1, 0);
    this.renderer.setRenderTarget(this.bloomB);
    this.renderer.render(this.postScene, this.postCamera);

    // Wider vertical pass 2
    this.blurMat.uniforms.tInput.value = this.bloomB.texture;
    (this.blurMat.uniforms.uDirection.value as THREE.Vector2).set(0, dy * 2.1);
    this.renderer.setRenderTarget(this.bloomA);
    this.renderer.render(this.postScene, this.postCamera);

    // 4. Composite final frame to screen
    this.quadMesh.material = this.postMaterial;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  public dispose(): void {
    this.target.dispose();
    this.bloomA.dispose();
    this.bloomB.dispose();
    this.quadGeo.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
  }

  private createSceneTarget(width: number, height: number): THREE.WebGLRenderTarget {
    const maxSamples = this.renderer.capabilities.isWebGL2
      ? Math.min(4, this.renderer.capabilities.maxSamples || 4)
      : 0;
    return new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
      samples: this.antialias ? maxSamples : 0,
    });
  }

  private createBloomTarget(width: number, height: number): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
      generateMipmaps: false,
      samples: 0,
    });
  }
}
