import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export interface PhysicsBodyBinding {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  mesh: THREE.Object3D | null;
  isDynamic: boolean;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const MAX_SUB_STEPS = 4;

export class PhysicsWorld {
  public readonly world: RAPIER.World;
  private readonly bindings = new Set<PhysicsBodyBinding>();
  private accumulator = 0;

  private constructor(world: RAPIER.World) {
    this.world = world;
  }

  public static async create(): Promise<PhysicsWorld> {
    await RAPIER.init();
    const gravity = { x: 0, y: -20, z: 0 };
    const world = new RAPIER.World(gravity);
    world.timestep = FIXED_DT;
    return new PhysicsWorld(world);
  }

  public step(deltaSeconds: number): void {
    const clampedDt = Math.min(Math.max(deltaSeconds, 0), MAX_FRAME_DT);
    this.accumulator += clampedDt;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_SUB_STEPS) {
      this.world.step();
      this.accumulator -= FIXED_DT;
      steps += 1;
    }

    if (steps === MAX_SUB_STEPS) {
      this.accumulator = 0;
    }
  }

  public syncVisuals(): void {
    for (const binding of this.bindings) {
      if (!binding.mesh || !binding.isDynamic) continue;
      const pos = binding.body.translation();
      const rot = binding.body.rotation();
      binding.mesh.position.set(pos.x, pos.y, pos.z);
      binding.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
    }
  }

  public addStaticBox(
    halfExtents: Vec3Tuple,
    position: Vec3Tuple,
    rotationEuler: THREE.Euler = new THREE.Euler(0, 0, 0),
    friction = 0.72,
    restitution = 0.15,
    mesh: THREE.Object3D | null = null,
  ): PhysicsBodyBinding {
    const quat = new THREE.Quaternion().setFromEuler(rotationEuler);
    const bodyDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(position.x, position.y, position.z)
      .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents.x,
      halfExtents.y,
      halfExtents.z,
    )
      .setFriction(friction)
      .setRestitution(restitution);
    const collider = this.world.createCollider(colliderDesc, body);

    const binding: PhysicsBodyBinding = {
      body,
      collider,
      mesh,
      isDynamic: false,
    };
    this.bindings.add(binding);
    return binding;
  }

  public addDynamicBox(
    halfExtents: Vec3Tuple,
    position: Vec3Tuple,
    mass = 1.0,
    friction = 0.58,
    restitution = 0.25,
    mesh: THREE.Object3D | null = null,
  ): PhysicsBodyBinding {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z)
      .setLinearDamping(0.08)
      .setAngularDamping(0.18);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents.x,
      halfExtents.y,
      halfExtents.z,
    )
      .setMass(mass)
      .setFriction(friction)
      .setRestitution(restitution);
    const collider = this.world.createCollider(colliderDesc, body);

    const binding: PhysicsBodyBinding = {
      body,
      collider,
      mesh,
      isDynamic: true,
    };
    this.bindings.add(binding);
    return binding;
  }

  public addDynamicSphere(
    radius: number,
    position: Vec3Tuple,
    mass = 1.5,
    friction = 0.45,
    restitution = 0.52,
    mesh: THREE.Object3D | null = null,
  ): PhysicsBodyBinding {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z)
      .setLinearDamping(0.05)
      .setAngularDamping(0.08);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.ball(radius)
      .setMass(mass)
      .setFriction(friction)
      .setRestitution(restitution);
    const collider = this.world.createCollider(colliderDesc, body);

    const binding: PhysicsBodyBinding = {
      body,
      collider,
      mesh,
      isDynamic: true,
    };
    this.bindings.add(binding);
    return binding;
  }

  public removeBinding(binding: PhysicsBodyBinding): void {
    if (!this.bindings.has(binding)) return;
    this.bindings.delete(binding);
    if (this.world.getRigidBody(binding.body.handle)) {
      this.world.removeRigidBody(binding.body);
    }
  }

  public clearDynamicBodies(): PhysicsBodyBinding[] {
    const removed: PhysicsBodyBinding[] = [];
    for (const binding of Array.from(this.bindings)) {
      if (!binding.isDynamic) continue;
      removed.push(binding);
      this.removeBinding(binding);
    }
    return removed;
  }

  public castRayDown(
    origin: Vec3Tuple,
    maxToi: number,
    excludeBody?: RAPIER.RigidBody,
  ): { distance: number; normal: Vec3Tuple } | null {
    const ray = new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxToi,
      true,
      undefined,
      undefined,
      undefined,
      excludeBody,
    );
    if (!hit) return null;
    return {
      distance: hit.timeOfImpact,
      normal: { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z },
    };
  }

  public setBodyPoseAndReset(
    body: RAPIER.RigidBody,
    position: Vec3Tuple,
    yawRad = 0,
  ): void {
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawRad, 0));
    body.setTranslation(position, true);
    body.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  public getDynamicBodyCount(): number {
    let count = 0;
    for (const binding of this.bindings) {
      if (binding.isDynamic) count += 1;
    }
    return count;
  }

  public dispose(): void {
    this.bindings.clear();
    this.world.free();
  }
}
