import {
  activities,
  defaultLayout,
  layoutPanels,
  readConfig,
  validProfileName,
  type Activity,
  type Config,
  type Panel,
  type Position,
} from './model';
import type { Notice } from './production';

/** Reset the desktop monitor and panel coordinates, preserving appearance and visibility. */
export function resetHudPosition(config: Config): Config {
  const reset = (layouts: Config['layouts']) => {
    let next = { ...config, layouts };
    for (const activity of activities) {
      const defaults = defaultLayout(activity);
      for (const panel of layoutPanels(activity)) {
        const position = defaults[panel];
        if (position)
          next = withPanelChange(next, activity, panel, { x: position.x, y: position.y });
      }
    }
    return next.layouts;
  };
  return {
    ...config,
    monitor: -1,
    layouts: reset(config.layouts),
    profiles: Object.fromEntries(
      Object.entries(config.profiles).map(([name, layouts]) => [name, reset(layouts)]),
    ),
  };
}

/** The configuration with one panel of an activity's layout changed; a panel the layout lacks changes nothing. */
export function withPanelChange(
  config: Config,
  mode: Activity,
  panel: Panel,
  next: Partial<Position>,
): Config {
  const layout = config.layouts[mode];
  const slot = layout[panel];
  if (!slot) return config;
  return {
    ...config,
    layouts: { ...config.layouts, [mode]: { ...layout, [panel]: { ...slot, ...next } } },
  };
}

/** Whether the current layouts may be saved under `name`: a valid name that replaces a profile or is one of six. */
export function canSaveLayoutProfile(config: Config, name: string): boolean {
  return (
    validProfileName(name) &&
    (Object.hasOwn(config.profiles, name) || Object.keys(config.profiles).length < 6)
  );
}

/** Settings read from an imported file's JSON: version 1 settings, or null for anything else. */
export function importedSettings(value: unknown): Config | null {
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1)
    return null;
  return readConfig(value);
}

/** The notification history filters; an empty value matches everything. */
export type NoticeFilter = { category: string; priority: string; session: string; search: string };

/** The history entries that pass the filters, searching the words `searchable` gives for each entry. */
export function matchingNotices(
  history: readonly Notice[],
  filter: NoticeFilter,
  searchable: (item: Notice) => ReadonlyArray<string | null | undefined>,
): Notice[] {
  const query = filter.search.trim().toLocaleLowerCase();
  return history.filter(
    (item) =>
      (!filter.category || item.category === filter.category) &&
      (!filter.priority || item.priority === filter.priority) &&
      (!filter.session || item.session === filter.session) &&
      (!query || searchable(item).filter(Boolean).join(' ').toLocaleLowerCase().includes(query)),
  );
}
