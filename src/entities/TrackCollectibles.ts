import * as THREE from 'three';
import type { AssetLoader } from '../graphics/AssetLoader';

interface CoinItem {
  mesh: THREE.Group;
  homePos: THREE.Vector3;
  phase: number;
  collected: boolean;
  collectAnim: number;
}

interface TurboPortalItem {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  triggered: boolean;
  mesh: THREE.Group;
}

export interface CollectiblesTickResult {
  coinsPicked: number;
  hitTurboPortal: boolean;
  pickedPositions: THREE.Vector3[];
}

export class TrackCollectibles {
  public readonly group = new THREE.Group();
  private readonly coinProto: THREE.Group;
  private readonly archProto: THREE.Group;
  private readonly coins: CoinItem[] = [];
  private readonly portals: TurboPortalItem[] = [];
  private readonly tempVec = new THREE.Vector3();

  private constructor(coinProto: THREE.Group, archProto: THREE.Group) {
    this.group.name = 'track_collectibles';
    this.coinProto = coinProto;
    this.archProto = archProto;
  }

  public static async create(loader: AssetLoader): Promise<TrackCollectibles> {
    const [coinProto, archProto] = await Promise.all([
      loader.loadModel('./models/coin.glb', { castShadow: true, receiveShadow: false }),
      loader.loadModel('./models/turbo_arch.glb', { castShadow: true, receiveShadow: true }),
    ]);
    return new TrackCollectibles(coinProto, archProto);
  }

  public addCoin(x: number, y: number, z: number): void {
    const mesh = this.coinProto.clone(true);
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.coins.push({
      mesh,
      homePos: new THREE.Vector3(x, y, z),
      phase: (x * 0.7 + z * 0.25) % (Math.PI * 2),
      collected: false,
      collectAnim: 0,
    });
  }

  public addCoinLine(
    start: THREE.Vector3,
    end: THREE.Vector3,
    count: number,
    arcHeight = 0,
  ): void {
    if (count <= 0) return;
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const x = THREE.MathUtils.lerp(start.x, end.x, t);
      const y =
        THREE.MathUtils.lerp(start.y, end.y, t) + Math.sin(t * Math.PI) * arcHeight;
      const z = THREE.MathUtils.lerp(start.z, end.z, t);
      this.addCoin(x, y, z);
    }
  }

  public addTurboPortal(x: number, z: number): void {
    const mesh = this.archProto.clone(true);
    // Sculta (+X passagem) -> Three.js (+Z passagem)
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(x, 0, z);
    this.group.add(mesh);

    this.portals.push({
      x,
      z,
      halfW: 2.0,
      halfL: 1.4,
      triggered: false,
      mesh,
    });
  }

  public resetRun(): void {
    for (const coin of this.coins) {
      coin.collected = false;
      coin.collectAnim = 0;
      coin.mesh.visible = true;
      coin.mesh.scale.setScalar(1);
      coin.mesh.position.copy(coin.homePos);
    }
    for (const portal of this.portals) {
      portal.triggered = false;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    carPos: THREE.Vector3,
    magnetRadius = 2.4,
    activeCollect = true,
  ): CollectiblesTickResult {
    let coinsPicked = 0;
    let hitTurboPortal = false;
    const pickedPositions: THREE.Vector3[] = [];

    for (const coin of this.coins) {
      if (coin.collected) {
        if (coin.collectAnim < 1) {
          coin.collectAnim = Math.min(1, coin.collectAnim + dt * 5.2);
          coin.mesh.position.y += dt * 4.2;
          coin.mesh.rotation.y += dt * 14;
          const s = Math.max(0.01, 1 - coin.collectAnim);
          coin.mesh.scale.setScalar(s);
          if (coin.collectAnim >= 1) {
            coin.mesh.visible = false;
          }
        }
        continue;
      }

      coin.mesh.rotation.y = elapsed * 2.8 + coin.phase;
      if (activeCollect) {
        const dist = coin.mesh.position.distanceTo(carPos);
        if (dist <= 1.35) {
          coin.collected = true;
          coin.collectAnim = 0;
          coinsPicked += 1;
          pickedPositions.push(coin.mesh.position.clone());
          continue;
        }
        if (dist <= magnetRadius) {
          this.tempVec.subVectors(carPos, coin.mesh.position).normalize();
          const pullSpeed = THREE.MathUtils.lerp(18, 9, dist / magnetRadius);
          coin.mesh.position.addScaledVector(this.tempVec, pullSpeed * dt);
          continue;
        }
      }

      coin.mesh.position.y =
        coin.homePos.y + Math.sin(elapsed * 3.1 + coin.phase) * 0.14;
    }

    if (activeCollect) {
      for (const portal of this.portals) {
        if (portal.triggered) continue;
        if (
          Math.abs(carPos.x - portal.x) <= portal.halfW &&
          Math.abs(carPos.z - portal.z) <= portal.halfL &&
          carPos.y <= 3.0
        ) {
          portal.triggered = true;
          hitTurboPortal = true;
        }
      }
    }

    return { coinsPicked, hitTurboPortal, pickedPositions };
  }

  public getTotalCoinCount(): number {
    return this.coins.length;
  }

  public clear(): void {
    for (const coin of this.coins) this.group.remove(coin.mesh);
    for (const portal of this.portals) this.group.remove(portal.mesh);
    this.coins.length = 0;
    this.portals.length = 0;
  }
}
