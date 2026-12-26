import * as THREE from 'three';

export interface HeightFogOptions {
  color: number;
  density: number;
  baseY: number;
  falloff: number;
  sunColor?: number;
  sunDir?: THREE.Vector3;
}

/**
 * Injects lightweight world-space Height-Based Atmospheric Perspective + warm sun inscattering
 * into a MeshStandardMaterial (works seamlessly with InstancedMesh & shadows, zero extra draw calls).
 */
export function applyHeightFog(
  mat: THREE.MeshStandardMaterial,
  opts: HeightFogOptions,
): void {
  const fogCol = new THREE.Color(opts.color);
  const sunCol = new THREE.Color(opts.sunColor ?? opts.color);
  const sunDir = (opts.sunDir ? opts.sunDir.clone() : new THREE.Vector3(0, 0.3, -1)).normalize();

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHFogColor = { value: fogCol };
    shader.uniforms.uHFogSunColor = { value: sunCol };
    shader.uniforms.uHFogSunDir = { value: sunDir };
    shader.uniforms.uHFogDensity = { value: opts.density };
    shader.uniforms.uHFogBaseY = { value: opts.baseY };
    shader.uniforms.uHFogFalloff = { value: opts.falloff };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAtmoWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 atmoWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          atmoWp = instanceMatrix * atmoWp;
        #endif
        atmoWp = modelMatrix * atmoWp;
        vAtmoWorldPos = atmoWp.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAtmoWorldPos;
        uniform vec3 uHFogColor;
        uniform vec3 uHFogSunColor;
        uniform vec3 uHFogSunDir;
        uniform float uHFogDensity;
        uniform float uHFogBaseY;
        uniform float uHFogFalloff;`,
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        vec3 toFrag = vAtmoWorldPos - cameraPosition;
        float hDist = length(toFrag);
        vec3 viewRay = toFrag / max(hDist, 0.001);
        float heightFactor = exp(-max(0.0, vAtmoWorldPos.y - uHFogBaseY) * uHFogFalloff);
        float hFog = 1.0 - exp(-hDist * uHFogDensity * (0.32 + 0.68 * heightFactor));
        hFog = clamp(hFog, 0.0, 0.86);
        float sunScatter = pow(max(0.0, dot(viewRay, uHFogSunDir)), 5.0);
        vec3 atmoColor = mix(uHFogColor, uHFogSunColor, sunScatter * 0.55);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, atmoColor, hFog);`,
      );
  };
  mat.customProgramCacheKey = () =>
    `hFog_${opts.color}_${opts.density}_${opts.baseY}_${opts.falloff}`;
}

/**
 * Converts a deterministic 2D scalar height function [0..1] into a seamless tangent-space NormalMap.
 */
export function createNormalMapFromHeight(
  size: number,
  sampleHeight: (x: number, y: number) => number,
  strength: number,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const hGrid = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      hGrid[y * size + x] = sampleHeight(x, y);
    }
  }

  for (let y = 0; y < size; y += 1) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (hGrid[y * size + xp] - hGrid[y * size + xm]) * strength;
      const dy = (hGrid[yp * size + x] - hGrid[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}
