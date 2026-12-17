import { displayFormat } from '../../localization/formatters';
import {
  defaultFontSize,
  hasPanelAngles,
  panelBounds,
  type Activity,
  type Config,
  type Panel,
} from './model';
import type { Production } from './production';
import { readoutLayout, type Card, type Icon } from './skin';
import { hudLocale } from './copy';

/** The layout a live card is placed in: an activity, or none. */
export type SceneMode = Activity | 'minimal' | 'disabled';
type Reading = Extract<Card['graphic'], { kind: 'panel' }>['rows'][number];
/** A panel row: its label, its value (left out when undefined), its tone and its icon. */
export type Readout = [string, string | undefined, Reading['tone']?, Icon?];
/** How every card looks, from the HUD's settings. */
export type CardLook = Pick<
  Card,
  'accent' | 'opacity' | 'background' | 'fontSize' | 'border' | 'glow'
>;
/** The segments of a footer card. */
export type Segments = Extract<Card['graphic'], { kind: 'footer' }>['segments'];

/**
 * What the live scene's sections share while they build it: the HUD's data and settings, the cards placed so far, and
 * helpers that read live facts, format them in the HUD's language and place panels in the commander's layout.
 */
export type SceneContext = ReturnType<typeof sceneContext>;

export function sceneContext(mode: SceneMode, config: Config, data: Production, now: number) {
  // WHY: the scene's shared state and its one-line helpers, built together so every section sees the same ones.
  const result: Card[] = [];
  const locale = hudLocale();
  const format = displayFormat(locale);
  const base: CardLook = {
    accent: config.accent,
    opacity: config.opacity,
    background: config.background,
    fontSize: config.fontSize,
    border: config.border,
    glow: config.glow,
  };
  const fact = (name: string) => {
    const item = data.facts[name];
    return item && (item.expiresAt === null || item.expiresAt > now - (data.clockCorrectionMs ?? 0))
      ? item.value
      : undefined;
  };
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  const panel = (id: Panel, title: string, graphic: Card['graphic'], layout = mode) =>
    placePanel({ config, result, base }, { id, title, graphic, layout });
  return {
    mode,
    config,
    data,
    now,
    result,
    base,
    locale,
    format,
    fact,
    text,
    field: (name: string) => text(fact(name)),
    formatted: (value: unknown, unit: string, decimals = 0) =>
      typeof value === 'number' && Number.isFinite(value)
        ? format.fixed(value, decimals) + unit
        : undefined,
    distance: (metres: number, unit: 'metric' | 'kilometres') =>
      unit === 'kilometres' || metres >= 1000
        ? format.fixed(metres / 1000, 2) + ' km'
        : format.fixed(metres, 0) + ' m',
    panel,
    /** A panel of the readouts that have a value; none when no readout has one. */
    rows: (id: Panel, title: string, icon: Icon, readouts: Readout[]) => {
      const readings = readouts.flatMap(([label, value, tone, icon]) =>
        value ? [{ label, value, tone, icon }] : [],
      );
      if (readings.length) panel(id, title, { kind: 'panel', rows: readings, icon });
    },
  };
}

/** Adds a panel card where the layout places it, unless the layout has none or the panel is switched off. */
function placePanel(
  { config, result, base }: { config: Config; result: Card[]; base: CardLook },
  {
    id,
    title,
    graphic,
    layout,
  }: { id: Panel; title: string; graphic: Card['graphic']; layout: SceneMode },
) {
  if (layout === 'minimal' || layout === 'disabled') return;
  const slot = config.layouts[layout][id];
  if (!slot?.enabled) return;
  const minimumHeight = graphic.kind === 'panel' ? readoutHeight(graphic.rows, base.fontSize) : 0;
  const bounds = panelBounds(id, slot, layout, minimumHeight);
  const design = panelBounds(id, { ...slot, scale: 1 }, layout, minimumHeight);
  const angles = hasPanelAngles(id) ? { twist: slot.twist, tilt: slot.tilt } : undefined;
  result.push({
    ...base,
    ...bounds,
    opacity: base.opacity * slot.opacity,
    id,
    title,
    graphic,
    design,
    angles,
    expiresAt: 0,
  });
}

function readoutHeight(rows: Reading[], fontSize: number) {
  const textHeight = (readoutLayout.valueSize * fontSize) / defaultFontSize;
  const iconHeight = rows.some(({ icon }) => icon) ? readoutLayout.iconHeight : 0;
  const rowHeight = Math.ceil(Math.max(textHeight, iconHeight)) + 4;
  return readoutLayout.top + rows.length * rowHeight + readoutLayout.bottom;
}
