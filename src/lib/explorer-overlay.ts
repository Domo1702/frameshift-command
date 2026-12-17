import { isOneOf } from './closed-sets';
// Legacy preference normalizer retained for old saved data; delivery is owned by notifications.ts.
export const overlayPositions = [
  'top-left',
  'top-centre',
  'top-right',
  'bottom-left',
  'bottom-centre',
  'bottom-right',
] as const;
export type OverlaySettings = {
  enabled: boolean;
  mode: 'game' | 'app' | 'both';
  position: (typeof overlayPositions)[number];
  size: 'small' | 'medium' | 'large';
  display: string;
  xOffset: number;
  yOffset: number;
};
export type OverlayConfiguration = {
  settings: OverlaySettings;
  durationSeconds: 3;
  supported: boolean;
  gameDetected: boolean;
  displays: { id: string; label: string }[];
};
export const defaultOverlaySettings: OverlaySettings = {
  enabled: true,
  mode: 'game',
  position: 'top-right',
  size: 'medium',
  display: 'game',
  xOffset: 40,
  yOffset: 20,
};
export function normalizeOverlaySettings(raw?: Partial<OverlaySettings> | null): OverlaySettings {
  const s = raw ?? {};
  const offset = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1000 ? v : fallback;
  return {
    enabled: s.enabled ?? true,
    mode: isOneOf(['game', 'app', 'both'], s.mode) ? s.mode : defaultOverlaySettings.mode,
    position: isOneOf(overlayPositions, s.position) ? s.position : defaultOverlaySettings.position,
    size: isOneOf(['small', 'medium', 'large'], s.size) ? s.size : defaultOverlaySettings.size,
    display:
      typeof s.display === 'string' && s.display.length > 0 && s.display.length <= 200
        ? s.display
        : 'game',
    xOffset: offset(s.xOffset, 40),
    yOffset: offset(s.yOffset, 20),
  };
}
