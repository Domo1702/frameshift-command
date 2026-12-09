import { memo, useState } from 'react';
import type { ExobiologyKey } from '../../lib/tactical-hud/exobiology';
import { Button } from '../ui/button';
import { ExobiologyCatalogue } from './exobiology/ExobiologyCatalogue';
import { ExobiologyDiagnostics } from './exobiology/ExobiologyDiagnostics';
import { ExobiologyExpeditions } from './exobiology/ExobiologyExpeditions';
import { ExobiologyLedger } from './exobiology/ExobiologyLedger';
import { ExobiologyNavigation, type WaypointDraft } from './exobiology/ExobiologyNavigation';
import { ExobiologyOverview } from './exobiology/ExobiologyOverview';
import { ExobiologyPreferencesView } from './exobiology/ExobiologyPreferencesView';
import { ExobiologySurvey } from './exobiology/ExobiologySurvey';
import type { CatalogueSearch } from './exobiology/use-catalogue-matches';
import { useExobiologyDetail } from './exobiology/use-exobiology-detail';
import { useExobiologyReadout } from './exobiology/use-exobiology-readout';
import { useExobiologyReplay } from './exobiology/use-exobiology-replay';

const tabs = [
  'Overview',
  'Survey',
  'Catalogue',
  'Navigation',
  'Ledger',
  'Expeditions',
  'Preferences',
  'Diagnostics',
] as const;
type Section = (typeof tabs)[number];
const tabLabels = {
  Overview: 'exobiologyIntelligence.tab.overview',
  Survey: 'exobiologyIntelligence.tab.survey',
  Catalogue: 'exobiologyIntelligence.tab.catalogue',
  Navigation: 'exobiologyIntelligence.tab.navigation',
  Ledger: 'exobiologyIntelligence.tab.ledger',
  Expeditions: 'exobiologyIntelligence.tab.expeditions',
  Preferences: 'exobiologyIntelligence.tab.preferences',
  Diagnostics: 'exobiologyIntelligence.tab.diagnostics',
} as const satisfies Record<Section, ExobiologyKey>;

export const ExobiologyIntelligence = memo(function ExobiologyIntelligence({
  openLayout,
}: {
  openLayout: () => void;
}) {
  const { l10n } = useExobiologyReadout();
  const [section, setSection] = useState<Section>('Overview');
  const live = useExobiologyDetail();
  const { data, notice } = live;
  return (
    <>
      <h3>{l10n('exobiologyIntelligence.heading.exobiologyIntelligence')}</h3>
      <div
        className="tactical-hud-actions"
        aria-label={l10n('exobiologyIntelligence.accessible.exobiologyIntelligenceViews')}
      >
        {tabs.map((tab) => (
          <Button
            key={tab}
            size="sm"
            aria-pressed={section === tab}
            variant={section === tab ? 'default' : 'outline'}
            onClick={() => setSection(tab)}
          >
            {l10n(tabLabels[tab])}
          </Button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {!data && <p>{l10n('exobiologyIntelligence.text.connectLiveCommander')}</p>}
      <SectionView section={section} live={live} openLayout={openLayout} />
    </>
  );
});

/**
 * The chosen view. The forms' contents (catalogue search, waypoint, expedition name and choice, replay) belong to the
 * screen, not the view, so they survive a visit to another view.
 */
function SectionView({
  section,
  live,
  openLayout,
}: {
  section: Section;
  live: ReturnType<typeof useExobiologyDetail>;
  openLayout: () => void;
}) {
  const { data, busy, control } = live;
  const details = data?.details;
  const [search, setSearch] = useState<CatalogueSearch>({ filter: '', genus: '' });
  const [waypoint, setWaypoint] = useState<WaypointDraft>({
    name: '',
    latitude: '',
    longitude: '',
  });
  const [expeditionName, setExpeditionName] = useState('');
  const [expeditionId, setExpeditionId] = useState('');
  const replay = useExobiologyReplay(live);
  switch (section) {
    case 'Overview':
      return data && <ExobiologyOverview data={data} openLayout={openLayout} />;
    case 'Survey':
      return details && <ExobiologySurvey bodies={details.bodies} />;
    case 'Catalogue':
      return <ExobiologyCatalogue search={search} change={setSearch} />;
    case 'Navigation':
      return (
        data && (
          <ExobiologyNavigation
            data={data}
            busy={busy}
            control={control}
            waypoint={waypoint}
            setWaypoint={setWaypoint}
          />
        )
      );
    case 'Ledger':
      return (
        data &&
        details && <ExobiologyLedger data={data} details={details} busy={busy} control={control} />
      );
    case 'Expeditions':
      return (
        data &&
        details && (
          <ExobiologyExpeditions
            data={data}
            busy={busy}
            control={control}
            name={expeditionName}
            setName={setExpeditionName}
            selectedId={expeditionId}
            select={setExpeditionId}
          />
        )
      );
    case 'Preferences':
      return (
        details && (
          <ExobiologyPreferencesView
            settings={details.settings}
            busy={busy}
            control={control}
            openLayout={openLayout}
          />
        )
      );
    case 'Diagnostics':
      return <ExobiologyDiagnostics data={data} busy={busy} replay={replay} />;
  }
}
