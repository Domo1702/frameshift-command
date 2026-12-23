import { fromKeys, isOneOf } from '../closed-sets';
import { record } from '../source-row';

export const vrTargets = ['desktop', 'headset', 'automatic', 'both', 'disabled'] as const;
export const vrSlots = ['left', 'right', 'notice', 'strip'] as const;
export type VrTarget = (typeof vrTargets)[number];
export type VrSlot = (typeof vrSlots)[number];
/** Whether the HUD shows in a headset with this presentation target, alone or alongside the desktop. */
export const includesHeadset = (target: VrTarget) => target !== 'desktop' && target !== 'disabled';
export type VrPanel = {
  enabled: boolean;
  yaw: number;
  pitch: number;
  distance: number;
  angle: number;
  roll: number;
  opacity: number;
};
export const mirrorFields = [
  ['x', -5, 5, 0.01, 'm'],
  ['y', -5, 5, 0.01, 'm'],
  ['z', -5, 5, 0.01, 'm'],
  ['yaw', -180, 180, 1, '°'],
  ['pitch', -180, 180, 1, '°'],
  ['roll', -180, 180, 1, '°'],
  ['width', 0.1, 5, 0.01, 'm'],
  ['opacity', 0.05, 1, 0.05, ''],
] as const;
export type MirrorPose = Record<(typeof mirrorFields)[number][0], number>;
export const mirrorPresets = {
  right: { x: 0.86, y: -0.1, z: 1.23, yaw: 35, pitch: -4, roll: 0, width: 1, opacity: 1 },
  left: { x: -0.86, y: -0.1, z: 1.23, yaw: -35, pitch: -4, roll: 0, width: 1, opacity: 1 },
  below: { x: 0, y: -0.72, z: 1.15, yaw: 0, pitch: -32, roll: 0, width: 1, opacity: 1 },
} satisfies Record<string, MirrorPose>;
export type VrLayout = {
  mirrorPose: MirrorPose;
  seated: boolean;
  exclusionYaw: number;
  exclusionPitch: number;
  panels: Record<VrSlot, VrPanel>;
};
export type VrConfig = {
  mirrorAlongside: boolean;
  mirror: boolean;
  mirrorKey: number;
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
  ['yaw', -65, 65, 1, '°'],
  ['pitch', -48, 48, 1, '°'],
  ['distance', 1.2, 3.5, 0.1, ' m'],
  ['angle', 6, 22, 1, '°'],
  ['roll', -15, 15, 1, '°'],
  ['opacity', 0.3, 1, 0.05, ''],
] as const;
const positions = {
  left: [-32, -4, 16, true],
  right: [32, -4, 16, true],
  notice: [30, 21, 14, true],
  strip: [0, -27, 16, false],
} as const;
export function defaultVrLayout(): VrLayout {
  return {
    mirrorPose: { ...mirrorPresets.right },
    seated: true,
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
  const pose = record(raw?.mirrorPose);
  for (const [key, min, max] of mirrorFields)
    layout.mirrorPose[key] = bounded(pose?.[key], layout.mirrorPose[key], min, max);
  layout.exclusionYaw = bounded(raw?.exclusionYaw, layout.exclusionYaw, 12, 24);
  layout.exclusionPitch = bounded(raw?.exclusionPitch, layout.exclusionPitch, 9, 20);
  const panels = record(raw?.panels);
  for (const slot of vrSlots) {
    const panel = layout.panels[slot];
    const saved = record(panels?.[slot]);
    if (typeof saved?.enabled === 'boolean') panel.enabled = saved.enabled;
    for (const [field, lo, hi] of vrFields)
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
    mirror: raw?.mirror === true,
    mirrorAlongside: raw?.mirrorAlongside !== false,
    mirrorKey:
      typeof raw?.mirrorKey === 'number' &&
      Number.isInteger(raw.mirrorKey) &&
      raw.mirrorKey >= 1 &&
      raw.mirrorKey <= 12
        ? raw.mirrorKey
        : 0,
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
