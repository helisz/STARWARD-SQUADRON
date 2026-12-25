import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';

/**
 * Future Blender .glb asset loader hook matching GDD naming conventions:
 * - ship_player_hull
 * - socket_muzzle_l / socket_muzzle_r
 * - socket_thruster_01..04
 * - anchor_cockpit_cam / anchor_chase_cam
 */
export interface LoadedShipSockets {
  root: THREE.Group;
  muzzleLeft?: THREE.Object3D;
  muzzleRight?: THREE.Object3D;
  cockpitAnchor?: THREE.Object3D;
  chaseAnchor?: THREE.Object3D;
  thrusters: THREE.Object3D[];
}

const loader = new GLTFLoader();

export async function loadShipGLB(url: string): Promise<LoadedShipSockets> {
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;

  // Enforce crisp NearestFilter on all embedded textures per GDD rule #2
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if ('map' in m && m.map instanceof THREE.Texture) {
          m.map.minFilter = THREE.NearestFilter;
          m.map.magFilter = THREE.NearestFilter;
          m.map.generateMipmaps = false;
          m.map.needsUpdate = true;
        }
      }
    }
  });

  const thrusters: THREE.Object3D[] = [];
  for (let i = 1; i <= 4; i += 1) {
    const t = root.getObjectByName(`socket_thruster_0${i}`);
    if (t) thrusters.push(t);
  }

  return {
    root,
    muzzleLeft: root.getObjectByName('socket_muzzle_l') ?? undefined,
    muzzleRight: root.getObjectByName('socket_muzzle_r') ?? undefined,
    cockpitAnchor: root.getObjectByName('anchor_cockpit_cam') ?? undefined,
    chaseAnchor: root.getObjectByName('anchor_chase_cam') ?? undefined,
    thrusters,
  };
}
