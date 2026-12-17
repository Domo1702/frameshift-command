import type { ParseKeys } from 'i18next';
import type { MiningMethod, TripStatus } from '../../../lib/tactical-hud/mining';

/** The catalogue key naming each mining method (`mining` namespace). */
export const methods = {
  laser: 'profileEditor.method.laser',
  core: 'profileEditor.method.core',
  surface: 'profileEditor.method.surface',
  subsurface: 'profileEditor.method.subsurface',
  materials: 'profileEditor.method.materials',
  generic: 'profileEditor.method.generic',
} as const satisfies Record<MiningMethod, ParseKeys<'mining'>>;

/** The catalogue key naming each trip state (`mining` namespace). */
export const tripStatus = {
  active: 'miningIntelligence.trip.active',
  paused: 'miningIntelligence.trip.paused',
  awaitingSale: 'miningIntelligence.trip.awaitingSale',
  interrupted: 'miningIntelligence.trip.interrupted',
  completed: 'miningIntelligence.trip.completed',
} as const satisfies Record<TripStatus, ParseKeys<'mining'>>;
