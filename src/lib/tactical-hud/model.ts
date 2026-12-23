import { fromKeys, isOneOf, keysOf } from '../closed-sets';
import { record as sourceRecord } from '../source-row';
import type { PanelAngles } from './perspective';
import { defaultNotifications, readNotifications, type NotificationSettings } from './production';
import { defaultAdaptive, readAdaptive } from './adaptive';
import type { AdaptiveHudSettings } from '../generated/AdaptiveHudSettings';
import { readVr, type VrConfig } from './vr';

export const activities = ['mining', 'exobiology', 'combat', 'notifications'] as const;
export type Activity = (typeof activities)[number];
export type Mode = Activity | 'automatic' | 'minimal' | 'disabled';
export const modes: Mode[] = ['automatic', ...activities, 'minimal', 'disabled'];
export const modeNames: Record<Mode, string> = {
  mining: 'Mining',
  exobiology: 'Exobiology',
  combat: 'Combat',
  notifications: 'Notifications',
  automatic: 'Automatic',
  minimal: 'Minimal',
  disabled: 'Disabled',
};
const commonPanels = ['left', 'right', 'top', 'bottom'] as const;
type CommonPanel = (typeof commonPanels)[number];
export type Panel = CommonPanel | 'prospect-cue';
const miningPanels = [...commonPanels, 'prospect-cue'] as const;
export const layoutPanels = (mode: Activity): readonly Panel[] =>
  mode === 'mining' ? miningPanels : commonPanels;
export type Position = PanelAngles & {
  x: number;
  y: number;
  enabled: boolean;
  scale: number;
  opacity: number;
};
type SidePanel = 'left' | 'right';
export const hasPanelAngles = (panel: Panel) => panel !== 'top' && panel !== 'bottom';
export type Layout = Record<CommonPanel, Position> & Partial<Record<'prospect-cue', Position>>;
export const priorities = ['critical', 'warning', 'success', 'information'] as const;
export type Priority = (typeof priorities)[number];
export const anchors = ['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const;
export const contexts = [
  'galaxy',
  'system',
  'services',
  'panels',
  'communications',
  'scanners',
  'other',
  'inactive',
  'hyperspace',
  'surface',
  'srv',
] as const;
export type VisibilityOptions = Record<(typeof contexts)[number], boolean>;
export const hotkeys = ['', ...Array.from({ length: 12 }, (_, i) => 'Ctrl+Shift+F' + (i + 1))];
export const preferenceKey = 'tactical_hud_v1';
export type Config = {
  version: 1;
  skin?: 3;
  enabled: boolean;
  mode: Mode;
  layouts: Record<Activity, Layout>;
  opacity: number;
  background: number;
  fontSize: number;
  border: number;
  glow: number;
  accent: string;
  notificationAnchor: (typeof anchors)[number];
  notificationSeconds: number;
  notificationLimit: number;
  priorities: Record<Priority, boolean>;
  visibility: VisibilityOptions;
  hotkey: string;
  configurationHotkey: string;
  monitor: number;
  mineThreshold: number;
  profiles: Record<string, Record<Activity, Layout>>;
  notifications: NotificationSettings;
  adaptive: AdaptiveHudSettings;
  vr: VrConfig;
};
export const referenceSize = [1672, 941] as const;
export const defaultFontSize = 15;
type DesignBox = readonly [number, number, number, number];
const referenceBoxes: Record<Activity, Record<CommonPanel, DesignBox>> = {
  mining: {
    left: [42, 203, 324, 310],
    right: [1310, 214, 334, 240],
    top: [397, 20, 894, 55],
    bottom: [351, 823, 983, 57],
  },
  exobiology: {
    left: [22, 214, 345, 332],
    right: [1317, 216, 333, 334],
    top: [410, 16, 866, 57],
    bottom: [171, 848, 1331, 56],
  },
  combat: {
    left: [29, 190, 349, 345],
    right: [1297, 192, 352, 339],
    top: [424, 15, 826, 55],
    bottom: [37, 859, 1599, 53],
  },
  notifications: {
    left: [21, 139, 302, 170],
    right: [1372, 545, 286, 113],
    top: [423, 19, 827, 57],
    bottom: [371, 870, 926, 49],
  },
};
const prospectBox: DesignBox = [64, 680, 276, 107];
const prospectAngles: PanelAngles = { twist: -2, tilt: -3 };
const referenceAngles: Record<Activity, Record<SidePanel, PanelAngles>> = {
  mining: { left: { twist: 11, tilt: 0.9 }, right: { twist: -2, tilt: -2 } },
  exobiology: { left: { twist: 11, tilt: 0.8 }, right: { twist: -10, tilt: -0.5 } },
  combat: { left: { twist: 8.5, tilt: 1.3 }, right: { twist: -8.5, tilt: -0.9 } },
  notifications: { left: { twist: 7, tilt: 2.7 }, right: { twist: -2, tilt: 0 } },
};
export const twistLimit = 30;
export const tiltLimit = 10;
export function defaultLayout(mode: Activity): Layout {
  return fromKeys(layoutPanels(mode), (id) => {
    const [x, y] = id === 'prospect-cue' ? prospectBox : referenceBoxes[mode][id];
    const angles =
      id === 'prospect-cue'
        ? prospectAngles
        : hasPanelAngles(id)
          ? referenceAngles[mode][id]
          : { twist: 0, tilt: 0 };
    return {
      x: x / referenceSize[0],
      y: y / referenceSize[1],
      enabled: true,
      scale: 1,
      opacity: 1,
      ...angles,
    };
  });
}
function oldPosition(panel: CommonPanel, mode: Activity): Omit<Position, keyof PanelAngles> {
  const regular = mode !== 'notifications';
  return {
    left: { x: 0.018, y: 0.235, enabled: regular, scale: 1, opacity: 1 },
    right: { x: 0.802, y: 0.235, enabled: regular, scale: 1, opacity: 1 },
    top: { x: 0.34, y: 0.027, enabled: regular, scale: 1, opacity: 1 },
    bottom: { x: 0.25, y: 0.942, enabled: false, scale: 1, opacity: 1 },
  }[panel];
}
export function defaults(): Config {
  return {
    version: 1,
    skin: 3,
    enabled: false,
    mode: 'automatic',
    layouts: {
      mining: defaultLayout('mining'),
      exobiology: defaultLayout('exobiology'),
      combat: defaultLayout('combat'),
      notifications: defaultLayout('notifications'),
    },
    opacity: 0.94,
    background: 0.91,
    fontSize: defaultFontSize,
    border: 1.5,
    glow: 0.6,
    accent: '#ff9e1b',
    notificationAnchor: 'top-right',
    notificationSeconds: 5,
    notificationLimit: 3,
    priorities: { critical: true, warning: true, success: true, information: true },
    visibility: {
      galaxy: true,
      system: true,
      services: true,
      panels: true,
      communications: true,
      scanners: true,
      other: true,
      inactive: true,
      hyperspace: true,
      surface: false,
      srv: true,
    },
    hotkey: '',
    configurationHotkey: 'Ctrl+Shift+F12',
    monitor: -1,
    mineThreshold: 30,
    profiles: {},
    notifications: defaultNotifications(),
    adaptive: defaultAdaptive(),
    vr: readVr(null),
  };
}
export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
const record = (value: unknown) => sourceRecord(value) ?? {};
const numeric = (value: unknown, fallback: number, lo: number, hi: number) =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value, lo, hi) : fallback;
const toggle = (value: unknown, fallback: boolean) =>
  typeof value === 'boolean' ? value : fallback;
function member<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return isOneOf(allowed, value) ? value : fallback;
}
export function readConfig(value: unknown): Config {
  const result = defaults();
  const input = record(value);
  if (input.version !== 1) return result;
  result.enabled = toggle(input.enabled, false);
  result.mode = member(input.mode, modes, result.mode);
  result.opacity = numeric(input.opacity, result.opacity, 0.2, 1);
  result.background = numeric(input.background, result.background, 0, 1);
  result.fontSize = numeric(input.fontSize, result.fontSize, 10, 23);
  result.border = numeric(input.border, result.border, 0.5, 3);
  result.glow = numeric(input.glow, result.glow, 0, 1);
  if (typeof input.accent === 'string' && /^#[0-9a-f]{6}$/i.test(input.accent))
    result.accent = input.accent;
  result.notificationAnchor = member(input.notificationAnchor, anchors, result.notificationAnchor);
  result.notificationSeconds = numeric(input.notificationSeconds, 5, 1, 15);
  result.notificationLimit = Math.round(numeric(input.notificationLimit, 3, 1, 3));
  result.notifications = readNotifications(input.notifications, result.notificationLimit);
  result.adaptive = readAdaptive(input.adaptive);
  result.vr = readVr(input.vr);
  result.monitor = Math.round(numeric(input.monitor, -1, -1, 31));
  result.hotkey = member(input.hotkey, hotkeys, '');
  result.configurationHotkey = member(
    input.configurationHotkey,
    hotkeys,
    result.configurationHotkey,
  );
  if (result.configurationHotkey === result.hotkey) result.configurationHotkey = '';
  if ([result.hotkey, result.configurationHotkey].includes('Ctrl+Shift+F' + result.vr.mirrorKey))
    result.vr.mirrorKey = 0;
  result.mineThreshold = numeric(input.mineThreshold, 30, 0, 100);
  for (const key of priorities)
    result.priorities[key] = toggle(record(input.priorities)[key], true);
  for (const key of contexts)
    result.visibility[key] = toggle(record(input.visibility)[key], result.visibility[key]);
  const legacy = input.skin !== 2 && input.skin !== 3;
  if (legacy) {
    const original = defaults();
    if (result.accent.toLowerCase() === '#ffad58') result.accent = original.accent;
    if (result.background === 0.84) result.background = original.background;
    if (result.opacity === 0.75) result.opacity = original.opacity;
    if (result.glow === 0.28) result.glow = original.glow;
  }
  result.layouts = readLayouts(input.layouts, legacy);
  for (const [key, layout] of Object.entries(record(input.profiles)).slice(0, 6)) {
    if (validProfileName(key)) result.profiles[key] = readLayouts(layout, false);
  }
  for (const key of keysOf(result.adaptive.layoutProfiles)) {
    const name = result.adaptive.layoutProfiles[key];
    if (!name || !Object.hasOwn(result.profiles, name)) delete result.adaptive.layoutProfiles[key];
  }
  return result;
}
export const validProfileName = (name: string) =>
  /^[a-z][a-z0-9 _-]{0,23}$/i.test(name) && !Object.hasOwn(Object.prototype, name);
function readLayouts(value: unknown, migrate: boolean): Record<Activity, Layout> {
  const layouts = fromKeys(activities, defaultLayout);
  for (const mode of activities) {
    const sourceLayout = record(record(value)[mode]);
    const layout = layouts[mode];
    for (const key of layoutPanels(mode)) {
      const source = record(sourceLayout[key]);
      const target = layout[key];
      if (!target) continue; // `defaultLayout` gives every panel of the mode a position.
      if (migrate && key !== 'prospect-cue') {
        const old = oldPosition(key, mode);
        const prior = Object.entries(old).every(
          ([property, previous]) => source[property] === previous,
        );
        if (prior) continue;
      }
      target.scale = numeric(source.scale, 1, 0.65, 1.3);
      target.opacity = numeric(source.opacity, 1, 0.2, 1);
      const enabled = key === 'prospect-cue' ? layout.left.enabled : target.enabled;
      target.enabled = toggle(source.enabled, enabled);
      if (hasPanelAngles(key)) {
        target.twist = numeric(source.twist, target.twist, -twistLimit, twistLimit);
        target.tilt = numeric(source.tilt, target.tilt, -tiltLimit, tiltLimit);
      }
      const point = panelBounds(
        key,
        { ...target, x: numeric(source.x, target.x, 0, 1), y: numeric(source.y, target.y, 0, 1) },
        mode,
      );
      target.x = point.x;
      target.y = point.y;
    }
  }
  return layouts;
}
export type Rect = { x: number; y: number; width: number; height: number };
export function panelBounds(
  panel: Panel,
  position: Position,
  mode: Activity,
  minimumHeight = 0,
): Rect {
  const [, , w, designHeight] =
    panel === 'prospect-cue' ? prospectBox : referenceBoxes[mode][panel];
  const h = Math.max(designHeight, minimumHeight);
  const side = hasPanelAngles(panel);
  const width = Math.min(side ? 0.209 : 0.962, (w * position.scale) / referenceSize[0]);
  const height = Math.min(side ? 0.384 : 0.086, (h * position.scale) / referenceSize[1]);
  const x =
    panel === 'left' || panel === 'prospect-cue'
      ? clamp(position.x, 0.008, 0.227 - width)
      : panel === 'right'
        ? clamp(position.x, 0.773, 0.994 - width)
        : clamp(position.x, 0.008, 0.994 - width);
  const y =
    panel === 'top'
      ? clamp(position.y, 0.008, 0.11 - height)
      : panel === 'bottom'
        ? clamp(position.y, 0.865, 0.989 - height)
        : clamp(position.y, 0.139, 0.875 - height);
  return { x, y, width, height };
}
export function effectiveMode(mode: Mode, recent: Activity): Activity | 'minimal' | 'disabled' {
  return mode === 'automatic' ? recent : mode;
}

export const menuGroups = [
  null,
  'panels',
  'panels',
  'communications',
  'panels',
  'services',
  'galaxy',
  'system',
  'other',
  'scanners',
  'scanners',
  'other',
] as const;
export const menuNames = [
  'No reported focus',
  'Internal panel',
  'External panel',
  'Communications',
  'Role panel',
  'Station services',
  'Galaxy map',
  'System map',
  'Orrery',
  'FSS',
  'DSS',
  'Codex',
];
export type GameState = {
  running: boolean;
  valid: boolean;
  supported: boolean;
  surface: boolean;
  srv?: boolean;
  guiFocus: number | null;
  focused: boolean;
  minimized: boolean;
  hyperspace: boolean;
};
export const demoGame = (): GameState => ({
  running: true,
  valid: true,
  supported: true,
  surface: false,
  guiFocus: 0,
  focused: true,
  minimized: false,
  hyperspace: false,
});
export function decide(
  config: Config,
  game: GameState,
  emergency: boolean,
  preview = false,
): string {
  if (emergency) return 'Emergency hide is active';
  if (!preview && !config.enabled) return 'Feature disabled';
  if (!game.running) return 'Game window unavailable';
  if (!game.valid || game.guiFocus === null || menuGroups[game.guiFocus] === undefined)
    return 'Essential game state unknown';
  if (
    !game.supported ||
    (game.surface && !config.visibility.surface) ||
    (game.srv && !config.visibility.srv)
  )
    return 'Unsupported player context';
  const group = menuGroups[game.guiFocus];
  if (group && config.visibility[group]) return menuNames[game.guiFocus] + ' suppression';
  if (game.hyperspace && config.visibility.hyperspace) return 'Hyperspace suppression';
  if (game.minimized) return 'Game minimized';
  if (!game.focused && config.visibility.inactive) return 'Game inactive';
  if (config.mode === 'disabled' && !preview) return 'Display mode disabled';
  return 'Eligible to render';
}
