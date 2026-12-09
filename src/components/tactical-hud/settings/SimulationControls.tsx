import { useTranslation } from 'react-i18next';
import { isOneOf, keysOf } from '../../../lib/closed-sets';
import { alerts, event, newSimulation, type AlertId } from '../../../lib/tactical-hud/simulation';
import { alertDetail, alertTitle } from '../../../lib/tactical-hud/skin';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';
import { Field } from '../HudControls';
import { useSimulationEvent } from './use-simulation-event';

const fixtureActions = [
  'prospect',
  'cargo',
  'limpet',
  'refine',
  'sample',
  'navigate',
  'target',
  'scan',
  'bounty',
  'shields',
] as const;

/** Demonstration events for the preview, a chosen demonstration notification and its history. */
export function SimulationControls({
  alert,
  setAlert,
}: {
  alert: AlertId;
  setAlert: (alert: AlertId) => void;
}) {
  const { t: l10n } = useTranslation('overlay');
  const trigger = useSimulationEvent();
  return (
    <>
      <h3>{l10n('tacticalHudSettings.heading.simulationControls')}</h3>
      <SimulationEvents />
      <Field label={l10n('tacticalHudSettings.label.simulatedNotification')}>
        <select
          value={alert}
          onChange={(e) => {
            if (isOneOf(keysOf(alerts), e.target.value)) setAlert(e.target.value);
          }}
        >
          {keysOf(alerts).map((id) => (
            <option value={id} key={id}>
              {alertTitle(id)}
            </option>
          ))}
        </select>
      </Field>
      <Button size="sm" variant="outline" onClick={() => trigger('alert', alert)}>
        {l10n('tacticalHudSettings.action.sendNotification')}
      </Button>
      <DemoNotificationHistory />
    </>
  );
}

function SimulationEvents() {
  const { t: l10n } = useTranslation('overlay');
  const simulation = useHud((state) => state.simulation);
  const trigger = useSimulationEvent();
  return (
    <div className="tactical-hud-actions">
      {fixtureActions.map((key) => (
        <Button key={key} size="sm" variant="outline" onClick={() => trigger(key)}>
          {l10n(`tacticalHudSettings.simulate.${key}`)}
        </Button>
      ))}
      <Button
        size="sm"
        variant="outline"
        onClick={() => trigger(simulation.game.running ? 'disconnect' : 'connect')}
      >
        {simulation.game.running
          ? l10n('tacticalHudSettings.action.disconnectGame')
          : l10n('tacticalHudSettings.action.reconnectGame')}
      </Button>
      <Button size="sm" variant="outline" onClick={() => trigger('missing')}>
        {l10n('tacticalHudSettings.action.missingTelemetry')}
      </Button>
      <VisibilityEvents />
      <FaultEvents />
    </div>
  );
}

function VisibilityEvents() {
  const { t: l10n } = useTranslation('overlay');
  const trigger = useSimulationEvent();
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => trigger('visibility', 'focused')}>
        {l10n('tacticalHudSettings.action.toggleGameFocus')}
      </Button>
      <Button size="sm" variant="outline" onClick={() => trigger('visibility', 'minimized')}>
        {l10n('tacticalHudSettings.action.toggleMinimised')}
      </Button>
      <Button size="sm" variant="outline" onClick={() => trigger('visibility', 'hyperspace')}>
        {l10n('tacticalHudSettings.action.toggleHyperspace')}
      </Button>
    </>
  );
}

function FaultEvents() {
  const { t: l10n } = useTranslation('overlay');
  const simulation = useHud((state) => state.simulation);
  const simulate = useHud((state) => state.simulate);
  const scenario = useHud((state) => state.scenario);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => simulate({ ...event(simulation, 'menu', Date.now()), value: 'invalid' })}
      >
        {l10n('tacticalHudSettings.action.malformedEvent')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          simulate({
            ...event(simulation, 'alert', Date.now() - 10000, 'material'),
            seq: simulation.seq,
          })
        }
      >
        {l10n('tacticalHudSettings.action.delayedDuplicateEvent')}
      </Button>
      <Button size="sm" variant="outline" onClick={() => scenario(newSimulation)}>
        {l10n('tacticalHudSettings.action.resetSimulation')}
      </Button>
    </>
  );
}

function DemoNotificationHistory() {
  const { t: l10n } = useTranslation('overlay');
  const history = useHud((state) => state.simulation.history);
  return (
    <>
      <h3>{l10n('tacticalHudSettings.heading.notificationHistory')}</h3>
      {history.length > 0 ? (
        <ol className="tactical-hud-history">
          {history.map((item) => (
            <li key={item.id + item.at}>
              {alertTitle(item.id)} <span>{alertDetail(item)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="tactical-hud-note">{l10n('tacticalHudSettings.text.noDemoNotifications')}</p>
      )}
    </>
  );
}
