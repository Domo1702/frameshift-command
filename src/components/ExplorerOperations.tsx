import { useTranslation } from 'react-i18next';
import { useEffect, useLayoutEffect, useRef, useState, useEffectEvent } from 'react';
import { Compass, History, MapPin, Settings2, Ship, User, Wallet } from 'lucide-react';
import type { Commander } from '../lib/types';
import { useApp } from '../lib/store';
import { tabId, useRoutedTab } from '../lib/routed-tab';
import {
  explorerIndex,
  gameRoute,
  known,
  systemId,
  text,
  type Waypoint,
  type IndexedBody,
} from '../lib/explorer';
import {
  explorerTabLabels,
  explorerViews,
  loadExplorerWorkspace,
  newExplorerSession,
  saveExplorerWorkspace,
  useExplorerWorkspace,
  type ExplorerSession,
  type ExplorerView,
} from '../lib/explorer-workspace';
import { openSystemSearch, systemScope } from '../lib/system-workspace';
import { shipName } from '../lib/catalog';
import { useRouteKnowledge } from '../lib/use-route-knowledge';
import { CopyText, Note, Status } from './explorer/ExplorerShared';
import { ExplorerOverview } from './explorer/ExplorerOverview';
import { ExplorerRoute } from './explorer/ExplorerRoute';
import { BodyDetails, ExplorerBodies } from './explorer/ExplorerBodies';
import { ExplorerBiology } from './explorer/ExplorerBiology';
import { ExplorerHistory } from './explorer/ExplorerHistory';
import { ExplorerEarningsStrip } from './explorer/ExplorerEarningsStrip';
import { StudioModal } from './studio/StudioModal';
import { ExplorerOverlaySettings } from './explorer/ExplorerOverlaySettings';
import { ExobiologySettings } from './explorer/ExobiologySettings';
import './explorer/explorer.css';
import './explorer/route-knowledge.css';
import { localizedErrorText } from '../lib/localized-text';
export function ExplorerOperations({
  c,
  demo,
  external = false,
}: {
  c?: Commander | undefined;
  demo: boolean;
  external?: boolean;
}) {
  const { t: l10n, i18n } = useTranslation(['exploration', 'common']);
  const scope = systemScope(c, demo),
    saved = useExplorerWorkspace((s) => s.entries[scope]);
  const session = saved ?? newExplorerSession(),
    view = session.view;
  // explorerIndex caches the index per commander and Explorer revision, so this returns the same object between events.
  const index = explorerIndex(c, scope);
  const activeId = useApp((s) => s.snapshot?.state.active),
    connected = useApp((s) => s.snapshot?.connection.status === 'Watching');
  const [error, setError] = useState(''),
    [detail, setDetail] = useState<IndexedBody>(),
    [history, setHistory] = useState(false),
    [settings, setSettings] = useState(false);
  const container = useRef<HTMLDivElement>(null),
    scopeRef = useRef(scope);
  useLayoutEffect(() => {
    scopeRef.current = scope;
  }, [scope]);
  const simpleOverview = view === 'Overview';
  useLayoutEffect(() => {
    if (!simpleOverview || !container.current) return;
    const element = container.current;
    let frame = 0;
    const fit = () => {
      const top = element.getBoundingClientRect().top + window.scrollY;
      const height = `${Math.floor(Math.max(660, Math.min(960, window.innerHeight - top - 12)))}px`;
      if (element.style.getPropertyValue('--ex-workspace-height') !== height)
        element.style.setProperty('--ex-workspace-height', height);
    };
    const scheduleFit = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          fit();
        });
    };
    fit();
    window.addEventListener('resize', scheduleFit);
    const observer = new ResizeObserver(scheduleFit);
    if (element.parentElement) observer.observe(element.parentElement);
    return () => {
      window.removeEventListener('resize', scheduleFit);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [simpleOverview]);
  const update = (patch: Partial<ExplorerSession>) => {
    useExplorerWorkspace.getState().update(scope, patch);
    void saveExplorerWorkspace(scope).catch((e) => {
      if (scopeRef.current === scope)
        setError(
          l10n('explorerOperations.message.saveFailed', { error: localizedErrorText(i18n, e) }),
        );
    });
  };
  // Reads the current language when a load fails, without reloading when only that changes.
  const loadFailed = useEffectEvent((e: unknown) =>
    setError(l10n('explorerOperations.message.loadFailed', { error: localizedErrorText(i18n, e) })),
  );
  useEffect(() => {
    void loadExplorerWorkspace(scope).catch(loadFailed);
  }, [scope]);
  // The saved position is restored when the view opens, not again each time it is saved.
  const savedScroll = useEffectEvent((v: ExplorerView) => session.scroll[v] ?? 0);
  useLayoutEffect(() => {
    const main = document.scrollingElement;
    if (main) main.scrollTop = savedScroll(view);
    return () => {
      if (main) {
        useExplorerWorkspace.getState().update(scope, {
          scroll: {
            ...(useExplorerWorkspace.getState().entries[scope]?.scroll ?? {}),
            [view]: main.scrollTop,
          },
        });
        // WHY: this runs while the screen unmounts, so there is nowhere to show an error; the next save retries.
        void saveExplorerWorkspace(scope).catch(() => {});
      }
    };
  }, [scope, view]);
  const current = systemId(c),
    selectedSystem = session.system ?? current;
  const system = index.systems.get(selectedSystem),
    bodies = index.bodies.get(selectedSystem) ?? [];
  const body =
    bodies.find((b) => b.key === session.body) ||
    bodies.find((b) => b.signals?.some((s) => text(s.Type).toLowerCase().includes('biological'))) ||
    bodies[0];
  const route: Waypoint[] =
    session.mode === 'In-game Route'
      ? gameRoute(c)
      : (session.mode === 'Imported CSV' ? session.imported : session.destinations).map((w) => {
          const observed =
            index.systems.get(w.address ?? '') ?? index.byName.get(w.system.trim().toLowerCase());
          return {
            ...w,
            visited:
              observed?.visited_at &&
              observed.visited_at > (w.addedAt ?? session.importedAt ?? '9999')
                ? observed.visited_at
                : undefined,
          };
        });
  const knowledge = useRouteKnowledge(c, route, demo, external);
  const changeView = (next: ExplorerView) => update({ view: next });
  const biology = (b?: { key?: string }, species?: string) => {
    setDetail(undefined);
    update({ view: 'Exobiology', body: b?.key ?? body?.key, species });
  };
  const currentShip = c?.current_ship ? c.ships[c.current_ship] : undefined;
  useRoutedTab('Explorer', tabId(view), (id) => {
    const next = explorerViews.find((v) => tabId(v) === id);
    if (next) changeView(next);
  });
  return (
    <div
      className={`explorer-operations ${simpleOverview ? 'ex-simple-workspace' : ''}`}
      ref={container}
      aria-label={l10n('explorerOperations.accessible.explorerOperations')}
    >
      <header className="ex-page-header">
        <Compass size={35} />
        <div>
          <h1>
            {simpleOverview ? (
              <>
                {l10n('explorerOperations.text.explorer')}
                <span className="sr-only">{l10n('explorerOperations.text.exobiology')}</span>
              </>
            ) : (
              l10n('explorerOperations.heading.explorerExobiology')
            )}
          </h1>
          <p>{l10n('explorerOperations.text.liveJournalIntelligence')}</p>
        </div>
        <button onClick={() => setHistory(true)}>
          <History size={16} />
          {l10n('explorerOperations.action.historyDiscoveries')}
        </button>
        <button
          aria-label={l10n('explorerOperations.accessible.explorerNotificationSettings')}
          onClick={() => setSettings(true)}
        >
          <Settings2 size={17} />
        </button>
      </header>
      <div className={`ex-commander-strip ${view === 'Overview' ? 'ex-overview-strip' : ''}`}>
        <span>
          <User size={20} />
          <strong>CMDR {c?.name || l10n('common:status.unknown')}</strong>
        </span>
        <span>
          <Ship size={20} />
          <strong>
            {currentShip ? shipName(currentShip.Ship) : l10n('explorerOperations.text.unknownShip')}
          </strong>
        </span>
        <span>
          <MapPin size={19} />
          <strong>{c?.system?.StarSystem || l10n('explorerOperations.text.unknownSystem')}</strong>
        </span>
        <Status kind={connected ? 'good' : 'info'}>
          {demo
            ? l10n('explorerOperations.text.simulatedReplay')
            : connected
              ? l10n('explorerOperations.text.journalLive')
              : l10n('explorerOperations.text.journalOfflineCached')}
        </Status>
        <span>
          <Wallet size={18} />
          {known(c?.credits, ' Cr')}
        </span>
      </div>
      <nav
        className="ex-tabs"
        aria-label={l10n('explorerOperations.accessible.explorerWorkspaceViews')}
      >
        {explorerViews.map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => changeView(v)}>
            {l10n(explorerTabLabels[v])}
          </button>
        ))}
      </nav>
      {(view === 'Overview' || view === 'Exobiology') && (
        <ExplorerEarningsStrip index={index} demo={demo} compact={simpleOverview} />
      )}
      {error && (
        <div className="ex-error" role="alert">
          {error}
          <button onClick={() => setError('')}>{l10n('explorerOperations.action.dismiss')}</button>
        </div>
      )}
      {view === 'Overview' && (
        <ExplorerOverview
          c={c}
          demo={demo}
          index={index}
          bodies={index.bodies.get(current) ?? []}
          route={route}
          knowledge={knowledge}
          system={index.systems.get(current)}
          session={session}
          update={update}
          onRoute={() => changeView('Active Route')}
          onAllBodies={() => update({ view: 'System & Bodies', system: undefined })}
          onBody={setDetail}
          onBiologyBody={(b, species) => {
            update({ system: undefined });
            biology(b, species);
          }}
          onHistory={() => setHistory(true)}
          onSettings={() => setSettings(true)}
        />
      )}
      {view === 'Active Route' && (
        <ExplorerRoute
          c={c}
          route={route}
          knowledge={knowledge}
          session={session}
          index={index}
          update={update}
          onError={setError}
          onSystem={(id) => update({ system: id, view: 'System & Bodies', body: undefined })}
        />
      )}
      {(view === 'System & Bodies' || view === 'Exobiology') && (
        <>
          <div className="ex-context-bar">
            <label>
              {l10n('explorerOperations.text.recordedSystem')}
              <select
                aria-label={l10n('explorerOperations.accessible.explorerSelectedSystem')}
                value={selectedSystem}
                onChange={(e) =>
                  update({
                    system: e.target.value === current ? undefined : e.target.value,
                    body: undefined,
                    species: undefined,
                  })
                }
              >
                <option value={current}>
                  {c?.system?.StarSystem || l10n('explorerOperations.option.currentSystem')}
                  {l10n('explorerOperations.option.liveLocation')}
                </option>
                {[...index.systems.entries()]
                  .filter(([id]) => id !== current)
                  .map(([id, s]) => (
                    <option key={id} value={id}>
                      {s.name || l10n('explorerOperations.text.unknownSystem')}
                    </option>
                  ))}
              </select>
            </label>
            <CopyText
              value={system?.name || c?.system?.StarSystem || ''}
              label={l10n('explorerOperations.label.copySystem')}
            />
            <button
              onClick={() =>
                openSystemSearch({
                  system: system?.name || c?.system?.StarSystem || '',
                  returnTo: 'Explorer',
                })
              }
            >
              {l10n('explorerOperations.action.openSystemSearch')}
            </button>
            <Status>
              {system?.fss_complete
                ? l10n('explorerOperations.text.fssCompletionRecorded')
                : l10n('explorerOperations.text.partialUnknownSurvey')}
            </Status>
          </div>
          {view === 'System & Bodies' ? (
            <ExplorerBodies bodies={bodies} onSelect={setDetail} onBiology={biology} />
          ) : (
            <ExplorerBiology
              body={body}
              bodies={bodies}
              index={index}
              c={c}
              demo={demo}
              activeId={activeId}
              connected={demo || connected}
              species={session.species}
              onSpecies={(id) => update({ species: id })}
              onBody={(b) => update({ body: b.key, species: undefined })}
              onDetails={setDetail}
              onError={setError}
            />
          )}
        </>
      )}
      {view === 'Overview' && (
        <div className="ex-actions">
          <button
            disabled={!c?.system?.StarSystem}
            onClick={() =>
              openSystemSearch({ system: c?.system?.StarSystem, returnTo: 'Explorer' })
            }
          >
            {l10n('explorerOperations.action.openCurrentSystem')}
          </button>
          <button onClick={() => useApp.getState().setPage('Galaxy Map')}>
            {l10n('explorerOperations.action.openGalaxyMap')}
          </button>
          <button onClick={() => changeView('Active Route')}>
            {l10n('explorerOperations.action.manageLocalDestinations')}
          </button>
          <button onClick={() => useApp.getState().setPage('Materials')}>
            {l10n('explorerOperations.action.engineeringMaterials')}
          </button>
        </div>
      )}
      {detail && (
        <BodyDetails
          body={detail}
          index={index}
          onClose={() => setDetail(undefined)}
          onBiology={biology}
        />
      )}
      {history && <ExplorerHistory commander={c} index={index} onClose={() => setHistory(false)} />}
      {settings && (
        <StudioModal
          title={l10n('explorerOperations.title.explorerNotifications')}
          onClose={() => setSettings(false)}
        >
          <div className="explorer-operations">
            <ExobiologySettings commander={c} replay={demo} />
            <Note>{l10n('explorerOperations.text.discoveryAlertsUse')}</Note>
            {Object.entries({
              biology: l10n('explorerOperations.label.alertBiology'),
              analysis: l10n('explorerOperations.label.alertAnalysis'),
              sampling: l10n('explorerOperations.label.alertSampling'),
              codex: l10n('explorerOperations.label.alertCodex'),
              value: l10n('explorerOperations.label.alertValue'),
            }).map(([key, label]) => (
              <label key={key} className="ex-checkbox">
                <input
                  type="checkbox"
                  checked={
                    (session.notifications[key] ?? newExplorerSession().notifications[key]) === true
                  }
                  onChange={(e) =>
                    update({ notifications: { ...session.notifications, [key]: e.target.checked } })
                  }
                />
                {label}
              </label>
            ))}
            <ExplorerOverlaySettings />
          </div>
        </StudioModal>
      )}
      <Note>{l10n('explorerOperations.text.journalConfirmedObservations')}</Note>
    </div>
  );
}
