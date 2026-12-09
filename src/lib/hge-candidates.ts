import { spanshRows, type SpanshRow } from './spansh';
import { useQueries } from '@tanstack/react-query';
import { hgeRules, matchingFactions } from './intelligence';
import { queuedSpansh } from './spansh-queue';
import type { Commander, ProviderResult } from './types';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';
import { useApp } from './store';
import { normalizeSearchRadius, compareNearbyReports } from './search-preferences';
import { currentSignals, isHighGradeSignal } from './signals';

export const hgeRadius = 100;
export function pinpointedHge(
  candidate: SpanshRow,
  c: Commander | undefined,
  now: number,
  demo: boolean,
) {
  if (
    demo ||
    typeof candidate.name !== 'string' ||
    !c?.system?.StarSystem ||
    candidate.name.trim().toLowerCase() !== c.system.StarSystem.trim().toLowerCase()
  )
    return false;
  if (
    candidate.id64 != null &&
    c?.system?.SystemAddress != null &&
    String(candidate.id64) !== String(c.system.SystemAddress)
  )
    return false;
  return currentSignals(c, now).some(
    (s) =>
      isHighGradeSignal(s) &&
      s.evidence?.provider === 'Journal' &&
      Number.isFinite(Date.parse(s.evidence?.observed_at ?? '')) &&
      Date.parse(s.evidence.observed_at) <= now &&
      Number.isFinite(Date.parse(s.evidence?.expires_at ?? '')) &&
      Date.parse(s.evidence.expires_at ?? '') > now,
  );
}
const signature = (rule: (typeof hgeRules)[number]) =>
  JSON.stringify([rule.states, rule.allegiances]);
export const hgeGroups = hgeRules.filter(
  (rule, i) => hgeRules.findIndex((r) => signature(r) === signature(rule)) === i,
);
export type HgeCandidateRow = {
  material: string;
  candidate?: SpanshRow;
  result?: ProviderResult;
  loading: boolean;
  queried: boolean;
  error?: string;
};
export type HgeCandidateScan = {
  rows: HgeCandidateRow[];
  origin: string;
  radius: number;
  eligible: boolean;
  busy: boolean;
  refresh: () => void;
};
export function nearestHgeCandidate(
  result: ProviderResult | undefined,
  rule: (typeof hgeRules)[number],
  radius = hgeRadius,
  now = Date.now(),
) {
  return spanshRows(result)
    .filter(
      (r) =>
        r.name.trim() &&
        Number.isFinite(r.distance) &&
        r.distance >= 0 &&
        r.distance <= radius &&
        r.needs_permit === false &&
        rule.states.some((state) => matchingFactions(r, state, rule.allegiances).length > 0),
    )
    .sort((a, b) => compareNearbyReports(a, b, a.updated_at, b.updated_at, now))
    .at(0);
}
// This hook lives in App, so journal jumps trigger scans while any page is open.
export function useHgeCandidates(
  c: Commander | undefined,
  demo: boolean,
  enabled: boolean,
): HgeCandidateScan {
  const radius = useApp((s) => normalizeSearchRadius(s.searchRadii.hge));
  const origin = typeof c?.system?.StarSystem === 'string' ? c.system.StarSystem : '';
  const eligible = enabled && !demo && !!origin;
  const location = c?.system?.evidence?.observed_at ?? '';
  const queries = useQueries({
    queries: hgeGroups.map((rule) => ({
      queryKey: [
        'automatic-hge',
        c?.id,
        origin,
        c?.system?.SystemAddress,
        location,
        enabled,
        demo,
        signature(rule),
        radius,
      ],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        queuedSpansh(
          {
            kind: 'hge',
            system: origin,
            radius,
            mineral: rule.material,
            state: '',
            exclude_permit: true,
            page: 0,
          },
          signal,
        ),
      enabled: eligible,
      retry: false,
      staleTime: Infinity,
      gcTime: 60000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    })),
  });
  return {
    origin,
    radius,
    eligible,
    busy: eligible && queries.some((q) => q.isFetching),
    refresh: () => {
      if (eligible) for (const q of queries) void q.refetch();
    },
    rows: hgeRules.map((rule) => {
      const q = queries[hgeGroups.findIndex((g) => signature(g) === signature(rule))];
      return {
        material: rule.material,
        candidate: nearestHgeCandidate(q.data, rule, radius),
        result: q.data,
        queried: eligible && q.isSuccess,
        loading: eligible && q.isFetching,
        error: eligible && q.error ? localizedErrorText(translator.engine, q.error) : undefined,
      };
    }),
  };
}
