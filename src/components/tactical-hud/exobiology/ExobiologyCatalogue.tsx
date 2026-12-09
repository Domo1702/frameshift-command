import speciesRules from '../../../../data/exobiology-rules.json';
import { separationReference } from '../../../lib/explorer';
import { Field, Readout } from '../HudControls';
import {
  referenceSpecies,
  useCatalogueMatches,
  type CatalogueSearch,
} from './use-catalogue-matches';
import { useExobiologyReadout } from './use-exobiology-readout';

const environments = new Map(speciesRules.rules.map((rule) => [rule.species, rule]));
const genera = [...new Set(referenceSpecies.map((row) => row.genus))].sort();

/** The biological reference, searchable by name and genus, with payouts, spacing and environments. */
export function ExobiologyCatalogue({
  search,
  change,
}: {
  search: CatalogueSearch;
  change: (search: CatalogueSearch) => void;
}) {
  const { l10n, term } = useExobiologyReadout();
  const matches = useCatalogueMatches(search);
  return (
    <>
      <Field label={l10n('exobiologyIntelligence.label.searchBiologicalReference')}>
        <input
          value={search.filter}
          onChange={(event) => change({ ...search, filter: event.target.value })}
        />
      </Field>
      <Field label={l10n('exobiologyIntelligence.label.genus')}>
        <select
          value={search.genus}
          onChange={(event) => change({ ...search, genus: event.target.value })}
        >
          <option value="">{l10n('exobiologyIntelligence.option.allGenera')}</option>
          {genera.map((key) => (
            <option key={key} value={key}>
              {term('genus', key, key)}
            </option>
          ))}
        </select>
      </Field>
      <p>{l10n('exobiologyIntelligence.text.referenceValuesSpacing')}</p>
      {matches.map((row) => (
        <ReferenceSpecies key={row.id} species={row} />
      ))}
    </>
  );
}

function ReferenceSpecies({ species }: { species: (typeof referenceSpecies)[number] }) {
  const { l10n, term, credits, distance, unavailable } = useExobiologyReadout();
  return (
    <details>
      <summary>{term('species', species.id, species.name)}</summary>
      <Readout
        values={[
          [l10n('exobiologyIntelligence.label.genus'), term('genus', species.genus, species.genus)],
          [l10n('exobiologyIntelligence.reading.basePayoutReference'), credits(species.value)],
          [
            l10n('exobiologyIntelligence.reading.sampleSpacing'),
            distance(separationReference.get(species.genus), 'metric'),
          ],
          [
            l10n('exobiologyIntelligence.reading.referenceEnvironments'),
            environments
              .get(species.id)
              ?.bodies?.map((body) => term('planetClass', body, body))
              .join(', ') || unavailable,
          ],
        ]}
      />
    </details>
  );
}
