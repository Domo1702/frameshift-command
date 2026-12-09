import { useTranslation } from 'react-i18next';
import { priorityText } from '../../../lib/tactical-hud/copy';
import { defaultLayout, priorities } from '../../../lib/tactical-hud/model';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';
import { Field, Range, Toggle } from '../HudControls';
import { NotificationAnchor } from './NotificationAnchor';
import { useSetConfig } from './use-set-config';

/** The HUD's colour, opacity, type size, border and glow (and the Mining preview's platinum threshold). */
export function ThemeControls() {
  // WHY: one run of theme controls in display order; splitting it would scatter a single settings group.
  const { t: l10n } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const previewMode = useHud((state) => state.previewMode);
  const set = useSetConfig();
  return (
    <>
      <h3>{l10n('tacticalHudSettings.heading.theme')}</h3>
      <Field label={l10n('tacticalHudSettings.label.hudAccent')}>
        <input type="color" value={config.accent} onChange={(e) => set('accent', e.target.value)} />
      </Field>
      <Range
        label={l10n('tacticalHudSettings.label.hudOpacity')}
        value={Math.round(config.opacity * 100)}
        min={20}
        max={100}
        step={1}
        suffix="%"
        change={(v) => set('opacity', v / 100)}
      />
      <Range
        label={l10n('tacticalHudSettings.label.backgroundOpacity')}
        value={Math.round(config.background * 100)}
        min={0}
        max={100}
        step={1}
        suffix="%"
        change={(v) => set('background', v / 100)}
      />
      <Range
        label={l10n('tacticalHudSettings.label.fontSizeAt')}
        value={config.fontSize}
        min={10}
        max={23}
        step={1}
        suffix=" px"
        change={(v) => set('fontSize', v)}
      />
      <Range
        label={l10n('tacticalHudSettings.label.borderThickness')}
        value={config.border}
        min={0.5}
        max={3}
        step={0.1}
        suffix=" px"
        change={(v) => set('border', v)}
      />
      <Range
        label={l10n('tacticalHudSettings.label.glowIntensity')}
        value={Math.round(config.glow * 100)}
        min={0}
        max={100}
        step={1}
        suffix="%"
        change={(v) => set('glow', v / 100)}
      />
      {previewMode === 'mining' && (
        <Range
          label={l10n('tacticalHudSettings.label.previewPlatinumThreshold')}
          value={config.mineThreshold}
          min={0}
          max={100}
          step={1}
          suffix="%"
          change={(v) => set('mineThreshold', v)}
        />
      )}
    </>
  );
}

/** Where notifications appear, for how long and which priorities, and the previewed layout's reset. */
export function LayoutNotifications() {
  const { t: l10n } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const update = useHud((state) => state.update);
  const set = useSetConfig();
  return (
    <>
      <h3>{l10n('tacticalHudSettings.heading.notifications')}</h3>
      <NotificationAnchor label={l10n('tacticalHudSettings.label.notificationPosition')} />
      <Range
        label={l10n('tacticalHudSettings.label.notificationDuration')}
        value={config.notificationSeconds}
        min={1}
        max={15}
        step={1}
        suffix=" s"
        change={(v) => set('notificationSeconds', v)}
      />
      <Range
        label={l10n('tacticalHudSettings.label.maximumSimultaneous')}
        value={config.notificationLimit}
        min={1}
        max={3}
        step={1}
        change={(v) => set('notificationLimit', v)}
      />
      <div className="tactical-hud-checks">
        {priorities.map((priority) => (
          <Toggle
            key={priority}
            label={priorityText(priority)}
            checked={config.priorities[priority]}
            change={(enabled) =>
              update((c) => ({ ...c, priorities: { ...c.priorities, [priority]: enabled } }))
            }
          />
        ))}
      </div>
      <RestoreLayoutButton />
    </>
  );
}

function RestoreLayoutButton() {
  const { t: l10n } = useTranslation('overlay');
  const previewMode = useHud((state) => state.previewMode);
  const update = useHud((state) => state.update);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() =>
        update((c) => ({
          ...c,
          layouts: { ...c.layouts, [previewMode]: defaultLayout(previewMode) },
        }))
      }
    >
      {l10n('tacticalHudSettings.action.restoreLayout')}
    </Button>
  );
}
