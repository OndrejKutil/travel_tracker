import type { Transport } from '../../lib/types';

export const WAY: Record<Transport['way'], [name: string, number: string]> = {
  plane: ['Flight', 'Flight number'],
  train: ['Train', 'Train number'],
  bus: ['Bus', 'Bus number'],
  car: ['Car', 'Rental or own'],
  boat: ['Boat', 'Boat number'],
};
