import * as THREE from 'three';

interface ParticleItem {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  gravity: number;
}

const POOL_SIZE = 180;
const CONFETTI_COLORS = ['#ff4d5a', '#ffd43b', '#32d77b', '#29a3fa', '#a855f7', '#ff8c42'];
const TURBO_COLORS = ['#38e8ff', '#ffe047', '#ffffff'];
const DUST_COLORS = ['#f3dec0', '#e6c89e', '#fff4e0'];
const GOLD_COLORS = ['#ffd43b', '#ffec8b', '#ffb703'];

export class ParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BoxGeometry;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly pool: ParticleItem[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();
  private cursor = 0;

  constructor() {
    this.geometry = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    this.material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.08,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, POOL_SIZE);
    this.mesh.name = 'particle_pool';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();

    for (let i = 0; i < POOL_SIZE; i += 1) {
      this.pool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 1,
        life: 0,
        maxLife: 0.5,
        gravity: 9.8,
      });
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.tempColor.set('#ffffff'));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private spawn(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: string,
    scale: number,
    maxLife: number,
    gravity: number,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    const p = this.pool[idx];

    p.active = true;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.rotVel.set(
      (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 10,
      (Math.random() - 0.5) * 10,
    );
    p.scale = scale;
    p.life = 0;
    p.maxLife = maxLife;
    p.gravity = gravity;

    this.tempColor.set(colorHex);
    this.mesh.setColorAt(idx, this.tempColor);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public emitDust(pos: THREE.Vector3, count = 2): void {
    for (let i = 0; i < count; i += 1) {
      const origin = new THREE.Vector3(
        pos.x + (Math.random() - 0.5) * 0.9,
        Math.max(0.12, pos.y + Math.random() * 0.14),
        pos.z + (Math.random() - 0.5) * 0.35,
      );
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2.2,
        1.2 + Math.random() * 1.8,
        (Math.random() - 0.5) * 1.6,
      );
      const color = DUST_COLORS[i % DUST_COLORS.length];
      this.spawn(origin, vel, color, 0.7 + Math.random() * 0.5, 0.42 + Math.random() * 0.2, 3.2);
    }
  }

  public emitTurboSparks(pos: THREE.Vector3, backwardDir: THREE.Vector3, count = 3): void {
    for (let i = 0; i < count; i += 1) {
      const origin = new THREE.Vector3(
        pos.x + (Math.random() - 0.5) * 0.55,
        Math.max(0.22, pos.y + 0.15 + Math.random() * 0.2),
        pos.z,
      );
      const vel = new THREE.Vector3(
        backwardDir.x * (6 + Math.random() * 6) + (Math.random() - 0.5) * 3.5,
        0.6 + Math.random() * 2.6,
        backwardDir.z * (6 + Math.random() * 6) + (Math.random() - 0.5) * 2.4,
      );
      const color = TURBO_COLORS[Math.floor(Math.random() * TURBO_COLORS.length)];
      this.spawn(origin, vel, color, 0.65 + Math.random() * 0.55, 0.28 + Math.random() * 0.16, 4.5);
    }
  }

  public emitCoinBurst(pos: THREE.Vector3): void {
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 2.6 + Math.random() * 2.8;
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        2.8 + Math.random() * 3.0,
        Math.sin(angle) * spd,
      );
      const color = GOLD_COLORS[i % GOLD_COLORS.length];
      this.spawn(pos, vel, color, 0.72 + Math.random() * 0.45, 0.46 + Math.random() * 0.18, 9.0);
    }
  }

  public emitUpgradeSparkles(centerPos: THREE.Vector3): void {
    for (let i = 0; i < 22; i += 1) {
      const angle = (i / 22) * Math.PI * 2;
      const radius = 0.8 + Math.random() * 0.6;
      const origin = new THREE.Vector3(
        centerPos.x + Math.cos(angle) * radius,
        centerPos.y + 0.35 + Math.random() * 0.55,
        centerPos.z + Math.sin(angle) * radius,
      );
      const vel = new THREE.Vector3(
        Math.cos(angle) * (1.8 + Math.random() * 2.2),
        2.6 + Math.random() * 2.8,
        Math.sin(angle) * (1.8 + Math.random() * 2.2),
      );
      const color = i % 2 === 0 ? '#ffd43b' : '#32d77b';
      this.spawn(origin, vel, color, 0.75 + Math.random() * 0.5, 0.65 + Math.random() * 0.25, 6.2);
    }
  }

  public emitConfetti(pos: THREE.Vector3): void {
    for (let i = 0; i < 42; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 6.5;
      const origin = new THREE.Vector3(
        pos.x + (Math.random() - 0.5) * 2.4,
        pos.y + 1.2 + Math.random() * 1.4,
        pos.z + (Math.random() - 0.5) * 1.6,
      );
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        5.5 + Math.random() * 6.2,
        Math.sin(angle) * spd,
      );
      const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      this.spawn(origin, vel, color, 1.05 + Math.random() * 0.65, 1.4 + Math.random() * 0.7, 7.2);
    }
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const p = this.pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const lifeRatio = 1 - p.life / p.maxLife;
      const currentScale = Math.max(0.01, p.scale * lifeRatio);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(currentScale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public clear(): void {
    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    for (let i = 0; i < POOL_SIZE; i += 1) {
      this.pool[i].active = false;
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
