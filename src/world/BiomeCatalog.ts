export type BiomeId =
  | 'giant_room_1'
  | 'giant_kitchen_2'
  | 'giant_garden_3'
  | 'giant_garage_4';

export interface BiomeAtmosphere {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  background: string;
}

export interface BiomeSpec {
  id: BiomeId;
  order: number;
  name: string;
  shortName: string;
  subtitle: string;
  finishZ: number;
  finishBonus: number;
  unlockCost: number;
  unlockFromBiomeId?: BiomeId;
  unlockDistanceM?: number;
  accentHex: string;
  atmosphere: BiomeAtmosphere;
}

export const BIOME_CATALOG: BiomeSpec[] = [
  {
    id: 'giant_room_1',
    order: 1,
    name: 'Quarto Gigante',
    shortName: 'Quarto',
    subtitle: 'Madeira, livros e dominós',
    finishZ: 320,
    finishBonus: 60,
    unlockCost: 0,
    accentHex: '#29a3fa',
    atmosphere: {
      skyTop: '#6ec1ff',
      skyMid: '#c8ecff',
      skyBottom: '#fff2d6',
      fogColor: '#e9f5ff',
      fogDensity: 0.0046,
      sunColor: '#fff2d1',
      sunIntensity: 1.85,
      background: '#bde5ff',
    },
  },
  {
    id: 'giant_kitchen_2',
    order: 2,
    name: 'Cozinha Gigante',
    shortName: 'Cozinha',
    subtitle: 'Poças de leite e torradeiras',
    finishZ: 360,
    finishBonus: 80,
    unlockCost: 100,
    unlockFromBiomeId: 'giant_room_1',
    unlockDistanceM: 160,
    accentHex: '#25d6b5',
    atmosphere: {
      skyTop: '#6fe0dc',
      skyMid: '#d4f8f5',
      skyBottom: '#fff7e0',
      fogColor: '#e8fbf9',
      fogDensity: 0.0045,
      sunColor: '#fff8e3',
      sunIntensity: 1.9,
      background: '#c9f3f0',
    },
  },
  {
    id: 'giant_garden_3',
    order: 3,
    name: 'Jardim Gigante',
    shortName: 'Jardim',
    subtitle: 'Saltos, bolas e vasos gigantes',
    finishZ: 400,
    finishBonus: 100,
    unlockCost: 180,
    unlockFromBiomeId: 'giant_kitchen_2',
    unlockDistanceM: 180,
    accentHex: '#32d77b',
    atmosphere: {
      skyTop: '#38a6ff',
      skyMid: '#a9e1ff',
      skyBottom: '#e9ffe0',
      fogColor: '#d9f4e4',
      fogDensity: 0.0042,
      sunColor: '#fff0bd',
      sunIntensity: 2.05,
      background: '#9ad8ff',
    },
  },
  {
    id: 'giant_garage_4',
    order: 4,
    name: 'Oficina do Pai',
    shortName: 'Oficina',
    subtitle: 'Cones, óleo e rampas metálicas',
    finishZ: 440,
    finishBonus: 130,
    unlockCost: 280,
    unlockFromBiomeId: 'giant_garden_3',
    unlockDistanceM: 200,
    accentHex: '#ff7a1a',
    atmosphere: {
      skyTop: '#ff9b54',
      skyMid: '#ffd8a8',
      skyBottom: '#fff1d6',
      fogColor: '#fbe9d3',
      fogDensity: 0.0046,
      sunColor: '#ffe0b2',
      sunIntensity: 1.95,
      background: '#ffd1a3',
    },
  },
];

export function normalizeBiomeId(raw: string): BiomeId {
  if (
    raw === 'giant_room_1' ||
    raw === 'giant_kitchen_2' ||
    raw === 'giant_garden_3' ||
    raw === 'giant_garage_4'
  ) {
    return raw;
  }
  return 'giant_room_1';
}

export function getBiomeSpec(biomeId: string): BiomeSpec {
  const normalized = normalizeBiomeId(biomeId);
  return BIOME_CATALOG.find((b) => b.id === normalized) ?? BIOME_CATALOG[0];
}

export function getNextBiomeSpec(currentId: BiomeId): BiomeSpec | null {
  const idx = BIOME_CATALOG.findIndex((b) => b.id === currentId);
  if (idx < 0 || idx >= BIOME_CATALOG.length - 1) return null;
  return BIOME_CATALOG[idx + 1];
}
