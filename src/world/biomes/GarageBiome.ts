import * as THREE from 'three';
import type { AssetLoader } from '../../graphics/AssetLoader';
import {
  createGarageFloorTexture,
  createGarageWallTexture,
  createMetalRampTexture,
  createSpillPuddleTexture,
} from '../../graphics/BiomeTextures';
import { createToyRugTexture } from '../../graphics/ProceduralTextures';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { TrackCollectibles } from '../../entities/TrackCollectibles';
import { getBiomeSpec } from '../BiomeCatalog';
import { BaseTrackBiome } from './BaseTrackBiome';

export class GarageBiome extends BaseTrackBiome {
  private constructor(
    physics: PhysicsWorld,
    collectibles: TrackCollectibles,
    toolboxProto: THREE.Group,
    coneProto: THREE.Group,
    dominoProto: THREE.Group,
  ) {
    super(getBiomeSpec('giant_garage_4'), physics, collectibles);

    const floorMat = new THREE.MeshStandardMaterial({
      map: createGarageFloorTexture(10, 78),
      roughness: 0.42,
      metalness: 0.12,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: createGarageWallTexture(),
      roughness: 0.72,
    });
    const startMat = new THREE.MeshStandardMaterial({
      map: createToyRugTexture(),
      roughness: 0.85,
    });

    this.buildShell(floorMat, wallMat, '#384152', startMat);
    this.buildSideRails('#ff7a1a', '#263238');
    this.buildDistanceMarkers('#ff7a1a');
    this.buildFinishArch();
    this.buildDecor(toolboxProto, coneProto);
    this.buildCourse(toolboxProto, coneProto, dominoProto);
    this.resetDynamicProps();
  }

  public static async create(
    physics: PhysicsWorld,
    loader: AssetLoader,
  ): Promise<GarageBiome> {
    const [collectibles, toolbox, cone, domino] = await Promise.all([
      TrackCollectibles.create(loader),
      loader.loadModel('./models/giant_toolbox.glb'),
      loader.loadModel('./models/giant_cone.glb'),
      loader.loadModel('./models/giant_domino.glb'),
    ]);
    return new GarageBiome(physics, collectibles, toolbox, cone, domino);
  }

  private buildDecor(toolbox: THREE.Group, cone: THREE.Group): void {
    for (let z = 36; z < this.spec.finishZ; z += 56) {
      const side = (z / 56) % 2 === 0 ? -1 : 1;
      const tb = toolbox.clone(true);
      tb.scale.setScalar(1.9);
      tb.position.set(side * 12.6, 0, z);
      tb.rotation.y = side * 0.4;
      this.group.add(tb);

      const giantTire = new THREE.Mesh(
        new THREE.TorusGeometry(2.0, 0.85, 14, 24),
        new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.78 }),
      );
      giantTire.position.set(-side * 12.8, 2.8, z + 26);
      giantTire.rotation.y = Math.PI / 2;
      giantTire.castShadow = true;
      this.group.add(giantTire);

      const c = cone.clone(true);
      c.scale.setScalar(1.4);
      c.position.set(side * 10.6, 0, z + 38);
      this.group.add(c);
    }
  }

  private buildCourse(toolbox: THREE.Group, cone: THREE.Group, domino: THREE.Group): void {
    const metalTop = new THREE.MeshStandardMaterial({ map: createMetalRampTexture(), roughness: 0.28, metalness: 0.42 });
    const metalSide = new THREE.MeshStandardMaterial({ color: '#3f4a5a', roughness: 0.38, metalness: 0.55 });
    const rampMats = [metalSide, metalSide, metalTop, metalSide, metalSide, metalSide];
    const oilTex = createSpillPuddleTexture('rgba(28, 32, 42, 0.88)', 'rgba(85, 58, 128, 0.55)');

    // 1. Largada + Slalom de Cones derrubaveis!
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.72, 10), new THREE.Vector3(0, 0.72, 24), 5);
    this.addDynamicCone(cone, -2.2, 34);
    this.addDynamicCone(cone, 2.2, 42);
    this.addDynamicCone(cone, 0, 50);
    this.addFlushRamp(0, 62, 3.4, 0.24, 4.8, -0.23, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.1, 66), new THREE.Vector3(0, 2.1, 82), 6, 2.3);

    // 2. Portal #1 + Caixa de Ferramentas + Oil Drift
    this.collectibles.addTurboPortal(0, 96);
    this.addToolboxObstacle(toolbox, -3.5, 112);
    this.addSlipZone(1.6, 126, 3.6, 6.2, oilTex);
    this.addToolboxObstacle(toolbox, 3.5, 142);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.8, 108), new THREE.Vector3(0, 0.8, 148), 7);

    // 3. Bancada Metalica Longa (158..224m)
    this.addFlushRamp(0, 162, 2.8, 0.22, 4.8, -0.22, rampMats);
    this.addElevatedDeck(0, 2.15, 190, 2.6, 0.16, 24.0, metalTop, '#ff7a1a');
    this.addFlushRamp(0, 218, 2.8, 0.22, 4.6, 0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.9, 170), new THREE.Vector3(0, 2.9, 210), 10);

    // 4. Portal #2 + Boliche de Cones & Dominos (232..320m)
    this.collectibles.addTurboPortal(0, 236);
    for (const cx of [-2.4, 0, 2.4]) this.addDynamicCone(cone, cx, 254);
    this.addSlipZone(-1.8, 274, 3.8, 6.2, oilTex);
    this.addDominoLine(domino, 2.4, 286, 6, 1.5);
    this.collectibles.addTurboPortal(0, 304);
    this.addFlushRamp(-2.4, 322, 2.3, 0.24, 4.6, -0.22, rampMats);
    this.addFlushRamp(2.4, 322, 2.3, 0.24, 4.6, -0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.2, 326), new THREE.Vector3(0, 2.2, 344), 7, 2.3);

    // 5. Sprint Final + Portal #4 + Mega Rampa (356..440m)
    this.collectibles.addTurboPortal(0, 362);
    this.addBlockTower(-2.4, 376);
    this.addBlockTower(2.4, 376);
    this.addFlushRamp(0, 398, 3.8, 0.24, 5.4, -0.24, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.5, 402), new THREE.Vector3(0, 2.5, 424), 8, 2.7);
    for (const cx of [-2.0, 2.0]) this.addDynamicCone(cone, cx, 426);
  }

  private addToolboxObstacle(proto: THREE.Group, x: number, z: number): void {
    const tb = proto.clone(true);
    tb.position.set(x, 0, z);
    tb.rotation.y = x < 0 ? 0.25 : -0.25;
    this.group.add(tb);
    this.staticBindings.push(
      this.physics.addStaticBox({ x: 1.2, y: 0.72, z: 0.65 }, { x, y: 0.72, z }, new THREE.Euler(0, tb.rotation.y, 0), 0.06, 0.22),
    );
  }
}
