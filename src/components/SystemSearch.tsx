import { useEffect, useMemo, useRef, useState, useEffectEvent, useLayoutEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Filter,
  Hexagon,
  MapPin,
  RefreshCw,
  Search,
  Star,
  Wrench,
} from 'lucide-react';
import { command } from '../lib/bridge';
import { materialByName, normalize } from '../lib/catalog';
import type { Commander, JournalRecord, ProviderResult, Page } from '../lib/types';
import { useApp } from '../lib/store';
import { Components } from './Components';
import { openStudioFeature } from '../lib/studio-navigation';
import { LocationArtwork } from './LocationArtwork';
import { StudioModal } from './studio/StudioModal';
import { CandidateSystemName } from './Nearby';
import { openCommodities } from '../lib/market-workspace';
import { coordinates } from '../lib/routes';
import { tradingShip } from '../lib/markets';
import { queuedSpansh } from '../lib/spansh-queue';
import { spanshResults, spanshRows } from '../lib/spansh';
import { rows as sourceRows, text } from '../lib/source-row';
import { engineerPortrait, engineerReferences } from '../lib/engineers';
import { groupEngineers } from '../lib/engineer-distances';
import { hgeRules } from '../lib/intelligence';
import { errorText, formatNumber } from '../lib/utils';
import {
  defaultSearchFilters,
  filterSystems,
  filterServiceSystems,
  localIntelligence,
  localIntelligenceIndex,
  mergeIntelligence,
  mergeStations,
  searchServices,
  stationIntel,
  stationMatches,
  systemArtwork,
  systemIntel,
  systemKey,
  withDistance,
  type BodyIntel,
  type FactionIntel,
  type SearchFilters,
  type StationIntel,
  type SystemIntel,
} from '../lib/system-intelligence';
import {
  destinationId,
  freshSystemSession,
  searchModes,
  systemScope,
  useSystemNavigation,
  useSystemWorkspace,
  type SearchMode,
} from '../lib/system-workspace';
import {
  BodiesPanel,
  BodyDialog,
  FactionDialog,
  FactionsPanel,
  IntelPanel,
  ItineraryDialog,
  Overview,
  ServiceIcons,
  SourceNote,
  StationDialog,
  StationsPanel,
  SystemBanner,
} from './system-search/SystemPanels';
import './system-search/system-search.css';

type Dialog =
  | { kind: 'station'; value: StationIntel }
  | { kind: 'faction'; value: FactionIntel }
  | { kind: 'body'; value: BodyIntel }
  | { kind: 'advanced' }
  | { kind: 'route' };
const unknownSystem = (name: string): SystemIntel => ({
  id: systemKey(name),
  name,
  facts: {},
  origin: { provider: 'Unknown' },
  stations: [],
  bodies: [],
  factions: [],
});
const fields = {
  power: [
    'Any',
    'A. Lavigny-Duval',
    'Aisling Duval',
    'Archon Delaine',
    'Denton Patreus',
    'Edmund Mahon',
    'Felicia Winters',
    'Jerome Archer',
    'Li Yong-Rui',
    'Nakato Kaine',
    'Pranav Antal',
    'Yuri Grom',
    'Zemina Torval',
  ],
  allegiance: ['Any', 'Independent', 'Federation', 'Empire', 'Alliance'],
  economy: [
    'Any',
    'Agriculture',
    'Colony',
    'Extraction',
    'High Tech',
    'Industrial',
    'Military',
    'Refinery',
    'Service',
    'Terraforming',
    'Tourism',
    'None',
  ],
  government: [
    'Any',
    'Anarchy',
    'Communism',
    'Confederacy',
    'Cooperative',
    'Corporate',
    'Democracy',
    'Dictatorship',
    'Feudal',
    'Patronage',
    'Prison',
    'Theocracy',
  ],
  security: ['Any', 'High', 'Medium', 'Low', 'Anarchy', 'Lawless'],
  state: [
    'All',
    'None',
    'Boom',
    'Bust',
    'Outbreak',
    'War',
    'Civil War',
    'Civil Unrest',
    'Election',
    'Expansion',
    'Famine',
    'Investment',
    'Retreat',
    'Lockdown',
    'Civil Liberty',
    'Infrastructure Failure',
  ],
} as const;

export function SystemSearch({
  c,
  demo,
  enabled,
  spanshEnabled,
  legacyMode,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
  spanshEnabled: boolean;
  legacyMode?: SearchMode;
}) {
  const scope = systemScope(c, demo);
  const saved = useSystemWorkspace((s) => s.entries[scope]);
  const session = useMemo(
    () =>
      saved
        ? {
            ...freshSystemSession(),
            ...saved,
            filters: { ...defaultSearchFilters(), ...saved.filters },
          }
        : freshSystemSession(),
    [saved],
  );
  const { filters, mode } = session;
  const update = (change: Partial<typeof session>) =>
    useSystemWorkspace.getState().update(scope, change);
  const filter = (change: Partial<SearchFilters>) =>
    useSystemWorkspace.getState().filter(scope, change);
  const navigationRequest = useSystemNavigation((s) => s.request);
  const [moduleId, setModuleId] = useState<string>();
  const [returnTo, setReturnTo] = useState<Page>();
  const [requestedStation, setRequestedStation] = useState<string>();
  const [dialog, setDialog] = useState<Dialog>();
  const [notice, setNotice] = useState('');
  const [queryError, setQueryError] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [pending, setPending] = useState<string>();
  const [detailsBusy, setDetailsBusy] = useState(false);
  const [refreshDetail, setRefreshDetail] = useState(0);
  const [refreshTarget, setRefreshTarget] = useState('');
  const [resultPage, setResultPage] = useState(0);
  const abort = useRef<AbortController | undefined>(undefined);
  const queryClient = useQueryClient();
  const context = JSON.stringify([scope, mode, filters, enabled, spanshEnabled, demo]);
  const currentContext = useRef(context);
  useLayoutEffect(() => {
    currentContext.current = context;
  }, [context]);
  const busy = pending === context;
  const reference = filters.reference.trim() || c?.system?.StarSystem || '';
  const referenceUsed = session.lastSearch?.reference || reference;
  const localIndex = useMemo(() => localIntelligenceIndex(c), [c]);
  const local = useMemo(() => [...localIndex.values()], [localIndex]);
  const origin =
    localIndex.get(systemKey(referenceUsed))?.coords ??
    session.details[systemKey(referenceUsed)]?.coords ??
    null;
  const hasSearch = !!session.lastSearch;
  const initialRows = useMemo(
    () =>
      hasSearch
        ? []
        : filterSystems(
            local,
            { ...defaultSearchFilters(), radius: filters.radius },
            reference,
            localIndex.get(systemKey(reference))?.coords ?? null,
          ),
    [hasSearch, local, localIndex, filters.radius, reference],
  );
  const rows = session.lastSearch ? session.results : initialRows;
  const selectedName = session.lastSearch
    ? (session.selected ?? rows[0]?.name ?? '')
    : session.selected || rows[0]?.name || c?.system?.StarSystem || '';
  const base =
    session.details[systemKey(selectedName)] ??
    rows.find((s) => systemKey(s.name) === systemKey(selectedName)) ??
    local.find((s) => systemKey(s.name) === systemKey(selectedName)) ??
    unknownSystem(selectedName);
  const merged = withDistance(
    mergeIntelligence(base, {}, localIntelligence(c, selectedName)),
    origin,
    referenceUsed,
  );
  // A community report shown while external lookups are off or failing is a cached copy.
  const selected =
    !['Journal', 'Simulated', 'Unknown'].includes(merged.origin.provider) &&
    (!enabled || filters.localOnly || detailsError)
      ? { ...merged, origin: { ...merged.origin, cached: true } }
      : merged;
  const validSelected = !!selected.name && selected.origin.provider !== 'Unknown';
  const detailSerial = refreshTarget === selectedName ? refreshDetail : 0;

  // Requests from other screens are applied once, when they arrive.
  const openLegacyMode = useEffectEvent((next: SearchMode) => {
    update({ mode: next });
    if (next === 'Stations & Services') filter({ services: ['materialtrader'] });
    useApp.getState().setPage('Live Galaxy');
  });
  useEffect(() => {
    if (legacyMode) openLegacyMode(legacyMode);
  }, [legacyMode]);
  const openNavigation = useEffectEvent((navigation: NonNullable<typeof navigationRequest>) => {
    update({
      mode: navigation.mode,
      ...(navigation.system ? { selected: navigation.system } : {}),
    });
    if (navigation.system)
      filter(
        navigation.mode === 'Systems'
          ? { name: navigation.system }
          : { reference: navigation.system },
      );
    if (navigation.services) filter({ services: navigation.services });
    if (navigation.moduleId)
      filter({
        pad:
          tradingShip(c).pad === 'Unknown' ? 'Any' : (tradingShip(c).pad as SearchFilters['pad']),
      });
    useSystemNavigation.setState({ request: undefined });
  });
  // The request's module, return page and station are this screen's own state; they follow the request here.
  const [shownRequest, setShownRequest] = useState<typeof navigationRequest>();
  if (
    navigationRequest &&
    navigationRequest.scope === scope &&
    navigationRequest !== shownRequest
  ) {
    setShownRequest(navigationRequest);
    if (navigationRequest.moduleId) setModuleId(navigationRequest.moduleId);
    setReturnTo(navigationRequest.returnTo);
    setRequestedStation(navigationRequest.station);
  }
  useEffect(() => {
    if (navigationRequest && navigationRequest.scope === scope) openNavigation(navigationRequest);
  }, [navigationRequest, scope]);
  useEffect(() => () => abort.current?.abort(), [context]);
  // A different selection (or a refresh) closes the dialog and starts looking up its details.
  const fetchDetails = !!selectedName && enabled && !demo && !filters.localOnly;
  const detailsKey = JSON.stringify([
    scope,
    selectedName,
    enabled,
    demo,
    filters.localOnly,
    detailSerial,
  ]);
  const [shownDetails, setShownDetails] = useState(detailsKey);
  if (shownDetails !== detailsKey) {
    setShownDetails(detailsKey);
    setDialog(undefined);
    setDetailsError('');
    setDetailsBusy(fetchDetails);
  }
  // Applies looked-up details when they arrive, if that system is still the one selected.
  const applyDetails = useEffectEvent(
    (
      forScope: string,
      forName: string,
      reports: Partial<Record<'system' | 'stations' | 'factions' | 'bodies', ProviderResult>>,
      errors: string[],
    ) => {
      if (scope !== forScope || selectedName !== forName) return;
      const latest =
        useSystemWorkspace.getState().entries[scope]?.details[systemKey(selectedName)] ?? base;
      const merged = mergeIntelligence(latest, reports, localIntelligence(c, selectedName));
      if (Object.keys(reports).length) useSystemWorkspace.getState().cache(scope, merged);
      setDetailsError(errors.join(' · '));
      setDetailsBusy(false);
    },
  );
  useEffect(() => {
    if (!fetchDetails) return;
    let active = true;
    const kinds = ['system', 'stations', 'factions', 'bodies'] as const;
    void Promise.allSettled(
      kinds.map((kind) =>
        queryClient.fetchQuery({
          queryKey: ['system-intelligence', scope, kind, selectedName, detailSerial],
          staleTime: 6 * 3600000,
          queryFn: async () => {
            const report = await command<ProviderResult>('query_galaxy', {
              kind,
              system: selectedName,
              refresh: detailSerial > 0,
              radius: 100,
            });
            if (systemKey(text(report.data.name) ?? '') !== systemKey(selectedName))
              throw Error(`Mismatched ${kind} response discarded`);
            return report;
          },
        }),
      ),
    ).then((results) => {
      if (!active) return;
      const reports: Partial<Record<(typeof kinds)[number], ProviderResult>> = {};
      const errors: string[] = [];
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') reports[kinds[i]] = r.value;
        else errors.push(`${kinds[i]}: ${errorText(r.reason)}`);
      });
      applyDetails(scope, selectedName, reports, errors);
    });
    return () => {
      active = false;
    };
  }, [fetchDetails, scope, selectedName, detailSerial, queryClient]);
  // A station another screen asked for opens once the selected system lists it.
  if (requestedStation) {
    const station = selected.stations.find(
      (s) => systemKey(s.name) === systemKey(requestedStation),
    );
    if (station) {
      setDialog({ kind: 'station', value: station });
      setRequestedStation(undefined);
    }
  }

  function switchMode(value: SearchMode) {
    update({ mode: value });
    setQueryError('');
    setNotice('');
    setResultPage(0);
  }
  async function search(page = 0, refresh = false) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const ticket = context;
    const f = structuredClone(filters);
    const ref = reference;
    setQueryError('');
    setNotice('');
    setPending(ticket);
    setDialog(undefined);
    try {
      if (!ref) throw Error('Enter a reference system or connect a journal location.');
      if (!Number.isInteger(f.radius) || f.radius < 1 || f.radius > 100)
        throw Error('System searches support 1–100 LY. HGE and Mining retain their own ranges.');
      if (
        [f.minPopulation, f.maxPopulation].some(
          (v) => v !== '' && (!Number.isSafeInteger(Number(v)) || Number(v) < 0),
        ) ||
        (f.minPopulation && f.maxPopulation && Number(f.minPopulation) > Number(f.maxPopulation))
      )
        throw Error('Enter a valid population range.');
      let candidates = [...local];
      let report: ProviderResult | undefined;
      let count = 0;
      let coverage = 'Local journal and saved workspace records only';
      let point =
        localIndex.get(systemKey(ref))?.coords ?? session.details[systemKey(ref)]?.coords ?? null;
      const external = !demo && !f.localOnly;
      if (external && f.name.trim() && enabled && mode === 'Systems') {
        const exact = await command<ProviderResult>('query_galaxy', {
          kind: 'system',
          system: f.name.trim(),
          radius: 100,
          refresh,
        });
        if (systemKey(text(exact.data.name) ?? '') !== systemKey(f.name))
          throw Error('Exact lookup returned a different system; result discarded.');
        const parsed = systemIntel(exact.data, exact);
        if (parsed) candidates = [mergeIntelligence(parsed, {}, localIntelligence(c, parsed.name))];
        if (f.services.length || f.pad !== 'Any' || f.state !== 'All' || f.excludePlanetary) {
          const stationReport = await command<ProviderResult>('query_galaxy', {
            kind: 'stations',
            system: exact.data.name,
            radius: 100,
            refresh,
          });
          const factionReport =
            f.state !== 'All'
              ? await command<ProviderResult>('query_galaxy', {
                  kind: 'factions',
                  system: exact.data.name,
                  radius: 100,
                  refresh,
                })
              : undefined;
          candidates = candidates.map((r) =>
            mergeIntelligence(
              r,
              { stations: stationReport, ...(factionReport ? { factions: factionReport } : {}) },
              localIntelligence(c, r.name),
            ),
          );
        }
        if (!point && systemKey(ref) === systemKey(f.name)) point = candidates[0]?.coords ?? null;
        coverage = 'Exact EDSM system lookup';
        count = candidates.length;
      } else if (external && spanshEnabled) {
        const serviceMode = mode === 'Stations & Services';
        const searchQuery = {
          kind: serviceMode ? 'services' : 'intelligence',
          system: ref,
          radius: f.radius,
          name: f.name.trim(),
          allegiance: f.allegiance === 'Any' ? '' : f.allegiance,
          economy: f.economy === 'Any' ? '' : f.economy,
          government: f.government === 'Any' ? '' : f.government,
          security: serviceMode ? '' : f.security === 'Any' ? '' : f.security,
          power: f.power === 'Any' ? '' : f.power,
          services: f.services,
          service_match: f.serviceMatch,
          pad: f.pad,
          exclude_planetary: serviceMode && f.excludePlanetary,
          state: serviceMode ? 'All' : f.state,
          ...(!serviceMode && f.permit !== 'Any' ? { permit: f.permit === 'Required' } : {}),
          ...(f.minPopulation ? { population_min: Number(f.minPopulation) } : {}),
          ...(f.maxPopulation ? { population_max: Number(f.maxPopulation) } : {}),
          page,
        };
        try {
          report = await queuedSpansh(searchQuery, controller.signal, refresh);
        } catch (error) {
          controller.signal.throwIfAborted();
          if (serviceMode || !enabled) throw error;
          const fallback = await command<ProviderResult>('query_galaxy', {
            kind: 'nearby',
            system: ref,
            radius: f.radius,
            refresh,
          });
          const results = Array.isArray(fallback.data) ? fallback.data : [];
          report = { ...fallback, data: { results, count: results.length, page: 0 } };
          controller.signal.throwIfAborted();
          if (currentContext.current !== ticket) return;
          setQueryError(`Spansh unavailable; EDSM sphere fallback. ${errorText(error)}`);
        }
        point = point ?? coordinates(report.data.reference);
        if (serviceMode) {
          const systems = new Map<string, SystemIntel>();
          for (const row of spanshRows(report)) {
            const station = stationIntel(row, row.system_name ?? '', report);
            if (!station || !stationMatches(station, f)) continue;
            const k = systemKey(station.system);
            const system =
              systems.get(k) ??
              systemIntel(
                {
                  name: station.system,
                  id64: row.system_id64,
                  distance: row.distance,
                  population: row.system_population,
                  primary_economy: row.system_primary_economy,
                  power: row.system_power,
                  updated_at: row.updated_at,
                },
                report,
              )!;
            system.stations = mergeStations(system.stations, [station]);
            systems.set(k, system);
          }
          candidates = [...systems.values()];
        } else
          // Spansh system rows, or EDSM's when Spansh was unavailable.
          candidates = sourceRows(report.data.results).flatMap((row) => {
            const r = systemIntel(row, report);
            return r ? [r] : [];
          });
        count = spanshResults(report)?.count ?? candidates.length;
        coverage =
          report.provider === 'Spansh'
            ? `Spansh page ${page + 1}: up to 50 ${serviceMode ? 'station' : 'system'} reports; filters and sorting apply within this page${f.serviceMatch === 'any' ? ' · ANY services matched within page' : ''}`
            : 'EDSM sphere fallback · filters apply to returned known records only';
      } else if (external && enabled && !f.name.trim() && mode === 'Systems') {
        report = await command<ProviderResult>('query_galaxy', {
          kind: 'nearby',
          system: ref,
          radius: f.radius,
          refresh,
        });
        candidates = (Array.isArray(report.data) ? report.data : []).flatMap(
          (row: JournalRecord) => {
            const r = systemIntel(row, report);
            return r ? [r] : [];
          },
        );
        count = candidates.length;
        coverage = 'EDSM sphere records · filters apply only to returned records';
      } else if (external && enabled && mode === 'Stations & Services') {
        const [system, stations] = await Promise.all([
          command<ProviderResult>('query_galaxy', {
            kind: 'system',
            system: ref,
            radius: 100,
            refresh,
          }),
          command<ProviderResult>('query_galaxy', {
            kind: 'stations',
            system: ref,
            radius: 100,
            refresh,
          }),
        ]);
        const parsed = systemIntel(system.data, system);
        candidates = parsed
          ? [mergeIntelligence(parsed, { stations }, localIntelligence(c, ref))]
          : [];
        coverage = 'EDSM stations in reference system only; nearby station search requires Spansh';
        count = candidates.length;
      } else {
        candidates = [
          ...local,
          ...Object.values(session.details)
            .filter((r) => !local.some((l) => systemKey(l.name) === systemKey(r.name)))
            .map((r) => ({ ...r, origin: { ...r.origin, cached: true } })),
        ];
        if (!f.localOnly)
          coverage += demo ? ' · Replay: no external requests' : ' · Providers disabled';
        count = candidates.length;
      }
      candidates = candidates.map((record) =>
        mergeIntelligence(record, {}, localIntelligence(c, record.name)),
      );
      if (!point && external && enabled) {
        try {
          const r = await command<ProviderResult>('query_galaxy', {
            kind: 'system',
            system: ref,
            radius: 100,
            refresh: false,
          });
          const system = systemIntel(r.data, r);
          if (system) {
            point = system.coords ?? null;
            useSystemWorkspace.getState().cache(scope, system);
          }
        } catch {
          coverage += ' · Reference coordinates unavailable';
        }
      }
      const effective =
        mode === 'Stations & Services'
          ? {
              ...f,
              allegiance: 'Any',
              economy: 'Any',
              government: 'Any',
              security: 'Any',
              permit: 'Any' as const,
              state: 'All',
            }
          : f;
      const matches: SystemIntel[] =
        mode === 'Stations & Services'
          ? filterServiceSystems(candidates, f, ref, point)
          : filterSystems(candidates, effective, ref, point);
      if (f.name && candidates.length === 1 && candidates[0].distance == null && !point) {
        coverage += ' · Distance/radius could not be verified';
      }
      if (controller.signal.aborted || currentContext.current !== ticket) return;
      update({
        results: matches,
        lastSearch: { reference: ref, page, count, coverage },
        selected: matches[0]?.name ?? '',
      });
      setResultPage(0);
      setNotice(
        matches.length
          ? ''
          : 'No matching records in the supported search scope. Unknown fields do not satisfy requested filters.',
      );
    } catch (e) {
      if (!controller.signal.aborted && currentContext.current === ticket) {
        setQueryError(errorText(e));
        const fallback = [
          ...local,
          ...Object.values(session.details)
            .filter((r) => !local.some((l) => systemKey(l.name) === systemKey(r.name)))
            .map((r) => ({ ...r, origin: { ...r.origin, cached: true } })),
        ];
        const point =
          localIndex.get(systemKey(ref))?.coords ?? session.details[systemKey(ref)]?.coords ?? null;
        const results =
          mode === 'Stations & Services'
            ? filterServiceSystems(fallback, f, ref, point)
            : filterSystems(fallback, f, ref, point);
        update({
          results,
          selected: results[0]?.name ?? '',
          lastSearch: {
            reference: ref,
            page: 0,
            count: fallback.length,
            coverage: 'Provider unavailable · matching local / cached workspace records only',
          },
        });
      }
    } finally {
      if (currentContext.current === ticket) setPending(undefined);
    }
  }

  function bookmark(station?: StationIntel) {
    if (!validSelected) return;
    useSystemWorkspace.getState().bookmark(scope, selected, station);
    setNotice('Destination saved locally for this Commander.');
  }
  function addRoute(station?: StationIntel) {
    useSystemWorkspace.getState().route(scope, selected, station);
    setDialog({ kind: 'route' });
  }
  function outfitting(system = selected.name) {
    filter({ reference: system });
    update({ mode: 'Outfitting' });
    setDialog(undefined);
  }
  function hge(faction?: FactionIntel) {
    const rule = hgeRules.find(
      (r) =>
        r.allegiances.includes(faction?.allegiance ?? '') &&
        r.states.includes(faction?.state ?? ''),
    );
    useApp.setState((s) => ({
      hgeMaterial: rule?.material,
      discoveryRequest: {
        scope,
        serial: (s.discoveryRequest?.serial ?? 0) + 1,
        page: 'HGE Finder',
        system: selected.name,
        material: rule?.material,
        confirmed: false,
      },
      page: 'HGE Finder',
    }));
  }
  function mining(body?: BodyIntel) {
    useApp.setState((s) => ({
      discoveryRequest: {
        scope,
        serial: (s.discoveryRequest?.serial ?? 0) + 1,
        page: 'Mining',
        system: selected.name,
        body: body?.name,
        prospect: !!body?.rings?.length,
        confirmed: false,
      },
      page: 'Mining',
    }));
  }
  const nearest = groupEngineers(
    c
      ? {
          ...c,
          system: {
            StarSystem: selected.name,
            ...(selected.coords ? { StarPos: selected.coords } : {}),
          },
        }
      : undefined,
    engineerReferences,
    (e) => e.name,
  ).flatMap((g) => g.rows)[0];
  const savedSystem = session.destinations.some((d) => d.id === destinationId(selected.name));
  const visibleRows = [...rows].sort((a, b) =>
    filters.sort === 'name'
      ? a.name.localeCompare(b.name)
      : filters.sort === 'population'
        ? Number(b.facts.Population?.value ?? -1) - Number(a.facts.Population?.value ?? -1)
        : (a.distance ?? Infinity) - (b.distance ?? Infinity),
  );
  const shown = visibleRows.slice(resultPage * 20, resultPage * 20 + 20);
  const savedMatches = session.destinations.filter((d) =>
    `${d.system} ${d.station ?? ''} ${d.note}`.toLowerCase().includes(filters.name.toLowerCase()),
  );
  const selectedStation =
    dialog?.kind === 'station'
      ? (selected.stations.find((s) => s.id === dialog.value.id) ?? dialog.value)
      : undefined;
  const modalSystem =
    selectedStation && systemKey(selectedStation.system) !== systemKey(selected.name)
      ? {
          ...unknownSystem(selectedStation.system),
          origin: selectedStation.origin,
          stations: [selectedStation],
        }
      : selected;

  return (
    <div className="sys-console">
      <header className="sys-page-heading">
        <Hexagon size={30} />
        <div>
          <h1>System Search</h1>
          <p>Find systems, stations, services and local intelligence across the galaxy.</p>
        </div>
        <label>
          Search mode
          <select
            aria-label="System Search workflow"
            value={mode}
            onChange={(e) => switchMode(e.target.value as SearchMode)}
          >
            {searchModes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </header>
      <form
        className="sys-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === 'Systems' || mode === 'Stations & Services') void search();
        }}
        data-mode={mode}
      >
        {mode !== 'Outfitting' && (
          <label className="sys-name-field">
            {mode === 'Saved Destinations'
              ? 'Filter saved destinations'
              : 'Search systems (exact name with EDSM)'}
            <div>
              <Search size={17} />
              <input
                aria-label="Search systems"
                value={filters.name}
                onChange={(e) => filter({ name: e.target.value })}
                placeholder="Shinrarta Dezhra, Sol, HIP 11241"
                maxLength={200}
              />
            </div>
          </label>
        )}
        {mode !== 'Saved Destinations' && (
          <>
            <label>
              Reference system
              <input
                aria-label="System Search reference system"
                placeholder={c?.system?.StarSystem ?? 'System name'}
                value={filters.reference}
                onChange={(e) => filter({ reference: e.target.value })}
                maxLength={200}
              />
            </label>
            <label>
              Search radius
              <select
                aria-label="System Search radius"
                value={filters.radius}
                onChange={(e) => filter({ radius: Number(e.target.value) })}
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} LY
                  </option>
                ))}
              </select>
            </label>
            {mode !== 'Outfitting' && (
              <>
                <label>
                  Allegiance
                  <select
                    aria-label="System allegiance"
                    value={filters.allegiance}
                    onChange={(e) => filter({ allegiance: e.target.value })}
                  >
                    {fields.allegiance.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Economy
                  <select
                    aria-label="System economy"
                    value={filters.economy}
                    onChange={(e) => filter({ economy: e.target.value })}
                  >
                    {fields.economy.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <details className="sys-services-menu">
                  <summary>
                    <Wrench size={16} />
                    Services · {filters.services.length || 'All'}
                  </summary>
                  <div>
                    <label>
                      Match
                      <select
                        aria-label="Service matching"
                        value={filters.serviceMatch}
                        onChange={(e) => filter({ serviceMatch: e.target.value as 'all' | 'any' })}
                      >
                        <option value="all">ALL services at one station</option>
                        <option value="any">ANY service · bounded page</option>
                      </select>
                    </label>
                    {searchServices.map((s) => (
                      <label
                        className="sys-check"
                        key={s.id}
                        title={
                          mode === 'Systems' && ['raw', 'manufactured', 'encoded'].includes(s.id)
                            ? 'Select Stations & Services for trader subtypes'
                            : undefined
                        }
                      >
                        <input
                          type="checkbox"
                          disabled={
                            mode === 'Systems' && ['raw', 'manufactured', 'encoded'].includes(s.id)
                          }
                          checked={filters.services.includes(s.id)}
                          onChange={(e) =>
                            filter({
                              services: e.target.checked
                                ? [...filters.services, s.id]
                                : filters.services.filter((v) => v !== s.id),
                            })
                          }
                        />
                        {s.label}
                      </label>
                    ))}
                  </div>
                </details>
              </>
            )}
            <label>
              Landing pad
              <select
                aria-label="System Search landing pad"
                value={filters.pad}
                onChange={(e) => filter({ pad: e.target.value as SearchFilters['pad'] })}
              >
                {['Any', 'S', 'M', 'L'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {mode !== 'Outfitting' && (
              <button type="submit" className="sys-primary" disabled={busy}>
                <Search size={17} />
                {busy
                  ? 'Searching…'
                  : mode === 'Stations & Services'
                    ? 'Search Stations'
                    : 'Search Systems'}
              </button>
            )}
          </>
        )}
        <div className="sys-toolbar-secondary">
          {mode !== 'Saved Destinations' && (
            <>
              {mode !== 'Outfitting' && (
                <button type="button" onClick={() => setDialog({ kind: 'advanced' })}>
                  <Filter size={14} />
                  Advanced Filters
                </button>
              )}
              <label className="sys-check">
                <input
                  type="checkbox"
                  checked={filters.localOnly}
                  onChange={(e) => filter({ localOnly: e.target.checked })}
                />
                Local / saved records only
              </label>
              {mode !== 'Outfitting' && (
                <button
                  type="button"
                  disabled={busy || !session.lastSearch}
                  onClick={() => void search(session.lastSearch?.page ?? 0, true)}
                >
                  <RefreshCw size={14} />
                  Refresh
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => {
              filter(defaultSearchFilters());
              setModuleId(undefined);
            }}
          >
            {mode === 'Outfitting' ? 'Reset search scope' : 'Clear filters'}
          </button>
          {returnTo && (
            <button type="button" onClick={() => useApp.getState().setPage(returnTo)}>
              <ArrowLeft size={14} />
              Return to {returnTo}
            </button>
          )}
        </div>
      </form>
      {demo && (
        <p className="sys-notice">
          Simulated replay · external searches are disabled. Only this replay's records and
          destinations are shown.
        </p>
      )}
      {!demo && !enabled && !spanshEnabled && (
        <p className="sys-notice">
          Providers are off. Journal and saved workspace records remain available offline. Enable
          EDSM or Spansh in Settings for community lookups.
        </p>
      )}
      {queryError && (
        <p role="alert" className="sys-error">
          {queryError}
        </p>
      )}
      {notice && (
        <p role="status" className="sys-notice">
          {notice}
        </p>
      )}
      {mode === 'Outfitting' ? (
        <Components
          c={c}
          demo={demo}
          enabled={spanshEnabled && !filters.localOnly}
          integrated
          reference={reference}
          radius={filters.radius}
          pad={filters.pad}
          initialModuleId={moduleId}
          onStation={(s) => {
            const record = session.details[systemKey(s.system)] ?? {
              ...unknownSystem(s.system),
              origin: s.origin,
            };
            useSystemWorkspace
              .getState()
              .cache(scope, { ...record, stations: mergeStations(record.stations, [s]) });
            update({ selected: s.system });
            setRequestedStation(s.name);
            setDialog({ kind: 'station', value: s });
          }}
        />
      ) : (
        <div className="sys-workspace">
          <IntelPanel
            title={mode === 'Saved Destinations' ? 'Saved Destinations' : 'Search Results'}
            extra={
              <small>
                {mode === 'Saved Destinations' ? savedMatches.length : visibleRows.length}{' '}
                {mode === 'Saved Destinations' ? 'saved' : 'on page'}
              </small>
            }
            className="sys-results"
          >
            <label className="sys-sort">
              Sort by
              <select
                aria-label="System result sort"
                value={filters.sort}
                onChange={(e) => filter({ sort: e.target.value as SearchFilters['sort'] })}
              >
                <option value="distance">Distance (nearest)</option>
                <option value="name">Name (A–Z)</option>
                <option value="population">Population</option>
              </select>
            </label>
            <div className="sys-result-scroll" aria-busy={busy}>
              {mode === 'Saved Destinations'
                ? savedMatches.map((d) => (
                    <article
                      className={`sys-saved-row ${systemKey(d.system) === systemKey(selectedName) ? 'selected' : ''}`}
                      key={d.id}
                    >
                      <button
                        onClick={() => {
                          useSystemWorkspace.getState().cache(scope, d.record);
                          update({ selected: d.system });
                          if (d.stationRecord)
                            setDialog({ kind: 'station', value: d.stationRecord });
                        }}
                      >
                        <LocationArtwork src={systemArtwork(d.system)} />
                        <span>
                          <strong>{d.station ?? d.system}</strong>
                          <small>{d.system} · Saved locally</small>
                        </span>
                      </button>
                      <label>
                        Local note
                        <input
                          aria-label={`Note for ${d.station ?? d.system}`}
                          value={d.note}
                          maxLength={500}
                          onChange={(e) =>
                            useSystemWorkspace.getState().note(scope, d.id, e.target.value)
                          }
                        />
                      </label>
                      <div>
                        <CandidateSystemName name={d.system} compact />
                        <button
                          onClick={() => {
                            useSystemWorkspace.getState().route(scope, d.record, d.stationRecord);
                            setDialog({ kind: 'route' });
                          }}
                        >
                          Add to Route
                        </button>
                        <button
                          aria-label={`Remove saved ${d.station ?? d.system}`}
                          onClick={() => useSystemWorkspace.getState().remove(scope, d.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </article>
                  ))
                : shown.map((s) => (
                    <button
                      key={systemKey(s.name)}
                      className={`sys-result ${systemKey(s.name) === systemKey(selectedName) ? 'selected' : ''}`}
                      aria-label={`Inspect system ${s.name}`}
                      aria-pressed={systemKey(s.name) === systemKey(selectedName)}
                      onClick={() => update({ selected: s.name })}
                    >
                      <LocationArtwork src={systemArtwork(s.name)} />
                      <span>
                        <span className="sys-result-title">
                          <strong>{s.name}</strong>
                          <small>
                            {s.distance == null ? 'Unknown' : `${formatNumber(s.distance)} LY`}
                          </small>
                        </span>
                        <span>
                          {String(s.facts['Primary economy']?.value ?? 'Economy unknown')} ·{' '}
                          {String(s.facts.Security?.value ?? 'Security unknown')}
                        </span>
                        <small>{String(s.facts.Allegiance?.value ?? 'Allegiance unknown')}</small>
                        {s.stations[0] && <ServiceIcons station={s.stations[0]} />}
                        <small>
                          {s.origin.provider} · {s.origin.cached ? 'Cached report' : 'Known record'}
                        </small>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  ))}
              {!busy && !(mode === 'Saved Destinations' ? savedMatches.length : shown.length) && (
                <p className="sys-empty">
                  No records match. Search another system or adjust the supported filters.
                </p>
              )}
              {busy && <p role="status">Searching supported records…</p>}
            </div>
            {mode !== 'Saved Destinations' && (
              <div className="sys-pagination">
                <button
                  aria-label="Previous result rows"
                  disabled={!resultPage}
                  onClick={() => setResultPage((n) => n - 1)}
                >
                  ‹
                </button>
                <small>
                  Rows {visibleRows.length ? resultPage * 20 + 1 : 0}–
                  {Math.min((resultPage + 1) * 20, visibleRows.length)}
                </small>
                <button
                  aria-label="Next result rows"
                  disabled={(resultPage + 1) * 20 >= visibleRows.length}
                  onClick={() => setResultPage((n) => n + 1)}
                >
                  ›
                </button>
                {session.lastSearch?.coverage.startsWith('Spansh') && (
                  <>
                    <button
                      disabled={busy || session.lastSearch.page === 0}
                      onClick={() => void search((session.lastSearch?.page ?? 0) - 1)}
                    >
                      Previous 50
                    </button>
                    <button
                      disabled={
                        busy ||
                        session.lastSearch.page >= 19 ||
                        (session.lastSearch.page + 1) * 50 >= session.lastSearch.count
                      }
                      onClick={() => void search((session.lastSearch?.page ?? 0) + 1)}
                    >
                      Next 50
                    </button>
                  </>
                )}
              </div>
            )}
          </IntelPanel>
          <div className="sys-intelligence" aria-busy={detailsBusy || busy}>
            {busy ? (
              <div className="sys-empty">
                Searching… Selected details will update with the new result set.
              </div>
            ) : selected.name ? (
              <>
                <SystemBanner
                  system={selected}
                  bookmarked={savedSystem}
                  onBookmark={() => bookmark()}
                />
                <div className="sys-details-status">
                  <SourceNote origin={selected.origin} />
                  <button
                    aria-label="Refresh selected system"
                    disabled={!enabled || demo || detailsBusy}
                    onClick={() => {
                      setRefreshTarget(selectedName);
                      setRefreshDetail((n) => n + 1);
                    }}
                  >
                    <RefreshCw size={14} />
                    {detailsBusy ? 'Loading…' : 'Refresh'}
                  </button>
                </div>
                {detailsError && (
                  <details className="sys-provider-errors">
                    <summary>Some intelligence is unavailable · known records retained</summary>
                    <p role="alert">{detailsError}</p>
                  </details>
                )}
                {requestedStation && !detailsBusy && (
                  <p className="sys-notice">
                    No matching station record for {requestedStation}; no details inferred.
                  </p>
                )}
                <div className="sys-detail-grid">
                  <Overview system={selected} />
                  <StationsPanel
                    system={selected}
                    onStation={(s) => setDialog({ kind: 'station', value: s })}
                  />
                  <FactionsPanel
                    system={selected}
                    onFaction={(f) => setDialog({ kind: 'faction', value: f })}
                  />
                  <BodiesPanel
                    system={selected}
                    onBody={(b) => setDialog({ kind: 'body', value: b })}
                  />
                </div>
                <IntelPanel title="Quick Links / Nearby Support">
                  <div className="sys-support">
                    {nearest?.distance != null ? (
                      <button
                        title="Bundled engineer reference; distance from selected system"
                        onClick={() => {
                          openStudioFeature('Engineers', c?.id ?? '', demo, {
                            engineer: nearest.name,
                          });
                        }}
                      >
                        {engineerPortrait(nearest.name)?.local && (
                          <img src={engineerPortrait(nearest.name)!.local} alt="" />
                        )}
                        <span>
                          <small>Closest known engineer</small>
                          <strong>{nearest.name}</strong>
                          <small>
                            {nearest.system} · {formatNumber(nearest.distance)} LY
                          </small>
                        </span>
                      </button>
                    ) : (
                      <span>Engineer distance unavailable</span>
                    )}
                    {[
                      ['Material Trader', 'materialtrader'],
                      ['Technology Broker', 'techbroker'],
                      ['Outfitting', 'outfitting'],
                    ].map(([label, id]) => {
                      const found = selected.stations.find((s) =>
                        ['reported', 'observed'].includes(s.services[id]),
                      );
                      return (
                        <button
                          key={id}
                          onClick={() => {
                            if (found) setDialog({ kind: 'station', value: found });
                            else {
                              filter({ reference: selected.name, name: '', services: [id] });
                              switchMode('Stations & Services');
                            }
                          }}
                        >
                          <Wrench size={20} />
                          <span>
                            <small>{label}</small>
                            <strong>{found?.name ?? 'Find reported service'}</strong>
                            <small>
                              {found
                                ? 'In selected system · known report'
                                : 'No verified local result'}
                            </small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </IntelPanel>
              </>
            ) : (
              <p className="sys-empty">Select a system to inspect its intelligence.</p>
            )}
          </div>
        </div>
      )}
      {session.lastSearch && mode !== 'Outfitting' && (
        <small className="sys-search-coverage">
          Reference: {referenceUsed} · {session.lastSearch.coverage} · {session.lastSearch.count}{' '}
          indexed candidate records, not a count of verified matching destinations.
        </small>
      )}
      {mode !== 'Outfitting' && (
        <div className="sys-action-bar">
          <CandidateSystemName name={validSelected ? selected.name : ''} showName={false} compact />
          <small>Copy for Galaxy Map</small>
          <button
            disabled={!validSelected}
            onClick={() => openCommodities('Buy', undefined, selected.name)}
          >
            <Box size={18} />
            Open Commodities
          </button>
          <button disabled={!validSelected} onClick={() => addRoute()}>
            <MapPin size={18} />
            Add to Route
          </button>
          <button disabled={!validSelected} onClick={() => bookmark()}>
            <Star size={18} />
            {savedSystem ? 'System Bookmarked' : 'Bookmark System'}
          </button>
        </div>
      )}
      {dialog?.kind === 'advanced' && (
        <StudioModal
          title="Advanced System Filters"
          onClose={() => setDialog(undefined)}
          actions={<button onClick={() => setDialog(undefined)}>Apply Filters</button>}
        >
          <div className="sys-advanced">
            <label>
              System Power presence
              <select
                aria-label="System Power presence"
                value={filters.power}
                onChange={(e) => filter({ power: e.target.value })}
              >
                {fields.power.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            {(['government', 'security'] as const).map((key) => (
              <label key={key}>
                {key}
                <select
                  aria-label={`Advanced ${key}`}
                  disabled={key === 'security' && mode === 'Stations & Services'}
                  value={filters[key]}
                  onChange={(e) => filter({ [key]: e.target.value })}
                >
                  {fields[key].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Minimum population
              <input
                type="number"
                min={0}
                aria-label="Minimum population"
                value={filters.minPopulation}
                onChange={(e) => filter({ minPopulation: e.target.value })}
              />
            </label>
            <label>
              Maximum population
              <input
                type="number"
                min={0}
                aria-label="Maximum population"
                value={filters.maxPopulation}
                onChange={(e) => filter({ maxPopulation: e.target.value })}
              />
            </label>
            <label>
              Permit requirement
              <select
                disabled={mode === 'Stations & Services'}
                value={filters.permit}
                onChange={(e) => filter({ permit: e.target.value as SearchFilters['permit'] })}
              >
                {['Any', 'Required', 'Not required'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Faction state
              <select
                disabled={mode === 'Stations & Services'}
                value={filters.state}
                onChange={(e) => filter({ state: e.target.value })}
              >
                {fields.state.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="sys-check">
              <input
                type="checkbox"
                checked={filters.excludePlanetary}
                onChange={(e) => filter({ excludePlanetary: e.target.checked })}
              />
              Exclude planetary ports (known records only)
            </label>
            <p>
              Power presence uses Spansh or known journal records; it is separate from your
              Commander pledge. Stations mode supports station allegiance/economy/government and
              system population; security, permits and faction-state filters require Systems mode.
              Local and EDSM sphere filters apply only to known returned records. Unknown values
              cannot establish a match.
            </p>
          </div>
        </StudioModal>
      )}
      {selectedStation && (
        <StationDialog
          station={selectedStation}
          system={modalSystem}
          onClose={() => setDialog(undefined)}
          onCommodities={() =>
            openCommodities('Buy', undefined, selectedStation.system, selectedStation.name)
          }
          onOutfitting={() => outfitting(selectedStation.system)}
          onRoute={() => {
            const r = modalSystem;
            useSystemWorkspace.getState().route(scope, r, selectedStation);
            setDialog({ kind: 'route' });
          }}
          onBookmark={() => {
            useSystemWorkspace.getState().bookmark(scope, modalSystem, selectedStation);
            setNotice('Station saved locally.');
          }}
        />
      )}
      {dialog?.kind === 'faction' && (
        <FactionDialog
          faction={dialog.value}
          system={selected.name}
          onClose={() => setDialog(undefined)}
          onHge={() => hge(dialog.value)}
        />
      )}
      {dialog?.kind === 'body' && (
        <BodyDialog
          body={dialog.value}
          onClose={() => setDialog(undefined)}
          onMining={() => mining(dialog.value)}
          onMaterials={() => {
            const material = dialog.value.materials
              ?.map((m) => materialByName.get(normalize(m.name ?? '')))
              .find(Boolean);
            openStudioFeature('Materials', c?.id ?? '', demo, { material: material?.symbol });
          }}
        />
      )}
      {dialog?.kind === 'route' && (
        <ItineraryDialog
          destinations={session.itinerary}
          c={c}
          onClose={() => setDialog(undefined)}
          onChange={(itinerary) => update({ itinerary })}
        />
      )}
    </div>
  );
}
