export const activities = ['mining', 'exobiology', 'combat', 'notifications'] as const;
export type Activity = (typeof activities)[number];
export type Mode = Activity | 'automatic' | 'minimal' | 'disabled';
export const modes: Mode[] = ['automatic', ...activities, 'minimal', 'disabled'];
export const modeNames: Record<Mode, string> = {
  mining: 'Mining', exobiology: 'Exobiology', combat: 'Combat', notifications: 'Notifications',
  automatic: 'Automatic', minimal: 'Minimal', disabled: 'Disabled',
};
export const panels = ['left', 'right', 'top', 'bottom'] as const;
export type Panel = (typeof panels)[number];
export type Position = { x: number; y: number; enabled: boolean; scale: number; opacity: number };
export type Layout = Record<Panel, Position>;
export const priorities = ['critical', 'warning', 'success', 'information'] as const;
export type Priority = (typeof priorities)[number];
export const anchors = ['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const;
export const contexts = ['galaxy', 'system', 'services', 'panels', 'communications', 'scanners', 'other', 'inactive', 'hyperspace', 'surface'] as const;
export type VisibilityOptions = Record<(typeof contexts)[number], boolean>;
export const hotkeys = ['', ...Array.from({ length: 12 }, (_, i) => 'Ctrl+Shift+F' + (i + 1))];
export const preferenceKey = 'tactical_hud_v1';
export type Config = {
  version: 1; enabled: boolean; mode: Mode; layouts: Record<Activity, Layout>;
  opacity: number; background: number; fontSize: number; border: number; glow: number; accent: string;
  notificationAnchor: (typeof anchors)[number]; notificationSeconds: number; notificationLimit: number;
  priorities: Record<Priority, boolean>; visibility: VisibilityOptions; hotkey: string;
  monitor: number; mineThreshold: number; profiles: Record<string, Record<Activity, Layout>>;
};
export function defaultLayout(mode: Activity): Layout {
  const regular = mode !== 'notifications';
  return {
    left: { x: .018, y: .235, enabled: regular, scale: 1, opacity: 1 },
    right: { x: .802, y: .235, enabled: regular, scale: 1, opacity: 1 },
    top: { x: .34, y: .027, enabled: regular, scale: 1, opacity: 1 },
    bottom: { x: .25, y: .942, enabled: false, scale: 1, opacity: 1 },
  };
}
export function defaults(): Config {
  return {
    version: 1, enabled: false, mode: 'automatic',
    layouts: { mining: defaultLayout('mining'), exobiology: defaultLayout('exobiology'),
      combat: defaultLayout('combat'), notifications: defaultLayout('notifications') },
    opacity: .75, background: .84, fontSize: 15, border: 1.5, glow: .28, accent: '#ffad58',
    notificationAnchor: 'top-right', notificationSeconds: 5, notificationLimit: 3,
    priorities: { critical: true, warning: true, success: true, information: true },
    visibility: { galaxy: true, system: true, services: true, panels: true, communications: true,
      scanners: true, other: true, inactive: true, hyperspace: true, surface: false },
    hotkey: '', monitor: -1, mineThreshold: 30, profiles: {},
  };
}
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const numeric = (value: unknown, fallback: number, lo: number, hi: number) =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value, lo, hi) : fallback;
const toggle = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
function member<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? value as T : fallback;
}
export function readConfig(value: unknown): Config {
  const result = defaults();
  const input = record(value);
  if (input.version !== 1) return result;
  result.enabled = toggle(input.enabled, false);
  result.mode = member(input.mode, modes, result.mode);
  result.opacity = numeric(input.opacity, result.opacity, .2, 1);
  result.background = numeric(input.background, result.background, 0, 1);
  result.fontSize = numeric(input.fontSize, result.fontSize, 10, 23);
  result.border = numeric(input.border, result.border, .5, 3);
  result.glow = numeric(input.glow, result.glow, 0, 1);
  if (typeof input.accent === 'string' && /^#[0-9a-f]{6}$/i.test(input.accent)) result.accent = input.accent;
  result.notificationAnchor = member(input.notificationAnchor, anchors, result.notificationAnchor);
  result.notificationSeconds = numeric(input.notificationSeconds, 5, 1, 15);
  result.notificationLimit = Math.round(numeric(input.notificationLimit, 3, 1, 3));
  result.monitor = Math.round(numeric(input.monitor, -1, -1, 31));
  result.hotkey = member(input.hotkey, hotkeys, '');
  result.mineThreshold = numeric(input.mineThreshold, 30, 0, 100);
  for (const key of priorities) result.priorities[key] = toggle(record(input.priorities)[key], true);
  for (const key of contexts) result.visibility[key] = toggle(record(input.visibility)[key], result.visibility[key]);
  result.layouts = readLayouts(input.layouts);
  for (const [key, layout] of Object.entries(record(input.profiles)).slice(0, 6)) {
    if (validProfileName(key)) result.profiles[key] = readLayouts(layout);
  }
  return result;
}
export const validProfileName = (name: string) => /^[a-z][a-z0-9 _-]{0,23}$/i.test(name)
  && !Object.hasOwn(Object.prototype, name);
function readLayouts(value: unknown): Record<Activity, Layout> {
  const layouts = Object.fromEntries(activities.map((mode) => [mode, defaultLayout(mode)])) as Record<Activity, Layout>;
  for (const mode of activities) {
    for (const key of panels) {
      const source = record(record(record(value)[mode])[key]);
      const target = layouts[mode][key];
      target.scale = numeric(source.scale, 1, .65, 1.3);
      target.opacity = numeric(source.opacity, 1, .2, 1);
      target.enabled = toggle(source.enabled, target.enabled);
      const point = panelBounds(key, { ...target, x: numeric(source.x, target.x, 0, 1), y: numeric(source.y, target.y, 0, 1) }, mode);
      target.x = point.x;
      target.y = point.y;
    }
  }
  return layouts;
}
export type Rect = { x: number; y: number; width: number; height: number };
export function panelBounds(panel: Panel, position: Position, mode: Activity, rows = 9): Rect {
  const side = panel === 'left' || panel === 'right';
  const strip = panel === 'top' || panel === 'bottom';
  const baseWidth = side ? .18 : panel === 'top' ? .32 : .50;
  const width = Math.min(side ? .185 : .6, baseWidth * position.scale);
  const height = strip ? .038 * position.scale : Math.min(.30, (.031 + .023 * (mode === 'notifications' ? 3 : rows)) * position.scale);
  const x = panel === 'left' ? clamp(position.x, .01, .20 - width)
    : panel === 'right' ? clamp(position.x, .80, .99 - width)
    : clamp(position.x, .01, .99 - width);
  const y = panel === 'top' ? clamp(position.y, .01, .11 - height)
    : panel === 'bottom' ? clamp(position.y, .88, .99 - height)
    : clamp(position.y, .205, .91 - height);
  return { x, y, width, height };
}
export function effectiveMode(mode: Mode, recent: Activity): Activity | 'minimal' | 'disabled' {
  return mode === 'automatic' ? recent : mode;
}

export const menuGroups = [
  null, 'panels', 'panels', 'communications', 'panels', 'services',
  'galaxy', 'system', 'other', 'scanners', 'scanners', 'other',
] as const;
export const menuNames = ['No reported focus', 'Internal panel', 'External panel', 'Communications',
  'Role panel', 'Station services', 'Galaxy map', 'System map', 'Orrery', 'FSS', 'DSS', 'Codex'];
export type GameState = {
  running: boolean; valid: boolean; supported: boolean; surface: boolean; guiFocus: number | null;
  focused: boolean; minimized: boolean; hyperspace: boolean;
};
export const demoGame = (): GameState => ({
  running: true, valid: true, supported: true, surface: false, guiFocus: 0, focused: true, minimized: false, hyperspace: false,
});
export function decide(config: Config, game: GameState, emergency: boolean, preview = false): string {
  if (emergency) return 'Emergency hide is active';
  if (!preview && !config.enabled) return 'Feature disabled';
  if (!game.running) return 'Game window unavailable';
  if (!game.valid || game.guiFocus === null || menuGroups[game.guiFocus] === undefined) return 'Essential game state unknown';
  if (!game.supported || (game.surface && !config.visibility.surface)) return 'Unsupported player context';
  const group = menuGroups[game.guiFocus];
  if (group && config.visibility[group]) return menuNames[game.guiFocus] + ' suppression';
  if (game.hyperspace && config.visibility.hyperspace) return 'Hyperspace suppression';
  if (game.minimized) return 'Game minimized';
  if (!game.focused && config.visibility.inactive) return 'Game inactive';
  if (config.mode === 'disabled' && !preview) return 'Display mode disabled';
  return 'Eligible to render';
}
