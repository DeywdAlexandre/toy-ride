import { normalizeBiomeId, type BiomeId } from '../world/BiomeCatalog';
import { normalizeCarId, type CarId } from '../world/CarCatalog';

export type GamePhase = 'sandbox' | 'garage' | 'aiming' | 'racing' | 'summary';

export interface UpgradeLevels {
  slingshot: number;
  wheels: number;
  engine: number;
  nitro: number;
  aero: number;
  magnet: number;
}

export interface PlayerSaveData {
  version: 1;
  coins: number;
  selectedCarId: CarId;
  unlockedCarIds: CarId[];
  selectedBiomeId: BiomeId;
  unlockedBiomeIds: BiomeId[];
  paintColorHex: string;
  currentBiomeIndex: number;
  totalRuns: number;
  bestDistanceByBiome: Record<string, number>;
  upgrades: UpgradeLevels;
  muted: boolean;
}

const STORAGE_KEY = 'toy_ride_save_v1';
const DEFAULT_PAINT_COLOR = '#29a3fa';

function createDefaultSave(): PlayerSaveData {
  return {
    version: 1,
    coins: 0,
    selectedCarId: 'fusca',
    unlockedCarIds: ['fusca'],
    selectedBiomeId: 'giant_room_1',
    unlockedBiomeIds: ['giant_room_1'],
    paintColorHex: DEFAULT_PAINT_COLOR,
    currentBiomeIndex: 0,
    totalRuns: 0,
    bestDistanceByBiome: {},
    upgrades: {
      slingshot: 1,
      wheels: 1,
      engine: 1,
      nitro: 1,
      aero: 1,
      magnet: 1,
    },
    muted: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampLevel(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.floor(value));
}

export class GameStateManager {
  private data: PlayerSaveData = createDefaultSave();
  private phase: GamePhase = 'sandbox';

  constructor() {
    this.load();
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
  }

  public getSave(): PlayerSaveData {
    return this.data;
  }

  public getCoins(): number {
    return this.data.coins;
  }

  public setCoins(coins: number): void {
    this.data.coins = Math.max(0, Math.floor(coins));
    this.save();
  }

  public addCoins(amount: number): void {
    if (amount <= 0) return;
    this.data.coins += Math.floor(amount);
    this.save();
  }

  public spendCoins(cost: number): boolean {
    const cleanCost = Math.floor(cost);
    if (cleanCost < 0 || !Number.isFinite(cleanCost)) return false;
    if (this.data.coins < cleanCost) return false;
    this.data.coins -= cleanCost;
    this.save();
    return true;
  }

  public getSelectedCarId(): CarId {
    return this.data.selectedCarId;
  }

  public setSelectedCarId(carId: CarId): void {
    this.data.selectedCarId = carId;
    this.save();
  }

  public getUnlockedCarIds(): CarId[] {
    return [...this.data.unlockedCarIds];
  }

  public isCarUnlocked(carId: CarId): boolean {
    return this.data.unlockedCarIds.includes(carId);
  }

  public unlockCar(carId: CarId): void {
    if (!this.data.unlockedCarIds.includes(carId)) {
      this.data.unlockedCarIds.push(carId);
      this.save();
    }
  }

  public getSelectedBiomeId(): BiomeId {
    return this.data.selectedBiomeId;
  }

  public setSelectedBiomeId(biomeId: BiomeId): void {
    this.data.selectedBiomeId = biomeId;
    this.save();
  }

  public getUnlockedBiomeIds(): BiomeId[] {
    return [...this.data.unlockedBiomeIds];
  }

  public isBiomeUnlocked(biomeId: BiomeId): boolean {
    return this.data.unlockedBiomeIds.includes(biomeId);
  }

  public unlockBiome(biomeId: BiomeId): boolean {
    if (this.data.unlockedBiomeIds.includes(biomeId)) return false;
    this.data.unlockedBiomeIds.push(biomeId);
    this.save();
    return true;
  }

  public getPaintColor(): string {
    return this.data.paintColorHex;
  }

  public setPaintColor(hex: string): void {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    this.data.paintColorHex = hex.toLowerCase();
    this.save();
  }

  public getTotalRuns(): number {
    return this.data.totalRuns;
  }

  public incrementRuns(): void {
    this.data.totalRuns += 1;
    this.save();
  }

  public getUpgrades(): UpgradeLevels {
    return { ...this.data.upgrades };
  }

  public setUpgradeLevel(key: keyof UpgradeLevels, level: number): void {
    this.data.upgrades[key] = clampLevel(level, 1);
    this.save();
  }

  public getBestDistance(biomeId: string): number {
    return this.data.bestDistanceByBiome[biomeId] ?? 0;
  }

  public updateBestDistance(biomeId: string, distance: number): boolean {
    const current = this.getBestDistance(biomeId);
    if (distance <= current) return false;
    this.data.bestDistanceByBiome[biomeId] = Math.round(distance * 10) / 10;
    this.save();
    return true;
  }

  public isMuted(): boolean {
    return this.data.muted;
  }

  public setMuted(muted: boolean): void {
    this.data.muted = muted;
    this.save();
  }

  public load(): PlayerSaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.data = createDefaultSave();
        return this.data;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed) || parsed.version !== 1) {
        this.data = createDefaultSave();
        return this.data;
      }
      const defaults = createDefaultSave();
      const rawUpgrades = isRecord(parsed.upgrades) ? parsed.upgrades : {};
      const rawBest = isRecord(parsed.bestDistanceByBiome) ? parsed.bestDistanceByBiome : {};
      const bestDistanceByBiome: Record<string, number> = {};
      for (const [biome, dist] of Object.entries(rawBest)) {
        if (typeof dist === 'number' && Number.isFinite(dist) && dist >= 0) {
          bestDistanceByBiome[biome] = dist;
        }
      }
      const paint =
        typeof parsed.paintColorHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.paintColorHex)
          ? parsed.paintColorHex.toLowerCase()
          : defaults.paintColorHex;

      const unlockedCars = Array.isArray(parsed.unlockedCarIds)
        ? Array.from(
            new Set<CarId>(['fusca', ...parsed.unlockedCarIds.map((id) => normalizeCarId(String(id)))]),
          )
        : defaults.unlockedCarIds;

      const unlockedBiomes = Array.isArray(parsed.unlockedBiomeIds)
        ? Array.from(
            new Set<BiomeId>([
              'giant_room_1',
              ...parsed.unlockedBiomeIds.map((id) => normalizeBiomeId(String(id))),
            ]),
          )
        : defaults.unlockedBiomeIds;

      this.data = {
        version: 1,
        coins:
          typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
            ? Math.max(0, Math.floor(parsed.coins))
            : defaults.coins,
        selectedCarId:
          typeof parsed.selectedCarId === 'string'
            ? normalizeCarId(parsed.selectedCarId)
            : defaults.selectedCarId,
        unlockedCarIds: unlockedCars,
        selectedBiomeId:
          typeof parsed.selectedBiomeId === 'string'
            ? normalizeBiomeId(parsed.selectedBiomeId)
            : defaults.selectedBiomeId,
        unlockedBiomeIds: unlockedBiomes,
        paintColorHex: paint,
        currentBiomeIndex:
          typeof parsed.currentBiomeIndex === 'number' && Number.isFinite(parsed.currentBiomeIndex)
            ? Math.max(0, Math.floor(parsed.currentBiomeIndex))
            : defaults.currentBiomeIndex,
        totalRuns:
          typeof parsed.totalRuns === 'number' && Number.isFinite(parsed.totalRuns)
            ? Math.max(0, Math.floor(parsed.totalRuns))
            : defaults.totalRuns,
        bestDistanceByBiome,
        upgrades: {
          slingshot: clampLevel(rawUpgrades.slingshot),
          wheels: clampLevel(rawUpgrades.wheels),
          engine: clampLevel(rawUpgrades.engine),
          nitro: clampLevel(rawUpgrades.nitro),
          aero: clampLevel(rawUpgrades.aero),
          magnet: clampLevel(rawUpgrades.magnet),
        },
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      };
    } catch {
      this.data = createDefaultSave();
    }
    return this.data;
  }

  public save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignora erro caso localStorage esteja bloqueado
    }
  }

  public reset(): void {
    this.data = createDefaultSave();
    this.save();
  }
}
