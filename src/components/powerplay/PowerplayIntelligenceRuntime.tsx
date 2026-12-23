import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import { notificationSystemKey, emitNotification } from '../../lib/notifications';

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
  c?: Commander | undefined;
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
  const observe = useEffectEvent(() => {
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
      c?.id !== useApp.getState().snapshot?.state.active
    )
      return;
    void emitNotification({
      scope,
      category: 'powerplay',
      severity: notice.kind === 'powerplay-significant' ? 'high' : 'info',
      title: notice.title,
      localizedCopy: {
        title: notice.kind === 'powerplay-significant' ? 'events.powerChange' : 'events.powerRank',
        ...(notice.power &&
          notice.rank != null && {
            detail: {
              key: 'events.powerRankDetail',
              values: { power: notice.power, rank: notice.rank },
            },
          }),
      },
      description: notice.detail,
      system: c?.system?.StarSystem,
      systemKey: notificationSystemKey(c),
      source: 'Live journal',
      sourceId: String(c?.powerplay?.revision ?? ''),
      verification: 'journal',
      timestamp: new Date().toISOString(),
      dedupKey: JSON.stringify([notice.kind, notice.title, notice.detail]),
      destination: { module: 'Powerplay', system: c?.system?.StarSystem },
      relevance: notice.kind === 'powerplay-significant' ? 'system' : 'commander',
    });
  });
  // Compares with the commander as last seen each time the Powerplay record or the settings change.
  useLayoutEffect(
    () => observe(),
    [
      scope,
      c?.powerplay?.revision,
      demo,
      watching,
      prefs.enabled,
      prefs.notifications,
      prefs.significant,
    ],
  );
  return null;
}
