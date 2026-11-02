import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Copy, MapPin, Navigation, Star, X, Plus } from 'lucide-react';
import { catalog, normalize } from '../lib/catalog';
import { evaluate, type Build } from '../lib/builder';
import type { Commander, ProviderResult } from '../lib/types';
import { materialDemand, type InventoryMaterial } from '../lib/materials-inventory';
import type { EngineeringGoal } from '../lib/engineer-planner';
import {
  materialSources,
  sourceDistance,
  sourceFreshness,
  sourceGroup,
  sourceTarget,
  tradeOptions,
  validatePersonalSource,
  materialSourceVersion,
  type MaterialSource,
} from '../lib/material-sources';
import { command, desktop } from '../lib/bridge';
import { trackSurface, surfaceWindow } from '../lib/surface-client';
import { useApp } from '../lib/store';
import { openSystemSearch, systemScope } from '../lib/system-workspace';
import { formatNumber } from '../lib/utils';
import { MaterialArtwork } from './MaterialArtwork';

const tabs = ['Best locations', 'Details', 'Used in', 'Traders', 'Notes'];
export function MaterialDetails({
  material: m,
  c,
  demo,
  builds,
  goals,
  close,
}: {
  material: InventoryMaterial;
  c?: Commander;
  demo: boolean;
  builds: Build[];
  goals: EngineeringGoal[];
  close: () => void;
}) {
  const opener = useRef(document.activeElement as HTMLElement | null);
  const dialog = useRef<HTMLDialogElement>(null),
    [tab, setTab] = useState(tabs[0]),
    [filter, setFilter] = useState('All');
  const [personal, setPersonal] = useState<MaterialSource[]>([]),
    [ready, setReady] = useState(false),
    [selected, setSelected] = useState(''),
    [notice, setNotice] = useState(''),
    [error, setError] = useState(''),
    [adding, setAdding] = useState(false),
    [saving, setSaving] = useState(false);
  const favorites = useApp((s) => s.favorites),
    toggle = useApp((s) => s.favorite),
    setPage = useApp((s) => s.setPage);
  const scope = `material_locations:${demo ? 'simulated' : 'local'}:${c?.id ?? 'none'}`;
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      opener.current?.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    let disposed = false;
    void command<unknown>('get_preference', { key: scope })
      .then((value) => {
        if (value != null && !Array.isArray(value))
          throw new Error(
            'Stored personal locations are invalid; the original data has been preserved.',
          );
        const rows = ((value ?? []) as unknown[]).map(validatePersonalSource);
        if (!disposed) {
          setPersonal(rows);
          setReady(true);
        }
      })
      .catch((e) => {
        if (!disposed) setError(String(e));
      });
    return () => {
      disposed = true;
    };
  }, [scope]);
  const sources = materialSources(m, personal);
  const displayed = sources
    .filter((s) => filter === 'All' || sourceGroup(s) === filter)
    .sort((a, b) => (sourceDistance(c, a) ?? Infinity) - (sourceDistance(c, b) ?? Infinity));
  const chosen = displayed.find((s) => s.id === selected) ?? displayed[0];
  const target = chosen ? sourceTarget(chosen, m.symbol) : null;
  const compatible = !(
    c?.mode === 'Legacy' &&
    (chosen?.compatibility.includes('4.0') || chosen?.compatibility === 'Live')
  );
  const used = useMemo(
    () =>
      Object.entries(catalog.blueprints).flatMap(([key, b]) =>
        Object.entries(b.grades ?? {})
          .filter(([, g]) =>
            Object.keys((g as any).components ?? {}).some(
              (name) => normalize(name) === normalize(m.name),
            ),
          )
          .map(([grade]) => `${b.name ?? key} · G${grade}`),
      ),
    [m.name],
  );
  const copy = async (value: string, kind: 'System' | 'Coordinates') => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${kind} copied`);
      setError('');
    } catch {
      setError('Clipboard unavailable. Select and copy the displayed text manually.');
    }
  };
  async function track() {
    if (!target || !c || !compatible) return;
    setError('');
    try {
      await trackSurface(c.id, demo, target);
      if (desktop) await surfaceWindow('open');
      setNotice(
        desktop
          ? 'Surface Tracker opened. Tracking continues after this dialog closes.'
          : 'Target saved for the simulated browser tracker preview.',
      );
    } catch (e) {
      setError(String(e));
    }
  }
  async function addPersonal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || saving) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      if (data.get('verified') !== 'on')
        throw new Error('Confirm this is a location you personally verified.');
      const row = validatePersonalSource({
        id: 'personal:' + crypto.randomUUID(),
        materials: [m.symbol],
        systemName: String(data.get('system') ?? '').trim(),
        bodyName: String(data.get('body') ?? '').trim(),
        siteName: String(data.get('site') ?? '').trim(),
        latitude: Number(data.get('latitude')),
        longitude: Number(data.get('longitude')),
        notes: String(data.get('notes') ?? ''),
        observedAt: String(data.get('date')),
        compatibility: data.get('mode'),
        personal: true,
      });
      const next = [...personal, row];
      await command('set_preference', { key: scope, value: next });
      setPersonal(next);
      setSelected(row.id);
      setAdding(false);
      setNotice('Personal location saved separately from reference sites.');
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }
  async function removePersonal(id: string) {
    if (!ready) return;
    try {
      const next = personal.filter((s) => s.id !== id);
      await command('set_preference', { key: scope, value: next });
      setPersonal(next);
      setSelected('');
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <dialog
      className="material-dialog"
      ref={dialog}
      aria-labelledby="material-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <header className="material-detail-header">
        <div className="material-detail-art">
          <MaterialArtwork symbol={m.symbol} category={m.category} eager />
          <small>G{m.grade ?? '?'}</small>
        </div>
        <div>
          <h2 id="material-dialog-title">{m.name}</h2>
          <p>
            {m.category} Material <b>· Grade {m.grade ?? 'unknown'}</b>
          </p>
          <div className="material-detail-totals">
            <strong>
              {m.owned ?? 'Unknown'}
              {m.capacity != null && ` / ${m.capacity}`}
              <small>{m.capacity == null ? 'Owned · limit unverified' : 'Owned / capacity'}</small>
            </strong>
            <strong className={m.missing! > 0 ? 'material-shortage-value' : ''}>
              {m.required}
              <small>Needed for builds / active goals</small>
            </strong>
          </div>
        </div>
        <button
          className="material-dialog-x"
          aria-label="Close material details"
          autoFocus
          onClick={close}
        >
          <X size={23} />
        </button>
      </header>
      <nav className="material-detail-tabs" aria-label="Material detail sections">
        {tabs.map((name) => (
          <button
            key={name}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="material-detail-scroll">
        {tab === 'Best locations' && (
          <>
            <div className="location-filter" aria-label="Location type">
              {['All', 'Surface', 'HGE', 'Mission', 'Other'].map((f) => (
                <button
                  key={f}
                  aria-pressed={filter === f}
                  onClick={() => {
                    setFilter(f);
                    setSelected('');
                  }}
                >
                  {f}
                </button>
              ))}
              <button disabled={!ready} onClick={() => setAdding(!adding)}>
                <Plus size={14} /> Personal location
              </button>
            </div>
            <p className="subtle">
              Select a source. Click system names or coordinates to copy; planet names are plain
              text.
            </p>
            {!displayed.length && (
              <p className="material-empty">
                No reliable {filter === 'All' ? '' : filter.toLowerCase() + ' '}site is currently
                available in the bundled reference for this material. See Details for acquisition
                methods or add a personally verified location.
              </p>
            )}
            <div className="material-location-list">
              {displayed.map((s) => {
                const dist = sourceDistance(c, s);
                return (
                  <article
                    className={`material-location ${chosen?.id === s.id ? 'selected' : ''}`}
                    key={s.id}
                  >
                    <div className="location-identity">
                      <label>
                        <input
                          type="radio"
                          name="material-source"
                          checked={chosen?.id === s.id}
                          onChange={() => setSelected(s.id)}
                        />
                        <span>{s.siteName}</span>
                      </label>
                      {s.systemName ? (
                        <button
                          className="location-copy"
                          aria-label={`Copy system ${s.systemName}`}
                          onClick={() => void copy(s.systemName!, 'System')}
                        >
                          {s.systemName}
                          <Copy size={14} />
                        </button>
                      ) : (
                        <strong>Use current HGE candidates</strong>
                      )}
                      {s.bodyName && <span className="location-body">{s.bodyName}</span>}
                    </div>
                    <div className="location-coordinates">
                      <small>SURFACE COORDINATES</small>
                      {s.latitude != null && s.longitude != null ? (
                        <button
                          className="location-copy"
                          aria-label={`Copy coordinates ${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`}
                          onClick={() =>
                            void copy(
                              `${s.latitude!.toFixed(4)}, ${s.longitude!.toFixed(4)}`,
                              'Coordinates',
                            )
                          }
                        >
                          {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)}
                          <Copy size={14} />
                        </button>
                      ) : (
                        <span>No fixed coordinates</span>
                      )}
                    </div>
                    <div className="location-method">
                      <strong>{s.sourceType}</strong>
                      <span>
                        {dist == null ? 'Distance unavailable' : `${formatNumber(dist)} LY`}
                      </span>
                    </div>
                    <div className="location-notes">
                      <p>{s.notes}</p>
                      <span className="location-confidence">{sourceFreshness(s, c?.mode)}</span>
                      <small>
                        {s.compatibility} ·{' '}
                        {s.observedAt ? `Reported ${s.observedAt}` : 'Report date unknown'} ·
                        Reference reviewed 2026-10-14
                      </small>
                      {s.referenceUrl && (
                        <a href={s.referenceUrl} target="_blank" rel="noreferrer">
                          Source reference ↗
                        </a>
                      )}
                      {s.personal && (
                        <button onClick={() => void removePersonal(s.id)}>
                          Remove personal site
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            {adding && (
              <form className="material-personal-form" onSubmit={addPersonal}>
                <h3>Personally verified surface location</h3>
                <label>
                  System
                  <input name="system" required maxLength={200} />
                </label>
                <label>
                  Planet / body
                  <input name="body" required maxLength={200} />
                </label>
                <label>
                  Site name
                  <input name="site" required maxLength={200} />
                </label>
                <label>
                  Latitude
                  <input name="latitude" type="number" min="-90" max="90" step="any" required />
                </label>
                <label>
                  Longitude
                  <input name="longitude" type="number" min="-180" max="180" step="any" required />
                </label>
                <label>
                  Observed date
                  <input
                    name="date"
                    type="date"
                    required
                    defaultValue={new Date().toISOString().slice(0, 10)}
                  />
                </label>
                <label>
                  Game version
                  <select name="mode" defaultValue={c?.mode === 'Legacy' ? 'Legacy' : 'Live'}>
                    <option>Live</option>
                    <option>Legacy</option>
                  </select>
                </label>
                <label className="wide">
                  Notes
                  <textarea name="notes" maxLength={2000} />
                </label>
                <label className="wide">
                  <input name="verified" type="checkbox" required /> I personally verified this
                  material at these coordinates.
                </label>
                <button disabled={saving} type="submit">
                  {saving ? 'Saving…' : 'Save personal location'}
                </button>
              </form>
            )}
          </>
        )}
        {tab === 'Details' && (
          <div className="material-information">
            <h3>Acquisition</h3>
            <p>
              {m.category === 'Raw'
                ? 'Collect raw materials through surface prospecting, appropriate biological/geological deposits, asteroid mining or eligible mission rewards. A planet or site must actually support the requested element.'
                : m.category === 'Encoded'
                  ? 'Obtain encoded data by scanning ships, wakes, data beacons and appropriate surface data points, or select eligible mission rewards. Fixed sites provide specific data families, not every encoded material.'
                  : 'Collect manufactured materials from suitable ship salvage, signal sources, surface salvage and eligible mission rewards. Consult the material-specific source list; HGE conditions are predictions.'}
            </p>
            <p>
              Family: {m.family} · Grade {m.grade ?? 'unknown'} · Per-material capacity:{' '}
              {m.capacity ?? 'Unknown'}
            </p>
            <p>
              {m.owned == null
                ? 'No quantity is recorded for this material in the selected profile.'
                : `${m.owned} owned in the selected Commander inventory.`}
            </p>
            <p>
              Required {m.required};{' '}
              {m.missing == null ? 'stock unknown' : `${m.missing} missing for saved-build plans`}.
              Quantities are not reserved.
            </p>
          </div>
        )}
        {tab === 'Used in' && (
          <div className="material-information">
            {materialDemand(
              [],
              goals.filter((g) => !builds.some((b) => b.id === g.buildId)),
            )
              .filter((r) => r.materialId === m.symbol)
              .map((row, i) => (
                <p key={`goal:${i}`}>
                  {row.source} · {row.required} required
                </p>
              ))}
            <h3>Saved builds</h3>
            {builds
              .filter((b) =>
                Object.keys(evaluate(b).requirements).some(
                  (n) => normalize(n) === normalize(m.name),
                ),
              )
              .map((b) => (
                <p key={b.id}>
                  {b.name} ·{' '}
                  {
                    Object.entries(evaluate(b).requirements).find(
                      ([n]) => normalize(n) === normalize(m.name),
                    )?.[1]
                  }{' '}
                  required
                </p>
              ))}
            <h3>Blueprints using {m.name}</h3>
            {used.length ? (
              <ul>
                {used.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ) : (
              <p>No supported ship blueprint in the bundled catalogue lists this material.</p>
            )}
          </div>
        )}
        {tab === 'Traders' && (
          <div className="material-information">
            <h3>{m.category} material trading</h3>
            <p>
              Trade within this material type. Different families cost more; quantities are
              estimates until you use an actual trader.
            </p>
            {tradeOptions(m, c).map((o) => (
              <p key={o.material.symbol}>
                Give {o.ratio.pay} {o.material.name} → receive {o.ratio.receive} {m.name} ·{' '}
                {o.owned} recorded in stock
              </p>
            ))}
            <MaterialTraderLocations material={m} c={c} demo={demo} copy={copy} />
            <button
              onClick={() => {
                close();
                openSystemSearch({
                  mode: 'Stations & Services',
                  services: [m.category.toLowerCase()],
                  returnTo: 'Materials',
                });
              }}
            >
              Find nearby material traders
            </button>
            <button onClick={() => setTab('Best locations')}>Back to locations</button>
          </div>
        )}
        {tab === 'Notes' && (
          <div className="material-information">
            <h3>Source and farming notes</h3>
            <p>
              Reference version {materialSourceVersion}. Reports preserve their original dates. Old
              reports and Live/Legacy terrain differences are marked explicitly. Distances use known
              stellar coordinates only.
            </p>
            <p>
              Source sites are reference areas; reaching coordinates does not confirm a deposit.
              Check the game map and actual collected material. Personal sites stay separate for
              this Commander and mode.
            </p>
            {sources.map((s) => (
              <p key={s.id}>
                <b>{s.siteName}</b> — {s.notes}{' '}
                {s.referenceUrl && (
                  <a href={s.referenceUrl} target="_blank" rel="noreferrer">
                    Reference ↗
                  </a>
                )}
              </p>
            ))}
          </div>
        )}
      </div>
      <p className="material-dialog-notice" role="status">
        {notice}
      </p>
      {error && (
        <p className="material-dialog-error" role="alert">
          {error}
        </p>
      )}
      <footer className="material-dialog-footer">
        <button
          disabled={!chosen?.systemName}
          onClick={() => chosen?.systemName && void copy(chosen.systemName, 'System')}
        >
          <Copy size={16} /> Copy System
        </button>
        {chosen?.sourceType === 'HGE' ? (
          <button
            onClick={() => {
              useApp.setState((s) => ({
                hgeMaterial: m.name,
                discoveryRequest: {
                  scope: systemScope(c, demo),
                  serial: (s.discoveryRequest?.serial ?? 0) + 1,
                  page: 'HGE Finder',
                  system: c?.system?.StarSystem || '',
                  material: m.name,
                  confirmed: false,
                },
              }));
              close();
              setPage('HGE Finder');
            }}
          >
            <Navigation size={16} /> Find HGE Candidates
          </button>
        ) : (
          <button
            className="primary"
            disabled={!target || !c || !compatible}
            onClick={() => void track()}
          >
            <MapPin size={16} /> Track Location
          </button>
        )}
        <button
          aria-pressed={favorites.includes(m.symbol)}
          onClick={() => {
            if (!favorites.includes(m.symbol)) toggle(m.symbol);
            setNotice('Added to watchlist');
          }}
        >
          <Star size={16} /> Add to Watchlist
        </button>
        <button onClick={close}>
          <X size={16} /> Close
        </button>
      </footer>
    </dialog>
  );
}
function MaterialTraderLocations({
  material,
  c,
  demo,
  copy,
}: {
  material: InventoryMaterial;
  c?: Commander;
  demo: boolean;
  copy: (value: string, kind: 'System' | 'Coordinates') => Promise<void>;
}) {
  const [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<ProviderResult | null>(null),
    [error, setError] = useState('');
  useEffect(() => {
    let disposed = false;
    void command<boolean | null>('get_preference', { key: 'spansh_opt_in' })
      .then((v) => {
        if (!disposed) setConsent(v === true);
      })
      .catch((e) => {
        if (!disposed) setError(String(e));
      });
    return () => {
      disposed = true;
    };
  }, []);
  const supported = material.family !== 'None' && material.family !== '0';
  async function search() {
    setBusy(true);
    setError('');
    try {
      setResult(
        await command<ProviderResult>('query_spansh', {
          search: {
            kind: 'traders',
            system: c?.system?.StarSystem,
            radius: 100,
            category: material.category,
            page: 0,
          },
          refresh: false,
        }),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h3>Nearby {material.category.toLowerCase()} traders</h3>
      <button
        disabled={!supported || demo || !consent || !c?.system?.StarSystem || busy}
        onClick={() => void search()}
      >
        {busy ? 'Searching…' : 'Search traders within 100 LY'}
      </button>
      {!supported ? (
        <p>This is a special material, outside the standard Material Trader families.</p>
      ) : demo ? (
        <p>Simulated replay does not query external providers.</p>
      ) : !consent ? (
        <p>
          Enable Spansh system-name sharing in Settings to search real community station reports.
        </p>
      ) : !c?.system?.StarSystem ? (
        <p>Current system unknown.</p>
      ) : null}
      {result && (
        <>
          <p>
            {result.provider} ·{' '}
            {result.classification === 'CACHED' ? 'Cached community reports' : 'Community reports'}{' '}
            · Retrieved {result.retrieved_at}
          </p>
          {!(result.data.results ?? []).length && <p>No matching trader reports returned.</p>}
          {(result.data.results ?? []).map((r: any) => (
            <p key={r.id ?? `${r.system_name}:${r.name}`}>
              <strong>{r.name}</strong> ·{' '}
              {typeof r.system_name === 'string' && (
                <button onClick={() => void copy(r.system_name, 'System')}>
                  {r.system_name}
                  <Copy size={12} />
                </button>
              )}{' '}
              ·{' '}
              {typeof r.distance === 'number'
                ? `${formatNumber(r.distance)} LY`
                : 'Distance unavailable'}{' '}
              · Updated {r.updated_at ?? 'unknown'}
            </p>
          ))}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
