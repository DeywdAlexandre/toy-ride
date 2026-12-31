import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadModelOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
  cloneMaterials?: boolean;
}

export class AssetLoader {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<GLTF>>();

  public loadRaw(url: string): Promise<GLTF> {
    let pending = this.cache.get(url);
    if (!pending) {
      pending = new Promise<GLTF>((resolve, reject) => {
        this.loader.load(
          url,
          (gltf) => resolve(gltf),
          undefined,
          (error) => {
            this.cache.delete(url);
            reject(error);
          },
        );
      });
      this.cache.set(url, pending);
    }
    return pending;
  }

  public async loadModel(
    url: string,
    options: LoadModelOptions = {},
  ): Promise<THREE.Group> {
    const {
      castShadow = true,
      receiveShadow = true,
      cloneMaterials = false,
    } = options;

    const gltf = await this.loadRaw(url);
    const clone = gltf.scene.clone(true);

    clone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = castShadow;
      child.receiveShadow = receiveShadow;

      if (cloneMaterials) {
        if (Array.isArray(child.material)) {
          child.material = child.material.map((mat) => mat.clone());
        } else if (child.material) {
          child.material = child.material.clone();
        }
      }
    });

    return clone;
  }

  public clearCache(): void {
    this.cache.clear();
  }
}
