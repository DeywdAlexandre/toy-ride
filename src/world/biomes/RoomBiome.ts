import * as THREE from 'three';
import type { AssetLoader } from '../../graphics/AssetLoader';
import {
  createGiantRulerTexture,
  createRampStripesTexture,
  createToyRugTexture,
  createWallWallpaperTexture,
  createWoodFloorTexture,
} from '../../graphics/ProceduralTextures';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { TrackCollectibles } from '../../entities/TrackCollectibles';
import { getBiomeSpec } from '../BiomeCatalog';
import { BaseTrackBiome } from './BaseTrackBiome';
import { cloneCrayonWithColor } from './RoomEnvironmentBuilder';

export class RoomBiome extends BaseTrackBiome {
  private constructor(
    physics: PhysicsWorld,
    collectibles: TrackCollectibles,
    mugProto: THREE.Group,
    crayonProto: THREE.Group,
    diceProto: THREE.Group,
    dominoProto: THREE.Group,
  ) {
    super(getBiomeSpec('giant_room_1'), physics, collectibles);

    const floorMat = new THREE.MeshStandardMaterial({
      map: createWoodFloorTexture(14, 72),
      roughness: 0.56,
      metalness: 0.04,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: createWallWallpaperTexture(),
      roughness: 0.92,
    });
    const rugMat = new THREE.MeshStandardMaterial({
      map: createToyRugTexture(),
      roughness: 0.9,
    });

    this.buildShell(floorMat, wallMat, '#fff9ed', rugMat);
    this.buildSideRails('#ff7a1a', '#fff4d6');
    this.buildDistanceMarkers('#2d9cff');
    this.buildFinishArch();
    this.buildGiantDecor(crayonProto, diceProto);
    this.buildCourse(mugProto, crayonProto, diceProto, dominoProto);
    this.resetDynamicProps();
  }

  public static async create(
    physics: PhysicsWorld,
    loader: AssetLoader,
  ): Promise<RoomBiome> {
    const [collectibles, mug, crayon, dice, domino] = await Promise.all([
      TrackCollectibles.create(loader),
      loader.loadModel('./models/giant_mug.glb'),
      loader.loadModel('./models/giant_crayon.glb', { cloneMaterials: true }),
      loader.loadModel('./models/giant_dice.glb'),
      loader.loadModel('./models/giant_domino.glb'),
    ]);
    return new RoomBiome(physics, collectibles, mug, crayon, dice, domino);
  }

  private buildGiantDecor(crayonProto: THREE.Group, diceProto: THREE.Group): void {
    const colors = ['#ff4d5a', '#29a3fa', '#32d77b', '#ffd43b', '#9b59ff'];
    for (let z = 30; z < this.spec.finishZ; z += 44) {
      const side = (z / 44) % 2 === 0 ? -1 : 1;
      const giantBook = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 1.4, 3.8),
        new THREE.MeshStandardMaterial({ color: colors[Math.floor(z) % colors.length], roughness: 0.38 }),
      );
      giantBook.position.set(side * 12.6, 0.7, z);
      giantBook.rotation.y = side * 0.25;
      giantBook.castShadow = true;
      giantBook.receiveShadow = true;
      this.group.add(giantBook);

      const die = diceProto.clone(true);
      die.scale.setScalar(1.8);
      die.position.set(-side * 11.4, 0, z + 18);
      die.rotation.y = z * 0.08;
      this.group.add(die);

      const crayon = cloneCrayonWithColor(crayonProto, colors[(Math.floor(z) + 2) % colors.length]);
      crayon.scale.setScalar(1.4);
      crayon.position.set(side * 11.2, 0, z + 26);
      crayon.rotation.y = side * 0.55;
      this.group.add(crayon);
    }
  }

  private buildCourse(
    mugProto: THREE.Group,
    crayonProto: THREE.Group,
    diceProto: THREE.Group,
    dominoProto: THREE.Group,
  ): void {
    const rampTopMat = new THREE.MeshStandardMaterial({ map: createRampStripesTexture(), roughness: 0.28 });
    const rampSideMat = new THREE.MeshStandardMaterial({ color: '#ff6d00', roughness: 0.34 });
    const rampMats = [rampSideMat, rampSideMat, rampTopMat, rampSideMat, rampSideMat, rampSideMat];

    // 1. Saida + Rampa #1 flush (0..45m)
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.72, 9), new THREE.Vector3(0, 0.72, 20), 5);
    this.addFlushRamp(0, 26, 3.2, 0.24, 3.8, -0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 1.5, 29), new THREE.Vector3(0, 1.5, 41), 5, 1.85);

    // 2. Dominos + Caneca Gigante + Portal #1 (45..70m)
    this.addDominoLine(dominoProto, -2.6, 46, 5, 1.55);
    this.collectibles.addCoinLine(new THREE.Vector3(-2.6, 0.75, 55), new THREE.Vector3(-2.6, 0.75, 61), 3);
    const mug = mugProto.clone(true);
    mug.position.set(4.1, 0, 50);
    mug.rotation.y = -0.8;
    this.group.add(mug);
    this.staticBindings.push(this.physics.addStaticBox({ x: 1.15, y: 1.3, z: 1.15 }, { x: 4.1, y: 1.3, z: 50 }));
    this.collectibles.addTurboPortal(0.9, 57);
    this.collectibles.addCoinLine(new THREE.Vector3(0.9, 0.75, 61), new THREE.Vector3(0.9, 0.75, 69), 4);

    // 3. Bifurcacao: Ponte-Regua flush vs Dados & Torre ABC (70..120m)
    this.addFlushRamp(-2.3, 74, 2.0, 0.22, 4.6, -0.22, rampMats);
    const rulerMat = new THREE.MeshStandardMaterial({ map: createGiantRulerTexture(), roughness: 0.34 });
    const rulerSide = new THREE.MeshStandardMaterial({ color: '#d4a648', roughness: 0.44 });
    this.addElevatedDeck(
      -2.3,
      2.06,
      92.0,
      1.9,
      0.16,
      14.0,
      [rulerSide, rulerSide, rulerMat, rulerSide, rulerSide, rulerSide],
      '#2d9cff',
    );
    this.collectibles.addCoinLine(new THREE.Vector3(-2.3, 2.85, 81), new THREE.Vector3(-2.3, 2.85, 104), 8);
    this.addFlushRamp(-2.3, 109.2, 2.0, 0.22, 4.0, 0.22, rampMats);
    this.addDynamicDie(diceProto, 3.1, 86, 0.72, 1.5);
    this.addDynamicDie(diceProto, 4.4, 91, 0.62, 1.1);
    this.addBlockTower(2.6, 100);
    this.collectibles.addCoinLine(new THREE.Vector3(2.8, 0.75, 79), new THREE.Vector3(2.8, 0.75, 108), 5);

    // 4. Slalom de Giz + Portal #2 (124..154m)
    this.addCrayonObstacle(crayonProto, -3.5, 127, 0.35, '#ff3b4e');
    this.addCrayonObstacle(crayonProto, 3.6, 134, -0.35, '#2ed573');
    this.collectibles.addTurboPortal(0, 141);
    this.addCrayonObstacle(crayonProto, -2.8, 149, 0.28, '#9b59ff');
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.85, 137), new THREE.Vector3(0, 0.85, 152), 5, 0.8);

    // 5. Rampa de Livros #2 FLUSH (corrigida!) + Dominos (158..200m)
    this.addFlushRamp(0, 160, 3.4, 0.24, 4.6, -0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.1, 163), new THREE.Vector3(0, 2.1, 178), 6, 2.2);
    this.addDominoLine(dominoProto, 2.5, 180, 4, 1.55);
    this.addBlockTower(-2.4, 186);

    // 6. Trecho Estendido (200..320m): Portal #3 + Salto Duplo + Boliche de Dados + Final!
    this.collectibles.addTurboPortal(0, 208);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 0.8, 212), new THREE.Vector3(0, 0.8, 222), 5);
    this.addFlushRamp(-2.4, 229, 2.3, 0.24, 4.2, -0.22, rampMats);
    this.addFlushRamp(2.4, 229, 2.3, 0.24, 4.2, -0.22, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.0, 232), new THREE.Vector3(0, 2.0, 246), 6, 2.0);
    this.addDynamicDie(diceProto, -2.1, 254, 0.78, 1.4);
    this.addDynamicDie(diceProto, 0, 256, 0.78, 1.4);
    this.addDynamicDie(diceProto, 2.1, 254, 0.78, 1.4);
    this.addCrayonObstacle(crayonProto, -3.4, 268, 0.30, '#ff7a1a');
    this.addCrayonObstacle(crayonProto, 3.4, 276, -0.30, '#29a3fa');
    this.collectibles.addTurboPortal(0, 283);
    this.addFlushRamp(0, 294, 3.5, 0.24, 4.8, -0.23, rampMats);
    this.collectibles.addCoinLine(new THREE.Vector3(0, 2.2, 297), new THREE.Vector3(0, 2.2, 312), 6, 2.2);
    this.addDominoLine(dominoProto, -2.2, 307, 4, 1.5);
    this.addBlockTower(2.5, 311);
  }

  private addCrayonObstacle(proto: THREE.Group, x: number, z: number, yaw: number, colorHex: string): void {
    const mesh = cloneCrayonWithColor(proto, colorHex);
    this.group.add(mesh);
    this.dynamicSpawns.push({
      mesh,
      kind: 'box',
      halfExtents: { x: 2.0, y: 0.34, z: 0.28 },
      position: { x, y: 0.36, z },
      mass: 2.0,
      friction: 0.12,
      restitution: 0.32,
      yaw,
    });
  }

  private addDynamicDie(proto: THREE.Group, x: number, z: number, halfSize: number, mass: number): void {
    const mesh = proto.clone(true);
    mesh.scale.setScalar((halfSize * 2) / 1.4);
    this.group.add(mesh);
    this.dynamicSpawns.push({
      mesh,
      kind: 'box',
      halfExtents: { x: halfSize, y: halfSize, z: halfSize },
      position: { x, y: halfSize + 0.02, z },
      mass,
      friction: 0.42,
      restitution: 0.32,
    });
  }
}
