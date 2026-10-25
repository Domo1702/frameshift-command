import { useEffect, useRef } from 'react';
import type { Commander } from '../../lib/types';
import { useApp } from '../../lib/store';
import { systemScope } from '../../lib/system-workspace';
import { journalPowerNotice, vaultSearch } from '../../lib/powerplay-intelligence';
import {
  usePowerplayIntelligence,
  usePowerIntelligencePrefs,
} from '../../lib/use-powerplay-intelligence';
export function PowerplayIntelligenceRuntime({
  c,
  demo,
  watching,
}: {
  c?: Commander;
  demo: boolean;
  watching: boolean;
}) {
  const prefs = usePowerIntelligencePrefs((s) => s.prefs),
    scope = systemScope(c, demo);
  usePowerplayIntelligence(
    c,
    demo,
    vaultSearch(c?.system?.StarSystem ?? '', {
      system: c?.system?.StarSystem ?? '',
      radius: prefs.radius,
    }),
    watching,
  );
  const before = useRef<Commander | undefined>(undefined),
    connection = useRef('');
  useEffect(() => {
    const context = `${scope}:${demo}:${watching}`;
    if (connection.current !== context) {
      before.current = c;
      connection.current = context;
      return;
    }
    const notice = journalPowerNotice(before.current, c, scope);
    before.current = c;
    if (
      !notice ||
      demo ||
      !watching ||
      !prefs.enabled ||
      !prefs.notifications ||
      c?.id !== useApp.getState().snapshot?.state.active ||
      (!prefs.significant && notice.kind === 'powerplay-significant')
    )
      return;
    window.dispatchEvent(new CustomEvent('frameshift-powerplay-notice', { detail: notice }));
  }, [
    scope,
    c?.powerplay?.revision,
    demo,
    watching,
    prefs.enabled,
    prefs.notifications,
    prefs.significant,
  ]);
  return null;
}
