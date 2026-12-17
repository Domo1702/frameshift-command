import { useMemo } from 'react';
import { speciesReference } from '../../../lib/explorer';
import { matchesReference } from '../../../lib/tactical-hud/exobiology';
import { englishLocale } from '../../../localization/locale-registry';
import { gameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';

/** The biological reference's species, by name. */
export const referenceSpecies = [...speciesReference.values()].sort((a, b) =>
  a.name.localeCompare(b.name),
);

/** The catalogue search the screen keeps while another view is open. */
export type CatalogueSearch = { filter: string; genus: string };

/** The reference species matching the catalogue search, by their English names or the display language's. */
export function useCatalogueMatches({ filter, genus }: CatalogueSearch) {
  const termLocale = useGameTermLocale();
  return useMemo(
    () =>
      referenceSpecies.filter((item) => {
        // WHY: the reference is English; a commander may also search by the names their language gives.
        const names =
          termLocale === englishLocale
            ? []
            : [
                gameLabel(termLocale, 'species', item.id, item.name),
                gameLabel(termLocale, 'genus', item.genus, item.genus),
              ];
        return matchesReference([item.name, item.genus, ...names], item.genus, filter, genus);
      }),
    [filter, genus, termLocale],
  );
}
