import { filterScans, type Scan, type ScanFilter } from '../../../lib/tactical-hud/mining';
import { termSearchText } from '../../../localization/terminology/identity';
import { miningGameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';

/** The scan history search the screen keeps while another view is open. */
export type ScanSearch = ScanFilter & { query: string };

/** The scans matching the search: the words of their place, profile and minerals, in English and the display language. */
export function useScanResults(scans: readonly Scan[], search: ScanSearch) {
  const termLocale = useGameTermLocale();
  const query = termSearchText(search.query);
  return filterScans(scans, search, (scan) => {
    const localized = scan.minerals.map((row) => miningGameLabel(termLocale, row.id, row.name));
    const english = scan.minerals.map((row) => miningGameLabel('en-GB', row.id, row.name));
    const motherlode = scan.motherlode
      ? [
          miningGameLabel(termLocale, scan.motherlode, scan.motherlodeName ?? undefined),
          miningGameLabel('en-GB', scan.motherlode, scan.motherlodeName ?? undefined),
        ]
      : [];
    const text = termSearchText(
      [
        scan.system,
        scan.body,
        scan.profile,
        ...english,
        ...localized,
        ...motherlode,
        ...scan.minerals.map((row) => row.id),
        scan.motherlode,
      ].join(' '),
    );
    return text.includes(query);
  });
}
