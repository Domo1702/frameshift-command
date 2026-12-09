import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ParseKeys } from 'i18next';
import { useState, useEffect, useEffectEvent } from 'react';
import { emitNotification, notificationSystemKey } from './notifications';
import { communityBodies, communitySpecies, geneticGenera } from './exobiology-intelligence';
import { command, desktop } from './bridge';
import { useApp } from './store';
import { systemScope } from './system-workspace';
import { systemId } from './explorer';
import type { Commander, ProviderResult } from './types';
import type { IntelligencePreferences } from './exobiology-prefs';
import { useConsent } from './consent';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';
export function useExobiologyCommunity(
  c: Commander | undefined,
  demo: boolean,
  prefs: IntelligencePreferences,
) {
  const client = useQueryClient(),
    scope = systemScope(c, demo),
    id = systemId(c);
  const name = String(c?.system?.StarSystem ?? '');
  const watching = useApp(
    (s) => s.snapshot?.connection.status === 'Watching' && s.snapshot.state.active === c?.id,
  );
  const context = `${scope}:${id}:${name}`;
  const [error, setError] = useState({ context: '', message: '' }),
    [busy, setBusy] = useState(false);
  const consent = useConsent('exobiology_canonn_opt_in');
  const allowed =
    !!c && !demo && !!name && desktop && prefs.enabled && prefs.community && consent.enabled;
  const key = ['exobiology-community', scope, id, name];
  const args = {
    scope,
    system: name,
    address: /^\d+$/.test(id) ? id : '',
    refresh: false,
    cacheOnly: !prefs.autoRefresh || !watching,
  };
  const query = useQuery({
    queryKey: key,
    enabled: allowed,
    queryFn: () => command<ProviderResult>('query_exobiology', args),
    retry: false,
    staleTime: 6 * 60 * 60 * 1000,
    refetchInterval: allowed && prefs.autoRefresh && watching ? 6 * 60 * 60 * 1000 : false,
  });
  // Reads the commander's current system when a report arrives, without re-announcing when only that changes.
  const announce = useEffectEvent((report: ProviderResult) => {
    for (const body of communityBodies(report))
      for (const name of body.reported_species) {
        const ref = communitySpecies(name),
          value = ref && geneticGenera.has(ref.genus) ? ref.value : undefined;
        // The provider has no organism observation timestamp. Record the sighting as
        // history-only, never reinterpret retrieval or body update time as a discovery.
        void emitNotification({
          scope,
          category: 'exobiology',
          severity: 'potential',
          title: 'Community-known organism',
          localizedCopy: {
            title: 'events.community',
            detail: { key: 'events.communityDetail', values: { name } },
          },
          description: `${name} · Previously reported; observation date unknown. Not confirmed by this Commander.`,
          system: c?.system?.StarSystem,
          systemKey: notificationSystemKey(c),
          body: body.body,
          bodyKey: `${id}:${body.BodyID}`,
          source: 'Canonn community sighting',
          sourceId: report.source_id,
          verification: 'community',
          timestamp: report.retrieved_at,
          dedupKey: JSON.stringify([body.BodyID, name]),
          expiresAt: Date.now(),
          ...(value != null
            ? { estimatedValue: { credits: value, basis: 'organic' as const } }
            : {}),
          destination: { module: 'Explorer', systemKey: id, bodyKey: `${id}:${body.BodyID}` },
        });
      }
  });
  useEffect(() => {
    const report = query.data;
    if (!allowed || !watching || report?.classification !== 'COMMUNITY_REPORTED') return;
    announce(report);
  }, [query.data, allowed, watching, scope, id]);
  async function refresh() {
    if (!allowed || busy) return;
    setBusy(true);
    setError({ context, message: '' });
    try {
      const data = await command<ProviderResult>('query_exobiology', {
        ...args,
        refresh: true,
        cacheOnly: !watching,
      });
      client.setQueryData(key, data);
    } catch (e) {
      setError({ context, message: localizedErrorText(translator.engine, e) });
    } finally {
      setBusy(false);
    }
  }
  /** Why community data is unavailable or limited, as a `settings` catalogue key. */
  const message: ParseKeys<'settings'> | undefined = demo
    ? 'exobiologySettings.message.replay'
    : !desktop
      ? 'exobiologySettings.message.desktopOnly'
      : !consent.enabled
        ? 'exobiologySettings.message.providerOff'
        : !prefs.community
          ? 'exobiologySettings.message.commanderOff'
          : !watching
            ? 'exobiologySettings.message.offline'
            : undefined;
  return {
    data: allowed ? query.data : undefined,
    allowed,
    consent: consent.enabled,
    loading: (allowed && query.isFetching) || busy,
    refresh,
    error: allowed
      ? (error.context === context ? error.message : '') ||
        (query.error ? localizedErrorText(translator.engine, query.error) : '')
      : '',
    message,
  };
}

/** Forgets cached Canonn reports. */
export const clearExobiologyCache = () => command<void>('clear_exobiology_cache');
