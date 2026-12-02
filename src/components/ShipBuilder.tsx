import { useEffect, useRef, useState, useEffectEvent } from 'react';
import { Ship, Boxes, Wrench, Library } from 'lucide-react';
import { evaluate, importBuild, slotsFor, compatible, type Build } from '../lib/builder';
import { exportSlef, importSlef } from '../lib/slef';
import { command } from '../lib/bridge';
import { download, errorText } from '../lib/utils';
import { useApp } from '../lib/store';
import { tabId, useRoutedTab } from '../lib/routed-tab';
import {
  fingerprint,
  freshSession,
  studioScope,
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
  c?: Commander;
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
  c?: Commander;
  demo: boolean;
  builds: Build[];
  refreshBuilds: () => Promise<void>;
  initialDraft?: Build | null;
  consumeDraft?: () => void;
}) {
  const scope = studioScope(c, demo);
  const savedSession = useShipsStudio((s) => s.sessions[scope]);
  const [initial] = useState(() => freshSession(useApp.getState().builderHull));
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
        'Replace Unsaved Draft?',
        'This will replace your current local draft and pending module edits. Saved builds and journal records are unchanged.',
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
      if (file.size > 500000) throw Error('Build file too large');
      const raw: unknown = JSON.parse(await file.text());
      const next = (Array.isArray(raw) ? importSlef(raw) : [importBuild(raw)]).map((b) => ({
        ...b,
        id: crypto.randomUUID(),
        commanderId: c?.id ?? 'local',
      }));
      setImported(next);
      replace(next[0]);
      setNotice('Imported as a local draft. Review warnings and save to keep it.');
    } catch (e) {
      error(errorText(e));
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
      await command('save_build', { build: next });
      write({ draft: next, baseline: fingerprint(next) });
      await refreshBuilds();
      setNotice('Build saved locally. Your actual ship and recorded inventory are unchanged.');
    } catch (e) {
      error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function save() {
    const existing = builds.find((b) => b.id === build.id);
    if (existing)
      ask(
        'Replace Saved Build?',
        `Replace the saved plan “${existing.name}” with this draft?`,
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
      name: `${source.name} copy`,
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
      error(errorText(e));
    }
  };
  const slot = session.editor
    ? slotsFor(build.ship).find((s) => s.id === session.editor!.slot)
    : undefined;
  return (
    <div className="ships-studio" aria-busy={busy}>
      <header className="studio-page-header">
        <div>
          <Ship size={34} />
          <span>
            <h1>Ships & Builds</h1>
            <p>Fleet management, outfitting, and deterministic build planning.</p>
          </span>
        </div>
        <nav aria-label="Ships & Builds views" className="studio-tabs">
          {studioTabs.map((name, i) => {
            const Icon = [Ship, Boxes, Wrench, Library][i];
            return (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                <Icon size={18} />
                {name}
              </button>
            );
          })}
        </nav>
      </header>
      {demo && (
        <p className="studio-caption">
          SIMULATED REPLAY · fleet, drafts and saved builds are isolated from live records
        </p>
      )}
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
        aria-label="Import build file"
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
              error('No compatible base fitting for this draft slot.');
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
              setNotice(
                'Stored module catalog base fit copied to the draft; recorded engineering and actual storage are unchanged.',
              );
            };
            if (build.modules[id])
              ask(
                'Replace Draft Module?',
                'Replace this draft slot with the stored module’s catalog base fitting?',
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
              Imported SLEF loadouts
              <select
                aria-label="Imported loadout"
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
            <summary>Build Notes & Role</summary>
            <label>
              Role (local label)
              <input
                aria-label="Build role"
                value={build.role ?? ''}
                onChange={(e) => edit({ ...build, role: e.target.value.slice(0, 100) })}
              />
            </label>
            <label>
              Notes
              <textarea
                aria-label="Build notes"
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
              'Delete Saved Build?',
              `Delete “${b.name}” from the local saved library? This cannot be undone. The working draft and journal records are retained.`,
              () => {
                void command('delete_build', { id: b.id, commanderId: c?.id ?? 'local' })
                  .then(refreshBuilds)
                  .then(() => setNotice('Saved build deleted.'))
                  .catch((e) => error(errorText(e)));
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
            if (session.editor!.assignment) modules[slot.id] = session.editor!.assignment;
            else delete modules[slot.id];
            write({ draft: { ...build, modules }, editor: undefined });
            setNotice('Module configuration applied to this draft.');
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
                Confirm
              </Button>
              <Button variant="outline" onClick={() => setConfirmation(null)}>
                Cancel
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
