import { useTranslation } from 'react-i18next';
import { Play, RefreshCw, Square } from 'lucide-react';
import { desktop } from '../../../lib/bridge';
import { isOneOf } from '../../../lib/closed-sets';
import { lifecycleText, modeText, reasonText, runtimeText } from '../../../lib/tactical-hud/copy';
import { modes } from '../../../lib/tactical-hud/model';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';
import { Field, Readout } from '../HudControls';
import { useSetConfig } from './use-set-config';

/** Setup steps, the requested overlay mode, the renderer's runtime state and its start and stop controls. */
export function OverviewTab() {
  const { t: l10n } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const set = useSetConfig();
  return (
    <>
      <SetupGuide />
      <h3>{l10n('tacticalHudSettings.heading.runtime')}</h3>
      <Field label={l10n('tacticalHudSettings.label.requestedOverlayMode')}>
        <select
          value={config.mode}
          onChange={(e) => {
            if (isOneOf(modes, e.target.value)) set('mode', e.target.value);
          }}
        >
          {modes.map((mode) => (
            <option key={mode} value={mode}>
              {modeText(mode)}
            </option>
          ))}
        </select>
      </Field>
      <RuntimeReadout />
      <Field label={l10n('tacticalHudSettings.label.desktopTestMonitor')}>
        <input
          type="number"
          min="-1"
          max="31"
          value={config.monitor}
          onChange={(e) => set('monitor', e.target.valueAsNumber)}
        />
      </Field>
      <small className="tactical-hud-note">{l10n('tacticalHudSettings.text.useForPrimary')}</small>
      <RuntimeActions />
      <p className="tactical-hud-note">
        {desktop
          ? l10n('tacticalHudSettings.text.startUsesConnected')
          : l10n('tacticalHudSettings.text.interactivePreviewAvailable')}
      </p>
    </>
  );
}

function SetupGuide() {
  const { t: l10n } = useTranslation('overlay');
  return (
    <details className="tactical-hud-setup">
      <summary>{l10n('tacticalHudSettings.text.setUpTactical')}</summary>
      <ol>
        <li>{l10n('tacticalHudSettings.text.connectGameJournal')}</li>
        <li>{l10n('tacticalHudSettings.text.useBorderlessWindowed')}</li>
        <li>{l10n('tacticalHudSettings.text.enableHudSelect')}</li>
        <li>{l10n('tacticalHudSettings.text.checkEmergencyShortcut')}</li>
      </ol>
      <p className="tactical-hud-note">
        {l10n('tacticalHudSettings.text.voiceIntegrationOptional')}
      </p>
    </details>
  );
}

function RuntimeReadout() {
  const { t: l10n } = useTranslation('overlay');
  const status = useHud((state) => state.status);
  const previewMode = useHud((state) => state.previewMode);
  const production = useHud((state) => state.production);
  const mode = useHud((state) => state.config.mode);
  return (
    <Readout
      values={[
        [l10n('tacticalHudSettings.readout.process'), runtimeText(status.process)],
        [l10n('tacticalHudSettings.readout.renderer'), runtimeText(status.backend)],
        [l10n('tacticalHudSettings.readout.ipc'), runtimeText(status.connection)],
        [
          l10n('tacticalHudSettings.readout.gameWindow'),
          l10n(
            status.gameDetected
              ? 'tacticalHudSettings.value.detected'
              : 'tacticalHudSettings.value.waiting',
          ),
        ],
        [
          l10n('tacticalHudSettings.readout.effectiveMode'),
          status.test
            ? l10n('tacticalHudSettings.message.desktopTest', { value: modeText(previewMode) })
            : modeText(production?.adaptive?.layout ?? mode),
        ],
        [
          l10n('tacticalHudSettings.readout.provider'),
          l10n(
            status.test
              ? 'tacticalHudSettings.value.demonstration'
              : 'tacticalHudSettings.value.productionJournal',
          ),
        ],
        [
          l10n('tacticalHudSettings.readout.productionTelemetry'),
          lifecycleText(production?.lifecycle ?? 'Disconnected'),
        ],
        [l10n('tacticalHudSettings.readout.visibility'), reasonText(status.reason)],
      ]}
    />
  );
}

function RuntimeActions() {
  const { t: l10n } = useTranslation('overlay');
  const ready = useHud((state) => state.ready);
  const busy = useHud((state) => state.busy);
  const enabled = useHud((state) => state.config.enabled);
  const action = useHud((state) => state.action);
  const idle = desktop && !busy && enabled;
  return (
    <div className="tactical-hud-actions">
      <Button
        variant="outline"
        size="sm"
        disabled={!idle || !ready}
        onClick={() => void action('start')}
      >
        <Play size={14} />
        {l10n('tacticalHudSettings.action.start')}
      </Button>
      <Button variant="outline" size="sm" disabled={!idle} onClick={() => void action('stop')}>
        <Square size={14} />
        {l10n('tacticalHudSettings.action.stop')}
      </Button>
      <Button variant="outline" size="sm" disabled={!idle} onClick={() => void action('restart')}>
        <RefreshCw size={14} />
        {l10n('tacticalHudSettings.action.restart')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={!idle || !ready}
        onClick={() => void action('test')}
      >
        {l10n('tacticalHudSettings.action.launchPrototypeTest')}
      </Button>
    </div>
  );
}
