import type { AssetLoader } from '../../graphics/AssetLoader';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import type { BiomeId } from '../BiomeCatalog';
import type { BaseTrackBiome } from './BaseTrackBiome';
import { GarageBiome } from './GarageBiome';
import { GardenBiome } from './GardenBiome';
import { KitchenBiome } from './KitchenBiome';
import { RoomBiome } from './RoomBiome';

export async function createBiomeInstance(
  biomeId: BiomeId,
  physics: PhysicsWorld,
  loader: AssetLoader,
): Promise<BaseTrackBiome> {
  switch (biomeId) {
    case 'giant_kitchen_2':
      return KitchenBiome.create(physics, loader);
    case 'giant_garden_3':
      return GardenBiome.create(physics, loader);
    case 'giant_garage_4':
      return GarageBiome.create(physics, loader);
    case 'giant_room_1':
    default:
      return RoomBiome.create(physics, loader);
  }
}
