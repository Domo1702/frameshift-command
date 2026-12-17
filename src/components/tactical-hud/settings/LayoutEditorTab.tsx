import { useTranslation } from 'react-i18next';
import { isOneOf } from '../../../lib/closed-sets';
import { modeText, panelKey, panelText } from '../../../lib/tactical-hud/copy';
import {
  hasPanelAngles,
  tiltLimit,
  twistLimit,
  type Position,
} from '../../../lib/tactical-hud/model';
import { useHud } from '../../../lib/tactical-hud/store';
import { Field, Range, Toggle } from '../HudControls';
import { LayoutNotifications, ThemeControls } from './LayoutAppearance';
import { LayoutProfileControls } from './LayoutProfileControls';
import type { LayoutProfiles } from './use-layout-profiles';
import type { PanelEditor } from './use-panel-editor';

/** The previewed activity's panel positions, the HUD theme, notification placement and layout profiles. */
export function LayoutEditorTab({
  editor,
  profiles,
}: {
  editor: PanelEditor;
  profiles: LayoutProfiles;
}) {
  return (
    <>
      <PanelControls editor={editor} />
      <ThemeControls />
      <LayoutNotifications />
      <LayoutProfileControls profiles={profiles} />
    </>
  );
}

function PanelControls({ editor }: { editor: PanelEditor }) {
  const { t: l10n } = useTranslation('overlay');
  const layout = useHud((state) => state.config.layouts[editor.mode]);
  const { mode, panels, panel, select, change } = editor;
  // Every panel of the mode has a position; `left` stands in should that ever change.
  const position = layout[panel] ?? layout.left;
  return (
    <>
      <h3>{l10n('tacticalHudSettings.message.layout', { value: modeText(mode) })}</h3>
      <Field label={l10n('tacticalHudSettings.label.panelEdit')}>
        <select
          value={panel}
          onChange={(e) => {
            if (isOneOf(panels, e.target.value)) select(e.target.value);
          }}
        >
          {panels.map((key) => (
            <option key={key} value={key}>
              {panelText(key)}
            </option>
          ))}
        </select>
      </Field>
      <Toggle
        label={l10n(`tacticalHudSettings.showPanel.${panelKey(panel)}`)}
        checked={position.enabled}
        change={(enabled) => change(panel, { enabled })}
      />
      <PanelLook position={position} change={(next) => change(panel, next)} />
      {hasPanelAngles(panel) && (
        <PanelAngles position={position} change={(next) => change(panel, next)} />
      )}
      <PanelPlacement position={position} change={(next) => change(panel, next)} />
      <small className="tactical-hud-note">{l10n('tacticalHudSettings.text.dragPanelUse')}</small>
    </>
  );
}

type PanelProps = { position: Position; change: (next: Partial<Position>) => void };

function PanelLook({ position, change }: PanelProps) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <Range
        label={l10n('tacticalHudSettings.label.panelScale')}
        value={Math.round(position.scale * 100)}
        min={65}
        max={130}
        step={1}
        suffix="%"
        change={(v) => change({ scale: v / 100 })}
      />
      <Range
        label={l10n('tacticalHudSettings.label.panelOpacity')}
        value={Math.round(position.opacity * 100)}
        min={20}
        max={100}
        step={1}
        suffix="%"
        change={(v) => change({ opacity: v / 100 })}
      />
    </>
  );
}

function PanelAngles({ position, change }: PanelProps) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <Range
        label={l10n('tacticalHudSettings.label.twistYAxis')}
        value={position.twist}
        min={-twistLimit}
        max={twistLimit}
        step={0.1}
        suffix="°"
        change={(twist) => change({ twist })}
      />
      <Range
        label={l10n('tacticalHudSettings.label.tilt')}
        value={position.tilt}
        min={-tiltLimit}
        max={tiltLimit}
        step={0.1}
        suffix="°"
        change={(tilt) => change({ tilt })}
      />
    </>
  );
}

function PanelPlacement({ position, change }: PanelProps) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <div className="tactical-hud-inline">
      <Field label={l10n('tacticalHudSettings.label.horizontal')}>
        <input
          aria-label={l10n('tacticalHudSettings.accessible.horizontalPosition')}
          type="number"
          min="0"
          max="100"
          step=".5"
          value={Math.round(position.x * 1000) / 10}
          onChange={(e) => change({ x: e.target.valueAsNumber / 100 })}
        />
      </Field>
      <Field label={l10n('tacticalHudSettings.label.vertical')}>
        <input
          aria-label={l10n('tacticalHudSettings.accessible.verticalPosition')}
          type="number"
          min="0"
          max="100"
          step=".5"
          value={Math.round(position.y * 1000) / 10}
          onChange={(e) => change({ y: e.target.valueAsNumber / 100 })}
        />
      </Field>
    </div>
  );
}
