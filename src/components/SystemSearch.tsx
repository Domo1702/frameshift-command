import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { isOneOf, keysOf } from '../lib/closed-sets';
import { useEffect, useMemo, useRef, useState, useEffectEvent, useLayoutEffect } from 'react';
import { queryEdsm } from '../lib/edsm';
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
import { materialByName, normalize } from '../lib/catalog';
import type { Commander, ProviderResult, Page } from '../lib/types';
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
  useSystemText,
} from './system-search/SystemPanels';
import './system-search/system-search.css';

const landingPads = ['Any', 'S', 'M', 'L'] as const satisfies readonly SearchFilters['pad'][];
const permitOptions = [
  'Any',
  'Required',
  'Not required',
] as const satisfies readonly SearchFilters['permit'][];
type ExplorationKey = ParseKeys<'exploration'>;
const sortLabels: Record<SearchFilters['sort'], ExplorationKey> = {
  distance: 'systemSearch.option.sortDistance',
  name: 'systemSearch.option.sortName',
  population: 'systemSearch.option.sortPopulation',
};
const modeLabels: Record<SearchMode, ExplorationKey> = {
  Systems: 'systemSearch.option.modeSystems',
  'Stations & Services': 'systemSearch.option.modeStations',
  Outfitting: 'systemSearch.option.modeOutfitting',
  'Saved Destinations': 'systemSearch.option.modeSaved',
};
const permitLabels: Record<SearchFilters['permit'], ExplorationKey> = {
  Any: 'systemSearch.option.any',
  Required: 'systemSearch.option.permitRequired',
  'Not required': 'systemSearch.option.permitNotRequired',
};
const pageLabels: Partial<Record<Page, ParseKeys<'navigation'>>> = {
  'HGE Finder': 'pages.hgeFinder',
  Explorer: 'pages.explorer',
  Powerplay: 'pages.powerplay',
  Materials: 'pages.materials',
  'Ships & Builds': 'pages.shipsBuilds',
  Navigation: 'pages.navigation',
  Mining: 'pages.mining',
  Commodities: 'pages.commodities',
  Dashboard: 'pages.dashboard',
};
/** Search coverage as stored with the last search: the parts, rendered in the current language. */
const coverageParts = [
  'local',
  'edsmExact',
  'spanshSystems',
  'spanshStations',
  'anyServices',
  'edsmFallback',
  'edsmSphere',
  'edsmStations',
  'replay',
  'providersOff',
  'referenceUnknown',
  'distanceUnverified',
  'providerUnavailable',
] as const;
type CoveragePart = (typeof coverageParts)[number];
const coverageText = (parts: CoveragePart[], page = 0) => JSON.stringify({ coverage: parts, page });
function readCoverage(value: string) {
  try {
    const data: unknown = JSON.parse(value);
    if (
      data &&
      typeof data === 'object' &&
      'coverage' in data &&
      Array.isArray(data.coverage) &&
      data.coverage.every((part) => isOneOf(coverageParts, part)) &&
      'page' in data &&
      typeof data.page === 'number'
    )
      return { parts: data.coverage, page: data.page };
  } catch {
    // Searches saved by an older version keep their English description.
  }
  return undefined;
}
const spanshCoverage = (value: string) => {
  const parts = readCoverage(value)?.parts;
  return parts
    ? parts.includes('spanshSystems') || parts.includes('spanshStations')
    : value.startsWith('Spansh');
};
class SearchProblem extends Error {
  constructor(readonly key: ExplorationKey) {
    super(key);
  }
}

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
  const { t: l10n } = useTranslation(['exploration', 'common', 'navigation']);
  const { term, service, provider, factionState } = useSystemText();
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
  const [notice, setNotice] = useState<ExplorationKey | ''>('');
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
    const shipPad = tradingShip(c).pad; // 'Unknown' when the hull is not known.
    if (navigation.moduleId) filter({ pad: isOneOf(landingPads, shipPad) ? shipPad : 'Any' });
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
            const report = await queryEdsm(kind, selectedName, {
              radius: 100,
              refresh: detailSerial > 0,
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
      if (!ref) throw new SearchProblem('systemSearch.message.referenceRequired');
      if (!Number.isInteger(f.radius) || f.radius < 1 || f.radius > 100)
        throw new SearchProblem('systemSearch.message.radiusRange');
      if (
        [f.minPopulation, f.maxPopulation].some(
          (v) => v !== '' && (!Number.isSafeInteger(Number(v)) || Number(v) < 0),
        ) ||
        (f.minPopulation && f.maxPopulation && Number(f.minPopulation) > Number(f.maxPopulation))
      )
        throw new SearchProblem('systemSearch.message.populationRange');
      let candidates = [...local];
      let report: ProviderResult | undefined;
      let count = 0;
      let coverage: CoveragePart[] = ['local'];
      let point =
        localIndex.get(systemKey(ref))?.coords ?? session.details[systemKey(ref)]?.coords ?? null;
      const external = !demo && !f.localOnly;
      if (external && f.name.trim() && enabled && mode === 'Systems') {
        const exact = await queryEdsm('system', f.name.trim(), { radius: 100, refresh });
        // EDSM's spelling of the name, which the station and faction lookups use.
        const exactName = text(exact.data.name) ?? '';
        if (systemKey(exactName) !== systemKey(f.name))
          throw new SearchProblem('systemSearch.message.exactMismatch');
        const parsed = systemIntel(exact.data, exact);
        if (parsed) candidates = [mergeIntelligence(parsed, {}, localIntelligence(c, parsed.name))];
        if (f.services.length || f.pad !== 'Any' || f.state !== 'All' || f.excludePlanetary) {
          const stationReport = await queryEdsm('stations', exactName, {
            radius: 100,
            refresh,
          });
          const factionReport =
            f.state !== 'All'
              ? await queryEdsm('factions', exactName, { radius: 100, refresh })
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
        coverage = ['edsmExact'];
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
          const fallback = await queryEdsm('nearby', ref, { radius: f.radius, refresh });
          const results = Array.isArray(fallback.data) ? fallback.data : [];
          report = { ...fallback, data: { results, count: results.length, page: 0 } };
          controller.signal.throwIfAborted();
          if (currentContext.current !== ticket) return;
          setQueryError(l10n('systemSearch.message.spanshFallback', { error: errorText(error) }));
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
              );
            if (!system) continue; // The station names its system.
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
            ? [
                serviceMode ? 'spanshStations' : 'spanshSystems',
                ...(f.serviceMatch === 'any' ? (['anyServices'] as const) : []),
              ]
            : ['edsmFallback'];
      } else if (external && enabled && !f.name.trim() && mode === 'Systems') {
        report = await queryEdsm('nearby', ref, { radius: f.radius, refresh });
        // EDSM's sphere lookup returns a list of systems.
        candidates = sourceRows(report.data).flatMap((row) => {
          const r = systemIntel(row, report);
          return r ? [r] : [];
        });
        count = candidates.length;
        coverage = ['edsmSphere'];
      } else if (external && enabled && mode === 'Stations & Services') {
        const [system, stations] = await Promise.all([
          queryEdsm('system', ref, { radius: 100, refresh }),
          queryEdsm('stations', ref, { radius: 100, refresh }),
        ]);
        const parsed = systemIntel(system.data, system);
        candidates = parsed
          ? [mergeIntelligence(parsed, { stations }, localIntelligence(c, ref))]
          : [];
        coverage = ['edsmStations'];
        count = candidates.length;
      } else {
        candidates = [
          ...local,
          ...Object.values(session.details)
            .filter((r) => !local.some((l) => systemKey(l.name) === systemKey(r.name)))
            .map((r) => ({ ...r, origin: { ...r.origin, cached: true } })),
        ];
        if (!f.localOnly) coverage.push(demo ? 'replay' : 'providersOff');
        count = candidates.length;
      }
      candidates = candidates.map((record) =>
        mergeIntelligence(record, {}, localIntelligence(c, record.name)),
      );
      if (!point && external && enabled) {
        try {
          const r = await queryEdsm('system', ref, { radius: 100 });
          const system = systemIntel(r.data, r);
          if (system) {
            point = system.coords ?? null;
            useSystemWorkspace.getState().cache(scope, system);
          }
        } catch {
          coverage.push('referenceUnknown');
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
        coverage.push('distanceUnverified');
      }
      if (controller.signal.aborted || currentContext.current !== ticket) return;
      update({
        results: matches,
        lastSearch: { reference: ref, page, count, coverage: coverageText(coverage, page) },
        selected: matches[0]?.name ?? '',
      });
      setResultPage(0);
      setNotice(matches.length ? '' : 'systemSearch.message.noMatches');
    } catch (e) {
      if (!controller.signal.aborted && currentContext.current === ticket) {
        setQueryError(e instanceof SearchProblem ? l10n(e.key) : errorText(e));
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
            coverage: coverageText(['providerUnavailable']),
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
    setNotice('systemSearch.message.destinationSaved');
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
  const portrait = nearest ? engineerPortrait(nearest.name) : undefined;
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

  const coverage = (value: string) => {
    const stored = readCoverage(value);
    if (!stored) return value;
    return stored.parts
      .map((part) =>
        part === 'spanshSystems' || part === 'spanshStations'
          ? l10n(`systemSearch.coverage.${part}`, { page: stored.page + 1 })
          : l10n(`systemSearch.coverage.${part}`),
      )
      .join(' · ');
  };
  return (
    <div className="sys-console">
      <header className="sys-page-heading">
        <Hexagon size={30} />
        <div>
          <h1>{l10n('systemSearch.heading.systemSearch')}</h1>
          <p>{l10n('systemSearch.text.findSystemsStations')}</p>
        </div>
        <label>
          {l10n('systemSearch.text.searchMode')}
          <select
            aria-label={l10n('systemSearch.accessible.systemSearchWorkflow')}
            value={mode}
            onChange={(e) => {
              if (isOneOf(searchModes, e.target.value)) switchMode(e.target.value);
            }}
          >
            {searchModes.map((m) => (
              <option key={m} value={m}>
                {l10n(modeLabels[m])}
              </option>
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
              ? l10n('systemSearch.text.filterSavedDestinations')
              : l10n('systemSearch.text.searchSystemsExact')}
            <div>
              <Search size={17} />
              <input
                aria-label={l10n('systemSearch.accessible.searchSystems')}
                value={filters.name}
                onChange={(e) => filter({ name: e.target.value })}
                placeholder={l10n('systemSearch.placeholder.shinrartaDezhraSol')}
                maxLength={200}
              />
            </div>
          </label>
        )}
        {mode !== 'Saved Destinations' && (
          <>
            <label>
              {l10n('systemSearch.text.referenceSystem')}
              <input
                aria-label={l10n('systemSearch.accessible.systemSearchReference')}
                placeholder={c?.system?.StarSystem ?? l10n('systemSearch.placeholder.systemName')}
                value={filters.reference}
                onChange={(e) => filter({ reference: e.target.value })}
                maxLength={200}
              />
            </label>
            <label>
              {l10n('systemSearch.text.searchRadius')}
              <select
                aria-label={l10n('systemSearch.accessible.systemSearchRadius')}
                value={filters.radius}
                onChange={(e) => filter({ radius: Number(e.target.value) })}
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {l10n('systemSearch.text.ly', { value: n })}
                  </option>
                ))}
              </select>
            </label>
            {mode !== 'Outfitting' && (
              <>
                <label>
                  {l10n('systemSearch.text.allegiance')}
                  <select
                    aria-label={l10n('systemSearch.accessible.systemAllegiance')}
                    value={filters.allegiance}
                    onChange={(e) => filter({ allegiance: e.target.value })}
                  >
                    {fields.allegiance.map((s) => (
                      <option key={s} value={s}>
                        {s === 'Any' ? l10n('systemSearch.option.any') : term('allegiance', s)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {l10n('systemSearch.text.economy')}
                  <select
                    aria-label={l10n('systemSearch.accessible.systemEconomy')}
                    value={filters.economy}
                    onChange={(e) => filter({ economy: e.target.value })}
                  >
                    {fields.economy.map((s) => (
                      <option key={s} value={s}>
                        {s === 'Any' ? l10n('systemSearch.option.any') : term('economy', s)}
                      </option>
                    ))}
                  </select>
                </label>
                <details className="sys-services-menu">
                  <summary>
                    <Wrench size={16} />
                    {l10n('systemSearch.text.services')}
                    {filters.services.length || l10n('systemSearch.text.all')}
                  </summary>
                  <div>
                    <label>
                      {l10n('systemSearch.text.match')}
                      <select
                        aria-label={l10n('systemSearch.accessible.serviceMatching')}
                        value={filters.serviceMatch}
                        onChange={(e) => {
                          if (isOneOf(['all', 'any'], e.target.value))
                            filter({ serviceMatch: e.target.value });
                        }}
                      >
                        <option value="all">{l10n('systemSearch.option.allServicesAt')}</option>
                        <option value="any">{l10n('systemSearch.option.anyServiceBounded')}</option>
                      </select>
                    </label>
                    {searchServices.map((s) => (
                      <label
                        className="sys-check"
                        key={s.id}
                        title={
                          mode === 'Systems' && ['raw', 'manufactured', 'encoded'].includes(s.id)
                            ? l10n('systemSearch.title.selectStationsServices')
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
                        {service(s.id)}
                      </label>
                    ))}
                  </div>
                </details>
              </>
            )}
            <label>
              {l10n('systemSearch.text.landingPad')}
              <select
                aria-label={l10n('systemSearch.accessible.systemSearchLanding')}
                value={filters.pad}
                onChange={(e) => {
                  if (isOneOf(landingPads, e.target.value)) filter({ pad: e.target.value });
                }}
              >
                {landingPads.map((s) => (
                  <option key={s} value={s}>
                    {s === 'Any' ? l10n('systemSearch.option.any') : s}
                  </option>
                ))}
              </select>
            </label>
            {mode !== 'Outfitting' && (
              <button type="submit" className="sys-primary" disabled={busy}>
                <Search size={17} />
                {busy
                  ? l10n('systemSearch.action.searching')
                  : mode === 'Stations & Services'
                    ? l10n('systemSearch.action.searchStations')
                    : l10n('systemSearch.action.searchSystems')}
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
                  {l10n('systemSearch.action.advancedFilters')}
                </button>
              )}
              <label className="sys-check">
                <input
                  type="checkbox"
                  checked={filters.localOnly}
                  onChange={(e) => filter({ localOnly: e.target.checked })}
                />
                {l10n('systemSearch.text.localSavedRecords')}
              </label>
              {mode !== 'Outfitting' && (
                <button
                  type="button"
                  disabled={busy || !session.lastSearch}
                  onClick={() => void search(session.lastSearch?.page ?? 0, true)}
                >
                  <RefreshCw size={14} />
                  {l10n('common:actions.refresh')}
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
            {mode === 'Outfitting'
              ? l10n('systemSearch.action.resetSearchScope')
              : l10n('systemSearch.action.clearFilters')}
          </button>
          {returnTo && (
            <button type="button" onClick={() => useApp.getState().setPage(returnTo)}>
              <ArrowLeft size={14} />
              {l10n('systemSearch.action.returnTo', {
                page: pageLabels[returnTo] ? l10n(`navigation:${pageLabels[returnTo]}`) : returnTo,
              })}
            </button>
          )}
        </div>
      </form>
      {demo && <p className="sys-notice">{l10n('systemSearch.text.simulatedReplayExternal')}</p>}
      {!demo && !enabled && !spanshEnabled && (
        <p className="sys-notice">{l10n('systemSearch.text.providersOffJournal')}</p>
      )}
      {queryError && (
        <p role="alert" className="sys-error">
          {queryError}
        </p>
      )}
      {notice && (
        <p role="status" className="sys-notice">
          {l10n(notice)}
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
            title={
              mode === 'Saved Destinations'
                ? l10n('systemSearch.title.savedDestinations')
                : l10n('systemSearch.title.searchResults')
            }
            extra={
              <small>
                {mode === 'Saved Destinations' ? savedMatches.length : visibleRows.length}{' '}
                {mode === 'Saved Destinations'
                  ? l10n('systemSearch.text.saved')
                  : l10n('systemSearch.text.page')}
              </small>
            }
            className="sys-results"
          >
            <label className="sys-sort">
              {l10n('systemSearch.text.sortBy')}
              <select
                aria-label={l10n('systemSearch.accessible.systemResultSort')}
                value={filters.sort}
                onChange={(e) => {
                  if (isOneOf(keysOf(sortLabels), e.target.value)) filter({ sort: e.target.value });
                }}
              >
                {keysOf(sortLabels).map((key) => (
                  <option key={key} value={key}>
                    {l10n(sortLabels[key])}
                  </option>
                ))}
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
                          <small>
                            {l10n('systemSearch.message.savedLocally', { system: d.system })}
                          </small>
                        </span>
                      </button>
                      <label>
                        {l10n('systemSearch.text.localNote')}
                        <input
                          aria-label={l10n('systemSearch.accessible.noteFor', {
                            value: d.station ?? d.system,
                          })}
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
                          {l10n('systemSearch.action.addRoute')}
                        </button>
                        <button
                          aria-label={l10n('systemSearch.accessible.removeSaved', {
                            value: d.station ?? d.system,
                          })}
                          onClick={() => useSystemWorkspace.getState().remove(scope, d.id)}
                        >
                          {l10n('common:actions.remove')}
                        </button>
                      </div>
                    </article>
                  ))
                : shown.map((s) => (
                    <button
                      key={systemKey(s.name)}
                      className={`sys-result ${systemKey(s.name) === systemKey(selectedName) ? 'selected' : ''}`}
                      aria-label={l10n('systemSearch.accessible.inspectSystem', { name: s.name })}
                      aria-pressed={systemKey(s.name) === systemKey(selectedName)}
                      onClick={() => update({ selected: s.name })}
                    >
                      <LocationArtwork src={systemArtwork(s.name)} />
                      <span>
                        <span className="sys-result-title">
                          <strong>{s.name}</strong>
                          <small>
                            {s.distance == null
                              ? l10n('common:status.unknown')
                              : l10n('systemSearch.text.ly', { value: formatNumber(s.distance) })}
                          </small>
                        </span>
                        <span>
                          {term('economy', s.facts['Primary economy']?.value) ??
                            l10n('systemSearch.text.economyUnknown')}{' '}
                          ·{' '}
                          {term('security', s.facts.Security?.value) ??
                            l10n('systemSearch.text.securityUnknown')}
                        </span>
                        <small>
                          {term('allegiance', s.facts.Allegiance?.value) ??
                            l10n('systemSearch.text.allegianceUnknown')}
                        </small>
                        {s.stations[0] && <ServiceIcons station={s.stations[0]} />}
                        <small>
                          {provider(s.origin.provider)} ·{' '}
                          {s.origin.cached
                            ? l10n('systemSearch.text.cachedReport')
                            : l10n('systemSearch.text.knownRecord')}
                        </small>
                      </span>
                      <ArrowRight size={15} />
                    </button>
                  ))}
              {!busy && !(mode === 'Saved Destinations' ? savedMatches.length : shown.length) && (
                <p className="sys-empty">{l10n('systemSearch.text.noRecordsMatch')}</p>
              )}
              {busy && <p role="status">{l10n('systemSearch.text.searchingSupportedRecords')}</p>}
            </div>
            {mode !== 'Saved Destinations' && (
              <div className="sys-pagination">
                <button
                  aria-label={l10n('systemSearch.accessible.previousResultRows')}
                  disabled={!resultPage}
                  onClick={() => setResultPage((n) => n - 1)}
                >
                  ‹
                </button>
                <small>
                  {l10n('systemSearch.message.rows', {
                    value: visibleRows.length ? resultPage * 20 + 1 : 0,
                    value2: Math.min((resultPage + 1) * 20, visibleRows.length),
                  })}
                </small>
                <button
                  aria-label={l10n('systemSearch.accessible.nextResultRows')}
                  disabled={(resultPage + 1) * 20 >= visibleRows.length}
                  onClick={() => setResultPage((n) => n + 1)}
                >
                  ›
                </button>
                {session.lastSearch && spanshCoverage(session.lastSearch.coverage) && (
                  <>
                    <button
                      disabled={busy || session.lastSearch.page === 0}
                      onClick={() => void search((session.lastSearch?.page ?? 0) - 1)}
                    >
                      {l10n('systemSearch.action.previous')}
                    </button>
                    <button
                      disabled={
                        busy ||
                        session.lastSearch.page >= 19 ||
                        (session.lastSearch.page + 1) * 50 >= session.lastSearch.count
                      }
                      onClick={() => void search((session.lastSearch?.page ?? 0) + 1)}
                    >
                      {l10n('systemSearch.action.next')}
                    </button>
                  </>
                )}
              </div>
            )}
          </IntelPanel>
          <div className="sys-intelligence" aria-busy={detailsBusy || busy}>
            {busy ? (
              <div className="sys-empty">{l10n('systemSearch.text.searchingSelectedDetails')}</div>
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
                    aria-label={l10n('systemSearch.accessible.refreshSelectedSystem')}
                    disabled={!enabled || demo || detailsBusy}
                    onClick={() => {
                      setRefreshTarget(selectedName);
                      setRefreshDetail((n) => n + 1);
                    }}
                  >
                    <RefreshCw size={14} />
                    {detailsBusy ? l10n('common:status.loading') : l10n('common:actions.refresh')}
                  </button>
                </div>
                {detailsError && (
                  <details className="sys-provider-errors">
                    <summary>{l10n('systemSearch.text.someIntelligenceUnavailable')}</summary>
                    <p role="alert">{detailsError}</p>
                  </details>
                )}
                {requestedStation && !detailsBusy && (
                  <p className="sys-notice">
                    {l10n('systemSearch.message.noMatchingStation', { requestedStation })}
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
                <IntelPanel title={l10n('systemSearch.title.quickLinksNearby')}>
                  <div className="sys-support">
                    {nearest?.distance != null ? (
                      <button
                        title={l10n('systemSearch.title.bundledEngineerReference')}
                        onClick={() => {
                          openStudioFeature('Engineers', c?.id ?? '', demo, {
                            engineer: nearest.name,
                          });
                        }}
                      >
                        {portrait?.local && <img src={portrait.local} alt="" />}
                        <span>
                          <small>{l10n('systemSearch.text.closestKnownEngineer')}</small>
                          <strong>{nearest.name}</strong>
                          <small>
                            {nearest.system} ·{' '}
                            {l10n('systemSearch.text.ly', {
                              value: formatNumber(nearest.distance),
                            })}
                          </small>
                        </span>
                      </button>
                    ) : (
                      <span>{l10n('systemSearch.text.engineerDistanceUnavailable')}</span>
                    )}
                    {['materialtrader', 'techbroker', 'outfitting'].map((id) => {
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
                            <small>{service(id)}</small>
                            <strong>
                              {found?.name ?? l10n('systemSearch.text.findReportedService')}
                            </strong>
                            <small>
                              {found
                                ? l10n('systemSearch.text.selectedSystemKnown')
                                : l10n('systemSearch.text.noVerifiedLocal')}
                            </small>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </IntelPanel>
              </>
            ) : (
              <p className="sys-empty">{l10n('systemSearch.text.selectSystemInspect')}</p>
            )}
          </div>
        </div>
      )}
      {session.lastSearch && mode !== 'Outfitting' && (
        <small className="sys-search-coverage">
          {l10n('systemSearch.message.reference', {
            referenceUsed,
            coverage: coverage(session.lastSearch.coverage),
            matches: session.lastSearch.count,
          })}
        </small>
      )}
      {mode !== 'Outfitting' && (
        <div className="sys-action-bar">
          <CandidateSystemName name={validSelected ? selected.name : ''} showName={false} compact />
          <small>{l10n('systemSearch.text.copyForGalaxy')}</small>
          <button
            disabled={!validSelected}
            onClick={() => openCommodities('Buy', undefined, selected.name)}
          >
            <Box size={18} />
            {l10n('systemSearch.action.openCommodities')}
          </button>
          <button disabled={!validSelected} onClick={() => addRoute()}>
            <MapPin size={18} />
            {l10n('systemSearch.action.addRoute')}
          </button>
          <button disabled={!validSelected} onClick={() => bookmark()}>
            <Star size={18} />
            {savedSystem
              ? l10n('systemSearch.action.systemBookmarked')
              : l10n('systemSearch.action.bookmarkSystem')}
          </button>
        </div>
      )}
      {dialog?.kind === 'advanced' && (
        <StudioModal
          title={l10n('systemSearch.title.advancedSystemFilters')}
          onClose={() => setDialog(undefined)}
          actions={
            <button onClick={() => setDialog(undefined)}>
              {l10n('systemSearch.action.applyFilters')}
            </button>
          }
        >
          <div className="sys-advanced">
            <label>
              {l10n('systemSearch.text.systemPowerPresence')}
              <select
                aria-label={l10n('systemSearch.accessible.systemPowerPresence')}
                value={filters.power}
                onChange={(e) => filter({ power: e.target.value })}
              >
                {fields.power.map((p) => (
                  <option key={p} value={p}>
                    {p === 'Any' ? l10n('systemSearch.option.any') : p}
                  </option>
                ))}
              </select>
            </label>
            {(['government', 'security'] as const).map((key) => (
              <label key={key}>
                {l10n(
                  key === 'government'
                    ? 'systemSearch.text.government'
                    : 'systemSearch.text.security',
                )}
                <select
                  aria-label={l10n('systemSearch.accessible.advanced', {
                    key: l10n(
                      key === 'government'
                        ? 'systemSearch.text.government'
                        : 'systemSearch.text.security',
                    ),
                  })}
                  disabled={key === 'security' && mode === 'Stations & Services'}
                  value={filters[key]}
                  onChange={(e) => filter({ [key]: e.target.value })}
                >
                  {fields[key].map((s) => (
                    <option key={s} value={s}>
                      {s === 'Any' ? l10n('systemSearch.option.any') : term(key, s)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              {l10n('systemSearch.text.minimumPopulation')}
              <input
                type="number"
                min={0}
                aria-label={l10n('systemSearch.accessible.minimumPopulation')}
                value={filters.minPopulation}
                onChange={(e) => filter({ minPopulation: e.target.value })}
              />
            </label>
            <label>
              {l10n('systemSearch.text.maximumPopulation')}
              <input
                type="number"
                min={0}
                aria-label={l10n('systemSearch.accessible.maximumPopulation')}
                value={filters.maxPopulation}
                onChange={(e) => filter({ maxPopulation: e.target.value })}
              />
            </label>
            <label>
              {l10n('systemSearch.text.permitRequirement')}
              <select
                disabled={mode === 'Stations & Services'}
                value={filters.permit}
                onChange={(e) => {
                  if (isOneOf(permitOptions, e.target.value)) filter({ permit: e.target.value });
                }}
              >
                {permitOptions.map((s) => (
                  <option key={s} value={s}>
                    {l10n(permitLabels[s])}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l10n('systemSearch.text.factionState')}
              <select
                disabled={mode === 'Stations & Services'}
                value={filters.state}
                onChange={(e) => filter({ state: e.target.value })}
              >
                {fields.state.map((s) => (
                  <option key={s} value={s}>
                    {s === 'All' ? l10n('systemSearch.text.all') : factionState(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="sys-check">
              <input
                type="checkbox"
                checked={filters.excludePlanetary}
                onChange={(e) => filter({ excludePlanetary: e.target.checked })}
              />
              {l10n('systemSearch.text.excludePlanetaryPorts')}
            </label>
            <p>{l10n('systemSearch.text.powerPresenceUses')}</p>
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
            setNotice('systemSearch.message.stationSaved');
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
