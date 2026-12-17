import { displayFormat } from '../../localization/formatters';
import { miningGameLabel } from '../../localization/terminology/presentation';
import { hudCredits, hudLocale, tCopy, tHud, type HudCopyKey } from './copy';
import {
  hasPanelAngles,
  panelBounds,
  referenceSize,
  type Activity,
  type Config,
  type Panel,
  type Rect,
} from './model';
import type { PanelAngles } from './perspective';
import type { Simulation } from './simulation';
import type { Card, Graphic, Icon, Reading, Segment, Standard, Tone } from './skin';

export const label = (
  name: string,
  value: string,
  icon?: Icon,
  tone?: Tone,
  extra?: Partial<Reading>,
): Reading => ({ label: name, value, icon, tone, ...extra });
/** A rectangle given in pixels of the 1920 × 1080 reference screen, as fractions of it. */
export const pixels = (x: number, y: number, w: number, h: number): Rect => ({
  x: x / referenceSize[0],
  y: y / referenceSize[1],
  width: w / referenceSize[0],
  height: h / referenceSize[1],
});

/**
 * What the demonstration scene's sections share while they build it: the simulation, the HUD's settings, the cards
 * placed so far, the scene's words and figures in its language, and `add`, which places a card.
 */
export type DemoContext = ReturnType<typeof demoContext>;

export function demoContext(
  config: Config,
  state: Simulation,
  now: number,
  showReference: boolean,
  locale: string | undefined,
) {
  // WHY: the scene's shared state and its one-line helpers, built together so every section sees the same ones.
  const language = hudLocale(locale);
  const base = {
    accent: config.accent,
    opacity: config.opacity,
    background: config.background,
    fontSize: config.fontSize,
    border: config.border,
    glow: config.glow,
  };
  const result: Card[] = [];
  const add = (
    id: string,
    title: string,
    graphic: Graphic,
    bounds: Rect,
    expiresAt = 0,
    opacity = 1,
    design = bounds,
    angles?: PanelAngles,
  ) => {
    result.push({
      ...bounds,
      ...base,
      opacity: base.opacity * opacity,
      id,
      title,
      graphic,
      expiresAt,
      design,
      angles,
    });
  };
  return {
    config,
    state,
    now,
    showReference,
    locale,
    result,
    add,
    labelText: (key: Parameters<typeof tHud>[0]) => tHud(key, {}, locale),
    text: (key: HudCopyKey, arguments_: Record<string, string | number> = {}) =>
      tCopy(key, arguments_, locale),
    fixed: displayFormat(language).fixed,
    credit: (value: number) => hudCredits(value, language),
    mineral: (id: string, name: string) => miningGameLabel(language, id, name),
  };
}

/** The demonstration scene's panels in an activity's layout, and the shapes they come in. */
export type DemoPanels = ReturnType<typeof demoPanels>;

export function demoPanels(scene: DemoContext, mode: Activity) {
  const { config, add, text } = scene;
  const panel = (id: Panel, title: string, graphic: Graphic) => {
    const slot = config.layouts[mode][id];
    if (!slot?.enabled) return;
    const angles = hasPanelAngles(id) ? { twist: slot.twist, tilt: slot.tilt } : undefined;
    add(
      id,
      title,
      graphic,
      panelBounds(id, slot, mode),
      0,
      slot.opacity,
      panelBounds(id, { ...slot, scale: 1 }, mode),
      angles,
    );
  };
  return {
    ...scene,
    panel,
    banner: (icon: Icon, name: string, detail: string, tone?: Tone) =>
      panel('top', name, { kind: 'banner', icon, label: name, detail, tone }),
    footer: (segments: Segment[]) =>
      panel('bottom', text('demoHud.text.informationStrip'), { kind: 'footer', segments }),
    standard: (
      id: Panel,
      title: string,
      icon: Icon | undefined,
      rows: Reading[],
      columns?: Standard['columns'],
    ) => panel(id, title, { kind: 'panel', icon, rows, columns }),
    reference: scene.showReference && !scene.state.hasScenario,
  };
}
