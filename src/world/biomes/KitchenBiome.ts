import * as THREE from 'three';
import type { AssetLoader } from '../../graphics/AssetLoader';
import {
  createKitchenTileTexture,
  createKitchenWallTexture,
  createSpillPuddleTexture,
} from '../../graphics/BiomeTextures';
import { createRampStripesTexture, createToyRugTexture } from '../../graphics/ProceduralTextures';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { TrackCollectibles } from '../../entities/TrackCollectibles';
import { getBiomeSpec } from '../BiomeCatalog';
import { BaseTrackBiome } from './BaseTrackBiome';

export class KitchenBiome extends BaseTrackBiome {
  private constructor(
    physics: PhysicsWorld,
    collectibles: TrackCollectibles,
    toasterProto: THREE.Group,
    milkProto: THREE.Group,
    mugProto: THREE.Group,
    dominoProto: THREE.Group,
  ) {
    super(getBiomeSpec('giant_kitchen_2'), physics, collectibles);

    const floorMat = new THREE.MeshStandardMaterial({
      map: createKitchenTileTexture(10, 62),
      roughness: 0.28,
      metalness: 0.08,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: createKitchenWallTexture(),
      roughness: 0.52,
    });
    const rugMat = new THREE.MeshStandardMaterial({
      map: createToyRugTexture(),
      roughness: 0.85,
    });

    this.buildShell(floorMat, wallMat, '#fef6e4', rugMat);
    this.buildSideRails('#25d6b5', '#fff8ea');
    this.buildDistanceMarkers('#17b396');
    this.buildFinishArch();
    this.buildDecor(toasterProto, milkProto, mugProto);
    this.buildCourse(toasterProto, milkProto, mugProto, dominoProto);
    this.resetDynamicProps();
  }

  public static async create(
    physics: PhysicsWorld,
    loader: AssetLoader,
  ): Promise<KitchenBiome> {
    const [collectibles, toaster, milk, mug, domino] = await Promise.all([
      TrackCollectibles.create(loader),
      loader.loadModel('./models/giant_toaster.glb'),
      loader.loadModel('./models/giant_milk.glb'),
      loader.loadModel('./models/giant_mug.glb'),
      loader.loadModel('./models/giant_domino.glb'),
    ]);
    return new KitchenBiome(physics, collectibles, toaster, milk, mug, domino);
  }

  private buildDecor(toaster: THREE.Group, milk: THREE.Group, mug: THREE.Group): void {
    for (let z = 34; z < this.spec.finishZ; z += 52) {
      const side = (z / 52) % 2 === 0 ? -1 : 1;
      const t = toaster.clone(true);
      t.scale.setScalar(1.9);
      t.position.set(side * 12.2, 0, z);
      t.rotation.y = side * 0.6;
      this.group.add(t);

      const m = milk.clone(true);
      m.scale.setScalar(1.6);
      m.position.set(-side * 12.4, 0, z + 22);
      m.rotation.y = -side * 0.4;
      this.group.add(m);

      const c = mug.clone(true);
      c.scale.setScalar(1.7);
      c.position.set(side * 11.4, 0, z + 34);
      this.group.add(c);
    }
  }

  private buildCourse(
    toaster: THREE.Group,
    milk: THREE.Group,
    mug: THREE.Group,
    domino: THREE.Group,
  ): void {
    const rampTop = new THREE.MeshStandardMaterial({ map: createRampStripesTexture(), roughness: 0.25 });
    const woodSide = new THREE.MeshStandardMaterial({ color: '#c48a4e', roughness: 0.45 });
    const rampMats = [woodSide, woodSide, rampTop, woodSide, woodSide, woodSide];
    const jamTex = createSpillPuddleTexture('rgba(255, 59, 107, 0.92)', 'rgba(204, 24, 72, 0.85)');
    const honeyTex = createSpillPuddleTexture('rgba(255, 183, 3, 0.92)', 'rgba(217, 130, 0, 0.82)');

    // 1. Largada + Poça de Geleia #1 (drift!) + Rampa Tabua
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.72, 10), new THREE.Vector3(0, 0.72, 24), 5);
    this.addSlipZone(-1.4, 34, 3.6, 5.2, jamTex);
    this.addFlushRamp(0, 46, 3.2, 0.24, 4.4, -0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 1.8, 49), new THREE.Vector3(0, 1.8, 63), 6, 2.0);

    // 2. Torradeira & Caixa de Leite + Portal #1
    this.addStaticProp(toaster, 3.8, 76, 1.2, 0.9, 1.1, 0.9);
    this.addStaticProp(milk, -3.9, 88, 1.1, 0.9, 1.7, 0.9);
    this.collectibles.addTurboPortal(0, 82);
    this.addBlockTower(0, 102);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.75, 92), new THREE.Vector3(0, 0.75, 110), 5);

    // 3. Bancada Elevada (Rota Alta) vs Poça de Mel #2 + Dominos
    this.addFlushRamp(-2.4, 120, 2.2, 0.22, 4.6, -0.22, rampMats);
    this.addElevatedDeck(-2.4, 2.06, 140, 2.0, 0.16, 15.0, new THREE.MeshStandardMaterial({ color: '#f3d2a4', roughness: 0.36 }), '#17b396');
    this.addFlushRamp(-2.4, 159.2, 2.2, 0.22, 4.2, 0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(-2.4, 2.8, 128), new THREE.Vector3(-2.4, 2.8, 152), 8);
    this.addSlipZone(2.8, 138, 3.2, 7.0, honeyTex);
    this.addDominoLine(domino, 2.8, 148, 5, 1.5);

    // 4. Slalom de Canecas + Portal #2
    this.addStaticProp(mug, -3.2, 178, 1.15, 1.0, 1.3, 1.0);
    this.addStaticProp(mug, 3.2, 192, 1.15, 1.0, 1.3, 1.0);
    this.collectibles.addTurboPortal(0, 186);
    this.addFlushRamp(0, 206, 3.4, 0.24, 4.5, -0.23, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.0, 209), new THREE.Vector3(0, 2.0, 224), 6, 2.2);

    // 5. Trecho final escorregadio (Geleia!) + Portal #3 + Mega Salto (240..360m)
    this.addSlipZone(0, 246, 4.4, 7.5, jamTex);
    this.addBlockTower(-2.6, 258);
    this.addBlockTower(2.6, 272);
    this.collectibles.addTurboPortal(0, 286);
    this.addStaticProp(toaster, -3.8, 300, 1.25, 0.95, 1.1, 0.95);
    this.addStaticProp(milk, 3.9, 312, 1.15, 0.95, 1.7, 0.95);
    this.addFlushRamp(0, 326, 3.6, 0.24, 5.0, -0.23, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.2, 329), new THREE.Vector3(0, 2.2, 346), 7, 2.4);
    this.addDominoLine(domino, 0, 346, 4, 1.5);
  }

  private addStaticProp(
    proto: THREE.Group,
    x: number,
    z: number,
    scale: number,
    hx: number,
    hy: number,
    hz: number,
  ): void {
    const mesh = proto.clone(true);
    mesh.scale.setScalar(scale);
    mesh.position.set(x, 0, z);
    this.group.add(mesh);
    this.staticBindings.push(
      this.physics.addStaticBox({ x: hx, y: hy, z: hz }, { x, y: hy, z }, undefined, 0.06, 0.25),
    );
  }
}
