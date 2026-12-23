import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import type { Commander, Observation } from '../../lib/types';
import { discoveryValue, explorerIndex } from '../../lib/explorer';
import {
  loadExplorerWorkspace,
  newExplorerSession,
  useExplorerWorkspace,
} from '../../lib/explorer-workspace';
import { systemScope } from '../../lib/system-workspace';
import { useApp } from '../../lib/store';
import { intelligencePreferences } from '../../lib/exobiology-prefs';
import { exobiologyOpportunity } from '../../lib/exobiology-opportunity';
import { sampleCollection } from '../../lib/sample-collection';
import { scanSpecies, scanSpeciesKey } from '../../lib/scan-species';
import {
  notificationSystemKey,
  emitNotification,
  type NotificationInput,
} from '../../lib/notifications';

export function ExplorerNotifications({
  c,
  demo,
  watching,
}: {
  c?: Commander | undefined;
  demo: boolean;
  watching: boolean;
}) {
  const scope = systemScope(c, demo),
    prefs =
      useExplorerWorkspace((s) => s.entries[scope]?.notifications) ??
      newExplorerSession().notifications;
  const intelligence = intelligencePreferences(
    useExplorerWorkspace((s) => s.entries[scope]?.intelligence),
  );
  const seen = useRef({ connection: '', ids: new Set<string>() }),
    opportunitySeen = useRef({ ids: new Set<string>() });
  useLayoutEffect(() => {
    // WHY: this background runtime has no screen; the Explorer screen loads the same workspace and shows the error.
    void loadExplorerWorkspace(scope).catch(() => {});
  }, [scope]);
  // Runs when the Explorer records a new observation; reads the current preferences without re-running on their change.
  const observe = useEffectEvent(() => {
    const recent = c?.explorer?.recent ?? [],
      connection = `${scope}:${demo}:${watching}`;
    if (seen.current.connection !== connection) {
      seen.current = { connection, ids: new Set(recent.map((r) => r.id)) };
      opportunitySeen.current.ids.clear();
      return;
    }
    const fresh = recent.filter((r) => !seen.current.ids.has(r.id));
    seen.current.ids = new Set(recent.map((r) => r.id));
    if (demo || !watching || c?.id !== useApp.getState().snapshot?.state.active) return;
    const base = (
      r: Observation,
    ): Omit<
      NotificationInput,
      'severity' | 'title' | 'description' | 'verification' | 'dedupKey'
    > => {
      const body = (
        explorerIndex(c, scope).bodies.get(String(r.system_key ?? c?.explorer?.current_system)) ??
        []
      ).find((b) =>
        r.body_id != null ? String(b.BodyID) === String(r.body_id) : b.body === r.body,
      );
      const detail = body
        ? {
            ...(typeof body.PlanetClass === 'string' ? { type: body.PlanetClass } : {}),
            ...(typeof body.DistanceFromArrivalLS === 'number' &&
            Number.isFinite(body.DistanceFromArrivalLS)
              ? { distanceLs: body.DistanceFromArrivalLS }
              : {}),
            ...(typeof body.Landable === 'boolean' ? { landable: body.Landable } : {}),
            ...(['Terraformable', 'Terraformed'].includes(String(body.TerraformState))
              ? { terraformable: true }
              : {}),
          }
        : undefined;
      return {
        scope,
        category: 'exobiology',
        system: r.system ?? c?.system?.StarSystem,
        systemKey: String(r.system_key ?? notificationSystemKey(c)),
        body: r.body,
        bodyKey: r.body_id != null ? `${r.system_key}:${r.body_id}` : undefined,
        source: 'Live journal',
        sourceId: r.id,
        timestamp: r.timestamp,
        ...(detail && Object.keys(detail).length ? { bodyDetails: detail } : {}),
        destination: {
          module: 'Explorer',
          system: r.system,
          systemKey: r.system_key,
          bodyKey: r.body_id != null ? `${r.system_key}:${r.body_id}` : undefined,
        },
      };
    };
    for (const r of fresh) {
      if (
        r.evidence?.classification !== 'LIVE_CONFIRMED' ||
        Date.now() - Date.parse(r.timestamp) > 15000 ||
        Date.parse(r.timestamp) > Date.now() + 5000
      )
        continue;
      // A sample has its own richer card. Do not queue an opportunity for the
      // same input first and delay the collection feedback by a popup duration.
      const collection = sampleCollection(c, r);
      const opportunity = collection
        ? undefined
        : exobiologyOpportunity(r, { ...intelligence, notifications: true });
      const scan = scanSpecies(c, r, intelligence.enabled && intelligence.predictions);
      const signature =
        opportunity &&
        (scan ? `${opportunity.signature}:${scanSpeciesKey(r, scan)}` : opportunity.signature);
      if (opportunity && signature && !opportunitySeen.current.ids.has(signature)) {
        opportunitySeen.current.ids.add(signature);
        void emitNotification({
          ...base(r),
          severity: opportunity.kind === 'exobiology-high' ? 'high' : 'potential',
          title: opportunity.title,
          localizedCopy: {
            title:
              opportunity.kind === 'exobiology-high'
                ? 'events.exoConfirmed'
                : 'events.exoPotential',
            ...(opportunity.place && {
              detail: {
                key:
                  opportunity.kind === 'exobiology-high'
                    ? 'events.exoIdentified'
                    : 'events.exoPredicted',
                values: { place: opportunity.place },
              },
            }),
          },
          description: opportunity.detail,
          verification: opportunity.kind === 'exobiology-high' ? 'journal' : 'predicted',
          dedupKey: signature,
          estimatedValue: opportunity.value,
          ...(scan ? { scanSpecies: scan } : {}),
        });
      }
      const value = discoveryValue(c, r);
      let kind = '',
        title = '',
        titleKey: NonNullable<NotificationInput['localizedCopy']>['title'];
      if (
        r.event === 'ScanOrganic' &&
        ['analyse', 'analyze'].includes(String(r.scan_type).toLowerCase())
      ) {
        kind = 'analysis';
        title = 'Genetic analysis complete';
        titleKey = 'events.analysis';
      } else if (
        r.event === 'ScanOrganic' &&
        ['log', 'sample'].includes(String(r.scan_type).toLowerCase())
      ) {
        kind = 'sampling';
        title =
          String(r.scan_type).toLowerCase() === 'log'
            ? 'First genetic sample recorded'
            : 'Genetic sample recorded';
        titleKey =
          String(r.scan_type).toLowerCase() === 'log' ? 'events.firstSample' : 'events.sample';
      } else if (['SAASignalsFound', 'FSSBodySignals'].includes(r.event)) {
        if (r.biological_confirmed === true) {
          kind = 'biology';
          title = 'Biological signals confirmed';
          titleKey = 'events.biology';
        }
      } else if (r.event === 'CodexEntry') {
        kind = 'codex';
        title = 'Codex entry recorded';
        titleKey = 'events.codex';
      } else if (['Scan', 'SAAScanComplete'].includes(r.event)) {
        if ((value?.credits ?? 0) >= 100000) {
          kind = 'value';
          title = 'High-value body observed';
          titleKey = 'events.valuableBody';
        }
      }
      if (kind && !(opportunity && scan) && (prefs[kind] ?? kind === 'sampling'))
        void emitNotification({
          ...base(r),
          severity: 'info',
          title,
          localizedCopy: {
            ...(titleKey && { title: titleKey }),
            ...(!r.species &&
              !r.body &&
              !r.system && {
                detail: { key: 'events.explorationUpdated' },
              }),
          },
          description:
            [r.species, r.body, r.system].filter(Boolean).join(' · ') ||
            'Exploration journal updated',
          verification: 'journal',
          dedupKey: r.id,
          ...(collection ? { sampleCollection: collection } : {}),
          ...(scan ? { scanSpecies: scan } : {}),
          ...(['biology', 'sampling', 'analysis', 'value'].includes(kind) && value
            ? { estimatedValue: { credits: value.credits, basis: value.basis } }
            : {}),
        });
    }
  });
  const revision = c?.explorer?.revision;
  useLayoutEffect(() => {
    observe();
  }, [scope, revision, demo, watching]);
  return null;
}
