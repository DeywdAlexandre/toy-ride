import * as THREE from 'three';
import type { AssetLoader } from '../graphics/AssetLoader';

const ANCHOR_LEFT = new THREE.Vector3(1.35, 0.72, 0);
const ANCHOR_RIGHT = new THREE.Vector3(-1.35, 0.72, 0);
const REST_POUCH = new THREE.Vector3(0, 0.44, -0.55);
const AIM_DOT_COUNT = 12;

export class SlingshotEntity {
  public readonly root = new THREE.Group();
  private readonly modelRotateRoot = new THREE.Group();
  private readonly bandLeft: THREE.Mesh;
  private readonly bandRight: THREE.Mesh;
  private readonly bandMat: THREE.MeshStandardMaterial;
  private readonly pouch: THREE.Mesh;
  private readonly aimDots: THREE.Mesh[] = [];
  private readonly aimDotMat: THREE.MeshBasicMaterial;

  private readonly pouchPos = REST_POUCH.clone();
  private readonly tempDir = new THREE.Vector3();
  private readonly tempMid = new THREE.Vector3();
  private readonly tempUp = new THREE.Vector3(0, 1, 0);
  private readonly tempQuat = new THREE.Quaternion();

  private boingTime = -1;
  private boingStartZ = -0.55;
  private currentTension = 0;

  private constructor() {
    this.root.name = 'slingshot_root';
    this.modelRotateRoot.name = 'slingshot_model_rotate';
    // Sculta (+X frente, +Y esquerda, +Z cima) -> glTF Y-up -> rotateY(-PI/2) => +Z frente
    this.modelRotateRoot.rotation.y = -Math.PI / 2;
    this.root.add(this.modelRotateRoot);

    this.bandMat = new THREE.MeshStandardMaterial({
      color: '#ffd23f',
      roughness: 0.32,
      metalness: 0.08,
      emissive: '#332200',
      emissiveIntensity: 0.25,
    });

    const bandGeo = new THREE.CylinderGeometry(0.068, 0.068, 1, 14);
    this.bandLeft = new THREE.Mesh(bandGeo, this.bandMat);
    this.bandLeft.castShadow = true;
    this.bandRight = new THREE.Mesh(bandGeo, this.bandMat);
    this.bandRight.castShadow = true;
    this.root.add(this.bandLeft, this.bandRight);

    // Berco de lancamento acoplado atras do para-choque do Fusca
    const pouchMat = new THREE.MeshStandardMaterial({
      color: '#ff4d4d',
      roughness: 0.38,
      metalness: 0.08,
    });
    this.pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.28, 0.14),
      pouchMat,
    );
    this.pouch.castShadow = true;
    this.pouch.receiveShadow = true;
    this.root.add(this.pouch);

    // Linha pontilhada de mira 3D
    this.aimDotMat = new THREE.MeshBasicMaterial({
      color: '#fff7c2',
      transparent: true,
      opacity: 0.92,
    });
    const dotGeo = new THREE.SphereGeometry(0.11, 12, 10);
    for (let i = 0; i < AIM_DOT_COUNT; i += 1) {
      const dot = new THREE.Mesh(dotGeo, this.aimDotMat);
      dot.visible = false;
      this.root.add(dot);
      this.aimDots.push(dot);
    }

    this.updateBands();
  }

  public static async create(loader: AssetLoader): Promise<SlingshotEntity> {
    const entity = new SlingshotEntity();
    const model = await loader.loadModel('./models/slingshot.glb');
    entity.modelRotateRoot.add(model);
    return entity;
  }

  public static isPerfectTension(tension: number): boolean {
    return tension >= 0.80 && tension <= 0.95;
  }

  public setPullState(
    tension: number,
    aimAngleRad: number,
    carRearWorldPos: THREE.Vector3,
    showAimLine: boolean,
  ): void {
    this.boingTime = -1;
    this.currentTension = THREE.MathUtils.clamp(tension, 0, 1);
    this.pouchPos.set(
      carRearWorldPos.x - Math.sin(aimAngleRad) * 0.18,
      Math.max(0.32, carRearWorldPos.y),
      carRearWorldPos.z - Math.cos(aimAngleRad) * 0.18,
    );
    this.pouch.rotation.y = aimAngleRad;

    this.updateBandColor(this.currentTension);
    this.updateBands();
    this.updateAimDots(showAimLine && this.currentTension > 0.05, aimAngleRad);
  }

  public release(lastPullZ: number): void {
    this.boingTime = 0;
    this.boingStartZ = lastPullZ;
    this.currentTension = 0;
    this.hideAimDots();
    this.bandMat.color.set('#ffd23f');
    this.bandMat.emissive.set('#332200');
  }

  public resetRest(): void {
    this.boingTime = -1;
    this.currentTension = 0;
    this.pouchPos.copy(REST_POUCH);
    this.pouch.rotation.set(0, 0, 0);
    this.bandMat.color.set('#ffd23f');
    this.bandMat.emissive.set('#332200');
    this.updateBands();
    this.hideAimDots();
  }

  public update(dt: number): void {
    if (this.boingTime < 0) return;

    this.boingTime += dt;
    const damp = Math.exp(-this.boingTime * 6.0);
    const osc = Math.sin(this.boingTime * 28.0) * damp;
    const displacement = (this.boingStartZ - REST_POUCH.z) * osc;
    this.pouchPos.set(0, REST_POUCH.y, REST_POUCH.z + displacement);
    this.pouch.rotation.y = 0;
    this.updateBands();

    if (this.boingTime > 1.2) {
      this.boingTime = -1;
      this.pouchPos.copy(REST_POUCH);
      this.updateBands();
    }
  }

  private updateBandColor(tension: number): void {
    if (SlingshotEntity.isPerfectTension(tension)) {
      this.bandMat.color.set('#2ed573');
      this.bandMat.emissive.set('#0e7a3a');
      this.aimDotMat.color.set('#6bffa8');
    } else if (tension > 0.95) {
      this.bandMat.color.set('#ff4242');
      this.bandMat.emissive.set('#661111');
      this.aimDotMat.color.set('#ff8f8f');
    } else if (tension > 0.5) {
      this.bandMat.color.set('#ff8c2b');
      this.bandMat.emissive.set('#552600');
      this.aimDotMat.color.set('#ffd23f');
    } else {
      this.bandMat.color.set('#ffd23f');
      this.bandMat.emissive.set('#332200');
      this.aimDotMat.color.set('#fff7c2');
    }
  }

  private updateBands(): void {
    this.pouch.position.copy(this.pouchPos);
    const thickness = THREE.MathUtils.lerp(1.0, 0.56, this.currentTension);

    this.alignBand(
      this.bandLeft,
      ANCHOR_LEFT,
      new THREE.Vector3(this.pouchPos.x + 0.34, this.pouchPos.y, this.pouchPos.z),
      thickness,
    );
    this.alignBand(
      this.bandRight,
      ANCHOR_RIGHT,
      new THREE.Vector3(this.pouchPos.x - 0.34, this.pouchPos.y, this.pouchPos.z),
      thickness,
    );
  }

  private alignBand(
    mesh: THREE.Mesh,
    start: THREE.Vector3,
    end: THREE.Vector3,
    thickness: number,
  ): void {
    this.tempDir.subVectors(end, start);
    const length = Math.max(0.05, this.tempDir.length());
    this.tempMid.addVectors(start, end).multiplyScalar(0.5);

    mesh.position.copy(this.tempMid);
    this.tempDir.normalize();
    this.tempQuat.setFromUnitVectors(this.tempUp, this.tempDir);
    mesh.quaternion.copy(this.tempQuat);
    mesh.scale.set(thickness, length, thickness);
  }

  private updateAimDots(visible: boolean, aimAngleRad: number): void {
    if (!visible) {
      this.hideAimDots();
      return;
    }

    const dirX = Math.sin(aimAngleRad);
    const dirZ = Math.cos(aimAngleRad);
    const totalLength = 3.2 + this.currentTension * 13.5;

    for (let i = 0; i < this.aimDots.length; i += 1) {
      const t = (i + 1) / this.aimDots.length;
      const dist = t * totalLength;
      const arcY = 0.42 + Math.sin(t * Math.PI) * (0.28 + this.currentTension * 0.45);
      const dot = this.aimDots[i];
      dot.visible = true;
      dot.position.set(dirX * dist, arcY, 1.35 + dirZ * dist);
      const scale = THREE.MathUtils.lerp(1.05, 0.55, t);
      dot.scale.setScalar(scale);
    }
  }

  private hideAimDots(): void {
    for (const dot of this.aimDots) {
      dot.visible = false;
    }
  }
}
