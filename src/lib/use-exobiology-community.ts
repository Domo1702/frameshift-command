import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { command, desktop } from './bridge';
import { useApp } from './store';
import { systemScope } from './system-workspace';
import { systemId } from './explorer';
import type { Commander, ProviderResult } from './types';
import type { IntelligencePreferences } from './exobiology-prefs';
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
  const consent = useQuery({
    queryKey: ['exobiology-consent'],
    queryFn: () => command<boolean | null>('get_preference', { key: 'exobiology_canonn_opt_in' }),
    staleTime: Infinity,
  });
  const allowed =
    !!c && !demo && !!name && desktop && prefs.enabled && prefs.community && consent.data === true;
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
      setError({ context, message: String(e) });
    } finally {
      setBusy(false);
    }
  }
  return {
    data: allowed ? query.data : undefined,
    allowed,
    consent: consent.data === true,
    loading: (allowed && query.isFetching) || busy,
    refresh,
    error: allowed
      ? (error.context === context ? error.message : '') || (query.error ? String(query.error) : '')
      : '',
    message: demo
      ? 'Community lookups disabled during replay.'
      : !desktop
        ? 'Community lookups require the desktop Preview.'
        : !consent.data
          ? 'Canonn lookups are off. Enable the provider in Exobiology settings.'
          : !prefs.community
            ? 'Community lookups disabled for this Commander.'
            : !watching
              ? 'Offline: cached reports only.'
              : '',
  };
}
