import { useTranslation } from 'react-i18next';
import { keysOf } from '../../../lib/closed-sets';
import type { ReplayFrame } from '../../../lib/tactical-hud/client';
import { hudNoticeCopy, journalEventText } from '../../../lib/tactical-hud/copy';
import { useDisplayFormat } from '../../../localization/use-display-format';
import { Button } from '../../ui/button';
import { Field, Readout } from '../HudControls';
import { useJournalReplay } from './use-journal-replay';

// The scenario names are the ids the desktop runtime replays; these are their catalogue keys.
const replayScenarios = {
  'Flight and missions': 'flightMissions',
  'Mining and signals': 'miningSignals',
  'Surface survey': 'surfaceSurvey',
  'Combat and menus': 'combatMenus',
  'Combat intelligence': 'combatIntelligence',
  'Recovery and rotation': 'recoveryRotation',
} as const;

/** The demonstration journal replay: a scenario, its speed and playback, and what the HUD made of it. */
export function JournalReplay() {
  const { t: l10n } = useTranslation('overlay');
  const replay = useJournalReplay();
  const { scenario, choose, speed, setSpeed, frame, error } = replay;
  return (
    <>
      <h3>{l10n('journalReplay.heading.journalReplayDemo')}</h3>
      <Field label={l10n('journalReplay.label.replayScenario')}>
        <select value={scenario} onChange={(e) => choose(e.target.value)}>
          {keysOf(replayScenarios).map((value) => (
            <option key={value} value={value}>
              {l10n(`journalReplay.scenario.${replayScenarios[value]}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={l10n('journalReplay.label.replaySpeed')}>
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          <option value={1}>{l10n('journalReplay.option.recordedSpeed')}</option>
          <option value={4}>{l10n('journalReplay.option.faster', { rate: 4 })}</option>
          <option value={10}>{l10n('journalReplay.option.faster', { rate: 10 })}</option>
        </select>
      </Field>
      <ReplayActions replay={replay} />
      {error && <small role="alert">{l10n('journalReplay.text.couldNotLoad')}</small>}
      {frame && <ReplayFrameView frame={frame} />}
    </>
  );
}

function ReplayActions({ replay }: { replay: ReturnType<typeof useJournalReplay> }) {
  const { t: l10n } = useTranslation('overlay');
  const { frame, cursor, playing, play, stepTo } = replay;
  return (
    <div className="tactical-hud-actions">
      <Button
        size="sm"
        variant="outline"
        disabled={!frame || frame.cursor === frame.total}
        onClick={() => play(!playing)}
      >
        {playing
          ? l10n('journalReplay.action.pauseReplay')
          : l10n('journalReplay.action.playReplay')}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!frame || frame.cursor !== cursor || frame.cursor === frame.total}
        onClick={() => stepTo(cursor + 1)}
      >
        {l10n('journalReplay.action.stepOneEvent')}
      </Button>
      <Button size="sm" variant="outline" onClick={() => stepTo(0)}>
        {l10n('journalReplay.action.resetReplay')}
      </Button>
    </div>
  );
}

function ReplayFrameView({ frame }: { frame: ReplayFrame }) {
  const { t: l10n } = useTranslation('overlay');
  const format = useDisplayFormat();
  return (
    <>
      <Readout
        values={[
          [
            l10n('journalReplay.label.progress'),
            format.integer(frame.cursor) + ' / ' + format.integer(frame.total),
          ],
          [l10n('journalReplay.label.lastRecord'), frame.last ? journalEventText(frame.last) : '—'],
          [
            l10n('journalReplay.label.invalidRecords'),
            format.integer(frame.view.diagnostics.invalid),
          ],
          [
            l10n('journalReplay.label.duplicates'),
            format.integer(frame.view.diagnostics.outOfOrder),
          ],
        ]}
      />
      {frame.view.history.length > 0 && (
        <ol
          className="tactical-hud-history"
          aria-label={l10n('journalReplay.accessible.replayNotificationHistory')}
        >
          {frame.view.history.map((notice) => (
            <li key={notice.id}>
              {hudNoticeCopy(notice).title}
              <span>
                {notice.suppressed
                  ? l10n('journalReplay.text.visualDeliverySuppressed')
                  : hudNoticeCopy(notice).detail}
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
