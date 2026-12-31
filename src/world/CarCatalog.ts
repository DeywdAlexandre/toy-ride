export type CarId = 'fusca' | 'buggy' | 'monster' | 'sport';

export interface CarStatsMult {
  speedMult: number;
  accelMult: number;
  gripMult: number;
  airMult: number;
  smashMult: number;
  batteryMult: number;
}

export interface CarSpec {
  id: CarId;
  name: string;
  tagline: string;
  cost: number;
  modelPath: string;
  defaultColorHex: string;
  wheelScale: number;
  bodyLiftY: number;
  stats: CarStatsMult;
  bars: {
    velocidade: number; // 1..5
    salto: number;      // 1..5
    forca: number;      // 1..5
  };
}

export const CAR_CATALOG: CarSpec[] = [
  {
    id: 'fusca',
    name: 'Fusca RC',
    tagline: 'Clássico equilibrado',
    cost: 0,
    modelPath: './models/fusca_body.glb',
    defaultColorHex: '#29a3fa',
    wheelScale: 1.0,
    bodyLiftY: 0,
    stats: {
      speedMult: 1.0,
      accelMult: 1.0,
      gripMult: 1.0,
      airMult: 1.0,
      smashMult: 1.0,
      batteryMult: 1.0,
    },
    bars: { velocidade: 3, salto: 3, forca: 3 },
  },
  {
    id: 'buggy',
    name: 'Buggy Baja',
    tagline: 'Rei dos saltos',
    cost: 350,
    modelPath: './models/buggy_body.glb',
    defaultColorHex: '#ff7a1a',
    wheelScale: 1.05,
    bodyLiftY: 0.03,
    stats: {
      speedMult: 1.04,
      accelMult: 1.12,
      gripMult: 1.06,
      airMult: 1.25,
      smashMult: 1.05,
      batteryMult: 1.06,
    },
    bars: { velocidade: 4, salto: 5, forca: 3 },
  },
  {
    id: 'monster',
    name: 'Monster Truck',
    tagline: 'Destrói tudo no caminho',
    cost: 750,
    modelPath: './models/monster_body.glb',
    defaultColorHex: '#ff3b4e',
    wheelScale: 1.16,
    bodyLiftY: 0.09,
    stats: {
      speedMult: 1.03,
      accelMult: 1.06,
      gripMult: 1.08,
      airMult: 1.05,
      smashMult: 1.38,
      batteryMult: 1.15,
    },
    bars: { velocidade: 3, salto: 3, forca: 5 },
  },
  {
    id: 'sport',
    name: 'Esportivo Drift',
    tagline: 'Máxima velocidade e turbo',
    cost: 1350,
    modelPath: './models/sport_body.glb',
    defaultColorHex: '#8b42f5',
    wheelScale: 0.96,
    bodyLiftY: -0.02,
    stats: {
      speedMult: 1.16,
      accelMult: 1.18,
      gripMult: 1.1,
      airMult: 1.12,
      smashMult: 1.08,
      batteryMult: 1.14,
    },
    bars: { velocidade: 5, salto: 4, forca: 3 },
  },
];

export function normalizeCarId(raw: string): CarId {
  if (raw === 'buggy' || raw === 'monster' || raw === 'sport' || raw === 'fusca') {
    return raw;
  }
  return 'fusca';
}

export function getCarSpec(carId: string): CarSpec {
  const normalized = normalizeCarId(carId);
  return CAR_CATALOG.find((c) => c.id === normalized) ?? CAR_CATALOG[0];
}
