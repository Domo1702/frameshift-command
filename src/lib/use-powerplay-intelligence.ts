import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { command } from './bridge';
import { useApp } from './store';
import { systemScope } from './system-workspace';
import type { Commander } from './types';
import { serialQueue } from './serial-queue';
import {
  intelligencePrefs,
  powerIntelligenceDefaults,
  refreshPausedUntil,
  vaultReport,
  type PowerIntelligencePrefs,
  type SentVaultReport,
  type VaultReport,
  type VaultSearch,
} from './powerplay-intelligence';
import { failureText, localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';
export const usePowerIntelligencePrefs = create<{
  loaded: boolean;
  prefs: PowerIntelligencePrefs;
  error: string;
}>(() => ({ loaded: false, prefs: powerIntelligenceDefaults, error: '' }));
let loading: Promise<void> | undefined;
const saves = serialQueue();
export function loadPowerIntelligencePrefs() {
  if (usePowerIntelligencePrefs.getState().loaded) return Promise.resolve();
  return (loading ??= (async () => {
    try {
      const raw = await command<Partial<PowerIntelligencePrefs> | null>('get_preference', {
        key: 'powerplay_intelligence',
      });
      usePowerIntelligencePrefs.setState({
        loaded: true,
        prefs: intelligencePrefs(raw),
        error: '',
      });
    } catch (e) {
      usePowerIntelligencePrefs.setState({ error: localizedErrorText(translator.engine, e) });
    } finally {
      loading = undefined;
    }
  })());
}
export function savePowerIntelligencePrefs(patch: Partial<PowerIntelligencePrefs>) {
  const prefs = intelligencePrefs({ ...usePowerIntelligencePrefs.getState().prefs, ...patch });
  usePowerIntelligencePrefs.setState({ prefs });
  return saves.run('prefs', async () => {
    try {
      await command('set_preference', { key: 'powerplay_intelligence', value: prefs });
      usePowerIntelligencePrefs.setState({ error: '' });
    } catch (e) {
      usePowerIntelligencePrefs.setState({
        error: failureText(
          translator.engine,
          'powerplay:powerplayIntelligence.message.settingsNotSaved',
          e,
        ),
      });
      throw e;
    }
  });
}
const pending = new Map<string, Promise<VaultReport>>();
export function usePowerplayIntelligence(
  c: Commander | undefined,
  demo: boolean,
  search: VaultSearch,
  active = true,
  forceOnOpen = false,
) {
  const { loaded, prefs } = usePowerIntelligencePrefs(),
    scope = systemScope(c, demo),
    location = c?.system?.StarSystem ?? '',
    key = JSON.stringify(search),
    hasCommander = !!c;
  const [state, setState] = useState<{
    context: string;
    report?: VaultReport;
    busy: boolean;
    error: string;
    /** When pacing lets an automatic refresh run again, after a paused refresh with no cached report. */
    retryAt?: number | undefined;
  }>({ context: '', busy: false, error: '' });
  const context = `${scope}:${location}:${key}`,
    generation = useRef(0),
    live = useRef(context);
  live.current = context;
  const refresh = useCallback(
    async (force = false) => {
      if (
        !loaded ||
        !active ||
        !prefs.enabled ||
        !prefs.community ||
        demo ||
        !hasCommander ||
        !location
      )
        return;
      const token = ++generation.current;
      setState((old) => ({
        context,
        report: old.context === context ? old.report : undefined,
        busy: true,
        error: '',
      }));
      const jobKey = context + ':' + force + ':' + prefs.automatic;
      let job = pending.get(jobKey);
      if (!job) {
        const search: unknown = JSON.parse(key);
        job = command<SentVaultReport>('query_powerplay_intelligence', {
          scope,
          location,
          search,
          refresh: force,
          cacheOnly: !force && !prefs.automatic,
        }).then(vaultReport);
        pending.set(jobKey, job);
        void job.finally(() => pending.delete(jobKey)).catch(() => {});
      }
      try {
        const report = await job;
        if (
          live.current === context &&
          generation.current === token &&
          usePowerIntelligencePrefs.getState().prefs.community
        )
          setState({ context, report, busy: false, error: '' });
      } catch (e) {
        if (live.current === context && generation.current === token)
          setState((old) => ({
            ...old,
            context,
            busy: false,
            error: localizedErrorText(translator.engine, e),
            retryAt: refreshPausedUntil(e),
            report: old.report
              ? {
                  ...old.report,
                  classification: 'CACHED',
                  note: { code: 'refreshFailed', error: e },
                  rows: old.report.rows.map((r) => ({
                    ...r,
                    evidence: { ...r.evidence, classification: 'CACHED' },
                  })),
                }
              : undefined,
          }));
      }
    },
    [
      context,
      scope,
      location,
      key,
      hasCommander,
      loaded,
      active,
      prefs.enabled,
      prefs.community,
      prefs.automatic,
      demo,
    ],
  );
  useEffect(() => {
    if (!active) return;
    const tickets = generation;
    void refresh(forceOnOpen);
    const timer = setInterval(() => {
      if (usePowerIntelligencePrefs.getState().prefs.automatic) void refresh();
    }, 600000);
    return () => {
      clearInterval(timer);
      tickets.current++;
    };
  }, [refresh, active, forceOnOpen]);
  useEffect(() => {
    const clear = () => {
      generation.current++;
      setState({ context, busy: false, error: '' });
    };
    window.addEventListener('frameshift-powerplay-cache-cleared', clear);
    return () => window.removeEventListener('frameshift-powerplay-cache-cleared', clear);
  }, [context]);
  useEffect(() => {
    const until = state.retryAt;
    if (!prefs.automatic || !active || state.context !== context || until == null) return;
    const timer = setTimeout(
      () => void refresh(),
      Math.max(1000, Math.min(604800000, until - Date.now() + 300)),
    );
    return () => clearTimeout(timer);
  }, [state.retryAt, state.context, context, prefs.automatic, active, refresh]);
  useEffect(() => {
    void loadPowerIntelligencePrefs();
  }, []);
  const allowed = loaded && prefs.enabled && prefs.community && !demo;
  return {
    report: allowed && state.context === context ? state.report : undefined,
    busy: allowed && state.context === context && state.busy,
    error: allowed && state.context === context ? state.error : '',
    refresh,
    prefs,
    loaded,
  };
}
export function currentPowerCommander() {
  const s = useApp.getState();
  return s.snapshot?.state.commanders[s.selected || s.snapshot.state.active || ''];
}

/** Whether an EliteHub Vault key is in the system credential store. */
export const powerplayKeyConfigured = () => command<boolean>('powerplay_key_configured');
/** Stores the EliteHub Vault key; an empty key removes it. */
export const setPowerplayKey = (key: string) => command<void>('set_powerplay_key', { key });
/** Forgets cached EliteHub reports; returns how many were removed. */
export const clearPowerplayCache = () => command<number>('clear_powerplay_cache');
