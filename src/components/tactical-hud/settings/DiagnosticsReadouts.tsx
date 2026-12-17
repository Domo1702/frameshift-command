import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { isOneOf } from '../../../lib/closed-sets';
import { lifecycleText, menuText, reasonText, runtimeText } from '../../../lib/tactical-hud/copy';
import { menuNames } from '../../../lib/tactical-hud/model';
import type { Production } from '../../../lib/tactical-hud/production';
import { events } from '../../../lib/tactical-hud/simulation';
import { useHud, type NativeStatus } from '../../../lib/tactical-hud/store';
import { useDisplayFormat } from '../../../localization/use-display-format';
import { Readout } from '../HudControls';

type Rows = [string, ReactNode][];
type Words = TFunction<'overlay'>;
type Format = ReturnType<typeof useDisplayFormat>;

/** What the production journal reader and notification engine have done this session. */
export function ProductionReadout() {
  const { t: l10n } = useTranslation('overlay');
  const format = useDisplayFormat();
  const production = useHud((state) => state.production);
  const now = useHud((state) => state.now);
  if (!production) return null;
  return (
    <Readout
      values={[
        ...journalRows(production, l10n, format),
        ...notificationRows(production, now, l10n, format),
      ]}
    />
  );
}

function journalRows({ lifecycle, diagnostics }: Production, l10n: Words, format: Format): Rows {
  return [
    [l10n('tacticalHudSettings.readout.sourceLifecycle'), lifecycleText(lifecycle)],
    [l10n('tacticalHudSettings.readout.journalDirectory'), diagnostics.directory || '—'],
    [l10n('tacticalHudSettings.readout.journalFile'), diagnostics.journalFile || '—'],
    [
      l10n('tacticalHudSettings.readout.checkpoint'),
      format.integer(diagnostics.checkpoint) + ' bytes',
    ],
    [l10n('tacticalHudSettings.readout.latestEvent'), diagnostics.lastEvent || '—'],
    [
      l10n('tacticalHudSettings.readout.latestStatus'),
      diagnostics.statusAt ? format.timeOfDay(diagnostics.statusAt) : '—',
    ],
    [l10n('tacticalHudSettings.readout.eventsProcessed'), format.integer(diagnostics.processed)],
    [l10n('tacticalHudSettings.readout.historicalEvents'), format.integer(diagnostics.replayed)],
    [
      l10n('tacticalHudSettings.readout.ignoredOrInvalid'),
      format.integer(diagnostics.ignored + diagnostics.invalid),
    ],
    [
      l10n('tacticalHudSettings.readout.duplicateOrOutOfOrder'),
      format.integer(diagnostics.outOfOrder),
    ],
    [
      l10n('tacticalHudSettings.readout.parseErrors'),
      format.integer(diagnostics.parseErrors + diagnostics.fileErrors),
    ],
  ];
}

function notificationRows(production: Production, now: number, l10n: Words, format: Format): Rows {
  const { notifications, active, revision, diagnostics } = production;
  return [
    [l10n('tacticalHudSettings.readout.rulesEvaluated'), format.integer(notifications.evaluated)],
    [l10n('tacticalHudSettings.readout.notifications'), format.integer(notifications.generated)],
    [
      l10n('tacticalHudSettings.readout.aggregatedOrDeduplicated'),
      format.integer(notifications.aggregated + notifications.deduplicated),
    ],
    [
      l10n('tacticalHudSettings.readout.suppressedOrExpired'),
      format.integer(notifications.suppressed + notifications.expired),
    ],
    [
      l10n('tacticalHudSettings.readout.activeNotifications'),
      format.integer(active.filter((item) => item.expiresAt > now).length),
    ],
    [l10n('tacticalHudSettings.readout.stateRevision'), format.integer(revision)],
    [
      l10n('tacticalHudSettings.readout.latestProcessingTime'),
      format.fixed(diagnostics.processingMs, 2) + ' ms',
    ],
  ];
}

/** The renderer's connection, the game window and the live and demonstration HUD state. */
export function RendererReadout() {
  const { t: l10n } = useTranslation('overlay');
  const format = useDisplayFormat();
  const status = useHud((state) => state.status);
  const simulation = useHud((state) => state.simulation);
  const demoEventText = (last: string) => {
    if (last === 'Session reset') return l10n('tacticalHudSettings.demoEvent.sessionReset');
    return isOneOf(events, last) ? l10n(`tacticalHudSettings.demoEvent.${last}`) : last;
  };
  return (
    <Readout
      values={[
        ...rendererRows(status, l10n, format),
        [
          l10n('tacticalHudSettings.readout.previewGuiFocus'),
          simulation.game.guiFocus ?? l10n('tacticalHudSettings.value.unknown'),
        ],
        [l10n('tacticalHudSettings.readout.lastDemoEvent'), demoEventText(simulation.last)],
      ]}
    />
  );
}

function rendererRows(status: NativeStatus, l10n: Words, format: Format): Rows {
  return [
    [l10n('tacticalHudSettings.readout.process'), runtimeText(status.process)],
    [l10n('tacticalHudSettings.readout.backend'), runtimeText(status.backend)],
    [l10n('tacticalHudSettings.readout.ipc'), runtimeText(status.connection)],
    [l10n('tacticalHudSettings.readout.lastIpcResult'), runtimeText(status.ack)],
    [
      l10n('tacticalHudSettings.readout.acknowledgement'),
      status.ackMs === null ? '—' : format.fixed(status.ackMs, 1) + ' ms',
    ],
    [l10n('tacticalHudSettings.readout.game'), gameWindowText(status, l10n)],
    [
      l10n('tacticalHudSettings.readout.liveGuiFocus'),
      status.guiFocus != null && menuNames[status.guiFocus]
        ? menuText(menuNames[status.guiFocus])
        : l10n('tacticalHudSettings.value.unknown'),
    ],
    [l10n('tacticalHudSettings.readout.liveTelemetry'), runtimeText(status.telemetryStatus)],
    [
      l10n('tacticalHudSettings.readout.decision'),
      l10n(
        status.visible ? 'tacticalHudSettings.value.visible' : 'tacticalHudSettings.value.hidden',
      ),
    ],
    [l10n('tacticalHudSettings.readout.reason'), reasonText(status.reason)],
    [l10n('tacticalHudSettings.readout.lastFrame'), format.fixed(status.frameMs, 2) + ' ms'],
    [l10n('tacticalHudSettings.readout.recentPresents'), format.integer(status.fps) + ' FPS'],
    [l10n('tacticalHudSettings.readout.workingSet'), format.integer(status.memoryMib) + ' MiB'],
  ];
}

function gameWindowText(status: NativeStatus, l10n: Words) {
  if (!status.gameDetected) return runtimeText('Unavailable');
  if (status.minimized) return l10n('tacticalHudSettings.value.minimised');
  return status.focused
    ? l10n('tacticalHudSettings.value.focused')
    : l10n('tacticalHudSettings.value.inactive');
}
