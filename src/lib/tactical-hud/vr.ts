import { fromKeys, isOneOf } from '../closed-sets';
import { record } from '../source-row';

export const vrTargets = ['desktop', 'headset', 'automatic', 'both', 'disabled'] as const;
export const vrSlots = ['left', 'right', 'notice', 'strip'] as const;
export type VrTarget = (typeof vrTargets)[number];
export type VrSlot = (typeof vrSlots)[number];
export type VrPanel = {
  enabled: boolean;
  yaw: number;
  pitch: number;
  distance: number;
  angle: number;
  roll: number;
  opacity: number;
};
export type VrLayout = {
  seated: boolean;
  exclusionYaw: number;
  exclusionPitch: number;
  panels: Record<VrSlot, VrPanel>;
};
export type VrConfig = {
  target: VrTarget;
  layout: VrLayout;
  profiles: Record<string, VrLayout>;
};
export type VrStatus = {
  reason: string;
  headset: boolean;
  tracking: boolean;
  dashboard: boolean;
  gameScene: boolean;
  visible: boolean;
  calibrated: boolean;
  uploadMs: number;
  uploads: number;
};
export const vrFields = [
  ['yaw', 'Horizontal angle', -65, 65, 1, '°'],
  ['pitch', 'Vertical angle', -48, 48, 1, '°'],
  ['distance', 'Viewing distance', 1.2, 3.5, 0.1, ' m'],
  ['angle', 'Angular width', 6, 22, 1, '°'],
  ['roll', 'Panel roll', -15, 15, 1, '°'],
  ['opacity', 'Opacity', 0.3, 1, 0.05, ''],
] as const;
const positions = {
  left: [-32, -4, 16, true],
  right: [32, -4, 16, true],
  notice: [30, 21, 14, true],
  strip: [0, -27, 16, false],
} as const;
export function defaultVrLayout(): VrLayout {
  return {
    seated: false,
    exclusionYaw: 14,
    exclusionPitch: 11,
    panels: fromKeys(vrSlots, (slot) => {
      const [yaw, pitch, angle, enabled] = positions[slot];
      return { yaw, pitch, angle, enabled, distance: 1.8, opacity: 0.8, roll: 0 };
    }),
  };
}
const bounded = (value: unknown, fallback: number, lo: number, hi: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(lo, Math.min(hi, value))
    : fallback;
export function readVrLayout(value: unknown): VrLayout {
  const raw = record(value);
  const layout = defaultVrLayout();
  layout.seated = raw?.seated === true;
  layout.exclusionYaw = bounded(raw?.exclusionYaw, layout.exclusionYaw, 12, 24);
  layout.exclusionPitch = bounded(raw?.exclusionPitch, layout.exclusionPitch, 9, 20);
  const panels = record(raw?.panels);
  for (const slot of vrSlots) {
    const panel = layout.panels[slot];
    const saved = record(panels?.[slot]);
    if (typeof saved?.enabled === 'boolean') panel.enabled = saved.enabled;
    for (const [field, , lo, hi] of vrFields)
      panel[field] = bounded(saved?.[field], panel[field], lo, hi);
  }
  return layout;
}
export const validVrName = (name: string) =>
  /^[a-z][a-z0-9 _-]{0,23}$/i.test(name) && !Object.hasOwn(Object.prototype, name);
export function readVr(value: unknown): VrConfig {
  const raw = record(value);
  const profiles: Record<string, VrLayout> = {};
  for (const [name, profile] of Object.entries(record(raw?.profiles) ?? {}).slice(0, 6)) {
    if (validVrName(name) && record(profile)) profiles[name] = readVrLayout(profile);
  }
  return {
    target: isOneOf(vrTargets, raw?.target) ? raw.target : 'desktop',
    layout: readVrLayout(raw?.layout),
    profiles,
  };
}
export function estimatedPanelRadius(panel: VrPanel, aspect: number) {
  return (
    (Math.atan(Math.tan((panel.angle * Math.PI) / 360) * Math.hypot(1, aspect)) * 180) / Math.PI
  );
}
