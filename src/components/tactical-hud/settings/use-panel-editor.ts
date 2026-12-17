import { useState } from 'react';
import {
  layoutPanels,
  type Activity,
  type Panel,
  type Position,
} from '../../../lib/tactical-hud/model';
import { withPanelChange } from '../../../lib/tactical-hud/settings';
import { useHud } from '../../../lib/tactical-hud/store';

/** The layout panel being edited, shared by the preview (dragging a panel selects it) and the layout editor. */
export function usePanelEditor(mode: Activity) {
  const update = useHud((state) => state.update);
  const [selected, select] = useState<Panel>('left');
  const panels = layoutPanels(mode);
  const panel = panels.includes(selected) ? selected : 'left';
  const change = (key: Panel, next: Partial<Position>) =>
    update((current) => withPanelChange(current, mode, key, next));
  return { mode, panels, panel, select, change };
}

export type PanelEditor = ReturnType<typeof usePanelEditor>;
