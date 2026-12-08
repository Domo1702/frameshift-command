import { useTranslation } from 'react-i18next';
import { readPreference, savePreference } from '../lib/preferences';
import {
  createContext,
  Fragment,
  type PointerEvent,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { ArrowDown, ArrowUp, GripVertical, RotateCcw, Settings2 } from 'lucide-react';
import { combatOrder, moveCombatPanel, type CombatPanelId } from '../lib/combat-layout';
import './combat-panel-layout.css';
type Panel = { id: CombatPanelId; title: string; content: ReactNode; pinned?: boolean };
const Tools = createContext<ReactNode>(null);
export function CombatPanelTools() {
  return useContext(Tools);
}

/** One responsive flow, scoped to the existing Commander/replay preferences store. */
export function CombatPanelLayout({
  scope,
  panels,
  banner,
  toolbar,
}: {
  scope: string;
  panels: Panel[];
  banner?: ReactNode;
  toolbar?: ReactNode;
}) {
  const { t: l10n } = useTranslation('combat');
  const [order, setOrder] = useState(combatOrder(null));
  const [ready, setReady] = useState(false),
    [editing, setEditing] = useState(false);
  const [error, setError] = useState<'' | 'load' | 'save'>(''),
    [status, setStatus] = useState('');
  const [dragged, setDragged] = useState<CombatPanelId | null>(null),
    [over, setOver] = useState<CombatPanelId | null>(null);
  const latest = useRef(order),
    queue = useRef(Promise.resolve()),
    alive = useRef(true);
  const pointer = useRef<{
    id: CombatPanelId;
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    started: boolean;
  } | null>(null);
  const key = `operations_combat_layout:${scope}`;
  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    void readPreference(key)
      .then((value) => {
        if (cancelled) return;
        const next = combatOrder(value);
        latest.current = next;
        setOrder(next);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setError('load');
      });
    return () => {
      cancelled = true;
      alive.current = false;
    };
  }, [key]);
  // Pointer capture works in Windows WebView as well as browsers, without taking
  // over the application's native file-drop handler. Scroll near an edge while held.
  const panelUnder = useEffectEvent((x: number, y: number) => panelAt(x, y));
  useEffect(() => {
    if (!dragged) return;
    let frame = 0;
    function tick() {
      const p = pointer.current;
      const handle = document.querySelector(`[data-panel-id="${dragged}"] .ops-panel-grip`);
      if (!p || !handle) return;
      let scroll = handle.parentElement;
      while (
        scroll &&
        !(
          scroll.scrollHeight > scroll.clientHeight &&
          /auto|scroll/.test(getComputedStyle(scroll).overflowY)
        )
      )
        scroll = scroll.parentElement;
      const el = scroll ?? document.scrollingElement;
      if (el) {
        const rect = scroll?.getBoundingClientRect();
        const top = Math.max(0, rect?.top ?? 0),
          bottom = Math.min(innerHeight, rect?.bottom ?? innerHeight);
        const delta = p.y < top + 48 ? -10 : p.y > bottom - 48 ? 10 : 0;
        if (delta) {
          el.scrollTop += delta;
          setOver(panelUnder(p.x, p.y));
        }
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dragged]);
  const movable = order
    .map((id) => panels.find((p) => p.id === id && !p.pinned))
    .filter((p): p is Panel => !!p);
  const pinned = panels.filter((p) => p.pinned);
  const visible = [...pinned, ...movable];
  function save(next: CombatPanelId[]) {
    latest.current = next;
    setOrder(next);
    setError('');
    // Serialize writes so quick moves cannot let an older layout overwrite a newer one.
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        await savePreference(key, { version: 1, order: next });
      })
      .then(() => {
        if (alive.current) setError('');
      })
      .catch(() => {
        if (alive.current)
          setError('save');
      });
  }
  function move(from: CombatPanelId, to: CombatPanelId) {
    if (!ready || from === to || pinned.some((p) => p.id === from || p.id === to)) return;
    const next = moveCombatPanel(latest.current, from, to);
    save(next);
    const title = panels.find((p) => p.id === from)?.title;
    setStatus(title ? l10n('combatPanelLayout.message.panelMoved', { title }) : '');
  }
  function step(id: CombatPanelId, delta: number) {
    const ids = latest.current.filter((v) => panels.some((p) => p.id === v && !p.pinned));
    const to = ids[ids.indexOf(id) + delta];
    if (to) move(id, to);
  }
  function panelAt(x: number, y: number): CombatPanelId | null {
    const id = document.elementFromPoint(x, y)?.closest<HTMLElement>('.ops-layout-panel')
      ?.dataset.panelId;
    return panels.find((p) => p.id === id && !p.pinned)?.id ?? null;
  }
  function cancelDrag() {
    pointer.current = null;
    setDragged(null);
    setOver(null);
  }
  function start(e: PointerEvent<HTMLButtonElement>, id: CombatPanelId) {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      started: false,
    };
  }
  function drag(e: PointerEvent<HTMLButtonElement>) {
    const p = pointer.current;
    if (!p || p.pointerId !== e.pointerId) return;
    p.x = e.clientX;
    p.y = e.clientY;
    if (!p.started && Math.hypot(p.x - p.startX, p.y - p.startY) >= 6) {
      p.started = true;
      setDragged(p.id);
    }
    if (p.started) setOver(panelAt(p.x, p.y));
  }
  function drop(e: PointerEvent<HTMLButtonElement>) {
    const p = pointer.current;
    if (!p || p.pointerId !== e.pointerId) return;
    const target = panelAt(e.clientX, e.clientY);
    if (p.started && target) move(p.id, target);
    cancelDrag();
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
  }
  return (
    <>
      <div className="ops-layout-toolbar ops-toolbar">
        {toolbar}
        <button
          disabled={!ready}
          aria-pressed={editing}
          onClick={() => {
            setEditing((v) => !v);
            cancelDrag();
            setStatus('');
          }}
        >
          <Settings2 size={15} />
          {editing
            ? l10n('combatPanelLayout.action.doneArranging')
            : l10n('combatPanelLayout.action.arrangePanels')}
        </button>
        {editing && (
          <>
            <span>{l10n('combatPanelLayout.text.dragPanelHandle')}</span>
            <button
              onClick={() => {
                save(combatOrder(null));
                setStatus(l10n('combatPanelLayout.message.defaultOrderRestored'));
              }}
            >
              <RotateCcw size={14} />
              {l10n('combatPanelLayout.action.resetPanelOrder')}
            </button>
          </>
        )}
        <span className="ops-layout-status" role="status" aria-live="polite">
          {status}
        </span>
        {error && (
          <span role="alert">
            {error === 'load'
              ? l10n('combatPanelLayout.message.loadFailed')
              : l10n('combatPanelLayout.message.saveFailed')}
            {ready && (
              <button onClick={() => save(latest.current)}>
                {l10n('combatPanelLayout.action.retrySavingArrangement')}
              </button>
            )}
          </span>
        )}
      </div>
      <div
        className={`ops-combat-layout ${editing ? 'is-arranging' : ''}`}
        aria-label={l10n('combatPanelLayout.accessible.combatPanels')}
      >
        {visible.map((panel, index) => (
          <Fragment key={panel.id}>
            <div
              className={`ops-layout-panel ${dragged === panel.id ? 'is-dragging' : ''} ${over === panel.id && dragged !== panel.id ? 'is-drop-target' : ''}`}
              data-panel-id={panel.id}
              data-pinned={panel.pinned ? 'true' : undefined}
              data-fill-row={
                panel.pinned || (index === visible.length - 1 && movable.length % 2 === 1)
                  ? 'true'
                  : undefined
              }
            >
              <Tools.Provider
                value={
                  editing && !panel.pinned ? (
                    <div className="ops-panel-tools">
                      <button
                        className="ops-panel-grip"
                        onPointerDown={(e) => start(e, panel.id)}
                        onPointerMove={drag}
                        onPointerUp={drop}
                        onPointerCancel={cancelDrag}
                        onLostPointerCapture={cancelDrag}
                        onKeyDown={(e) => {
                          if (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.key)) {
                            e.preventDefault();
                            step(panel.id, ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1);
                          }
                          if (e.key === 'Escape') {
                            setEditing(false);
                            cancelDrag();
                          }
                        }}
                        aria-label={l10n('combatPanelLayout.accessible.move', {
                          title: panel.title,
                        })}
                        title={l10n('combatPanelLayout.title.dragUseArrow')}
                      >
                        <GripVertical size={17} />
                      </button>
                      <button
                        disabled={panel.id === movable[0]?.id}
                        onClick={() => step(panel.id, -1)}
                        aria-label={l10n('combatPanelLayout.accessible.moveEarlier', {
                          title: panel.title,
                        })}
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        disabled={panel.id === movable[movable.length - 1]?.id}
                        onClick={() => step(panel.id, 1)}
                        aria-label={l10n('combatPanelLayout.accessible.moveLater', {
                          title: panel.title,
                        })}
                      >
                        <ArrowDown size={14} />
                      </button>
                    </div>
                  ) : null
                }
              >
                {panel.content}
              </Tools.Provider>
            </div>
            {banner &&
              index === (pinned.length ? pinned.length - 1 : Math.min(1, visible.length - 1)) && (
                <div className="ops-layout-banner">{banner}</div>
              )}
          </Fragment>
        ))}
      </div>
    </>
  );
}
