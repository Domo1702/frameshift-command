export type Carrier = {
  id: string;
  name?: string | null;
  callsign?: string | null;
  location?: string | null;
  stats: { FuelLevel?: number; DockingAccess?: string; SpaceUsage?: { FreeSpace?: number } } | null;
  services: Record<string, { Activated?: boolean; Enabled?: boolean }>;
  jump: {
    status?: string;
    destination?: string;
    origin?: string;
    departure?: string;
    requested?: string;
  } | null;
  history: { event: string; timestamp: string; destination?: string; status: string }[];
  updated: string;
};
export type Fleet = { owned_id?: string | null; carriers: Record<string, Carrier> };
export type CarrierSettings = {
  visible: boolean;
  locked: boolean;
  clickThrough: boolean;
  services: boolean;
  width: number;
  scale: number;
  opacity: number;
};
export type CarrierView = {
  carrier: Carrier | null;
  commanderId: string;
  demo: boolean;
  supported: boolean;
  settings: CarrierSettings;
};
export const carrierDefaults: CarrierSettings = {
  visible: false,
  locked: false,
  clickThrough: false,
  services: true,
  width: 420,
  scale: 1,
  opacity: 0.94,
};
export function normalizeCarrierSettings(raw?: Partial<CarrierSettings> | null): CarrierSettings {
  const s = raw ?? {};
  const bound = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  return {
    visible: s.visible === true,
    locked: s.locked === true || s.clickThrough === true,
    clickThrough: s.clickThrough === true,
    services: s.services !== false,
    width: bound(s.width, 420, 380, 440),
    scale: bound(s.scale, 1, 0.85, 1.15),
    opacity: bound(s.opacity, 0.94, 0.35, 1),
  };
}
export function ownedCarrier(fleet?: Fleet): Carrier | null {
  return fleet?.owned_id ? (fleet.carriers[fleet.owned_id] ?? null) : null;
}
export const carrierServices = [
  { role: 'Repair', name: 'Repair' },
  { role: 'Refuel', name: 'Refuel' },
  { role: 'Rearm', name: 'Rearm' },
  { role: 'Shipyard', name: 'Shipyard' },
  { role: 'Outfitting', name: 'Outfitting' },
  { role: 'Commodities', name: 'Market' },
  { role: 'Exploration', name: 'Universal Cartographics' },
  { role: 'VoucherRedemption', name: 'Redemption office' },
  { role: 'VistaGenomics', name: 'Vista Genomics' },
  { role: 'Bartender', name: 'Bar' },
  { role: 'PioneerSupplies', name: 'Pioneer Supplies' },
] as const;
export function serviceStatus(service?: { Activated?: boolean; Enabled?: boolean }): string {
  if (service?.Activated === false) return 'Not installed';
  if (service?.Activated === true && service.Enabled === true) return 'Active';
  if (service?.Activated === true && service.Enabled === false) return 'Suspended';
  return 'Unknown';
}
function timestamp(value?: string): number | null {
  if (!value) return null;
  const n = Date.parse(value);
  return Number.isFinite(n) ? n : null;
}
export function jumpStatus(carrier: Carrier | null, now = Date.now()) {
  const jump = carrier?.jump;
  const departure = timestamp(jump?.departure),
    requested = timestamp(jump?.requested);
  const scheduled = jump?.status === 'scheduled';
  const remaining =
    scheduled && departure !== null ? Math.max(0, Math.ceil((departure - now) / 1000)) : null;
  const seconds = remaining ?? 0;
  const hours = Math.floor(seconds / 3600),
    minutes = Math.floor(seconds / 60) % 60;
  const two = (v: number) => String(v).padStart(2, '0');
  const countdown =
    remaining === null
      ? '—'
      : `${hours ? `${two(hours)}:` : ''}${two(minutes)}:${two(seconds % 60)}`;
  return {
    countdown,
    remaining,
    label: scheduled
      ? departure === null
        ? 'Departure time unavailable'
        : seconds === 0
          ? 'Awaiting confirmation'
          : 'Until scheduled departure'
      : jump?.status === 'cancelled'
        ? 'Jump cancelled'
        : jump?.status === 'completed'
          ? 'Jump confirmed'
          : 'No scheduled jump',
    departure:
      departure === null
        ? 'Time unavailable'
        : `${new Date(departure).toISOString().slice(11, 19)} UTC · ${new Date(departure).toISOString().slice(0, 10)}`,
    progress:
      scheduled && departure !== null && requested !== null && departure > requested
        ? Math.min(1, Math.max(0, (now - requested) / (departure - requested)))
        : null,
  };
}
