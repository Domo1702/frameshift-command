import type { ExobiologyDetail } from '../../../lib/tactical-hud/exobiology';
import { Readout } from '../HudControls';
import { useExobiologyReadout } from './use-exobiology-readout';

type SurveyBody = ExobiologyDetail['details']['bodies'][number];

/** Each surveyed body: its signals, analysed species, atmosphere, mapping, reported genera and identifications. */
export function ExobiologySurvey({ bodies }: { bodies: readonly SurveyBody[] }) {
  const { l10n } = useExobiologyReadout();
  return (
    <>
      {bodies.length === 0 && <p>{l10n('exobiologyIntelligence.text.waitingForJournal')}</p>}
      {bodies.map((body) => (
        <SurveyedBody key={body.key.address + ':' + body.key.id} body={body} />
      ))}
    </>
  );
}

function SurveyedBody({ body }: { body: SurveyBody }) {
  const { l10n, unreported, term } = useExobiologyReadout();
  return (
    <details>
      <summary>
        {body.body || l10n('exobiologyIntelligence.text.bodyNumber', { id: body.key.id })} ·{' '}
        {body.signals === null
          ? l10n('exobiologyIntelligence.text.signalsUnreported')
          : l10n('exobiologyIntelligence.text.biologicalSignalCount', { count: body.signals })}
      </summary>
      <Readout
        values={[
          [l10n('exobiologyIntelligence.reading.analysedSpecies'), body.analysed],
          [
            l10n('exobiologyIntelligence.reading.atmosphereAtSurvey'),
            body.atmosphere === null
              ? unreported
              : term('atmosphere', body.atmosphere, body.atmosphere),
          ],
          [
            l10n('exobiologyIntelligence.reading.mapping'),
            body.mappedAt ? l10n('exobiologyIntelligence.text.mappedInJournal') : unreported,
          ],
          [
            l10n('exobiologyIntelligence.reading.reportedGenera'),
            body.genera
              ?.map((row) => term('genus', row.Genus, row.Genus_Localised ?? row.Genus))
              .join(', ') || unreported,
          ],
        ]}
      />
      {body.identified.map((row, i) => (
        <p key={i}>
          {row.species === null
            ? l10n('exobiologyIntelligence.text.unknownSpecies')
            : term('species', row.species, row.species)}
          {row.variant ? ' · ' + term('variant', row.variant, row.variant) : ''}
          {row.complete ? l10n('exobiologyIntelligence.text.analysisObserved') : ''}
        </p>
      ))}
    </details>
  );
}
