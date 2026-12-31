import * as THREE from 'three';
import type { AssetLoader } from '../../graphics/AssetLoader';
import { createGardenFenceTexture, createGardenGrassTexture } from '../../graphics/BiomeTextures';
import { createRampStripesTexture } from '../../graphics/ProceduralTextures';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { TrackCollectibles } from '../../entities/TrackCollectibles';
import { getBiomeSpec } from '../BiomeCatalog';
import { BaseTrackBiome } from './BaseTrackBiome';

export class GardenBiome extends BaseTrackBiome {
  private constructor(
    physics: PhysicsWorld,
    collectibles: TrackCollectibles,
    potProto: THREE.Group,
    dominoProto: THREE.Group,
  ) {
    super(getBiomeSpec('giant_garden_3'), physics, collectibles);

    const floorMat = new THREE.MeshStandardMaterial({
      map: createGardenGrassTexture(10, 72),
      roughness: 0.78,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: createGardenFenceTexture(),
      roughness: 0.68,
    });
    const startMat = new THREE.MeshStandardMaterial({
      color: '#d49d64',
      roughness: 0.62,
    });

    this.buildShell(floorMat, wallMat, '#8d5524', startMat);
    this.buildSideRails('#c88b4b', '#32d77b');
    this.buildDistanceMarkers('#26b363');
    this.buildFinishArch();
    this.buildDecor(potProto);
    this.buildCourse(potProto, dominoProto);
    this.resetDynamicProps();
  }

  public static async create(
    physics: PhysicsWorld,
    loader: AssetLoader,
  ): Promise<GardenBiome> {
    const [collectibles, pot, domino] = await Promise.all([
      TrackCollectibles.create(loader),
      loader.loadModel('./models/giant_flowerpot.glb'),
      loader.loadModel('./models/giant_domino.glb'),
    ]);
    return new GardenBiome(physics, collectibles, pot, domino);
  }

  private buildDecor(potProto: THREE.Group): void {
    for (let z = 28; z < this.spec.finishZ; z += 42) {
      const side = (z / 42) % 2 === 0 ? -1 : 1;
      const p = potProto.clone(true);
      p.scale.setScalar(1.7);
      p.position.set(side * 12.6, 0, z);
      p.rotation.y = z * 0.2;
      this.group.add(p);

      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 16, 12),
        new THREE.MeshStandardMaterial({ color: '#2ea848', roughness: 0.85 }),
      );
      bush.position.set(-side * 13.0, 1.8, z + 20);
      bush.scale.set(1.2, 0.85, 1.2);
      bush.castShadow = true;
      this.group.add(bush);
    }
  }

  private buildCourse(potProto: THREE.Group, dominoProto: THREE.Group): void {
    const rampTop = new THREE.MeshStandardMaterial({ map: createRampStripesTexture(), roughness: 0.34 });
    const deckWood = new THREE.MeshStandardMaterial({ color: '#b57b42', roughness: 0.56 });
    const rampMats = [deckWood, deckWood, rampTop, deckWood, deckWood, deckWood];

    // 1. Largada + Bolas quicando + Rampa off-road
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.72, 10), new THREE.Vector3(0, 0.72, 24), 5);
    this.addBouncingBall(-2.2, 34, 0.92, '#ff3b4e');
    this.addBouncingBall(2.2, 42, 0.92, '#ffd43b');
    this.addFlushRamp(0, 52, 3.4, 0.24, 4.6, -0.23, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.0, 56), new THREE.Vector3(0, 2.0, 72), 6, 2.2);

    // 2. Vasos gigantes + Portal #1
    this.addPotObstacle(potProto, -3.5, 86);
    this.addPotObstacle(potProto, 3.6, 102);
    this.collectibles.addTurboPortal(0, 94);
    this.addBouncingBall(0, 118, 1.05, '#29a3fa');
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.8, 106), new THREE.Vector3(0, 0.8, 128), 6);

    // 3. Passarela de Madeira Elevada (136..196m)
    this.addFlushRamp(0, 140, 2.8, 0.22, 4.8, -0.22, rampMats);
    this.addElevatedDeck(0, 2.15, 162, 2.6, 0.16, 18.0, deckWood, '#8d5524');
    this.addFlushRamp(0, 184, 2.8, 0.22, 4.6, 0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.9, 148), new THREE.Vector3(0, 2.9, 176), 9);

    // 4. Parque de Bolas & Dominos + Portal #2 (206..290m)
    this.collectibles.addTurboPortal(0, 206);
    this.addBouncingBall(-2.8, 224, 0.96, '#ff7a1a');
    this.addBouncingBall(2.8, 228, 0.96, '#a855f7');
    this.addBouncingBall(0, 236, 1.10, '#ff3b4e');
    this.addFlushRamp(-2.4, 252, 2.3, 0.24, 4.5, -0.22, rampMats);
    this.addFlushRamp(2.4, 252, 2.3, 0.24, 4.5, -0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.1, 256), new THREE.Vector3(0, 2.1, 272), 6, 2.2);
    this.addDominoLine(dominoProto, -2.5, 282, 5, 1.55);
    this.addPotObstacle(potProto, 3.6, 294);

    // 5. Sprint final + Portal #3 + Mega Salto (306..400m)
    this.collectibles.addTurboPortal(0, 314);
    this.addBouncingBall(-2.4, 332, 0.92, '#ffd43b');
    this.addBouncingBall(2.4, 338, 0.92, '#29a3fa');
    this.addBlockTower(0, 348);
    this.addFlushRamp(0, 364, 3.7, 0.24, 5.2, -0.24, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.4, 368), new THREE.Vector3(0, 2.4, 386), 7, 2.6);
  }

  private addPotObstacle(proto: THREE.Group, x: number, z: number): void {
    const p = proto.clone(true);
    p.position.set(x, 0, z);
    this.group.add(p);
    this.staticBindings.push(
      this.physics.addStaticBox({ x: 0.95, y: 1.5, z: 0.95 }, { x, y: 1.5, z }, undefined, 0.05, 0.22),
    );
  }
}
