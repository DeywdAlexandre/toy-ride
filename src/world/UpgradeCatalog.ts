import type { UpgradeLevels } from '../core/GameState';
import type { CarUpgradePart, WheelTier } from '../entities/FuscaCarVisual';

export type UpgradeKey = keyof UpgradeLevels;

export interface UpgradeDefinition {
  key: UpgradeKey;
  name: string;
  shortDesc: string;
  maxLevel: number;
  costs: number[];
  tierLabels?: string[];
  visualHint?: (nextLevel: number) => string | null;
}

export interface RunRewardBreakdown {
  trackCoins: number;
  distanceBonus: number;
  finishBonus: number;
  totalCoins: number;
}

export interface VisualUpgradesState {
  wheelTier: WheelTier;
  parts: Record<CarUpgradePart, boolean>;
}

export const UPGRADE_CATALOG: UpgradeDefinition[] = [
  {
    key: 'slingshot',
    name: 'Estilingue',
    shortDesc: '+Força no disparo',
    maxLevel: 5,
    costs: [0, 80, 190, 380, 680],
  },
  {
    key: 'wheels',
    name: 'Rodas',
    shortDesc: 'Tração e velocidade',
    maxLevel: 4,
    costs: [0, 110, 260, 520],
    tierLabels: ['Clássica', 'Street', 'Baja', 'Monster'],
    visualHint: (nextLevel) => {
      const labels = ['Clássica', 'Street', 'Baja', 'Monster'];
      return labels[nextLevel - 1] ?? null;
    },
  },
  {
    key: 'engine',
    name: 'Motor RC',
    shortDesc: '+Bateria e cruzeiro',
    maxLevel: 4,
    costs: [0, 120, 290, 560],
    visualHint: (nextLevel) => (nextLevel === 2 ? 'Equipa Motor Baja 3D' : null),
  },
  {
    key: 'nitro',
    name: 'Turbo Nitro',
    shortDesc: '+Tanque e impulso',
    maxLevel: 4,
    costs: [0, 130, 310, 600],
    visualHint: (nextLevel) => (nextLevel === 2 ? 'Equipa Tanque Duplo 3D' : null),
  },
  {
    key: 'aero',
    name: 'Aero & Asa',
    shortDesc: 'Impacto e planagem',
    maxLevel: 4,
    costs: [0, 100, 250, 490],
    visualHint: (nextLevel) => {
      if (nextLevel === 2) return 'Equipa Para-choque 3D';
      if (nextLevel === 3) return 'Equipa Aerofólio 3D';
      return null;
    },
  },
  {
    key: 'magnet',
    name: 'Ímã Dourado',
    shortDesc: '+Alcance e bônus',
    maxLevel: 4,
    costs: [0, 95, 230, 460],
  },
];

export function getUpgradeDef(key: UpgradeKey): UpgradeDefinition {
  const found = UPGRADE_CATALOG.find((item) => item.key === key);
  if (!found) {
    throw new Error(`Upgrade desconhecido: ${key}`);
  }
  return found;
}

export function isMaxLevel(key: UpgradeKey, currentLevel: number): boolean {
  return currentLevel >= getUpgradeDef(key).maxLevel;
}

export function getNextUpgradeCost(key: UpgradeKey, currentLevel: number): number | null {
  const def = getUpgradeDef(key);
  if (currentLevel >= def.maxLevel) return null;
  const cost = def.costs[currentLevel];
  return typeof cost === 'number' ? cost : null;
}

export function canAffordAnyUpgrade(coins: number, upgrades: UpgradeLevels): boolean {
  return UPGRADE_CATALOG.some((def) => {
    const cost = getNextUpgradeCost(def.key, upgrades[def.key]);
    return cost !== null && coins >= cost;
  });
}

export function getMagnetRadius(magnetLevel: number): number {
  const level = Math.max(1, Math.floor(magnetLevel));
  return 2.4 + (level - 1) * 1.15;
}

export function getVisualPartsFromUpgrades(upgrades: UpgradeLevels): VisualUpgradesState {
  const wheelTier = Math.max(1, Math.min(4, Math.floor(upgrades.wheels))) as WheelTier;
  return {
    wheelTier,
    parts: {
      bumper: upgrades.aero >= 2,
      engine: upgrades.engine >= 2,
      nitro: upgrades.nitro >= 2,
      spoiler: upgrades.aero >= 3,
    },
  };
}

export function calculateRunRewards(
  distanceM: number,
  rawTrackCoins: number,
  crossedFinish: boolean,
  magnetLevel: number,
  finishBonusAmount = 50,
): RunRewardBreakdown {
  const level = Math.max(1, Math.floor(magnetLevel));
  const multiplier = 1 + (level - 1) * 0.25;
  const trackCoins = Math.round(Math.max(0, rawTrackCoins) * 2 * multiplier);
  const distanceBonus = Math.floor(Math.max(0, distanceM) / 9);
  const finishBonus = crossedFinish ? finishBonusAmount : 0;
  return {
    trackCoins,
    distanceBonus,
    finishBonus,
    totalCoins: trackCoins + distanceBonus + finishBonus,
  };
}
