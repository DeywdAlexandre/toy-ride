import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { UpgradeLevels } from '../core/GameState';
import { CAR_CATALOG, type CarSpec } from '../world/CarCatalog';
import type { PhysicsWorld } from './PhysicsWorld';

export interface CarTelemetry {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  forward: THREE.Vector3;
  speedMs: number;
  speedKmh: number;
  distanceM: number;
  maxSpeedKmh: number;
  airTime: number;
  battery: number;
  nitro: number;
  isBoosting: boolean;
  grounded: boolean;
  steerAngle: number;
  wheelSpinSpeed: number;
  finished: boolean;
  crossedFinish: boolean;
  justLanded: boolean;
  landingSpeed: number;
  impactStrength: number;
}

const HALF_HEIGHT = 0.30;
const CAR_MASS = 4.2;

export class RCCarPhysics {
  public readonly body: RAPIER.RigidBody;
  public readonly collider: RAPIER.Collider;
  private readonly physics: PhysicsWorld;

  private finishZ = 320;
  private carSpec: CarSpec = CAR_CATALOG[0];
  private stats: UpgradeLevels = {
    slingshot: 1,
    wheels: 1,
    engine: 1,
    nitro: 1,
    aero: 1,
    magnet: 1,
  };

  private readonly pos = new THREE.Vector3(0, 0.34, 0);
  private readonly quat = new THREE.Quaternion();
  private readonly forward = new THREE.Vector3(0, 0, 1);
  private readonly right = new THREE.Vector3(1, 0, 0);
  private readonly vel = new THREE.Vector3();
  private readonly groundNormal = new THREE.Vector3(0, 1, 0);

  private active = false;
  private elapsedSinceLaunch = 0;
  private maxSpeedKmh = 0;
  private airTime = 0;
  private battery = 1.0;
  private nitro = 1.0;
  private isBoosting = false;
  private grounded = true;
  private wasGrounded = true;
  private prevForwardSpeed = 0;
  private prevVy = 0;
  private wheelSpinSpeed = 0;
  private steerAngle = 0;
  private finished = false;
  private crossedFinish = false;
  private justLanded = false;
  private landingSpeed = 0;
  private impactStrength = 0;

  constructor(physics: PhysicsWorld) {
    this.physics = physics;

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(0, HALF_HEIGHT + 0.04, 0)
      .setCcdEnabled(true)
      .setLinearDamping(0.14)
      .setAngularDamping(2.4);
    this.body = physics.world.createRigidBody(bodyDesc);

    // roundCuboid evita que o bico reto trave na borda das rampas
    const colliderDesc = RAPIER.ColliderDesc.roundCuboid(0.49, 0.23, 0.89, 0.07)
      .setMass(CAR_MASS)
      .setFriction(0.03)
      .setRestitution(0.06);
    this.collider = physics.world.createCollider(colliderDesc, this.body);
  }

  public setStats(stats: UpgradeLevels): void {
    this.stats = { ...stats };
  }

  public setCarSpec(spec: CarSpec): void {
    this.carSpec = spec;
  }

  public setFinishDistance(finishZ: number): void {
    this.finishZ = Math.max(80, finishZ);
  }

  private getWheelTier(): number {
    return THREE.MathUtils.clamp(this.stats.wheels, 1, 4);
  }

  public setAimPose(pullZ: number, aimAngleRad: number): void {
    this.active = false;
    this.finished = false;
    this.crossedFinish = false;
    this.isBoosting = false;
    this.grounded = true;
    this.wasGrounded = true;
    this.prevForwardSpeed = 0;
    this.prevVy = 0;
    this.justLanded = false;
    this.landingSpeed = 0;
    this.impactStrength = 0;
    this.steerAngle = -aimAngleRad * 0.65;
    this.wheelSpinSpeed = 0;

    this.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    this.pos.set(
      -Math.sin(aimAngleRad) * Math.abs(pullZ) * 0.25,
      HALF_HEIGHT + 0.035,
      pullZ,
    );
    this.quat.setFromEuler(new THREE.Euler(0, aimAngleRad, 0));
    this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z });
    this.body.setNextKinematicRotation({
      x: this.quat.x,
      y: this.quat.y,
      z: this.quat.z,
      w: this.quat.w,
    });
    this.body.setTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z }, true);
    this.body.setRotation({ x: this.quat.x, y: this.quat.y, z: this.quat.z, w: this.quat.w }, true);
    this.forward.set(0, 0, 1).applyQuaternion(this.quat).normalize();
  }

  public launch(power01: number, aimAngleRad: number, isPerfect: boolean): void {
    const clampedPower = THREE.MathUtils.clamp(power01, 0.22, 1.0);
    const wheelTier = this.getWheelTier();
    const baseSpeed = THREE.MathUtils.lerp(16, 27, clampedPower);
    const slingshotBonus = (Math.max(1, this.stats.slingshot) - 1) * 3.8;
    const wheelBonus = (wheelTier - 1) * 1.6;
    const engineBonus = (Math.max(1, this.stats.engine) - 1) * 1.5;
    const perfectMult = isPerfect ? 1.25 : 1.0;
    const launchSpeed =
      (baseSpeed + slingshotBonus + wheelBonus + engineBonus) *
      perfectMult *
      this.carSpec.stats.speedMult;

    this.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    this.physics.setBodyPoseAndReset(
      this.body,
      { x: this.pos.x, y: HALF_HEIGHT + 0.08, z: this.pos.z },
      aimAngleRad,
    );

    this.body.setLinvel(
      {
        x: Math.sin(aimAngleRad) * launchSpeed,
        y: 1.6,
        z: Math.cos(aimAngleRad) * launchSpeed,
      },
      true,
    );

    this.active = true;
    this.elapsedSinceLaunch = 0;
    this.maxSpeedKmh = 0;
    this.airTime = 0;
    this.battery = 1.0;
    this.nitro = Math.min(1.0, 0.45 + (Math.max(1, this.stats.nitro) - 1) * 0.18);
    this.isBoosting = false;
    this.wasGrounded = false;
    this.prevForwardSpeed = launchSpeed;
    this.prevVy = 1.6;
    this.justLanded = false;
    this.landingSpeed = 0;
    this.impactStrength = 0;
    this.finished = false;
    this.crossedFinish = false;
  }

  public applyBoostPad(extraSpeed = 14): void {
    if (!this.active || this.finished) return;
    const lv = this.body.linvel();
    const boostVec = this.forward.clone().multiplyScalar(extraSpeed * this.carSpec.stats.accelMult);
    const maxCap = (55 + (Math.max(1, this.stats.nitro) - 1) * 3.5) * this.carSpec.stats.speedMult;
    const nextX = lv.x + boostVec.x;
    const nextZ = lv.z + boostVec.z;
    const horiz = Math.hypot(nextX, nextZ);
    const scale = horiz > maxCap ? maxCap / horiz : 1;
    this.body.setLinvel({ x: nextX * scale, y: Math.max(lv.y, 1.4), z: nextZ * scale }, true);
    this.nitro = Math.min(1.0, this.nitro + 0.28);
  }

  public update(
    dt: number,
    steerInput: number,
    boostPressed: boolean,
    inSlipZone = false,
  ): CarTelemetry {
    this.justLanded = false;
    this.landingSpeed = 0;
    this.impactStrength = 0;
    if (this.active) {
      this.stepDriving(dt, steerInput, boostPressed, inSlipZone);
    }
    return this.getTelemetry();
  }

  private sampleGround(): { grounded: boolean; normal: THREE.Vector3 } {
    const centerHit = this.physics.castRayDown(
      { x: this.pos.x, y: this.pos.y, z: this.pos.z },
      HALF_HEIGHT + 0.36,
      this.body,
    );
    // Segundo raycast no bico frontal para detectar entrada de rampa antes do impacto
    const noseOrigin = {
      x: this.pos.x + this.forward.x * 0.72,
      y: this.pos.y + 0.20,
      z: this.pos.z + this.forward.z * 0.72,
    };
    const noseHit = this.physics.castRayDown(noseOrigin, HALF_HEIGHT + 0.56, this.body);
    const grounded =
      (centerHit !== null && centerHit.distance <= HALF_HEIGHT + 0.26) ||
      (noseHit !== null && noseHit.distance <= HALF_HEIGHT + 0.44);

    const normal = new THREE.Vector3(0, 1, 0);
    if (centerHit && noseHit) {
      const nCenter = new THREE.Vector3(centerHit.normal.x, centerHit.normal.y, centerHit.normal.z).normalize();
      const nNose = new THREE.Vector3(noseHit.normal.x, noseHit.normal.y, noseHit.normal.z).normalize();
      // Escolhe a normal mais inclinada para alinhar suavemente ao subir uma rampa
      normal.copy(nNose.y < nCenter.y - 0.04 ? nNose : nCenter);
    } else if (noseHit) {
      normal.set(noseHit.normal.x, noseHit.normal.y, noseHit.normal.z).normalize();
    } else if (centerHit) {
      normal.set(centerHit.normal.x, centerHit.normal.y, centerHit.normal.z).normalize();
    }
    return { grounded, normal };
  }

  private stepDriving(
    dt: number,
    steerInput: number,
    boostPressed: boolean,
    inSlipZone: boolean,
  ): void {
    this.elapsedSinceLaunch += dt;
    const wheelTier = this.getWheelTier();
    const engineLv = Math.max(1, this.stats.engine);
    const nitroLv = Math.max(1, this.stats.nitro);
    const aeroLv = Math.max(1, this.stats.aero);
    const cm = this.carSpec.stats;

    const t = this.body.translation();
    const r = this.body.rotation();
    const lv = this.body.linvel();
    this.pos.set(t.x, t.y, t.z);
    this.quat.set(r.x, r.y, r.z, r.w);
    this.vel.set(lv.x, lv.y, lv.z);
    this.forward.set(0, 0, 1).applyQuaternion(this.quat).normalize();
    this.right.set(1, 0, 0).applyQuaternion(this.quat).normalize();

    const gSample = this.sampleGround();
    this.grounded = gSample.grounded;
    this.groundNormal.copy(gSample.normal);

    const forwardSpeed = this.vel.dot(this.forward);
    const lateralSpeed = this.vel.dot(this.right);
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);

    if (this.grounded && !this.wasGrounded && this.prevVy < -3.5) {
      this.justLanded = true;
      this.landingSpeed = Math.abs(this.prevVy);
    }
    const speedDrop = this.prevForwardSpeed - forwardSpeed;
    if (this.elapsedSinceLaunch > 0.35 && speedDrop > 5.5) {
      this.impactStrength = THREE.MathUtils.clamp((speedDrop - 4.0) / 14, 0.2, 1.0);
    }

    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, -steerInput * 0.42, Math.min(1, dt * 10));
    this.isBoosting = false;

    const nitroDrain = Math.max(0.20, 0.42 - (nitroLv - 1) * 0.065);
    const boostAccel = (24 + (nitroLv - 1) * 4.5) * cm.accelMult;
    const boostSpeedCap = (51 + (nitroLv - 1) * 3.5) * cm.speedMult;

    if (this.grounded) {
      const baseGrip = (0.84 + wheelTier * 0.025) * cm.gripMult;
      const grip = inSlipZone ? baseGrip * 0.42 : baseGrip;
      const newLateral = lateralSpeed * Math.max(0, 1 - grip * Math.min(1, dt * 12));

      const speedFactor = THREE.MathUtils.clamp(horizSpeed / 10, 0.32, 1.0);
      const euler = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
      if (Math.abs(steerInput) > 0.01) {
        euler.y -= steerInput * 1.65 * speedFactor * dt;
      }
      euler.y = THREE.MathUtils.clamp(euler.y, -0.72, 0.72);

      const targetPitch = Math.atan2(
        -this.groundNormal.dot(new THREE.Vector3(Math.sin(euler.y), 0, Math.cos(euler.y))),
        Math.max(0.25, this.groundNormal.y),
      );
      euler.x = THREE.MathUtils.lerp(
        euler.x,
        THREE.MathUtils.clamp(targetPitch, -0.68, 0.68),
        Math.min(1, dt * 14),
      );
      euler.z = THREE.MathUtils.lerp(euler.z, 0, Math.min(1, dt * 12));
      this.quat.setFromEuler(euler);
      this.body.setRotation({ x: this.quat.x, y: this.quat.y, z: this.quat.z, w: this.quat.w }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

      this.forward.set(0, 0, 1).applyQuaternion(this.quat).normalize();
      this.right.set(1, 0, 0).applyQuaternion(this.quat).normalize();

      let nextForward = forwardSpeed;
      if (this.battery > 0) {
        const drainRate = Math.max(0.036, (0.115 - (engineLv - 1) * 0.020) / cm.batteryMult);
        this.battery = Math.max(0, this.battery - drainRate * dt);
        const targetCruise = (16.5 + wheelTier * 2.4 + (engineLv - 1) * 3.0) * cm.speedMult + (inSlipZone ? 4 : 0);
        if (nextForward < targetCruise) {
          const accel = (13.5 + (engineLv - 1) * 2.6) * cm.accelMult;
          nextForward = Math.min(targetCruise, nextForward + accel * dt);
        }
      } else {
        const rollFriction = inSlipZone ? 1.8 : Math.max(2.6, 5.1 - wheelTier * 0.45);
        nextForward = Math.max(0, nextForward - rollFriction * dt);
      }

      if (boostPressed && this.nitro > 0) {
        this.isBoosting = true;
        this.nitro = Math.max(0, this.nitro - nitroDrain * dt);
        nextForward = Math.min(boostSpeedCap, nextForward + boostAccel * dt);
      }

      if ((aeroLv >= 2 || cm.smashMult > 1.1) && nextForward < this.prevForwardSpeed * 0.65 && this.prevForwardSpeed > 12) {
        const retain = Math.min(0.92, (0.76 + Math.max(0, aeroLv - 2) * 0.04) * Math.min(1.14, cm.smashMult));
        nextForward = Math.max(nextForward, this.prevForwardSpeed * retain);
      }

      const nextVel = this.forward
        .clone()
        .multiplyScalar(nextForward)
        .addScaledVector(this.right, newLateral);
      this.body.setLinvel({ x: nextVel.x, y: Math.min(Math.max(lv.y, this.forward.y * nextForward * 0.55), 14), z: nextVel.z }, true);
      this.wheelSpinSpeed = nextForward / 0.28;
      this.prevForwardSpeed = nextForward;
    } else {
      this.airTime += dt;
      const airForceX = steerInput * (aeroLv >= 3 ? 13 + (aeroLv - 3) * 2.5 : 9.5) * cm.airMult;
      this.body.applyImpulse({ x: airForceX * dt, y: 0, z: 0 }, true);

      if (boostPressed && this.nitro > 0) {
        this.isBoosting = true;
        this.nitro = Math.max(0, this.nitro - nitroDrain * dt);
        const airBoost = (16 + (nitroLv - 1) * 2) * cm.accelMult;
        this.body.applyImpulse({ x: this.forward.x * airBoost * dt, y: 0, z: this.forward.z * airBoost * dt }, true);
      }

      if ((aeroLv >= 3 || cm.airMult > 1.1) && lv.y < 0) {
        const glideForce = (18 + Math.max(0, aeroLv - 3) * 8) * cm.airMult;
        this.body.applyImpulse({ x: 0, y: glideForce * dt, z: 0 }, true);
      }

      const euler = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
      euler.x = THREE.MathUtils.lerp(euler.x, THREE.MathUtils.clamp(-lv.y * 0.03, -0.35, 0.35), Math.min(1, dt * 4));
      euler.z = THREE.MathUtils.lerp(euler.z, 0, Math.min(1, dt * 6));
      this.quat.setFromEuler(euler);
      this.body.setRotation({ x: this.quat.x, y: this.quat.y, z: this.quat.z, w: this.quat.w }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.wheelSpinSpeed = Math.max(this.wheelSpinSpeed, horizSpeed / 0.28);
      this.prevForwardSpeed = forwardSpeed;
    }

    this.wasGrounded = this.grounded;
    this.prevVy = lv.y;

    if (this.pos.z >= this.finishZ && !this.crossedFinish) {
      this.crossedFinish = true;
      this.finished = true;
      this.active = false;
    }

    const speedKmh = horizSpeed * 3.6;
    if (speedKmh > this.maxSpeedKmh) this.maxSpeedKmh = speedKmh;

    if (this.elapsedSinceLaunch > 1.0 && this.grounded && horizSpeed < 1.2 && this.battery <= 0) {
      this.finished = true;
      this.active = false;
    }
  }

  public getTelemetry(): CarTelemetry {
    const t = this.body.translation();
    const r = this.body.rotation();
    const lv = this.body.linvel();
    this.pos.set(t.x, t.y, t.z);
    this.quat.set(r.x, r.y, r.z, r.w);
    this.forward.set(0, 0, 1).applyQuaternion(this.quat).normalize();
    const speedMs = Math.hypot(lv.x, lv.z);

    return {
      position: this.pos.clone(),
      quaternion: this.quat.clone(),
      forward: this.forward.clone(),
      speedMs,
      speedKmh: Math.round(speedMs * 3.6),
      distanceM: Math.max(0, Math.round(this.pos.z * 10) / 10),
      maxSpeedKmh: Math.round(this.maxSpeedKmh),
      airTime: Math.round(this.airTime * 10) / 10,
      battery: this.battery,
      nitro: this.nitro,
      isBoosting: this.isBoosting,
      grounded: this.grounded,
      steerAngle: this.steerAngle,
      wheelSpinSpeed: this.wheelSpinSpeed,
      finished: this.finished,
      crossedFinish: this.crossedFinish,
      justLanded: this.justLanded,
      landingSpeed: this.landingSpeed,
      impactStrength: this.impactStrength,
    };
  }

  public dispose(): void {
    if (this.physics.world.getRigidBody(this.body.handle)) {
      this.physics.world.removeRigidBody(this.body);
    }
  }
}
