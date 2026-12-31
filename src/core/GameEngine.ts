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
import { getBiomeSpec, getNextBiomeSpec, type BiomeId } from '../world/BiomeCatalog';
import { getCarSpec, type CarId } from '../world/CarCatalog';
import type { BaseTrackBiome } from '../world/biomes/BaseTrackBiome';
import { createBiomeInstance } from '../world/biomes/BiomeFactory';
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

export class GameEngine {
  private readonly uiRoot: HTMLElement;
  private readonly events = new EventBus();
  private readonly state = new GameStateManager();
  private readonly sceneManager: SceneManager;
  private readonly physics: PhysicsWorld;
  private readonly carPhysics: RCCarPhysics;
  private readonly input: InputManager;
  private readonly loader: AssetLoader;
  private readonly sound: SoundEngine;
  private readonly particles: ParticleSystem;
  private readonly raceEffects: RaceEffectsController;

  private readonly garageStage: RoomShowcaseStage;
  private readonly car: FuscaCarVisual;
  private readonly slingshot: SlingshotEntity;
  private activeBiome: BaseTrackBiome;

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
  private isSwitchingBiome = false;

  private constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    physics: PhysicsWorld,
    loader: AssetLoader,
    initialBiome: BaseTrackBiome,
    car: FuscaCarVisual,
    slingshot: SlingshotEntity,
  ) {
    this.uiRoot = uiRoot;
    this.physics = physics;
    this.loader = loader;
    this.sceneManager = new SceneManager(canvas);

    this.sound = new SoundEngine(this.state.isMuted());
    window.addEventListener('pointerdown', this.unlockAudio, { passive: true });
    window.addEventListener('keydown', this.unlockAudio, { passive: true });

    this.particles = new ParticleSystem();
    this.sceneManager.scene.add(this.particles.mesh);
    this.raceEffects = new RaceEffectsController(this.sound, this.particles, this.sceneManager);

    this.garageStage = new RoomShowcaseStage();
    this.sceneManager.scene.add(this.garageStage.group);

    this.activeBiome = initialBiome;
    this.sceneManager.scene.add(this.activeBiome.group);
    this.sceneManager.setAtmosphere(this.activeBiome.spec.atmosphere);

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
      onPullStart: () => { this.userIsDragging = true; },
      onPullMove: (dx, dy) => {
        if (this.phase !== 'aiming') return;
        this.pullTension = THREE.MathUtils.clamp(dy / 165, 0, 1);
        this.aimAngleRad = THREE.MathUtils.clamp(-dx / 240, -0.28, 0.28);
        this.sound.playStretchTick(this.pullTension);
        this.updateAimPose();
      },
      onOrbitDelta: (dx, dy) => {
        if (this.phase !== 'garage') return;
        this.sceneManager.addOrbitOffset(dx, dy);
        this.lastDragTime = performance.now();
      },
      onPullEnd: () => {
        this.userIsDragging = false;
        this.lastDragTime = performance.now();
        if (this.phase !== 'aiming') return;
        if (this.pullTension > 0.14) this.fireSlingshot(this.pullTension, this.aimAngleRad);
        else {
          this.pullTension = 0;
          this.aimAngleRad = 0;
          this.sound.resetStretch();
          this.updateAimPose();
        }
      },
    });

    this.enterAimingMode();
  }

  private readonly unlockAudio = (): void => { this.sound.unlock(); };

  public static async create(canvas: HTMLCanvasElement, uiRoot: HTMLElement): Promise<GameEngine> {
    const loader = new AssetLoader();
    const physics = await PhysicsWorld.create();
    const tempState = new GameStateManager();
    const [initialBiome, car, slingshot] = await Promise.all([
      createBiomeInstance(tempState.getSelectedBiomeId(), physics, loader),
      FuscaCarVisual.create(loader),
      SlingshotEntity.create(loader),
    ]);
    await car.setCarSpec(getCarSpec(tempState.getSelectedCarId()), loader);
    return new GameEngine(canvas, uiRoot, physics, loader, initialBiome, car, slingshot);
  }

  private syncCarVisualsFromSave(animatePop: boolean): void {
    const visual = getVisualPartsFromUpgrades(this.state.getUpgrades());
    if (this.car.getWheelTier() !== visual.wheelTier) this.car.setWheelTier(visual.wheelTier, animatePop);
    for (const part of ['bumper', 'engine', 'nitro', 'spoiler'] as CarUpgradePart[]) {
      if (this.car.isUpgradeEnabled(part) !== visual.parts[part]) {
        this.car.setUpgradeEnabled(part, visual.parts[part], animatePop);
      }
    }
  }

  private syncCarPhysicsStats(): void {
    this.carPhysics.setStats(this.state.getUpgrades());
    this.carPhysics.setCarSpec(getCarSpec(this.state.getSelectedCarId()));
    this.carPhysics.setFinishDistance(this.activeBiome.spec.finishZ);
  }

  private buildGarageSnapshot() {
    return {
      colorHex: this.selectedColorHex,
      coins: this.state.getCoins(),
      selectedCarId: this.state.getSelectedCarId(),
      unlockedCarIds: this.state.getUnlockedCarIds(),
      selectedBiomeId: this.state.getSelectedBiomeId(),
      unlockedBiomeIds: this.state.getUnlockedBiomeIds(),
      bestDistanceByBiome: this.state.getSave().bestDistanceByBiome,
      upgrades: this.state.getUpgrades(),
      muted: this.state.isMuted(),
    };
  }

  private toggleMute(): void {
    this.sound.unlock();
    const next = !this.state.isMuted();
    this.state.setMuted(next);
    this.sound.setMuted(next);
    if (!next) this.sound.playUiClick();
    this.garageOverlay?.updateState({ muted: next });
    this.raceOverlay?.setMuted(next);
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
    this.garageOverlay?.updateState(this.buildGarageSnapshot());
  }

  private async handleSelectOrBuyCar(carId: CarId): Promise<void> {
    this.sound.unlock();
    const spec = getCarSpec(carId);
    if (!this.state.isCarUnlocked(carId)) {
      if (!this.state.spendCoins(spec.cost)) return;
      this.state.unlockCar(carId);
      this.sound.playUpgradeBuy();
      this.particles.emitUpgradeSparkles(new THREE.Vector3(0, this.garageStage.turntableTopY + 0.55, 0));
    } else this.sound.playUiClick();
    this.state.setSelectedCarId(carId);
    await this.car.setCarSpec(spec, this.loader);
    this.syncCarPhysicsStats();
    this.garageOverlay?.updateState(this.buildGarageSnapshot());
  }

  private async handleSelectOrBuyBiome(biomeId: BiomeId): Promise<void> {
    if (this.isSwitchingBiome) return;
    this.sound.unlock();
    const spec = getBiomeSpec(biomeId);
    if (!this.state.isBiomeUnlocked(biomeId)) {
      if (!this.state.spendCoins(spec.unlockCost)) return;
      this.state.unlockBiome(biomeId);
      this.sound.playUpgradeBuy();
    } else this.sound.playUiClick();
    this.isSwitchingBiome = true;
    try {
      await this.switchActiveBiome(biomeId);
      this.state.setSelectedBiomeId(biomeId);
      this.syncCarPhysicsStats();
      this.garageOverlay?.updateState(this.buildGarageSnapshot());
    } finally {
      this.isSwitchingBiome = false;
    }
  }

  private async switchActiveBiome(biomeId: BiomeId): Promise<void> {
    if (this.activeBiome.spec.id === biomeId) return;
    const nextBiome = await createBiomeInstance(biomeId, this.physics, this.loader);
    this.sceneManager.scene.remove(this.activeBiome.group);
    this.activeBiome.dispose();
    this.activeBiome = nextBiome;
    nextBiome.setEnabled(this.phase !== 'garage');
    this.sceneManager.scene.add(nextBiome.group);
    this.sceneManager.setAtmosphere(nextBiome.spec.atmosphere);
  }

  private clearOverlays(): void {
    this.garageOverlay?.dispose();
    this.garageOverlay = null;
    this.raceOverlay?.dispose();
    this.raceOverlay = null;
  }

  private enterGarageMode(initialTab: 'upgrades' | 'cars' | 'stages' = 'upgrades'): void {
    this.clearOverlays();
    this.phase = 'garage';
    this.state.setPhase('garage');
    this.events.emit('phase:changed', { phase: 'garage' });
    this.sound.playUiClick();
    this.sound.updateEngine(0, false, true, false);
    this.particles.clear();

    this.garageStage.group.visible = true;
    this.activeBiome.setEnabled(false);
    this.slingshot.root.visible = false;
    this.car.setBoosting(false);
    this.car.resetPose(new THREE.Vector3(0, this.garageStage.turntableTopY, 0));
    this.sceneManager.setAtmosphere(getBiomeSpec('giant_room_1').atmosphere);
    this.sceneManager.setOrbitPreset({ yaw: 0.62, pitch: 0.25, distance: 5.55, target: new THREE.Vector3(0, 0.56, 0) });

    this.garageOverlay = new GaragePreviewOverlay(
      this.uiRoot, this.events, this.buildGarageSnapshot(),
      {
        onColorChange: (hex) => { this.sound.unlock(); this.sound.playUiClick(); this.selectedColorHex = hex; this.state.setPaintColor(hex); this.car.setBodyColor(hex); },
        onBuyUpgrade: (key) => this.handleBuyUpgrade(key),
        onSelectOrBuyCar: (carId) => void this.handleSelectOrBuyCar(carId),
        onSelectOrBuyBiome: (biomeId) => void this.handleSelectOrBuyBiome(biomeId),
        onWheelTestToggle: (active) => { this.sound.unlock(); this.sound.playUiClick(); this.wheelTestActive = active; },
        onToggleMute: () => this.toggleMute(),
        onStartTrack: () => { this.sound.unlock(); this.sound.playUiClick(); this.wheelTestActive = false; this.enterAimingMode(); },
      },
      initialTab,
    );
  }

  private async cycleUnlockedBiome(dir: -1 | 1): Promise<void> {
    const unlocked = this.state.getUnlockedBiomeIds();
    if (unlocked.length <= 1) { this.enterGarageMode('stages'); return; }
    const idx = Math.max(0, unlocked.indexOf(this.activeBiome.spec.id));
    const nextId = unlocked[(idx + dir + unlocked.length) % unlocked.length];
    if (this.isSwitchingBiome || nextId === this.activeBiome.spec.id) return;
    this.isSwitchingBiome = true;
    try {
      await this.switchActiveBiome(nextId);
      this.state.setSelectedBiomeId(nextId);
      this.sound.playUiClick();
      this.enterAimingMode();
    } finally { this.isSwitchingBiome = false; }
  }

  private async goToNextStage(): Promise<void> {
    const next = getNextBiomeSpec(this.activeBiome.spec.id);
    if (!next || !this.state.isBiomeUnlocked(next.id) || this.isSwitchingBiome) return;
    this.isSwitchingBiome = true;
    try {
      await this.switchActiveBiome(next.id);
      this.state.setSelectedBiomeId(next.id);
      this.sound.playUiClick();
      this.enterAimingMode();
    } finally { this.isSwitchingBiome = false; }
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
    this.activeBiome.setEnabled(true);
    this.activeBiome.resetDynamicProps();
    this.activeBiome.updateRecordFlag(this.state.getBestDistance(this.activeBiome.spec.id));
    this.sceneManager.setAtmosphere(this.activeBiome.spec.atmosphere);
    this.slingshot.root.visible = true;
    this.slingshot.resetRest();

    this.car.setBoosting(false);
    this.pullTension = 0; this.aimAngleRad = 0; this.touchTurbo = false; this.runCoins = 0;
    this.syncCarVisualsFromSave(false);
    this.syncCarPhysicsStats();
    this.updateAimPose();

    this.raceOverlay = new RaceHudOverlay(this.uiRoot, {
      onOpenGarage: () => this.enterGarageMode('upgrades'),
      onOpenStages: () => this.enterGarageMode('stages'),
      onCycleBiome: (dir) => void this.cycleUnlockedBiome(dir),
      onNextStage: () => void this.goToNextStage(),
      onRelaunch: () => { this.sound.playUiClick(); this.enterAimingMode(); },
      onQuickLaunch: () => this.fireSlingshot(0.87, 0),
      onToggleMute: () => this.toggleMute(),
      onTurboChange: (active) => { this.touchTurbo = active; },
    });
    const spec = this.activeBiome.spec;
    const best = this.state.getBestDistance(spec.id);
    this.raceOverlay.setMuted(this.state.isMuted());
    this.raceOverlay.setStageLabel(`Fase ${spec.order}/4 · ${spec.shortName} (${spec.finishZ}m)`);
    this.raceOverlay.setBestDistance(best);
    this.raceOverlay.updateProgress(0, spec.finishZ, best);
    this.raceOverlay.setCoins(0);
    this.raceOverlay.setUpgradeBadge(canAffordAnyUpgrade(this.state.getCoins(), this.state.getUpgrades()));
    this.raceOverlay.setMode('aiming');
    this.raceOverlay.updateTension(0, false);
  }

  private updateAimPose(): void {
    const pullZ = -this.pullTension * 2.15;
    this.carPhysics.setAimPose(pullZ, this.aimAngleRad);
    const t = this.carPhysics.getTelemetry();
    this.car.setPose(new THREE.Vector3(t.position.x, 0, t.position.z), t.quaternion);
    const rearWorld = new THREE.Vector3(0, 0.44, -0.95).applyQuaternion(t.quaternion).add(new THREE.Vector3(t.position.x, 0, t.position.z));
    this.slingshot.setPullState(this.pullTension, this.aimAngleRad, rearWorld, this.pullTension > 0.05);
    this.raceOverlay?.updateTension(this.pullTension, SlingshotEntity.isPerfectTension(this.pullTension));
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
    this.raceOverlay?.showBanner(isPerfect ? 'DISPARO PERFEITO! +25%' : 'LANÇAMENTO!', isPerfect ? 'green' : 'gold');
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
      this.activeBiome.collectibles.update(delta, this.elapsedSeconds, this.car.root.position, 2.4, false);
      this.sceneManager.updateAimCamera(delta, this.pullTension, this.aimAngleRad);
    } else if (this.phase === 'racing') {
      const steer = THREE.MathUtils.clamp(inputState.steer + inputState.pointerSteer, -1, 1);
      const inSlip = this.activeBiome.isInSlipZone(this.carPhysics.getTelemetry().position);
      const telemetry = this.carPhysics.update(delta, steer, inputState.boost || this.touchTurbo, inSlip);
      this.physics.step(delta);
      this.physics.syncVisuals();
      const pickup = this.activeBiome.collectibles.update(delta, this.elapsedSeconds, telemetry.position, getMagnetRadius(this.state.getUpgrades().magnet), true);
      if (pickup.hitTurboPortal) this.carPhysics.applyBoostPad(17);
      const fx = this.raceEffects.processRaceFrame(delta, timestamp, telemetry, pickup, this.raceOverlay);
      if (fx.coinsAdded > 0) { this.runCoins += fx.coinsAdded; this.raceOverlay?.setCoins(this.runCoins, true); }
      this.car.setPose(new THREE.Vector3(telemetry.position.x, Math.max(0, telemetry.position.y - 0.3), telemetry.position.z), telemetry.quaternion);
      this.car.setBoosting(telemetry.isBoosting);
      this.car.update(delta, telemetry.wheelSpinSpeed, telemetry.steerAngle);
      this.slingshot.update(delta);
      this.raceOverlay?.updateTelemetry(telemetry);
      this.raceOverlay?.updateProgress(telemetry.distanceM, this.activeBiome.spec.finishZ, this.state.getBestDistance(this.activeBiome.spec.id));
      this.raceOverlay?.updateSteerGuide(inputState.pointerActive, inputState.drag.startX, inputState.drag.startY, inputState.pointerSteer);
      this.sceneManager.updateChaseCamera(delta, telemetry.position, telemetry.forward, telemetry.speedMs, telemetry.isBoosting);
      if (telemetry.finished) this.finishRun(telemetry);
    } else {
      this.physics.step(delta); this.physics.syncVisuals();
      const t = this.carPhysics.getTelemetry();
      this.activeBiome.collectibles.update(delta, this.elapsedSeconds, t.position, 0, false);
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
    this.phase = 'summary'; this.state.setPhase('summary');
    const spec = this.activeBiome.spec;
    this.raceEffects.handleFinish(telemetry.crossedFinish, telemetry.position);
    const upgrades = this.state.getUpgrades();
    const rewards = calculateRunRewards(telemetry.distanceM, this.runCoins, telemetry.crossedFinish, upgrades.magnet, spec.finishBonus);
    const isNewRecord = this.state.updateBestDistance(spec.id, telemetry.distanceM);
    this.state.addCoins(rewards.totalCoins); this.state.incrementRuns();
    const nextBiome = getNextBiomeSpec(spec.id);
    const unlockedNewBiome = nextBiome !== null && typeof nextBiome.unlockDistanceM === 'number' && telemetry.distanceM >= nextBiome.unlockDistanceM && this.state.unlockBiome(nextBiome.id);
    const nextStageLabel = nextBiome && this.state.isBiomeUnlocked(nextBiome.id) ? nextBiome.shortName : null;
    const bank = this.state.getCoins();
    this.activeBiome.updateRecordFlag(this.state.getBestDistance(spec.id));
    this.raceOverlay?.setBestDistance(this.state.getBestDistance(spec.id));
    this.car.setBoosting(false);
    this.raceOverlay?.showSummary(telemetry, rewards, bank, isNewRecord, canAffordAnyUpgrade(bank, upgrades), nextStageLabel);
    if (unlockedNewBiome && nextBiome) this.raceOverlay?.showBanner(`NOVA FASE: ${nextBiome.shortName.toUpperCase()}!`, 'cyan');
    else if (telemetry.crossedFinish) this.raceOverlay?.showBanner(`CHEGADA! +${spec.finishBonus} 🪙`, 'gold');
  }

  private emitStats(delta: number): void {
    this.statsElapsed += delta;
    this.statsFrames += 1;
    if (this.statsElapsed < 0.4) return;
    const fps = Math.max(1, Math.round(this.statsFrames / this.statsElapsed));
    this.events.emit('stats:tick', { fps, bodies: this.physics.getDynamicBodyCount(), aspectMode: this.sceneManager.getAspectMode() });
    this.statsElapsed = 0;
    this.statsFrames = 0;
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('pointerdown', this.unlockAudio);
    window.removeEventListener('keydown', this.unlockAudio);
    this.clearOverlays();
    this.input.dispose();
    this.sound.dispose();
    this.particles.dispose();
    this.carPhysics.dispose();
    this.activeBiome.dispose();
    this.physics.dispose();
    this.sceneManager.dispose();
    this.loader.clearCache();
  }
}
