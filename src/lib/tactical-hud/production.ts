import type { Priority } from './model';
import type { MiningView } from './mining';
import type { ExobiologyView } from './exobiology';

export const categories = {
  safety: 'Ship safety',
  navigation: 'Navigation',
  mining: 'Mining',
  exobiology: 'Exobiology',
  combat: 'Combat',
  materials: 'Materials',
  missions: 'Missions',
  signals: 'Signals',
  exploration: 'Exploration',
  communications: 'Communications',
  wing: 'Wing activity',
  system: 'System diagnostics',
} as const;
export type Category = keyof typeof categories;
export const categoryKeys = Object.keys(categories) as Category[];
export const presets = [
  'Balanced',
  'Minimal',
  'Critical only',
  'Mining',
  'Exobiology',
  'Combat',
  'Exploration',
  'Custom',
] as const;
export type Preset = (typeof presets)[number];
export type CategorySettings = {
  enabled: boolean;
  visual: boolean;
  voice: boolean;
  minimum: Priority;
  cooldownSeconds: number;
  durationSeconds: number | null;
};
export type NotificationSettings = {
  visual: boolean;
  voice: boolean;
  history: boolean;
  persist: boolean;
  streamer: boolean;
  compact: boolean;
  missedSummary: boolean;
  maxVisible: number;
  retention: number;
  days: number;
  scale: number;
  opacity: number;
  preset: Preset;
  durations: Record<Priority, number>;
  categories: Record<Category, CategorySettings>;
  customCategories: Record<Category, CategorySettings>;
};

export const severity: Record<Priority, number> = {
  information: 0,
  success: 1,
  warning: 2,
  critical: 3,
};
export function defaultNotifications(): NotificationSettings {
  const rules = Object.fromEntries(
    categoryKeys.map((category) => [
      category,
      {
        enabled: !['navigation', 'exploration', 'system'].includes(category),
        visual: true,
        voice: false,
        minimum: 'information',
        cooldownSeconds: 2,
        durationSeconds: null,
      },
    ]),
  ) as NotificationSettings['categories'];
  return {
    visual: true,
    voice: false,
    history: true,
    persist: false,
    streamer: true,
    compact: false,
    missedSummary: false,
    maxVisible: 3,
    retention: 120,
    days: 7,
    scale: 1,
    opacity: 1,
    preset: 'Balanced',
    durations: { critical: 8, warning: 6, success: 4, information: 4 },
    categories: rules,
    customCategories: rules,
  };
}

const focus: Partial<Record<Preset, readonly Category[]>> = {
  Minimal: ['safety', 'combat', 'missions'],
  Mining: ['safety', 'mining', 'materials', 'signals'],
  Exobiology: ['safety', 'exobiology', 'exploration'],
  Combat: ['safety', 'combat', 'missions', 'wing'],
  Exploration: ['safety', 'navigation', 'exploration', 'signals', 'exobiology'],
};
export function applyPreset(settings: NotificationSettings, preset: Preset): NotificationSettings {
  const customCategories =
    settings.preset === 'Custom' ? settings.categories : settings.customCategories;
  if (preset === 'Custom')
    return { ...settings, preset, categories: customCategories, customCategories };
  const balanced = defaultNotifications().categories;
  const rules = Object.fromEntries(
    categoryKeys.map((key) => [
      key,
      {
        ...settings.categories[key],
        enabled:
          preset === 'Critical only'
            ? true
            : (focus[preset]?.includes(key) ?? balanced[key].enabled),
        minimum:
          preset === 'Critical only'
            ? 'critical'
            : preset === 'Minimal'
              ? 'warning'
              : 'information',
      },
    ]),
  ) as NotificationSettings['categories'];
  return { ...settings, preset, categories: rules, customCategories };
}

export function readNotifications(raw: unknown, oldLimit: number): NotificationSettings {
  const obj = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const settings = defaultNotifications();
  const input = obj(raw);
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const bounded = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  for (const key of [
    'visual',
    'voice',
    'history',
    'persist',
    'streamer',
    'compact',
    'missedSummary',
  ] as const)
    settings[key] = bool(input[key], settings[key]);
  settings.maxVisible = Math.round(bounded(input.maxVisible, 1, 3, oldLimit));
  settings.retention = Math.round(bounded(input.retention, 20, 200, settings.retention));
  settings.days = Math.round(bounded(input.days, 1, 30, settings.days));
  settings.scale = bounded(input.scale, 0.65, 1.2, settings.scale);
  settings.opacity = bounded(input.opacity, 0.2, 1, settings.opacity);
  settings.preset = presets.includes(input.preset as Preset)
    ? (input.preset as Preset)
    : settings.preset;
  for (const key of Object.keys(severity) as Priority[]) {
    settings.durations[key] = Math.round(
      bounded(obj(input.durations)[key], 1, 15, settings.durations[key]),
    );
  }
  for (const group of ['categories', 'customCategories'] as const) {
    settings[group] = { ...settings[group] };
    for (const key of categoryKeys) {
      const rule = obj(obj(input[group])[key]);
      settings[group][key] = {
        enabled: bool(rule.enabled, settings[group][key].enabled),
        visual: bool(rule.visual, true),
        voice: bool(rule.voice, false),
        minimum:
          typeof rule.minimum === 'string' && Object.hasOwn(severity, rule.minimum)
            ? (rule.minimum as Priority)
            : 'information',
        cooldownSeconds: Math.round(bounded(rule.cooldownSeconds, 0, 60, 2)),
        durationSeconds:
          typeof rule.durationSeconds === 'number' && Number.isFinite(rule.durationSeconds)
            ? Math.round(bounded(rule.durationSeconds, 1, 15, 4))
            : null,
      };
    }
  }
  return settings;
}

export type Fact = { value: unknown; source: string; at: number; expiresAt: number | null };
export type Notice = {
  id: string;
  sourceId: string;
  session: string;
  category: Category;
  priority: Priority;
  title: string;
  message: string;
  icon: string;
  createdAt: number;
  expiresAt: number;
  durationMs: number;
  system: string | null;
  body: string | null;
  acknowledged: boolean;
  dismissed: boolean;
  suppressed: boolean;
};
export type Production = {
  revision: number;
  lifecycle: import('../generated/Lifecycle').Lifecycle;
  session: string;
  sessionMs: number;
  mining?: MiningView | null;
  exobiology?: ExobiologyView | null;
  facts: Record<string, Fact | undefined>;
  active: Notice[];
  history: Notice[];
  diagnostics: {
    directory: string;
    journalFile: string;
    checkpoint: number;
    statusAt: number | null;
    lastEvent: string | null;
    lastEventAt: number | null;
    received: number;
    processed: number;
    replayed: number;
    invalid: number;
    ignored: number;
    outOfOrder: number;
    parseErrors: number;
    fileErrors: number;
    processingMs: number;
  };
  notifications: {
    evaluated: number;
    generated: number;
    aggregated: number;
    deduplicated: number;
    suppressed: number;
    expired: number;
    voiceRequested: number;
  };
};
export type Capability = {
  field: string;
  classification: string;
  source: string;
  dataType: string;
  units: string;
  context: string;
  freshness: string;
};
