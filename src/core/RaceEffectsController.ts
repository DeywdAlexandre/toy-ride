import * as THREE from 'three';
import type { SoundEngine } from '../audio/SoundEngine';
import type { ParticleSystem } from '../graphics/ParticleSystem';
import type { SceneManager } from '../graphics/SceneManager';
import type { CarTelemetry } from '../physics/RCCarPhysics';
import type { CollectiblesTickResult } from '../entities/TrackCollectibles';
import type { RaceHudOverlay } from '../ui/RaceHudOverlay';

export interface RaceEffectsResult {
  coinsAdded: number;
  hitTurboPortal: boolean;
}

export class RaceEffectsController {
  private readonly sound: SoundEngine;
  private readonly particles: ParticleSystem;
  private readonly sceneManager: SceneManager;

  private coinCombo = 0;
  private lastCoinPickupAt = 0;
  private dustTimer = 0;
  private turboSparkTimer = 0;
  private readonly tempBackward = new THREE.Vector3();
  private readonly tempEmitPos = new THREE.Vector3();

  constructor(
    sound: SoundEngine,
    particles: ParticleSystem,
    sceneManager: SceneManager,
  ) {
    this.sound = sound;
    this.particles = particles;
    this.sceneManager = sceneManager;
  }

  public reset(): void {
    this.coinCombo = 0;
    this.lastCoinPickupAt = 0;
    this.dustTimer = 0;
    this.turboSparkTimer = 0;
  }

  public handleLaunch(isPerfect: boolean): void {
    this.sound.playLaunch(isPerfect);
    this.sceneManager.addCameraShake(isPerfect ? 0.16 : 0.09);
  }

  public handleFinish(crossedFinish: boolean, position: THREE.Vector3): void {
    this.sound.updateEngine(0, false, true, false);
    if (crossedFinish) {
      this.sound.playFinishFanfare();
      this.particles.emitConfetti(position);
    }
  }

  public processRaceFrame(
    delta: number,
    timestamp: number,
    telemetry: CarTelemetry,
    pickup: CollectiblesTickResult,
    raceOverlay: RaceHudOverlay | null,
  ): RaceEffectsResult {
    let coinsAdded = 0;
    if (pickup.coinsPicked > 0) {
      coinsAdded = pickup.coinsPicked;
      this.coinCombo =
        timestamp - this.lastCoinPickupAt < 900 ? Math.min(5, this.coinCombo + 1) : 0;
      this.lastCoinPickupAt = timestamp;
      this.sound.playCoin(this.coinCombo);
      for (const coinPos of pickup.pickedPositions) {
        this.particles.emitCoinBurst(coinPos);
      }
    }

    this.tempBackward.copy(telemetry.forward).multiplyScalar(-1);
    this.tempEmitPos.copy(telemetry.position).addScaledVector(this.tempBackward, 1.05);

    if (pickup.hitTurboPortal) {
      this.sound.playTurboPortal();
      this.sceneManager.addCameraShake(0.22);
      this.particles.emitTurboSparks(this.tempEmitPos, this.tempBackward, 14);
      raceOverlay?.showBanner('PORTAL DE TURBO!', 'cyan');
    }

    if (telemetry.justLanded) {
      const hitStrength = THREE.MathUtils.clamp(telemetry.landingSpeed / 14, 0.25, 0.9);
      this.sound.playImpact(hitStrength);
      this.sceneManager.addCameraShake(hitStrength * 0.2);
      this.particles.emitDust(telemetry.position, 8);
    } else if (telemetry.impactStrength > 0.25) {
      this.sound.playImpact(telemetry.impactStrength);
      this.sceneManager.addCameraShake(telemetry.impactStrength * 0.16);
    }

    this.dustTimer += delta;
    if (telemetry.grounded && telemetry.speedMs > 9 && this.dustTimer >= 0.07) {
      this.dustTimer = 0;
      this.particles.emitDust(this.tempEmitPos, 2);
    }

    this.turboSparkTimer += delta;
    if (telemetry.isBoosting && this.turboSparkTimer >= 0.04) {
      this.turboSparkTimer = 0;
      this.particles.emitTurboSparks(this.tempEmitPos, this.tempBackward, 3);
    }

    this.sound.updateEngine(
      telemetry.speedMs,
      telemetry.isBoosting,
      telemetry.grounded,
      true,
    );

    return {
      coinsAdded,
      hitTurboPortal: pickup.hitTurboPortal,
    };
  }
}
