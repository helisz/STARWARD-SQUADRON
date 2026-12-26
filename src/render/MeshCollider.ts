import * as THREE from 'three';

const Z_BUCKETS = 32;

export interface PushOutResult {
  hit: boolean;
  /** Resulting local-space position pushed outside the mesh surface */
  x: number;
  y: number;
  z: number;
}

/**
 * Exact triangle-surface collision accelerator in a parent object's local space.
 * Built once when a GLB model loads (e.g. Dreadnought: ~7.5k tris).
 * Uses a broadphase Box3 + 32-slice Z-axis spatial buckets so queries take ~0.01ms
 * with zero invisible air walls around sloped prows, notches, or bridge towers.
 */
export class LocalMeshCollider {
  private readonly tris: Float32Array; // 9 floats per tri: ax,ay,az, bx,by,bz, cx,cy,cz
  private readonly buckets: Int32Array[];
  private readonly minX: number;
  private readonly maxX: number;
  private readonly minY: number;
  private readonly maxY: number;
  private readonly minZ: number;
  private readonly maxZ: number;
  private readonly zSpanInv: number;

  constructor(root: THREE.Object3D, relativeTo: THREE.Object3D) {
    root.updateMatrixWorld(true);
    relativeTo.updateMatrixWorld(true);

    const invParent = new THREE.Matrix4().copy(relativeTo.matrixWorld).invert();
    const toLocal = new THREE.Matrix4();
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();

    const collected: number[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    root.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh) return;
      const mesh = node as THREE.Mesh;
      const geo = mesh.geometry as THREE.BufferGeometry | undefined;
      if (!geo) return;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!pos) return;

      toLocal.multiplyMatrices(invParent, mesh.matrixWorld);
      const index = geo.getIndex();
      const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

      for (let t = 0; t < triCount; t += 1) {
        const i0 = index ? index.getX(t * 3) : t * 3;
        const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

        vA.fromBufferAttribute(pos, i0).applyMatrix4(toLocal);
        vB.fromBufferAttribute(pos, i1).applyMatrix4(toLocal);
        vC.fromBufferAttribute(pos, i2).applyMatrix4(toLocal);

        collected.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);

        minX = Math.min(minX, vA.x, vB.x, vC.x);
        maxX = Math.max(maxX, vA.x, vB.x, vC.x);
        minY = Math.min(minY, vA.y, vB.y, vC.y);
        maxY = Math.max(maxY, vA.y, vB.y, vC.y);
        minZ = Math.min(minZ, vA.z, vB.z, vC.z);
        maxZ = Math.max(maxZ, vA.z, vB.z, vC.z);
      }
    });

    this.tris = new Float32Array(collected);
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY;
    this.maxY = maxY;
    this.minZ = minZ;
    this.maxZ = maxZ;
    const zSpan = Math.max(0.001, maxZ - minZ);
    this.zSpanInv = Z_BUCKETS / zSpan;

    // Bin triangle indices into Z slices for fast local lookup
    const tempBuckets: number[][] = Array.from({ length: Z_BUCKETS }, () => []);
    const triTotal = this.tris.length / 9;
    for (let t = 0; t < triTotal; t += 1) {
      const o = t * 9;
      const tMinZ = Math.min(this.tris[o + 2], this.tris[o + 5], this.tris[o + 8]);
      const tMaxZ = Math.max(this.tris[o + 2], this.tris[o + 5], this.tris[o + 8]);
      const b0 = Math.max(0, Math.min(Z_BUCKETS - 1, Math.floor((tMinZ - minZ) * this.zSpanInv)));
      const b1 = Math.max(0, Math.min(Z_BUCKETS - 1, Math.floor((tMaxZ - minZ) * this.zSpanInv)));
      for (let b = b0; b <= b1; b += 1) {
        tempBuckets[b].push(t);
      }
    }
    this.buckets = tempBuckets.map((arr) => Int32Array.from(arr));
  }

  /**
   * Tests a sphere `(px, py, pz, radius)` in local space against the exact mesh triangles.
   * If intersecting, returns the closest point pushed out along the surface normal.
   */
  public resolveSphere(px: number, py: number, pz: number, radius: number): PushOutResult {
    if (
      px < this.minX - radius ||
      px > this.maxX + radius ||
      py < this.minY - radius ||
      py > this.maxY + radius ||
      pz < this.minZ - radius ||
      pz > this.maxZ + radius
    ) {
      return { hit: false, x: px, y: py, z: pz };
    }

    const b0 = Math.max(0, Math.min(Z_BUCKETS - 1, Math.floor((pz - radius - this.minZ) * this.zSpanInv)));
    const b1 = Math.max(0, Math.min(Z_BUCKETS - 1, Math.floor((pz + radius - this.minZ) * this.zSpanInv)));
    const rSq = radius * radius;

    let bestDistSq = rSq;
    let bestCx = 0;
    let bestCy = 0;
    let bestCz = 0;
    let hit = false;

    const tris = this.tris;
    for (let b = b0; b <= b1; b += 1) {
      const bucket = this.buckets[b];
      for (let i = 0; i < bucket.length; i += 1) {
        const o = bucket[i] * 9;
        const ax = tris[o];
        const ay = tris[o + 1];
        const az = tris[o + 2];
        const bx = tris[o + 3];
        const by = tris[o + 4];
        const bz = tris[o + 5];
        const cx = tris[o + 6];
        const cy = tris[o + 7];
        const cz = tris[o + 8];

        // Quick triangle AABB reject
        const tMinX = ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx;
        if (px + radius < tMinX) continue;
        const tMaxX = ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx;
        if (px - radius > tMaxX) continue;
        const tMinY = ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy;
        if (py + radius < tMinY) continue;
        const tMaxY = ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy;
        if (py - radius > tMaxY) continue;

        // Closest point on triangle (Christer Ericson, Real-Time Collision Detection 5.1.5)
        const abx = bx - ax;
        const aby = by - ay;
        const abz = bz - az;
        const acx = cx - ax;
        const acy = cy - ay;
        const acz = cz - az;
        const apx = px - ax;
        const apy = py - ay;
        const apz = pz - az;

        const d1 = abx * apx + aby * apy + abz * apz;
        const d2 = acx * apx + acy * apy + acz * apz;

        let qx: number;
        let qy: number;
        let qz: number;

        if (d1 <= 0 && d2 <= 0) {
          qx = ax;
          qy = ay;
          qz = az;
        } else {
          const bpx = px - bx;
          const bpy = py - by;
          const bpz = pz - bz;
          const d3 = abx * bpx + aby * bpy + abz * bpz;
          const d4 = acx * bpx + acy * bpy + acz * bpz;
          if (d3 >= 0 && d4 <= d3) {
            qx = bx;
            qy = by;
            qz = bz;
          } else {
            const vc = d1 * d4 - d3 * d2;
            if (vc <= 0 && d1 >= 0 && d3 <= 0) {
              const v = d1 / (d1 - d3);
              qx = ax + v * abx;
              qy = ay + v * aby;
              qz = az + v * abz;
            } else {
              const cpx = px - cx;
              const cpy = py - cy;
              const cpz = pz - cz;
              const d5 = abx * cpx + aby * cpy + abz * cpz;
              const d6 = acx * cpx + acy * cpy + acz * cpz;
              if (d6 >= 0 && d5 <= d6) {
                qx = cx;
                qy = cy;
                qz = cz;
              } else {
                const vb = d5 * d2 - d1 * d6;
                if (vb <= 0 && d2 >= 0 && d6 <= 0) {
                  const w = d2 / (d2 - d6);
                  qx = ax + w * acx;
                  qy = ay + w * acy;
                  qz = az + w * acz;
                } else {
                  const va = d3 * d6 - d5 * d4;
                  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
                    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
                    qx = bx + w * (cx - bx);
                    qy = by + w * (cy - by);
                    qz = bz + w * (cz - bz);
                  } else {
                    const denom = 1 / (va + vb + vc);
                    const v = vb * denom;
                    const w = vc * denom;
                    qx = ax + abx * v + acx * w;
                    qy = ay + aby * v + acy * w;
                    qz = az + abz * v + acz * w;
                  }
                }
              }
            }
          }
        }

        const dx = px - qx;
        const dy = py - qy;
        const dz = pz - qz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestCx = qx;
          bestCy = qy;
          bestCz = qz;
          hit = true;
        }
      }
    }

    if (!hit) {
      return { hit: false, x: px, y: py, z: pz };
    }

    const dx = px - bestCx;
    const dy = py - bestCy;
    const dz = pz - bestCz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > 0.0001) {
      const push = radius - dist + 0.35;
      return {
        hit: true,
        x: px + (dx / dist) * push,
        y: py + (dy / dist) * push,
        z: pz + (dz / dist) * push,
      };
    }
    // Exact surface contact fallback: push gently up
    return { hit: true, x: px, y: py + radius + 0.35, z: pz };
  }
}
