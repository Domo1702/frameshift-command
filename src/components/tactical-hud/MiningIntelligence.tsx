import type { ParseKeys } from 'i18next';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tripEntries } from '../../lib/tactical-hud/mining';
import { Button } from '../ui/button';
import { MiningCargo } from './mining/MiningCargo';
import { MiningDiagnostics } from './mining/MiningDiagnostics';
import { MiningOverview } from './mining/MiningOverview';
import { MiningProfiles } from './mining/MiningProfiles';
import { MiningScans } from './mining/MiningScans';
import { MiningTrips } from './mining/MiningTrips';
import { useMiningDetail, type MiningLive } from './mining/use-mining-detail';
import { useMiningReplay } from './mining/use-mining-replay';
import type { ScanSearch } from './mining/use-scan-results';

const views = ['Overview', 'Scans', 'Cargo', 'Trips', 'Profiles', 'Diagnostics'] as const;
type View = (typeof views)[number];
const viewLabels = {
  Overview: 'miningIntelligence.tab.overview',
  Scans: 'miningIntelligence.tab.scans',
  Cargo: 'miningIntelligence.tab.cargo',
  Trips: 'miningIntelligence.tab.trips',
  Profiles: 'miningIntelligence.tab.profiles',
  Diagnostics: 'miningIntelligence.tab.diagnostics',
} as const satisfies Record<View, ParseKeys<'mining'>>;

export const MiningIntelligence = memo(function MiningIntelligence({
  openLayout,
}: {
  openLayout: () => void;
}) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const [section, setSection] = useState<View>('Overview');
  const live = useMiningDetail();
  return (
    <>
      <h3>{l10n('miningIntelligence.heading.miningIntelligence')}</h3>
      <div
        className="tactical-hud-actions"
        aria-label={l10n('miningIntelligence.accessible.miningIntelligenceViews')}
      >
        {views.map((view) => (
          <Button
            key={view}
            aria-pressed={section === view}
            variant={section === view ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSection(view)}
          >
            {l10n(viewLabels[view])}
          </Button>
        ))}
      </div>
      {live.message && <p role="status">{live.message}</p>}
      {!live.data && <p>{l10n('miningIntelligence.text.openDesktopApp')}</p>}
      <SectionView section={section} live={live} openLayout={openLayout} />
    </>
  );
});

/**
 * The chosen view. The scan search, the chosen trip and the replay belong to the screen, not the view, so they survive
 * a visit to another view.
 */
function SectionView({
  section,
  live,
  openLayout,
}: {
  section: View;
  live: MiningLive;
  openLayout: () => void;
}) {
  const { data, busy, control } = live;
  const details = data?.details;
  const [search, setSearch] = useState<ScanSearch>({
    query: '',
    mineral: '',
    recommendation: '',
    trip: '',
    order: 'recent',
  });
  const [selectedTrip, setSelectedTrip] = useState('');
  const replay = useMiningReplay(live.setMessage);
  const entries = tripEntries(data);
  const profile = details?.profiles[details.selected];
  switch (section) {
    case 'Overview':
      return (
        data && <MiningOverview data={data} busy={busy} control={control} openLayout={openLayout} />
      );
    case 'Scans':
      return (
        data &&
        details && (
          <MiningScans
            last={data.scan}
            scans={details.scans}
            busy={busy}
            control={control}
            entries={entries}
            search={search}
            change={setSearch}
          />
        )
      );
    case 'Cargo':
      return data && details && <MiningCargo data={data} />;
    case 'Trips':
      return (
        details && (
          <MiningTrips
            entries={entries}
            selected={entries.find((entry) => entry.trip.id === selectedTrip) ?? entries[0]}
            select={setSelectedTrip}
          />
        )
      );
    case 'Profiles':
      return (
        details && profile && <MiningProfiles details={details} profile={profile} live={live} />
      );
    case 'Diagnostics':
      return <MiningDiagnostics details={details} replay={replay} />;
  }
}
