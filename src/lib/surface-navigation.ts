import type { Commander } from './types';
import { surfaceLabels } from '../localization/locales/en-GB/overlay.json';

export type SurfaceTarget = {
  mode?: 'material';
  id: string;
  materialId: string;
  systemName: string;
  bodyName: string;
  latitude: number;
  longitude: number;
  siteName: string;
  referenceUrl?: string;
  compatibility?: string;
  createdAt?: string;
};
// Modes share spherical positioning but keep independent target/preferences.
export type TrackerTarget = SurfaceTarget | { mode: 'exobiology'; organicId: string };
export type NavigationStatus =
  'stopped' | 'wrong-system' | 'wrong-body' | 'waiting' | 'active' | 'arrived' | 'lost';
export type SurfaceNavigation = {
  status: NavigationStatus;
  message: string;
  messageKey: keyof typeof surfaceLabels;
  body?: string;
  latitude?: number;
  longitude?: number;
  heading?: number;
  bearing?: number;
  turn?: number;
  distance?: number;
  altitude?: number;
  age?: number;
  timestamp?: string;
  context?: string;
  contextKey?: 'onFoot' | 'srv' | 'ship';
};
export const degrees = (radians: number) => (radians * 180) / Math.PI;
const radians = (angle: number) => (angle * Math.PI) / 180;
export const wrapHeading = (angle: number) => ((angle % 360) + 360) % 360;
export const signedTurn = (angle: number) => ((((angle + 180) % 360) + 360) % 360) - 180;
export const validLatitude = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 90;
export const validLongitude = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 180;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const key = (v: unknown) =>
  typeof v === 'string' ? v.trim().toLowerCase().replace(/\s+/g, ' ') : '';
export function bodyKey(system: string, body: string) {
  const name = key(body),
    prefix = key(system);
  return name.startsWith(prefix + ' ') ? name.slice(prefix.length + 1) : name;
}
export function validateTarget(raw: unknown): SurfaceTarget | null {
  if (!raw || typeof raw !== 'object') return null;
  // WHY: a saved target is read in its own shape and then checked field by field below.
  const t = raw as SurfaceTarget;
  if (
    ![t.id, t.materialId, t.systemName, t.bodyName, t.siteName].every(
      (v) => typeof v === 'string' && v.trim() && v.length <= 250,
    ) ||
    !validLatitude(t.latitude) ||
    !validLongitude(t.longitude)
  )
    return null;
  return {
    id: t.id,
    materialId: t.materialId,
    systemName: t.systemName.trim(),
    bodyName: t.bodyName.trim(),
    latitude: t.latitude,
    longitude: t.longitude,
    siteName: t.siteName,
    referenceUrl:
      typeof t.referenceUrl === 'string' && /^https?:\/\//.test(t.referenceUrl)
        ? t.referenceUrl
        : undefined,
    compatibility: typeof t.compatibility === 'string' ? t.compatibility : undefined,
    createdAt: typeof t.createdAt === 'string' ? t.createdAt : undefined,
  };
}
export function sphericalNavigation(
  lat: number,
  lon: number,
  targetLat: number,
  targetLon: number,
  radius?: number,
) {
  if (
    !validLatitude(lat) ||
    !validLatitude(targetLat) ||
    !validLongitude(lon) ||
    !validLongitude(targetLon)
  )
    throw new Error('Invalid planetary coordinates');
  const a = radians(lat),
    b = radians(targetLat),
    dl = radians(signedTurn(targetLon - lon));
  const hav = Math.min(
    1,
    Math.max(0, Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(dl / 2) ** 2),
  );
  const angle = 2 * Math.atan2(Math.sqrt(hav), Math.sqrt(1 - hav));
  const y = Math.sin(dl) * Math.cos(b),
    x = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dl);
  // Coincident positions and antipodes have no unique initial bearing.
  const bearing = Math.hypot(x, y) < 1e-12 ? undefined : wrapHeading(degrees(Math.atan2(y, x)));
  return { bearing, distance: finite(radius) && radius > 0 ? angle * radius : undefined, angle };
}
export function surfaceNavigation(
  target: SurfaceTarget | null,
  c: Commander | undefined,
  options: {
    now?: number;
    activeId?: string | null;
    connected?: boolean;
    arrival?: number;
    staleSeconds?: number;
  } = {},
): SurfaceNavigation {
  if (!target)
    return { status: 'stopped', message: surfaceLabels.selectTarget, messageKey: 'selectTarget' };
  if (
    c?.mode === 'Legacy' &&
    (target.compatibility?.includes('4.0') || target.compatibility === 'Live')
  )
    return { status: 'lost', message: surfaceLabels.legacyTerrain, messageKey: 'legacyTerrain' };
  if (!c || c.id !== options.activeId)
    return {
      status: 'lost',
      message: surfaceLabels.inactiveCommander,
      messageKey: 'inactiveCommander',
    };
  if (key(c.system?.StarSystem) !== key(target.systemName))
    return {
      status: 'wrong-system',
      message: surfaceLabels.wrongSystem,
      messageKey: 'wrongSystem',
    };
  const s = c.companion.Status;
  const timestamp = typeof s?.timestamp === 'string' ? s.timestamp : undefined;
  const stamp = Date.parse(timestamp ?? ''),
    now = options.now ?? Date.now(),
    age = (now - stamp) / 1000;
  if (
    !s ||
    options.connected === false ||
    s.frameshift_available === false ||
    !Number.isFinite(age) ||
    age < -5 ||
    age > (options.staleSeconds ?? 60) ||
    key(s.frameshift_system) !== key(c.system?.StarSystem) ||
    (s.frameshift_commander_id && s.frameshift_commander_id !== c.id)
  )
    return {
      status: 'lost',
      message: surfaceLabels.lost,
      messageKey: 'lost',
      timestamp,
      age: Number.isFinite(age) ? Math.max(0, age) : undefined,
    };
  const body = typeof s.BodyName === 'string' ? s.BodyName : '';
  if (body && bodyKey(target.systemName, body) !== bodyKey(target.systemName, target.bodyName))
    return {
      status: 'wrong-body',
      message: surfaceLabels.wrongBody,
      messageKey: 'wrongBody',
      body,
      timestamp,
      age,
    };
  const flags = Number(s.Flags);
  if (
    !body ||
    !Number.isSafeInteger(flags) ||
    flags & (1 << 30) ||
    !(flags & (1 << 21)) ||
    !validLatitude(s.Latitude) ||
    !validLongitude(s.Longitude) ||
    !finite(s.Heading) ||
    s.Heading < 0 ||
    s.Heading > 360
  )
    return {
      status: 'waiting',
      message: surfaceLabels.waiting,
      messageKey: 'waiting',
      body,
      timestamp,
      age,
    };
  const nav = sphericalNavigation(
    s.Latitude,
    s.Longitude,
    target.latitude,
    target.longitude,
    s.PlanetRadius,
  );
  const heading = wrapHeading(s.Heading);
  const arrived = nav.distance != null && nav.distance <= (options.arrival ?? 100);
  return {
    status: arrived ? 'arrived' : 'active',
    message: arrived ? surfaceLabels.arrived : surfaceLabels.onPlanet,
    messageKey: arrived ? 'arrived' : 'onPlanet',
    body,
    latitude: s.Latitude,
    longitude: s.Longitude,
    heading,
    bearing: nav.bearing,
    turn: nav.bearing == null ? undefined : signedTurn(nav.bearing - heading),
    distance: nav.distance,
    altitude: finite(s.Altitude) ? s.Altitude : undefined,
    timestamp,
    age: Math.max(0, age),
    context: Number(s.Flags2) & 1 ? 'On foot' : flags & (1 << 26) ? 'SRV' : 'Ship / approach',
    contextKey: Number(s.Flags2) & 1 ? 'onFoot' : flags & (1 << 26) ? 'srv' : 'ship',
  };
}
