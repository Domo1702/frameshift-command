import { useTranslation } from 'react-i18next';
import { catalog } from '../lib/catalog';
import { deleteBuild, saveBuild } from '../lib/saved-builds';
import { useEffect, useRef, useState, useEffectEvent } from 'react';
import { Ship, Boxes, Wrench, Library } from 'lucide-react';
import { evaluate, importBuild, slotsFor, compatible, type Build } from '../lib/builder';
import { exportSlef, importSlef } from '../lib/slef';
import { download } from '../lib/utils';
import { LocalizedError, localizedErrorText } from '../lib/localized-text';
import { useApp } from '../lib/store';
import { tabId, useRoutedTab } from '../lib/routed-tab';
import {
  fingerprint,
  freshSession,
  studioScope,
  studioTabLabels,
  studioTabs,
  storedBase,
  useShipsStudio,
  type StudioSession,
  type StudioTab,
} from '../lib/ships-studio';
import type { Commander } from '../lib/types';
import { FleetView } from './studio/FleetView';
import { StoredModulesView } from './studio/StoredModulesView';
import { BuildPlannerView } from './studio/BuildPlannerView';
import { ModuleConfiguration } from './studio/ModuleConfiguration';
import { SavedBuildsView } from './studio/SavedBuildsView';
import { StudioModal } from './studio/StudioModal';
import { Button } from './ui/button';
import '../ships-studio.css';

export function ShipBuilder(props: {
  c?: Commander | undefined;
  demo: boolean;
  builds: Build[];
  refreshBuilds: () => Promise<void>;
  initialDraft?: Build | null;
  consumeDraft?: () => void;
}) {
  return <ShipStudio key={studioScope(props.c, props.demo)} {...props} />;
}
function ShipStudio({
  c,
  demo,
  builds,
  refreshBuilds,
  initialDraft,
  consumeDraft,
}: {
  c?: Commander | undefined;
  demo: boolean;
  builds: Build[];
  refreshBuilds: () => Promise<void>;
  initialDraft?: Build | null;
  consumeDraft?: () => void;
}) {
  const { t: l10n, i18n } = useTranslation(['commander', 'common']);
  const scope = studioScope(c, demo);
  const savedSession = useShipsStudio((s) => s.sessions[scope]);
  const [initial] = useState(() => {
    const fresh = freshSession(useApp.getState().builderHull);
    // The first draft is named in the display language, as the planner names the drafts it makes.
    const draft = {
      ...fresh.draft,
      name: l10n('buildPlannerView.text.draftName', {
        name: catalog.ships[fresh.draft.ship].properties.name,
      }),
    };
    return { ...fresh, draft, baseline: fingerprint(draft) };
  });
  const session = savedSession ?? initial,
    build = session.draft;
  const [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    detail: string;
    action: () => void;
  } | null>(null);
  const [imported, setImported] = useState<Build[]>([]);
  const importRef = useRef<HTMLInputElement>(null),
    received = useRef<string | null>(null);
  const globalTab = useApp((s) => s.builderTab);
  const dirty = fingerprint(build) !== session.baseline;
  const write = (change: Partial<StudioSession>) =>
    useShipsStudio
      .getState()
      .update(scope, { ...(useShipsStudio.getState().sessions[scope] ?? session), ...change });
  const edit = (draft: Build) => write({ draft });
  const error = (message: string) => useApp.getState().setError(message);
  const ask = (title: string, detail: string, action: () => void) =>
    setConfirmation({ title, detail, action });
  const replace = (draft: Build, clean = false) => {
    const action = () => {
      write({
        draft: structuredClone(draft),
        baseline: clean ? fingerprint(draft) : session.baseline,
        tab: 'Build Planner',
        editor: undefined,
      });
      useApp.getState().setBuilderTab('Build planner');
    };
    if (dirty || session.editor)
      ask(
        l10n('shipStudio.confirm.replaceDraftTitle'),
        l10n('shipStudio.confirm.replaceDraftDetail'),
        action,
      );
    else action();
  };
  // A draft handed over from another screen is taken once.
  const takeDraft = useEffectEvent(() => {
    if (initialDraft && received.current !== initialDraft.id) {
      received.current = initialDraft.id;
      replace(initialDraft);
      consumeDraft?.();
    }
  });
  const draftId = initialDraft?.id;
  useEffect(() => {
    takeDraft();
  }, [draftId]);
  // The app's tab switch opens the matching tab here.
  const followGlobalTab = useEffectEvent((next: typeof globalTab) => {
    if (next === 'Build planner') write({ tab: 'Build Planner' });
    else if (next === 'Stored modules') write({ tab: 'Stored Modules' });
  });
  useEffect(() => {
    followGlobalTab(globalTab);
  }, [globalTab]);
  /** Imports a build file (SLEF or this app's own format) as a local draft; errors show on the page. */
  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 500000) throw new LocalizedError('commander:shipStudio.error.fileTooLarge');
      const raw: unknown = JSON.parse(await file.text());
      const next = (Array.isArray(raw) ? importSlef(raw) : [importBuild(raw)]).map((b) => ({
        ...b,
        id: crypto.randomUUID(),
        commanderId: c?.id ?? 'local',
      }));
      setImported(next);
      replace(next[0]);
      setNotice(l10n('shipStudio.message.imported'));
    } catch (e) {
      error(localizedErrorText(i18n, e));
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  }
  const tab = session.tab;
  const setTab = (next: StudioTab) => {
    write({ tab: next });
    useApp
      .getState()
      .setBuilderTab(
        next === 'Build Planner'
          ? 'Build planner'
          : next === 'Stored Modules'
            ? 'Stored modules'
            : next,
      );
  };
  useRoutedTab('Ships & Builds', tabId(tab), (id) => {
    const next = studioTabs.find((t) => tabId(t) === id);
    if (next) setTab(next);
  });
  async function persist(draft: Build) {
    if (busy) return;
    const stats = evaluate(draft);
    if (stats.errors.length) {
      error(stats.errors.join('; '));
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const next = {
        ...draft,
        commanderId: c?.id ?? 'local',
        updatedAt: now,
        createdAt: draft.createdAt ?? now,
      };
      await saveBuild(next);
      write({ draft: next, baseline: fingerprint(next) });
      await refreshBuilds();
      setNotice(l10n('shipStudio.message.buildSaved'));
    } catch (e) {
      error(localizedErrorText(i18n, e));
    } finally {
      setBusy(false);
    }
  }
  function save() {
    const existing = builds.find((b) => b.id === build.id);
    if (existing)
      ask(
        l10n('shipStudio.confirm.replaceSavedTitle'),
        l10n('shipStudio.confirm.replaceSavedDetail', { name: existing.name }),
        () =>
          void persist({
            ...build,
            id:
              (existing.commanderId ?? 'local') !== (c?.id ?? 'local')
                ? crypto.randomUUID()
                : build.id,
          }),
      );
    else void persist(build);
  }
  const duplicate = (source: Build) =>
    replace({
      ...structuredClone(source),
      id: crypto.randomUUID(),
      commanderId: c?.id ?? 'local',
      name: l10n('shipStudio.text.copyName', { name: source.name }),
      updatedAt: undefined,
      createdAt: undefined,
    });
  const exportBuild = (draft: Build, slef: boolean) => {
    try {
      download(
        `${draft.name || 'build'}.${slef ? 'slef' : 'frameshift'}.json`,
        slef ? exportSlef(draft) : draft,
      );
    } catch (e) {
      error(localizedErrorText(i18n, e));
    }
  };
  const editor = session.editor;
  const slot = editor ? slotsFor(build.ship).find((s) => s.id === editor.slot) : undefined;
  return (
    <div className="ships-studio" aria-busy={busy}>
      <header className="studio-page-header">
        <div>
          <Ship size={34} />
          <span>
            <h1>{l10n('shipStudio.heading.shipsBuilds')}</h1>
            <p>{l10n('shipStudio.text.fleetManagementOutfitting')}</p>
          </span>
        </div>
        <nav aria-label={l10n('shipStudio.accessible.shipsBuildsViews')} className="studio-tabs">
          {studioTabs.map((name, i) => {
            const Icon = [Ship, Boxes, Wrench, Library][i];
            return (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                <Icon size={18} />
                {l10n(studioTabLabels[name])}
              </button>
            );
          })}
        </nav>
      </header>
      {demo && <p className="studio-caption">{l10n('shipStudio.text.simulatedReplayFleet')}</p>}
      {notice && (
        <p className="studio-notice" role="status">
          {notice}
        </p>
      )}
      <input
        ref={importRef}
        hidden
        type="file"
        accept=".json"
        aria-label={l10n('shipStudio.accessible.importBuildFile')}
        onChange={(e) => void importFile(e.target.files?.[0])}
      />
      {tab === 'My Fleet' && (
        <FleetView
          c={c}
          selected={session.fleet}
          onSelect={(fleet) => write({ fleet })}
          onDraft={replace}
          onStored={() => setTab('Stored Modules')}
          onError={error}
        />
      )}
      {tab === 'Stored Modules' && (
        <StoredModulesView
          c={c}
          demo={demo}
          draft={build}
          onError={error}
          onReuse={(record, id) => {
            const module = storedBase(record),
              target = slotsFor(build.ship).find((s) => s.id === id);
            if (!module || !target || !compatible(target, module)) {
              error(l10n('shipStudio.message.noCompatibleBase'));
              return;
            }
            const action = () => {
              edit({
                ...build,
                modules: {
                  ...build.modules,
                  [id]: { moduleId: module.id, enabled: true, priority: 1 },
                },
              });
              setTab('Build Planner');
              setNotice(l10n('shipStudio.message.storedModuleCopied'));
            };
            if (build.modules[id])
              ask(
                l10n('shipStudio.confirm.replaceModuleTitle'),
                l10n('shipStudio.confirm.replaceModuleDetail'),
                action,
              );
            else action();
          }}
        />
      )}
      {tab === 'Build Planner' && (
        <>
          {imported.length > 1 && (
            <label>
              {l10n('shipStudio.text.importedSlefLoadouts')}
              <select
                aria-label={l10n('shipStudio.accessible.importedLoadout')}
                value={build.id}
                onChange={(e) => {
                  const next = imported.find((b) => b.id === e.target.value);
                  if (next) replace(next);
                }}
              >
                {imported.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <BuildPlannerView
            build={build}
            c={c}
            demo={demo}
            edit={edit}
            replace={replace}
            openSlot={(id) =>
              write({
                editor: {
                  slot: id,
                  assignment: build.modules[id] ? structuredClone(build.modules[id]) : undefined,
                },
              })
            }
            save={save}
            duplicate={() => duplicate(build)}
            exportBuild={(slef) => exportBuild(build, slef)}
            importFile={() => importRef.current?.click()}
            dirty={dirty}
            onError={error}
            selectedSlot={session.editor?.slot}
          />
          <details className="studio-frame studio-build-metadata">
            <summary>{l10n('shipStudio.text.buildNotesRole')}</summary>
            <label>
              {l10n('shipStudio.text.roleLocalLabel')}
              <input
                aria-label={l10n('shipStudio.accessible.buildRole')}
                value={build.role ?? ''}
                onChange={(e) => edit({ ...build, role: e.target.value.slice(0, 100) })}
              />
            </label>
            <label>
              {l10n('shipStudio.text.notes')}
              <textarea
                aria-label={l10n('shipStudio.accessible.buildNotes')}
                value={build.notes ?? ''}
                onChange={(e) => edit({ ...build, notes: e.target.value.slice(0, 2000) })}
              />
            </label>
          </details>
        </>
      )}
      {tab === 'Saved Builds' && (
        <SavedBuildsView
          builds={builds.filter(
            (b) => !b.commanderId || b.commanderId === 'local' || b.commanderId === c?.id,
          )}
          c={c}
          demo={demo}
          load={(b) => replace(b, true)}
          duplicate={duplicate}
          remove={(b) =>
            ask(
              l10n('shipStudio.confirm.deleteSavedTitle'),
              l10n('shipStudio.confirm.deleteSavedDetail', { name: b.name }),
              () => {
                void deleteBuild(b.id, c?.id ?? 'local')
                  .then(refreshBuilds)
                  .then(() => setNotice(l10n('shipStudio.message.buildDeleted')))
                  .catch((e) => error(localizedErrorText(i18n, e)));
              },
            )
          }
          exportBuild={exportBuild}
          importFile={() => importRef.current?.click()}
        />
      )}
      {session.editor && slot && tab === 'Build Planner' && (
        <ModuleConfiguration
          key={`${build.id}:${slot.id}`}
          build={build}
          slot={slot}
          assignment={session.editor.assignment}
          c={c}
          demo={demo}
          change={(assignment) => write({ editor: { slot: slot.id, assignment } })}
          apply={() => {
            const modules = { ...build.modules };
            const assignment = session.editor?.assignment;
            if (assignment) modules[slot.id] = assignment;
            else delete modules[slot.id];
            write({ draft: { ...build, modules }, editor: undefined });
            setNotice(l10n('shipStudio.message.moduleApplied'));
          }}
          cancel={() => write({ editor: undefined })}
        />
      )}
      {confirmation && (
        <StudioModal
          title={confirmation.title}
          onClose={() => setConfirmation(null)}
          actions={
            <>
              <Button
                onClick={() => {
                  const action = confirmation.action;
                  setConfirmation(null);
                  action();
                }}
              >
                {l10n('common:actions.confirm')}
              </Button>
              <Button variant="outline" onClick={() => setConfirmation(null)}>
                {l10n('common:actions.cancel')}
              </Button>
            </>
          }
        >
          <p>{confirmation.detail}</p>
        </StudioModal>
      )}
    </div>
  );
}
