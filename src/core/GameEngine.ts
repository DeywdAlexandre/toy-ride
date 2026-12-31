import * as THREE from 'three';
import { EventBus } from './EventBus';
import { GameStateManager, type GamePhase } from './GameState';
import { InputManager } from './InputManager';
import { RaceEffectsController } from './RaceEffectsController';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { RCCarPhysics } from '../physics/RCCarPhysics';
import { SceneManager } from '../graphics/SceneManager';
import { AssetLoader } from '../graphics/AssetLoader';
import { ParticleSystem } from '../graphics/ParticleSystem';
import { SoundEngine } from '../audio/SoundEngine';
import { FuscaCarVisual, type CarUpgradePart } from '../entities/FuscaCarVisual';
import { SlingshotEntity } from '../entities/SlingshotEntity';
import { RoomShowcaseStage } from '../world/RoomShowcaseStage';
import { RoomBiome } from '../world/biomes/RoomBiome';
import {
  calculateRunRewards,
  canAffordAnyUpgrade,
  getMagnetRadius,
  getNextUpgradeCost,
  getVisualPartsFromUpgrades,
  type UpgradeKey,
} from '../world/UpgradeCatalog';
import { GaragePreviewOverlay } from '../ui/GaragePreviewOverlay';
import { RaceHudOverlay } from '../ui/RaceHudOverlay';

const BIOME_ID = 'giant_room_1';

export class GameEngine {
  private readonly uiRoot: HTMLElement;
  private readonly events = new EventBus();
  private readonly state = new GameStateManager();
  private readonly sceneManager: SceneManager;
  private readonly physics: PhysicsWorld;
  private readonly carPhysics: RCCarPhysics;
  private readonly input: InputManager;
  private readonly loader = new AssetLoader();
  private readonly sound: SoundEngine;
  private readonly particles: ParticleSystem;
  private readonly raceEffects: RaceEffectsController;

  private readonly garageStage: RoomShowcaseStage;
  private readonly roomBiome: RoomBiome;
  private readonly car: FuscaCarVisual;
  private readonly slingshot: SlingshotEntity;

  private garageOverlay: GaragePreviewOverlay | null = null;
  private raceOverlay: RaceHudOverlay | null = null;

  private phase: GamePhase = 'aiming';
  private selectedColorHex: string;
  private wheelTestActive = false;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedSeconds = 0;
  private statsElapsed = 0;
  private statsFrames = 0;
  private userIsDragging = false;
  private lastDragTime = 0;

  private pullTension = 0;
  private aimAngleRad = 0;
  private touchTurbo = false;
  private runCoins = 0;

  private constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    physics: PhysicsWorld,
    roomBiome: RoomBiome,
    car: FuscaCarVisual,
    slingshot: SlingshotEntity,
  ) {
    this.uiRoot = uiRoot;
    this.physics = physics;
    this.sceneManager = new SceneManager(canvas);

    this.sound = new SoundEngine(this.state.isMuted());
    window.addEventListener('pointerdown', this.unlockAudio, { passive: true });
    window.addEventListener('keydown', this.unlockAudio, { passive: true });

    this.particles = new ParticleSystem();
    this.sceneManager.scene.add(this.particles.mesh);
    this.raceEffects = new RaceEffectsController(this.sound, this.particles, this.sceneManager);

    this.garageStage = new RoomShowcaseStage();
    this.sceneManager.scene.add(this.garageStage.group);

    this.roomBiome = roomBiome;
    this.sceneManager.scene.add(this.roomBiome.group);

    this.slingshot = slingshot;
    this.sceneManager.scene.add(this.slingshot.root);

    this.car = car;
    this.selectedColorHex = this.state.getPaintColor();
    this.car.setBodyColor(this.selectedColorHex);
    this.syncCarVisualsFromSave(false);
    this.sceneManager.scene.add(this.car.root);

    this.carPhysics = new RCCarPhysics(this.physics);
    this.syncCarPhysicsStats();

    this.input = new InputManager(canvas, {
      onPullStart: () => {
        this.userIsDragging = true;
      },
      onPullMove: (dx, dy) => {
        if (this.phase === 'aiming') {
          this.pullTension = THREE.MathUtils.clamp(dy / 165, 0, 1);
          this.aimAngleRad = THREE.MathUtils.clamp(-dx / 240, -0.28, 0.28);
          this.sound.playStretchTick(this.pullTension);
          this.updateAimPose();
        }
      },
      onOrbitDelta: (dx, dy) => {
        if (this.phase === 'garage') {
          this.sceneManager.addOrbitOffset(dx, dy);
          this.lastDragTime = performance.now();
        }
      },
      onPullEnd: () => {
        this.userIsDragging = false;
        this.lastDragTime = performance.now();
        if (this.phase === 'aiming' && this.pullTension > 0.14) {
          this.fireSlingshot(this.pullTension, this.aimAngleRad);
        } else if (this.phase === 'aiming') {
          this.pullTension = 0;
          this.aimAngleRad = 0;
          this.sound.resetStretch();
          this.updateAimPose();
        }
      },
    });

    this.enterAimingMode();
  }

  private readonly unlockAudio = (): void => {
    this.sound.unlock();
  };

  public static async create(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
  ): Promise<GameEngine> {
    const loader = new AssetLoader();
    const physics = await PhysicsWorld.create();
    const [roomBiome, car, slingshot] = await Promise.all([
      RoomBiome.create(physics, loader),
      FuscaCarVisual.create(loader),
      SlingshotEntity.create(loader),
    ]);
    return new GameEngine(canvas, uiRoot, physics, roomBiome, car, slingshot);
  }

  private syncCarVisualsFromSave(animatePop: boolean): void {
    const visual = getVisualPartsFromUpgrades(this.state.getUpgrades());
    if (this.car.getWheelTier() !== visual.wheelTier) this.car.setWheelTier(visual.wheelTier, animatePop);
    const keys: CarUpgradePart[] = ['bumper', 'engine', 'nitro', 'spoiler'];
    for (const part of keys) {
      if (this.car.isUpgradeEnabled(part) !== visual.parts[part]) {
        this.car.setUpgradeEnabled(part, visual.parts[part], animatePop);
      }
    }
  }

  private syncCarPhysicsStats(): void {
    this.carPhysics.setStats(this.state.getUpgrades());
  }

  private toggleMute(): void {
    this.sound.unlock();
    const next = !this.state.isMuted();
    this.state.setMuted(next);
    this.sound.setMuted(next);
    if (!next) this.sound.playUiClick();
    this.garageOverlay?.updateState(this.state.getCoins(), this.state.getUpgrades(), next, this.state.getBestDistance(BIOME_ID));
    this.raceOverlay?.setMuted(next);
  }

  private clearOverlays(): void {
    this.garageOverlay?.dispose();
    this.garageOverlay = null;
    this.raceOverlay?.dispose();
    this.raceOverlay = null;
  }

  private handleBuyUpgrade(key: UpgradeKey): void {
    this.sound.unlock();
    const currentLevel = this.state.getUpgrades()[key];
    const cost = getNextUpgradeCost(key, currentLevel);
    if (cost === null || !this.state.spendCoins(cost)) return;
    this.state.setUpgradeLevel(key, currentLevel + 1);
    this.syncCarVisualsFromSave(true);
    this.syncCarPhysicsStats();
    this.sound.playUpgradeBuy();
    this.particles.emitUpgradeSparkles(new THREE.Vector3(0, this.garageStage.turntableTopY + 0.45, 0));
    this.garageOverlay?.updateState(this.state.getCoins(), this.state.getUpgrades(), this.state.isMuted(), this.state.getBestDistance(BIOME_ID));
  }

  private enterGarageMode(): void {
    this.clearOverlays();
    this.phase = 'garage';
    this.state.setPhase('garage');
    this.events.emit('phase:changed', { phase: 'garage' });
    this.sound.playUiClick();
    this.sound.updateEngine(0, false, true, false);
    this.particles.clear();

    this.garageStage.group.visible = true;
    this.roomBiome.setEnabled(false);
    this.slingshot.root.visible = false;
    this.car.setBoosting(false);
    this.car.resetPose(new THREE.Vector3(0, this.garageStage.turntableTopY, 0));
    this.sceneManager.setOrbitPreset({ yaw: 0.62, pitch: 0.25, distance: 5.55, target: new THREE.Vector3(0, 0.56, 0) });

    this.garageOverlay = new GaragePreviewOverlay(
      this.uiRoot,
      this.events,
      {
        colorHex: this.selectedColorHex,
        coins: this.state.getCoins(),
        bestDistance: this.state.getBestDistance(BIOME_ID),
        upgrades: this.state.getUpgrades(),
        muted: this.state.isMuted(),
      },
      {
        onColorChange: (hex) => {
          this.sound.unlock();
          this.sound.playUiClick();
          this.selectedColorHex = hex;
          this.state.setPaintColor(hex);
          this.car.setBodyColor(hex);
        },
        onBuyUpgrade: (key) => this.handleBuyUpgrade(key),
        onWheelTestToggle: (active) => {
          this.sound.unlock();
          this.sound.playUiClick();
          this.wheelTestActive = active;
        },
        onToggleMute: () => this.toggleMute(),
        onStartTrack: () => {
          this.sound.unlock();
          this.sound.playUiClick();
          this.wheelTestActive = false;
          this.enterAimingMode();
        },
      },
    );
  }

  private enterAimingMode(): void {
    this.clearOverlays();
    this.phase = 'aiming';
    this.state.setPhase('aiming');
    this.events.emit('phase:changed', { phase: 'aiming' });
    this.sound.resetStretch();
    this.sound.updateEngine(0, false, true, false);
    this.particles.clear();
    this.raceEffects.reset();

    this.garageStage.group.visible = false;
    this.roomBiome.setEnabled(true);
    this.roomBiome.resetDynamicProps();
    this.roomBiome.updateRecordFlag(this.state.getBestDistance(BIOME_ID));
    this.slingshot.root.visible = true;
    this.slingshot.resetRest();

    this.car.setBoosting(false);
    this.pullTension = 0;
    this.aimAngleRad = 0;
    this.touchTurbo = false;
    this.runCoins = 0;
    this.syncCarVisualsFromSave(false);
    this.syncCarPhysicsStats();
    this.updateAimPose();

    this.raceOverlay = new RaceHudOverlay(this.uiRoot, {
      onOpenGarage: () => this.enterGarageMode(),
      onRelaunch: () => {
        this.sound.playUiClick();
        this.enterAimingMode();
      },
      onQuickLaunch: () => this.fireSlingshot(0.87, 0),
      onToggleMute: () => this.toggleMute(),
      onTurboChange: (active) => {
        this.touchTurbo = active;
      },
    });
    this.raceOverlay.setMuted(this.state.isMuted());
    this.raceOverlay.setBestDistance(this.state.getBestDistance(BIOME_ID));
    this.raceOverlay.setCoins(0);
    this.raceOverlay.setUpgradeBadge(
      canAffordAnyUpgrade(this.state.getCoins(), this.state.getUpgrades()),
    );
    this.raceOverlay.setMode('aiming');
    this.raceOverlay.updateTension(0, false);
  }

  private updateAimPose(): void {
    const pullZ = -this.pullTension * 2.15;
    this.carPhysics.setAimPose(pullZ, this.aimAngleRad);
    const t = this.carPhysics.getTelemetry();
    this.car.setPose(new THREE.Vector3(t.position.x, 0, t.position.z), t.quaternion);

    const rearWorld = new THREE.Vector3(0, 0.44, -0.95)
      .applyQuaternion(t.quaternion)
      .add(new THREE.Vector3(t.position.x, 0, t.position.z));
    this.slingshot.setPullState(
      this.pullTension,
      this.aimAngleRad,
      rearWorld,
      this.pullTension > 0.05,
    );
    this.raceOverlay?.updateTension(
      this.pullTension,
      SlingshotEntity.isPerfectTension(this.pullTension),
    );
  }

  private fireSlingshot(power01: number, aimAngleRad: number): void {
    if (this.phase !== 'aiming') return;
    this.sound.unlock();
    const isPerfect = SlingshotEntity.isPerfectTension(power01);
    const lastPullZ = -power01 * 2.15 - 0.95;

    this.phase = 'racing';
    this.state.setPhase('racing');
    this.events.emit('phase:changed', { phase: 'racing' });

    this.slingshot.release(lastPullZ);
    this.carPhysics.launch(power01, aimAngleRad, isPerfect);
    this.raceEffects.handleLaunch(isPerfect);
    this.raceOverlay?.setMode('racing');

    this.raceOverlay?.showBanner(
      isPerfect ? 'DISPARO PERFEITO! +25%' : 'LANÇAMENTO!',
      isPerfect ? 'green' : 'gold',
    );
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (timestamp: number): void => {
    const delta = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = timestamp;
    this.elapsedSeconds += delta;

    const inputState = this.input.getState();

    if (this.phase === 'garage') {
      const spinSpeed = this.wheelTestActive ? 7.5 : 0;
      const steerAngle = this.wheelTestActive ? Math.sin(this.elapsedSeconds * 2.4) * 0.42 : 0;
      this.car.update(delta, spinSpeed, steerAngle);
      this.garageStage.update(this.elapsedSeconds);
      this.sceneManager.updateOrbit(delta, !this.userIsDragging && timestamp - this.lastDragTime > 2800);
    } else if (this.phase === 'aiming') {
      this.slingshot.update(delta);
      this.car.update(delta, 0, -this.aimAngleRad * 0.65);
      this.roomBiome.collectibles.update(delta, this.elapsedSeconds, this.car.root.position, 2.4, false);
      this.sceneManager.updateAimCamera(delta, this.pullTension, this.aimAngleRad);
    } else if (this.phase === 'racing') {
      const steer = THREE.MathUtils.clamp(inputState.steer + inputState.pointerSteer, -1, 1);
      const telemetry = this.carPhysics.update(delta, steer, inputState.boost || this.touchTurbo);
      this.physics.step(delta);
      this.physics.syncVisuals();

      const pickup = this.roomBiome.collectibles.update(
        delta,
        this.elapsedSeconds,
        telemetry.position,
        getMagnetRadius(this.state.getUpgrades().magnet),
        true,
      );
      if (pickup.hitTurboPortal) this.carPhysics.applyBoostPad(17);

      const fx = this.raceEffects.processRaceFrame(delta, timestamp, telemetry, pickup, this.raceOverlay);
      if (fx.coinsAdded > 0) {
        this.runCoins += fx.coinsAdded;
        this.raceOverlay?.setCoins(this.runCoins, true);
      }

      this.car.setPose(
        new THREE.Vector3(telemetry.position.x, Math.max(0, telemetry.position.y - 0.3), telemetry.position.z),
        telemetry.quaternion,
      );
      this.car.setBoosting(telemetry.isBoosting);
      this.car.update(delta, telemetry.wheelSpinSpeed, telemetry.steerAngle);
      this.slingshot.update(delta);
      this.raceOverlay?.updateTelemetry(telemetry);
      this.raceOverlay?.updateSteerGuide(
        inputState.pointerActive,
        inputState.drag.startX,
        inputState.drag.startY,
        inputState.pointerSteer,
      );
      this.sceneManager.updateChaseCamera(
        delta,
        telemetry.position,
        telemetry.forward,
        telemetry.speedMs,
        telemetry.isBoosting,
      );

      if (telemetry.finished) {
        this.finishRun(telemetry);
      }
    } else {
      this.physics.step(delta);
      this.physics.syncVisuals();
      const t = this.carPhysics.getTelemetry();
      this.roomBiome.collectibles.update(delta, this.elapsedSeconds, t.position, 0, false);
      this.car.update(delta, 0, 0);
      this.sound.updateEngine(0, false, true, false);
      this.sceneManager.updateChaseCamera(delta, t.position, t.forward, 0, false);
    }

    this.particles.update(delta);
    this.sceneManager.render();
    this.emitStats(delta);
    this.rafId = requestAnimationFrame(this.tick);
  };

  private finishRun(telemetry: ReturnType<RCCarPhysics['getTelemetry']>): void {
    this.phase = 'summary';
    this.state.setPhase('summary');
    this.raceEffects.handleFinish(telemetry.crossedFinish, telemetry.position);
    const upgrades = this.state.getUpgrades();
    const rewards = calculateRunRewards(
      telemetry.distanceM,
      this.runCoins,
      telemetry.crossedFinish,
      upgrades.magnet,
    );
    const isNewRecord = this.state.updateBestDistance(BIOME_ID, telemetry.distanceM);
    this.state.addCoins(rewards.totalCoins);
    this.state.incrementRuns();
    const bank = this.state.getCoins();
    this.roomBiome.updateRecordFlag(this.state.getBestDistance(BIOME_ID));
    this.raceOverlay?.setBestDistance(this.state.getBestDistance(BIOME_ID));
    this.car.setBoosting(false);
    this.raceOverlay?.showSummary(
      telemetry,
      rewards,
      bank,
      isNewRecord,
      canAffordAnyUpgrade(bank, upgrades),
    );
    if (telemetry.crossedFinish) {
      this.raceOverlay?.showBanner('CHEGADA! +50 🪙', 'gold');
    }
  }

  private emitStats(delta: number): void {
    this.statsElapsed += delta;
    this.statsFrames += 1;
    if (this.statsElapsed < 0.4) return;
    const fps = Math.max(1, Math.round(this.statsFrames / this.statsElapsed));
    this.events.emit('stats:tick', {
      fps,
      bodies: this.physics.getDynamicBodyCount(),
      aspectMode: this.sceneManager.getAspectMode(),
    });
    this.statsElapsed = 0;
    this.statsFrames = 0;
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('pointerdown', this.unlockAudio);
    window.removeEventListener('keydown', this.unlockAudio);
    this.clearOverlays();
    this.input.dispose();
    this.sound.dispose();
    this.particles.dispose();
    this.carPhysics.dispose();
    this.roomBiome.dispose();
    this.physics.dispose();
    this.sceneManager.dispose();
    this.loader.clearCache();
  }
}
