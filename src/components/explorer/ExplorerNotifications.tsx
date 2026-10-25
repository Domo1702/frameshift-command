import { useEffect, useRef, useState } from 'react';
import { Compass, X } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { discoveryValue } from '../../lib/explorer';
import { ExplorerDiscoveryValue, type DiscoveryValue } from './ExplorerDiscoveryValue';
import {
  loadExplorerWorkspace,
  newExplorerSession,
  useExplorerWorkspace,
} from '../../lib/explorer-workspace';
import { systemScope } from '../../lib/system-workspace';
import { useApp } from '../../lib/store';
import { desktop } from '../../lib/bridge';
import { loadExplorerOverlay, useExplorerOverlay } from '../../lib/explorer-overlay';
import { intelligencePreferences } from '../../lib/exobiology-prefs';
import { exobiologyOpportunity } from '../../lib/exobiology-opportunity';
import { usePowerIntelligencePrefs } from '../../lib/use-powerplay-intelligence';
type ExplorerNotice = {
  scope: string;
  title: string;
  detail: string;
  showValue: boolean;
  value?: DiscoveryValue;
  kind?: string;
  visit?: string;
};
export function ExplorerNotifications({
  c,
  demo,
  watching,
}: {
  c?: Commander;
  demo: boolean;
  watching: boolean;
}) {
  const config = useExplorerOverlay((s) => s.config),
    delivery = config.settings;
  useEffect(() => {
    void loadExplorerOverlay();
  }, []);
  const scope = systemScope(c, demo),
    prefs =
      useExplorerWorkspace((s) => s.entries[scope]?.notifications) ??
      newExplorerSession().notifications;
  const seen = useRef<{ scope: string; ids: Set<string> }>({ scope: '', ids: new Set() });
  const opportunitySeen = useRef<{ scope: string; ids: Set<string> }>({
    scope: '',
    ids: new Set(),
  });
  const [notices, setNotices] = useState<ExplorerNotice[]>([]);
  const intelligence = intelligencePreferences(
    useExplorerWorkspace((s) => s.entries[scope]?.intelligence),
  );
  const arrivalBusy = useApp((s) => s.arrivalPopupActive);
  const powerPrefs = usePowerIntelligencePrefs((s) => s.prefs);
  const visit =
    c?.explorer?.current_system || String(c?.system?.SystemAddress ?? c?.system?.StarSystem ?? '');
  const notice = notices.find(
    (n) =>
      n.visit === visit &&
      n.scope === scope &&
      (!n.kind?.startsWith('exobiology-') ||
        (intelligence.enabled &&
          intelligence.notifications &&
          (n.kind !== 'exobiology-potential' || intelligence.predictions))),
  );
  const dismiss = () => setNotices((old) => old.filter((n) => n !== notice));
  useEffect(() => {
    if (!powerPrefs.enabled || !powerPrefs.notifications)
      setNotices((old) => old.filter((n) => !n.kind?.startsWith('powerplay-')));
    else if (!powerPrefs.significant)
      setNotices((old) => old.filter((n) => n.kind !== 'powerplay-significant'));
  }, [powerPrefs.enabled, powerPrefs.notifications, powerPrefs.significant]);
  useEffect(() => {
    const receive = (event: Event) => {
      const incoming = (event as CustomEvent).detail;
      if (
        incoming?.scope !== scope ||
        demo ||
        !watching ||
        !String(incoming.kind).startsWith('powerplay-')
      )
        return;
      setNotices((old) =>
        [...old.filter((n) => n.visit === visit), { ...incoming, visit, showValue: false }].slice(
          0,
          8,
        ),
      );
    };
    window.addEventListener('frameshift-powerplay-notice', receive);
    return () => window.removeEventListener('frameshift-powerplay-notice', receive);
  }, [scope, visit, demo, watching]);
  useEffect(() => {
    void loadExplorerWorkspace(scope).catch(() => {});
    setNotices([]);
    opportunitySeen.current = { scope, ids: new Set() };
  }, [scope, demo, watching]);
  useEffect(() => {
    const recent = c?.explorer?.recent ?? [];
    if (seen.current.scope !== scope) {
      seen.current = { scope, ids: new Set(recent.map((r) => r.id)) };
      return;
    }
    const fresh = recent.filter((r) => !seen.current.ids.has(r.id));
    seen.current.ids = new Set(recent.map((r) => r.id));
    if (demo || !watching || c?.id !== useApp.getState().snapshot?.state.active) return;
    const incoming: ExplorerNotice[] = [];
    for (const r of fresh) {
      if (
        r.evidence?.classification !== 'LIVE_CONFIRMED' ||
        Date.now() - Date.parse(r.timestamp) > 15000 ||
        Date.parse(r.timestamp) > Date.now() + 5000
      )
        continue;
      const opportunity = exobiologyOpportunity(r, intelligence);
      if (opportunity && !opportunitySeen.current.ids.has(opportunity.signature)) {
        opportunitySeen.current.ids.add(opportunity.signature);
        incoming.push({ ...opportunity, scope, visit, showValue: true });
      }
      const value = discoveryValue(c, r);
      let kind = '',
        title = '';
      if (r.event === 'NavRoute' || r.event === 'Route') {
        kind = 'route';
        title = 'Exploration route updated';
      } else if (
        r.event === 'ScanOrganic' &&
        ['analyse', 'analyze'].includes(String(r.scan_type).toLowerCase())
      ) {
        kind = 'analysis';
        title = 'Genetic analysis complete';
      } else if (
        r.event === 'ScanOrganic' &&
        ['log', 'sample'].includes(String(r.scan_type).toLowerCase())
      ) {
        kind = 'sampling';
        title =
          String(r.scan_type).toLowerCase() === 'log'
            ? 'First genetic sample recorded'
            : 'Genetic sample recorded';
      } else if (['SAASignalsFound', 'FSSBodySignals'].includes(r.event)) {
        if (r.biological_confirmed === true) {
          kind = 'biology';
          title = 'Biological signals confirmed';
        }
      } else if (r.event === 'CodexEntry') {
        kind = 'codex';
        title = 'Codex entry recorded';
      } else if (
        ['FSDJump', 'CarrierJump', 'Location'].includes(r.event) &&
        c?.explorer?.route?.Route?.at(-1)?.current
      ) {
        kind = 'destination';
        title = 'Exploration destination reached';
      } else if (['Scan', 'SAAScanComplete'].includes(r.event)) {
        if ((value?.credits ?? 0) >= 100000) {
          kind = 'value';
          title = 'High-value body observed';
        }
      }
      if (kind && (prefs[kind] ?? kind === 'sampling'))
        incoming.push({
          scope,
          visit,
          title,
          detail: [r.species, r.body, r.system].filter(Boolean).join(' · '),
          value,
          showValue: ['biology', 'sampling', 'analysis', 'value'].includes(kind),
        });
    }
    if (incoming.length)
      setNotices((old) => [...old.filter((n) => n.visit === visit), ...incoming].slice(0, 8));
  }, [scope, c?.explorer?.revision, demo, watching]);
  useEffect(() => {
    if (!notice || arrivalBusy) return;
    const t = setTimeout(() => setNotices((old) => old.filter((n) => n !== notice)), 3000);
    return () => clearTimeout(t);
  }, [notice, arrivalBusy]);
  if (
    !notice ||
    arrivalBusy ||
    notice.scope !== scope ||
    (!notice.kind?.startsWith('powerplay-') && !delivery.enabled) ||
    (!notice.kind?.startsWith('powerplay-') &&
      desktop &&
      config.supported &&
      delivery.mode === 'game') ||
    demo ||
    !watching
  )
    return null;
  return (
    <div
      className="arrival-alert-layer console-alert-layer"
      aria-label={
        notice.kind?.startsWith('powerplay-') ? 'Powerplay notifications' : 'Explorer notifications'
      }
    >
      <section className={`console-notice ${notice.kind || ''}`} role="status">
        <button
          className="arrival-notice-open"
          onClick={() => {
            useApp
              .getState()
              .setPage(notice.kind?.startsWith('powerplay-') ? 'Powerplay' : 'Explorer');
            dismiss();
          }}
        >
          <Compass className="arrival-compact-icon" size={26} />
          <span className="arrival-compact-content">
            <strong>{notice.title}</strong>
            <span>{notice.detail}</span>
            {notice.showValue && <ExplorerDiscoveryValue value={notice.value} />}
            <small>
              {notice.kind === 'exobiology-potential'
                ? 'Environmental prediction · bonuses excluded'
                : notice.value
                  ? 'Base estimate · bonuses excluded'
                  : notice.kind?.startsWith('powerplay-')
                    ? 'Live Journal · Powerplay'
                    : 'Journal confirmed · Explorer'}
            </small>
          </span>
        </button>
        <button
          className="arrival-alert-close"
          aria-label="Dismiss Explorer alert"
          onClick={dismiss}
        >
          <X size={16} />
        </button>
      </section>
    </div>
  );
}
