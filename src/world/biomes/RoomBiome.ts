import * as THREE from 'three';
import type { AssetLoader } from '../../graphics/AssetLoader';
import {
  createGiantRulerTexture,
  createRampStripesTexture,
  createToyBlockTexture,
} from '../../graphics/ProceduralTextures';
import type { PhysicsBodyBinding, PhysicsWorld } from '../../physics/PhysicsWorld';
import { TrackCollectibles } from '../../entities/TrackCollectibles';
import {
  ROOM_FINISH_Z,
  buildDistanceMarkers,
  buildFinishArch,
  buildRoomShell,
  buildSideRailsAndGiantDecor,
  cloneCrayonWithColor,
  createRecordFlag,
} from './RoomEnvironmentBuilder';

interface DynamicSpawn {
  mesh: THREE.Object3D;
  halfExtents: { x: number; y: number; z: number };
  position: { x: number; y: number; z: number };
  mass: number;
  friction: number;
  restitution: number;
  yaw?: number;
}

export class RoomBiome {
  public readonly group = new THREE.Group();
  public readonly collectibles: TrackCollectibles;
  private readonly physics: PhysicsWorld;
  private readonly staticBindings: PhysicsBodyBinding[] = [];
  private readonly dynamicBindings: PhysicsBodyBinding[] = [];
  private readonly dynamicSpawns: DynamicSpawn[] = [];
  private readonly blockGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
  private readonly blockMats: THREE.MeshStandardMaterial[] = [];
  private readonly recordFlagGroup: THREE.Group;

  private constructor(
    physics: PhysicsWorld,
    collectibles: TrackCollectibles,
    mugProto: THREE.Group,
    crayonProto: THREE.Group,
    diceProto: THREE.Group,
    dominoProto: THREE.Group,
  ) {
    this.physics = physics;
    this.collectibles = collectibles;
    this.group.name = 'room_biome_stage';
    this.group.add(collectibles.group);

    const palette = [
      { l: 'T', bg: '#ff5252', b: '#c41e3a' },
      { l: 'O', bg: '#ffd23f', b: '#d98a00' },
      { l: 'Y', bg: '#2d9cff', b: '#115da8' },
      { l: 'R', bg: '#2ed573', b: '#168746' },
      { l: 'I', bg: '#ff8c2b', b: '#bd5200' },
      { l: 'D', bg: '#9b59ff', b: '#6125b8' },
    ];
    for (const item of palette) {
      this.blockMats.push(
        new THREE.MeshStandardMaterial({
          map: createToyBlockTexture(item.l, item.bg, item.b),
          roughness: 0.36,
          metalness: 0.04,
        }),
      );
    }

    buildRoomShell(this.group, this.physics, this.staticBindings);
    buildDistanceMarkers(this.group);
    buildFinishArch(this.group);
    buildSideRailsAndGiantDecor(
      this.group,
      this.physics,
      this.staticBindings,
      crayonProto,
      diceProto,
    );
    this.buildCourse(mugProto, crayonProto, diceProto, dominoProto);

    this.recordFlagGroup = createRecordFlag();
    this.group.add(this.recordFlagGroup);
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

  private buildCourse(
    mugProto: THREE.Group,
    crayonProto: THREE.Group,
    diceProto: THREE.Group,
    dominoProto: THREE.Group,
  ): void {
    const rampTex = createRampStripesTexture();
    const rampTopMat = new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.28 });
    const rampSideMat = new THREE.MeshStandardMaterial({ color: '#ff6d00', roughness: 0.34 });
    const rampMats = [rampSideMat, rampSideMat, rampTopMat, rampSideMat, rampSideMat, rampSideMat];

    // 1. Trilha inicial de moedas guiando a saida do estilingue
    this.collectibles.addCoinLine(
      new THREE.Vector3(0, 0.72, 9),
      new THREE.Vector3(0, 0.72, 20),
      5,
    );

    // 2. Rampa de Livros #1 (z = 26) + arco de moedas no ar
    this.addRamp(0, 0.62, 26, 3.2, 0.24, 3.6, -0.24, rampMats);
    this.collectibles.addCoinLine(
      new THREE.Vector3(0, 1.5, 29),
      new THREE.Vector3(0, 1.5, 41),
      5,
      1.85,
    );

    // 3. Zona Domino (esq) + Caneca Gigante (dir) + Portal de Turbo #1
    this.addDominoLine(dominoProto, -2.6, 46, 5, 1.55);
    this.collectibles.addCoinLine(
      new THREE.Vector3(-2.6, 0.75, 55),
      new THREE.Vector3(-2.6, 0.75, 61),
      3,
    );

    const mug = mugProto.clone(true);
    mug.position.set(4.1, 0, 50);
    mug.rotation.y = -0.8;
    this.group.add(mug);
    this.staticBindings.push(
      this.physics.addStaticBox({ x: 1.15, y: 1.3, z: 1.15 }, { x: 4.1, y: 1.3, z: 50 }),
    );
    this.collectibles.addTurboPortal(0.9, 57);
    this.collectibles.addCoinLine(
      new THREE.Vector3(0.9, 0.75, 61),
      new THREE.Vector3(0.9, 0.75, 69),
      4,
    );

    // 4. Bifurcacao: Rota Alta (Regua-Ponte em x = -2.3) vs Rota Baixa (Dados & Blocos)
    this.addRamp(-2.3, 1.05, 74, 2.0, 0.22, 4.4, -0.24, rampMats);
    const rulerMat = new THREE.MeshStandardMaterial({
      map: createGiantRulerTexture(),
      roughness: 0.34,
    });
    const rulerSide = new THREE.MeshStandardMaterial({
      color: '#d4a648',
      roughness: 0.44,
    });
    const rulerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.30, 28.0),
      [rulerSide, rulerSide, rulerMat, rulerSide, rulerSide, rulerSide],
    );
    rulerMesh.position.set(-2.3, 1.98, 92.0);
    rulerMesh.castShadow = true;
    rulerMesh.receiveShadow = true;
    this.group.add(rulerMesh);
    this.staticBindings.push(
      this.physics.addStaticBox(
        { x: 1.9, y: 0.15, z: 14.0 },
        { x: -2.3, y: 1.98, z: 92.0 },
        undefined,
        0.35,
        0.05,
      ),
    );
    for (const pz of [86, 102]) {
      const support = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.85, 2.2),
        this.blockMats[pz === 86 ? 2 : 0],
      );
      support.position.set(-2.3, 0.925, pz);
      support.castShadow = true;
      support.receiveShadow = true;
      this.group.add(support);
      this.staticBindings.push(
        this.physics.addStaticBox(
          { x: 0.75, y: 0.925, z: 1.1 },
          { x: -2.3, y: 0.925, z: pz },
          undefined,
          0.05,
          0.2,
        ),
      );
    }
    this.collectibles.addCoinLine(
      new THREE.Vector3(-2.3, 2.85, 81),
      new THREE.Vector3(-2.3, 2.85, 104),
      8,
    );
    this.addRamp(-2.3, 1.65, 109.2, 2.0, 0.22, 3.6, 0.24, rampMats);
    this.collectibles.addCoinLine(
      new THREE.Vector3(-2.3, 2.1, 113),
      new THREE.Vector3(-2.3, 1.0, 120),
      3,
      1.1,
    );

    // Rota Baixa (Dados gigantes empurraveis + torre ABC)
    this.addDynamicDie(diceProto, 3.1, 86, 0.72, 1.6);
    this.addDynamicDie(diceProto, 4.4, 91, 0.62, 1.1);
    this.addBlockTower(2.6, 100);
    this.collectibles.addCoinLine(
      new THREE.Vector3(2.8, 0.75, 79),
      new THREE.Vector3(2.8, 0.75, 108),
      5,
    );

    // 5. Slalom dos Giz de Cera + Portal de Turbo #2
    this.addCrayonObstacle(crayonProto, -3.5, 127, 0.35, '#ff3b4e');
    this.addCrayonObstacle(crayonProto, 3.6, 134, -0.35, '#2ed573');
    this.collectibles.addTurboPortal(0, 141);
    this.addCrayonObstacle(crayonProto, -2.8, 149, 0.28, '#9b59ff');
    this.collectibles.addCoinLine(
      new THREE.Vector3(0, 0.85, 137),
      new THREE.Vector3(0, 0.85, 152),
      5,
      0.8,
    );

    // 6. Mega Rampa Final + Festa de Dominos e Blocos antes dos 200m
    this.addRamp(0, 0.92, 160, 3.4, 0.26, 4.2, -0.28, rampMats);
    this.collectibles.addCoinLine(
      new THREE.Vector3(0, 2.1, 163),
      new THREE.Vector3(0, 2.1, 178),
      6,
      2.4,
    );
    this.addDominoLine(dominoProto, 2.5, 178, 4, 1.55);
    this.addBlockTower(-2.4, 184);
    this.collectibles.addCoinLine(
      new THREE.Vector3(0, 0.75, 188),
      new THREE.Vector3(0, 0.75, 197),
      4,
    );
  }

  private addRamp(
    x: number,
    y: number,
    z: number,
    halfW: number,
    halfH: number,
    halfL: number,
    angleX: number,
    mats: THREE.Material[],
  ): void {
    const rot = new THREE.Euler(angleX, 0, 0);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 2, halfH * 2, halfL * 2),
      mats,
    );
    mesh.position.set(x, y, z);
    mesh.rotation.copy(rot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.staticBindings.push(
      this.physics.addStaticBox({ x: halfW, y: halfH, z: halfL }, { x, y, z }, rot, 0.14, 0.04),
    );
  }

  private addCrayonObstacle(
    proto: THREE.Group,
    x: number,
    z: number,
    yaw: number,
    colorHex: string,
  ): void {
    const mesh = cloneCrayonWithColor(proto, colorHex);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = yaw;
    this.group.add(mesh);
    this.staticBindings.push(
      this.physics.addStaticBox(
        { x: 2.2, y: 0.36, z: 0.30 },
        { x, y: 0.36, z },
        new THREE.Euler(0, yaw, 0),
        0.05,
        0.26,
      ),
    );
  }

  private addDynamicDie(
    proto: THREE.Group,
    x: number,
    z: number,
    halfSize: number,
    mass: number,
  ): void {
    const mesh = proto.clone(true);
    mesh.scale.setScalar((halfSize * 2) / 1.4);
    this.group.add(mesh);
    this.dynamicSpawns.push({
      mesh,
      halfExtents: { x: halfSize, y: halfSize, z: halfSize },
      position: { x, y: halfSize + 0.02, z },
      mass,
      friction: 0.45,
      restitution: 0.32,
    });
  }

  private addDominoLine(
    proto: THREE.Group,
    x: number,
    startZ: number,
    count: number,
    spacing: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const mesh = proto.clone(true);
      this.group.add(mesh);
      this.dynamicSpawns.push({
        mesh,
        halfExtents: { x: 0.54, y: 1.05, z: 0.15 },
        position: { x, y: 1.06, z: startZ + i * spacing },
        mass: 0.55,
        friction: 0.55,
        restitution: 0.12,
        yaw: Math.PI / 2,
      });
    }
  }

  private addBlockTower(x: number, z: number): void {
    const rows = [
      { count: 3, y: 0.48, startX: x - 1.05 },
      { count: 2, y: 1.44, startX: x - 0.52 },
      { count: 1, y: 2.40, startX: x },
    ];
    let idx = Math.floor(z);
    for (const row of rows) {
      for (let c = 0; c < row.count; c += 1) {
        const mesh = new THREE.Mesh(
          this.blockGeo,
          this.blockMats[idx % this.blockMats.length],
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.dynamicSpawns.push({
          mesh,
          halfExtents: { x: 0.475, y: 0.475, z: 0.475 },
          position: { x: row.startX + c * 1.05, y: row.y, z },
          mass: 0.52,
          friction: 0.48,
          restitution: 0.25,
        });
        idx += 1;
      }
    }
  }

  public updateRecordFlag(bestDistance: number): void {
    if (bestDistance <= 5) {
      this.recordFlagGroup.visible = false;
      return;
    }
    this.recordFlagGroup.visible = true;
    this.recordFlagGroup.position.set(6.4, 0, Math.min(ROOM_FINISH_Z, bestDistance));
  }

  public resetDynamicProps(): void {
    for (const b of this.dynamicBindings) {
      this.physics.removeBinding(b);
    }
    this.dynamicBindings.length = 0;

    for (const spec of this.dynamicSpawns) {
      const binding = this.physics.addDynamicBox(
        spec.halfExtents,
        spec.position,
        spec.mass,
        spec.friction,
        spec.restitution,
        spec.mesh,
      );
      if (spec.yaw) {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spec.yaw, 0));
        binding.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      }
      this.dynamicBindings.push(binding);
    }
    this.collectibles.resetRun();
  }

  public setEnabled(enabled: boolean): void {
    this.group.visible = enabled;
  }

  public dispose(): void {
    for (const b of this.staticBindings) this.physics.removeBinding(b);
    for (const b of this.dynamicBindings) this.physics.removeBinding(b);
    this.staticBindings.length = 0;
    this.dynamicBindings.length = 0;
    this.collectibles.clear();
    this.blockGeo.dispose();
    for (const m of this.blockMats) {
      m.map?.dispose();
      m.dispose();
    }
  }
}
