import * as THREE from 'three';
import type { AssetLoader } from '../graphics/AssetLoader';

export type WheelTier = 1 | 2 | 3 | 4;
export type CarUpgradePart = 'bumper' | 'engine' | 'nitro' | 'spoiler';

export interface FuscaCarConfig {
  id: string;
  label: string;
  hex: string;
}

export const FUSCA_PAINT_COLORS: FuscaCarConfig[] = [
  { id: 'sky', label: 'Azul Clássico', hex: '#29a3fa' },
  { id: 'cherry', label: 'Vermelho Cereja', hex: '#ff3b4e' },
  { id: 'sun', label: 'Amarelo Sol', hex: '#ffc928' },
  { id: 'mint', label: 'Verde Menta', hex: '#25d685' },
  { id: 'turbo', label: 'Laranja Turbo', hex: '#ff7a1a' },
];

const WHEEL_RADII: Record<WheelTier, number> = {
  1: 0.26,
  2: 0.27,
  3: 0.30,
  4: 0.33,
};

const BASE_AXLE_Y = 0.26;

interface WheelSlot {
  id: 'fl' | 'fr' | 'rl' | 'rr';
  isFront: boolean;
  isLeft: boolean; // +X no Three.js quando carro olha para +Z
  position: THREE.Vector3;
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  tiers: Map<WheelTier, THREE.Group>;
}

const WHEEL_SLOTS_DEF: Array<{
  id: 'fl' | 'fr' | 'rl' | 'rr';
  isFront: boolean;
  isLeft: boolean;
  x: number;
  z: number;
}> = [
  { id: 'fl', isFront: true, isLeft: true, x: 0.56, z: 0.68 },
  { id: 'fr', isFront: true, isLeft: false, x: -0.56, z: 0.68 },
  { id: 'rl', isFront: false, isLeft: true, x: 0.58, z: -0.66 },
  { id: 'rr', isFront: false, isLeft: false, x: -0.58, z: -0.66 },
];

import type { CarId, CarSpec } from '../world/CarCatalog';
import { CAR_CATALOG } from '../world/CarCatalog';

export class FuscaCarVisual {
  public readonly root = new THREE.Group();
  private readonly chassisRoot = new THREE.Group();
  private readonly modelRotateRoot = new THREE.Group();
  private readonly wheelSlots: WheelSlot[] = [];
  private readonly upgradeGroups = new Map<CarUpgradePart, THREE.Group>();
  private readonly paintMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly popTimers = new Map<THREE.Object3D, number>();
  private readonly bodyCache = new Map<CarId, THREE.Group>();

  private currentCarSpec: CarSpec = CAR_CATALOG[0];
  private currentBodyMesh: THREE.Group | null = null;
  private currentColorHex = FUSCA_PAINT_COLORS[0].hex;
  private currentWheelTier: WheelTier = 1;
  private wheelSpinAngle = 0;
  private currentSteer = 0;
  private suspensionPhase = 0;
  private currentRideOffset = 0;
  private targetRideOffset = 0;

  private constructor() {
    this.root.name = 'fusca_rc_root';
    this.chassisRoot.name = 'fusca_chassis_root';
    this.modelRotateRoot.name = 'fusca_model_rotate';
    // Sculta (+X frente, +Y esquerda, +Z cima) -> glTF Y-up -> rotateY(-PI/2) => +Z frente, +X esquerda, +Y cima
    this.modelRotateRoot.rotation.y = -Math.PI / 2;

    this.chassisRoot.add(this.modelRotateRoot);
    this.root.add(this.chassisRoot);
  }

  public static async create(loader: AssetLoader): Promise<FuscaCarVisual> {
    const car = new FuscaCarVisual();

    const [
      body,
      w1,
      w2,
      w3,
      w4,
      upBumper,
      upEngine,
      upNitro,
      upSpoiler,
    ] = await Promise.all([
      loader.loadModel('./models/fusca_body.glb', { cloneMaterials: true }),
      loader.loadModel('./models/wheel_t1.glb'),
      loader.loadModel('./models/wheel_t2.glb'),
      loader.loadModel('./models/wheel_t3.glb'),
      loader.loadModel('./models/wheel_t4.glb'),
      loader.loadModel('./models/upgrade_bumper.glb'),
      loader.loadModel('./models/upgrade_engine.glb'),
      loader.loadModel('./models/upgrade_nitro.glb'),
      loader.loadModel('./models/upgrade_spoiler.glb'),
    ]);

    car.bodyCache.set('fusca', body);
    car.attachBodyMesh(body, CAR_CATALOG[0]);

    const upgradeEntries: Array<[CarUpgradePart, THREE.Group]> = [
      ['bumper', upBumper],
      ['engine', upEngine],
      ['nitro', upNitro],
      ['spoiler', upSpoiler],
    ];
    for (const [part, group] of upgradeEntries) {
      group.visible = false;
      group.name = `upgrade_${part}`;
      car.modelRotateRoot.add(group);
      car.upgradeGroups.set(part, group);
    }

    const wheelPrototypes: Record<WheelTier, THREE.Group> = {
      1: w1,
      2: w2,
      3: w3,
      4: w4,
    };

    car.buildWheelSlots(wheelPrototypes);
    car.setWheelTier(1, false);

    return car;
  }

  private attachBodyMesh(body: THREE.Group, spec: CarSpec): void {
    if (this.currentBodyMesh) {
      this.modelRotateRoot.remove(this.currentBodyMesh);
    }
    this.currentBodyMesh = body;
    this.currentCarSpec = spec;
    this.modelRotateRoot.add(body);
    this.registerPaintMaterials(body);
    this.setBodyColor(this.currentColorHex);
    this.chassisRoot.position.y = this.currentRideOffset + spec.bodyLiftY;
  }

  public async setCarSpec(spec: CarSpec, loader: AssetLoader): Promise<void> {
    if (spec.id === this.currentCarSpec.id && this.currentBodyMesh) return;
    let body = this.bodyCache.get(spec.id);
    if (!body) {
      body = await loader.loadModel(spec.modelPath, { cloneMaterials: true });
      this.bodyCache.set(spec.id, body);
    }
    this.attachBodyMesh(body, spec);
    for (const slot of this.wheelSlots) {
      slot.spinPivot.scale.setScalar(spec.wheelScale);
    }
    this.popTimers.set(body, 0.22);
  }

  public getCarSpec(): CarSpec {
    return this.currentCarSpec;
  }

  private registerPaintMaterials(body: THREE.Object3D): void {
    this.paintMaterials.length = 0;
    const seen = new Set<THREE.Material>();
    body.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        if (
          mat instanceof THREE.MeshStandardMaterial &&
          mat.name.toLowerCase().includes('body_paint')
        ) {
          // Verniz plastico/pintura brilhante estilo Toy Story / Pixar
          mat.roughness = 0.20;
          mat.metalness = 0.16;
          this.paintMaterials.push(mat);
        }
      }
    });
  }

  private buildWheelSlots(prototypes: Record<WheelTier, THREE.Group>): void {
    for (const def of WHEEL_SLOTS_DEF) {
      const steerPivot = new THREE.Group();
      steerPivot.name = `wheel_steer_${def.id}`;
      const spinPivot = new THREE.Group();
      spinPivot.name = `wheel_spin_${def.id}`;
      steerPivot.add(spinPivot);

      const position = new THREE.Vector3(def.x, WHEEL_RADII[1], def.z);
      steerPivot.position.copy(position);
      this.root.add(steerPivot);

      const tiers = new Map<WheelTier, THREE.Group>();
      const tierKeys: WheelTier[] = [1, 2, 3, 4];
      for (const tier of tierKeys) {
        const cloned = prototypes[tier].clone(true);
        // No glTF do Sculta a face externa fica em -Z; girando -PI/2 aponta para +X (esquerda), +PI/2 aponta para -X (direita)
        cloned.rotation.y = def.isLeft ? -Math.PI / 2 : Math.PI / 2;
        cloned.visible = tier === 1;
        spinPivot.add(cloned);
        tiers.set(tier, cloned);
      }

      this.wheelSlots.push({
        id: def.id,
        isFront: def.isFront,
        isLeft: def.isLeft,
        position,
        steerPivot,
        spinPivot,
        tiers,
      });
    }
  }

  public setBodyColor(hex: string): void {
    this.currentColorHex = hex;
    const color = new THREE.Color(hex);
    for (const mat of this.paintMaterials) {
      mat.color.copy(color);
    }
  }

  public setWheelTier(tier: WheelTier, animate = true): void {
    this.currentWheelTier = tier;
    const radius = WHEEL_RADII[tier];
    this.targetRideOffset = radius - BASE_AXLE_Y;

    for (const slot of this.wheelSlots) {
      slot.steerPivot.position.y = radius;
      for (const [key, mesh] of slot.tiers.entries()) {
        const active = key === tier;
        mesh.visible = active;
        if (active && animate) {
          this.triggerPop(mesh);
        }
      }
    }

    if (!animate) {
      this.currentRideOffset = this.targetRideOffset;
      this.chassisRoot.position.y = this.currentRideOffset;
    }
  }

  public setUpgradeEnabled(
    part: CarUpgradePart,
    enabled: boolean,
    animate = true,
  ): void {
    const group = this.upgradeGroups.get(part);
    if (!group) return;
    const wasVisible = group.visible;
    group.visible = enabled;
    if (enabled && !wasVisible && animate) {
      this.triggerPop(group);
    }
  }

  public getWheelTier(): WheelTier {
    return this.currentWheelTier;
  }

  public isUpgradeEnabled(part: CarUpgradePart): boolean {
    return this.upgradeGroups.get(part)?.visible ?? false;
  }

  public setBoosting(active: boolean): void {
    this.isBoosting = active;
    if (!this.flameGroup) {
      this.buildBoostFlames();
    }
    if (this.flameGroup) {
      this.flameGroup.visible = active;
    }
  }

  public setPose(position: THREE.Vector3, quaternion: THREE.Quaternion): void {
    this.root.position.copy(position);
    this.root.quaternion.copy(quaternion);
  }

  public resetPose(position: THREE.Vector3): void {
    this.root.position.copy(position);
    this.root.rotation.set(0, 0, 0);
  }

  private isBoosting = false;
  private flameGroup: THREE.Group | null = null;
  private flameTime = 0;

  private buildBoostFlames(): void {
    const group = new THREE.Group();
    group.name = 'turbo_flames';
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#22d3ff',
      transparent: true,
      opacity: 0.85,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#fff8b8',
      transparent: true,
      opacity: 0.95,
    });

    const outerGeo = new THREE.ConeGeometry(0.11, 0.85, 12);
    const innerGeo = new THREE.ConeGeometry(0.06, 0.52, 10);

    for (const side of [-1, 1]) {
      const outer = new THREE.Mesh(outerGeo, outerMat);
      outer.rotation.x = -Math.PI / 2;
      outer.position.set(side * 0.16, 0.38, -1.48);
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.rotation.x = -Math.PI / 2;
      inner.position.set(side * 0.16, 0.38, -1.32);
      group.add(outer, inner);
    }

    group.visible = false;
    this.flameGroup = group;
    this.chassisRoot.add(group);
  }

  private triggerPop(target: THREE.Object3D): void {
    this.popTimers.set(target, 0);
    target.scale.setScalar(0.62);
  }

  public update(dt: number, wheelSpinSpeed: number, targetSteer: number): void {
    // Interpolacao suave da altura do chassi ao trocar de tamanho de roda
    this.currentRideOffset = THREE.MathUtils.lerp(
      this.currentRideOffset,
      this.targetRideOffset,
      Math.min(1, dt * 10),
    );

    // Pequeno balanco vivo da suspensao quando o motor/rodas estao girando
    const activeFactor = Math.min(1, Math.abs(wheelSpinSpeed) * 0.25);
    this.suspensionPhase += dt * (2.6 + activeFactor * 8.0);
    const bob =
      Math.sin(this.suspensionPhase) * (0.006 + activeFactor * 0.012);
    this.chassisRoot.position.y = this.currentRideOffset + this.currentCarSpec.bodyLiftY + bob;
    this.chassisRoot.rotation.z =
      Math.sin(this.suspensionPhase * 0.7) * activeFactor * 0.018;

    // Animacao das chamas de turbo/nitro
    if (this.flameGroup && this.isBoosting) {
      this.flameTime += dt * 36;
      const flicker = 0.85 + Math.sin(this.flameTime) * 0.22;
      this.flameGroup.scale.set(1, 1, flicker);
    }

    // Rotacao e estercamento das 4 rodas
    this.wheelSpinAngle += wheelSpinSpeed * dt;
    this.currentSteer = THREE.MathUtils.lerp(
      this.currentSteer,
      targetSteer,
      Math.min(1, dt * 9),
    );

    for (const slot of this.wheelSlots) {
      slot.spinPivot.rotation.x = this.wheelSpinAngle;
      if (slot.isFront) {
        slot.steerPivot.rotation.y = this.currentSteer;
      }
    }

    // Animacao elastica ("pop") ao equipar novas rodas ou upgrades
    for (const [obj, elapsed] of Array.from(this.popTimers.entries())) {
      const next = elapsed + dt * 4.5;
      if (next >= 1) {
        obj.scale.setScalar(1);
        this.popTimers.delete(obj);
      } else {
        const overshoot = 1 + Math.sin(next * Math.PI) * 0.16;
        const scale = THREE.MathUtils.lerp(0.62, 1.0, next) * overshoot;
        obj.scale.setScalar(scale);
        this.popTimers.set(obj, next);
      }
    }
  }
}
