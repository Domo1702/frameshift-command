import { useTranslation } from 'react-i18next';
import {
  gameLabel,
  organicGameLabel,
  useGameTermLocale,
} from '../../localization/terminology/presentation';
import { useJournalGameTerms } from '../../localization/terminology/journal';
import { useState } from 'react';
import { Footprints, Leaf, Maximize2 } from 'lucide-react';
import type { Commander } from '../../lib/types';
import {
  biologicalSignals,
  bodyOrganics,
  known,
  organicValue,
  predictOrganics,
  type ExplorerIndex,
  type Prediction,
  type IndexedBody,
} from '../../lib/explorer';
import { surfaceWindow, trackExobiology } from '../../lib/surface-client';
import { desktop } from '../../lib/bridge';
import { ExplorerPanel, Fact, Note, Status, BodyArt, MiniProgress } from './ExplorerShared';
import { SamplingCompass } from './ExobiologyTracker';
import { StudioModal } from '../studio/StudioModal';
import { biologyBodies, biologyRangeLabel } from '../../lib/exobiology-intelligence';
import { useExplorerText } from '../../lib/use-explorer-text';
import { formatTime } from '../../lib/utils';
import { localizedErrorText } from '../../lib/localized-text';

const surveyStages = {
  FSS: 'explorationTerms.surveyStage.fss',
  DSS: 'explorationTerms.surveyStage.dss',
  Identified: 'explorationTerms.surveyStage.identified',
  Community: 'explorationTerms.surveyStage.community',
  Unsurveyed: 'explorationTerms.surveyStage.unsurveyed',
} as const;
export function ExplorerBiology({
  body,
  bodies,
  index,
  c,
  demo,
  activeId,
  connected,
  species,
  onSpecies,
  onBody,
  onDetails,
  onError,
}: {
  body?: IndexedBody;
  bodies: IndexedBody[];
  index: ExplorerIndex;
  c?: Commander | undefined;
  demo: boolean;
  activeId?: string | null;
  connected: boolean;
  species?: string;
  onSpecies: (id: string) => void;
  onBody: (b: IndexedBody) => void;
  onDetails: (b: IndexedBody) => void;
  onError: (e: string) => void;
}) {
  const { t: l10n, i18n } = useTranslation('exobiology');
  const text = useExplorerText();
  const termLocale = useGameTermLocale();
  /** The species, or the genus when only that is known; never the journal's `$…;` key. */
  const organismName = (p: Prediction) =>
    text.named(p.species) ||
    gameLabel(termLocale, 'genus', p.genus, text.named(p.genus) || undefined);
  const [tracker, setTracker] = useState(false),
    [details, setDetails] = useState<string>();
  const rows = body ? bodyOrganics(index, body) : [];
  const selected = rows.find((r) => r.id === species) || rows.find((r) => !r.complete) || rows[0];
  const gameTerms = useJournalGameTerms([selected?.evidence, ...rows.map((row) => row.evidence)]);
  const predictions = body ? predictOrganics(body, rows, index) : [];
  const biology = body
    ? biologyBodies(
        [body],
        index,
        undefined,
        String(body.explorer_system_key ?? body.system_address),
        true,
      )[0]
    : undefined;
  async function popout() {
    if (!c || !selected) return;
    try {
      await trackExobiology(c.id, demo, selected.id);
      await surfaceWindow('open', 'exobiology');
    } catch (e) {
      onError(localizedErrorText(i18n, e));
    }
  }
  return (
    <>
      <div className="ex-biology-grid">
        <div>
          <ExplorerPanel title={l10n('explorerBiology.title.currentBody')}>
            <label>
              {l10n('explorerBiology.text.selectedBody')}
              <select
                aria-label={l10n('explorerBiology.accessible.exobiologyBody')}
                value={body?.key ?? ''}
                onChange={(e) => {
                  const b = bodies.find((b) => b.key === e.target.value);
                  if (b) onBody(b);
                }}
              >
                <option value="">{l10n('explorerBiology.option.selectRecordedBody')}</option>
                {bodies.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.body || l10n('explorerBiology.option.body', { BodyID: b.BodyID })}
                  </option>
                ))}
              </select>
            </label>
            <div className="ex-body-preview">
              <BodyArt body={body} />
              <div>
                <h3>{body?.body || l10n('explorerBiology.heading.noBodySelected')}</h3>
                <p>
                  {(body?.PlanetClass &&
                    gameLabel(termLocale, 'planetClass', body.PlanetClass, body.PlanetClass)) ||
                    l10n('explorerBiology.text.unknownClass')}
                </p>
              </div>
            </div>
            <Fact
              label={l10n('explorerBiology.label.atmosphere')}
              value={
                gameLabel(termLocale, 'atmosphere', body?.AtmosphereType, body?.Atmosphere) ||
                undefined
              }
            />
            <Fact
              label={l10n('explorerBiology.label.gravity')}
              value={known(
                body?.SurfaceGravity == null ? undefined : body.SurfaceGravity / 9.80665,
                ' G',
              )}
            />
            <Fact
              label={l10n('explorerBiology.label.surfaceTemperature')}
              value={known(body?.SurfaceTemperature, ' K')}
            />
            <Fact
              label={l10n('explorerBiology.label.biologicalSignals')}
              value={known(biologicalSignals(body))}
            />
            <Fact
              label={l10n('explorerBiology.label.surveyEvidence')}
              value={l10n(surveyStages[biology?.surveyStage ?? 'Unsurveyed'])}
            />
            <Fact
              label={l10n('explorerBiology.label.possibleBodyBase')}
              value={
                biology
                  ? `${biologyRangeLabel(biology.valueRange)}${biology.valueRange.incomplete && biology.valueRange.max != null ? '*' : ''}`
                  : l10n('explorerBiology.text.noEstimate')
              }
            />
            <Note>{l10n('explorerBiology.text.possibilitiesNarrowAfter')}</Note>
            <button disabled={!body} onClick={() => body && onDetails(body)}>
              {l10n('explorerBiology.action.openBodyDetails')}
            </button>
          </ExplorerPanel>
          <ExplorerPanel title={l10n('explorerBiology.title.trackedSpecies')}>
            <Leaf size={24} />
            <h3>
              {selected
                ? organicGameLabel(termLocale, selected, gameTerms)
                : l10n('explorerBiology.heading.noJournalRecorded')}
            </h3>
            <Fact
              label={l10n('explorerBiology.label.sampleProgress')}
              value={
                selected?.complete
                  ? '3 / 3 · Analysed'
                  : selected?.progress != null
                    ? `${selected.progress} / 3`
                    : 'Partial / unknown'
              }
            />
            <MiniProgress value={selected?.progress ?? 0} max={3} />
            <Fact
              label={l10n('explorerBiology.label.baseEstimate')}
              value={known(selected ? organicValue(selected) : undefined, ' Cr')}
            />
            <Note>{l10n('explorerBiology.text.genusSignalsAlone')}</Note>
          </ExplorerPanel>
        </div>
        <div>
          <ExplorerPanel
            title={
              tracker
                ? l10n('explorerBiology.title.surfaceTrackerSampling')
                : l10n('explorerBiology.title.exobiologyAssistant')
            }
            actions={
              <button disabled={!selected} onClick={() => setTracker(!tracker)}>
                <Footprints size={15} />
                {tracker
                  ? l10n('explorerBiology.action.showPredictions')
                  : l10n('explorerBiology.action.surfaceTracker')}
              </button>
            }
          >
            {tracker ? (
              <SamplingCompass record={selected} c={c} activeId={activeId} connected={connected} />
            ) : (
              <>
                <div className="ex-landscape">
                  <BodyArt body={body} />
                  <span>{l10n('explorerBiology.text.thematicIllustrationSurface')}</span>
                </div>
                {predictions.map((p) => (
                  <article className="ex-organic" key={p.id}>
                    <Leaf size={21} />
                    <div>
                      <h3>{organismName(p)}</h3>
                      <p>{text.evidence(p)}</p>
                      <small>
                        {l10n('explorationTerms.baseEstimate', { value: known(p.value, ' Cr') })}
                      </small>
                    </div>
                    <div>
                      <Status kind={p.classification === 'CONFIRMED' ? 'good' : 'info'}>
                        {text.classification(p.classification)}
                      </Status>
                      <button onClick={() => setDetails(p.id)}>
                        {l10n('explorerBiology.action.evidence')}
                      </button>
                      {p.record && (
                        <button
                          onClick={() => {
                            if (p.record) onSpecies(p.record.id);
                            setTracker(true);
                          }}
                        >
                          {p.record.complete
                            ? l10n('explorerBiology.action.inspectSampling')
                            : l10n('explorerBiology.action.trackSpecies')}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
                {!body && <Note>{l10n('explorerBiology.text.selectBodyInspect')}</Note>}
              </>
            )}
            <div className="ex-actions">
              <button disabled={!selected} onClick={() => setTracker(true)}>
                <Footprints size={16} />
                {l10n('explorerBiology.action.openSurfaceTracker')}
              </button>
              <button
                disabled={!selected || !desktop}
                title={
                  desktop
                    ? l10n('explorerBiology.title.openCompactNative')
                    : l10n('explorerBiology.title.nativeWindowsApp')
                }
                onClick={() => void popout()}
              >
                <Maximize2 size={16} />
                {l10n('explorerBiology.action.popOutTracker')}
              </button>
            </div>
          </ExplorerPanel>
        </div>
      </div>
      <ExplorerPanel
        title={l10n('explorerBiology.title.biologicalSurvey', { length: rows.length })}
      >
        <div className="ex-table-wrap">
          <table>
            <thead>
              <tr>
                {['Species / variant', 'Samples', 'Status', 'Base est.', 'Evidence', 'Actions'].map(
                  (t) => (
                    <th key={t}>{t}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.id === selected?.id ? 'ex-selected' : ''}>
                  <td>{organicGameLabel(termLocale, r, gameTerms)}</td>
                  <td>
                    {r.progress != null
                      ? `${r.progress} / 3`
                      : l10n('explorerBiology.text.partialUnknown')}
                  </td>
                  <td>
                    <Status kind={r.complete ? 'good' : 'orange'}>
                      {r.complete
                        ? l10n('explorerBiology.text.analysed')
                        : l10n('explorerBiology.text.progress')}
                    </Status>
                  </td>
                  <td>{known(organicValue(r), ' Cr')}</td>
                  <td>
                    {l10n('explorerBiology.message.journal', {
                      value: formatTime(r.last_recorded),
                    })}
                  </td>
                  <td>
                    <button
                      onClick={() => {
                        onSpecies(r.id);
                        setTracker(true);
                      }}
                    >
                      {l10n('explorerBiology.action.track')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Note>{l10n('explorerBiology.text.noScanorganicObservation')}</Note>}
      </ExplorerPanel>
      {details && (
        <StudioModal
          title={l10n('explorerBiology.title.biologicalEvidence')}
          onClose={() => setDetails(undefined)}
        >
          <div className="explorer-operations">
            {predictions
              .filter((p) => p.id === details)
              .map((p) => (
                <article key={p.id}>
                  <h2>{organismName(p)}</h2>
                  <Status>{text.classification(p.classification)}</Status>
                  <p>{text.evidence(p)}</p>
                  <Note>{l10n('explorationTerms.predictionNote')}</Note>
                </article>
              ))}
          </div>
        </StudioModal>
      )}
    </>
  );
}
