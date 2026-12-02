import { useEffect, useRef, useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import type { Commander } from '../lib/types';
import { useApp } from '../lib/store';
import {
  collectionLifetime,
  materialPickups,
  pickupStorage,
  type MaterialPickup,
} from '../lib/material-collection';
import { materialArtwork } from '../lib/material-artwork';
import { Button } from './ui/button';
import './material-collection.css';

type RecentPickup = MaterialPickup & { expires: number };
export function MaterialCollectionNotice({ c, demo }: { c?: Commander; demo: boolean }) {
  const watching = useApp((s) => s.snapshot?.connection.status === 'Watching');
  const scope = JSON.stringify([
    c?.id,
    c?.mode,
    c?.system?.SystemAddress ?? c?.system?.StarSystem,
    c?.companion.SurfaceSession?.timestamp,
    !demo && watching,
  ]);
  const seen = useRef({ scope: '', ids: new Set<string>() });
  const [recent, setRecent] = useState<{ scope: string; rows: RecentPickup[] }>({
    scope: '',
    rows: [],
  });
  const pickups = c?.companion.MaterialCollections;
  useEffect(() => {
    const rows = materialPickups(c);
    if (seen.current.scope !== scope) {
      seen.current = { scope, ids: new Set(rows.map((r) => r.id)) };
      setRecent({ scope, rows: [] });
      return;
    }
    const fresh = rows.filter((r) => !seen.current.ids.has(r.id));
    seen.current.ids = new Set(rows.map((r) => r.id));
    if (demo || !watching || !fresh.length) return;
    const now = Date.now();
    const live = fresh.filter((r) => {
      const received = Date.parse(r.evidence.retrieved_at);
      return received <= now + 5_000 && received > now - collectionLifetime;
    });
    if (!live.length) return;
    setRecent((previous) => {
      const combined = [
        ...(previous.scope === scope ? previous.rows : []),
        ...live.map((r) => ({ ...r, expires: now + collectionLifetime })),
      ];
      // One row per material, most recent first; all events in a watcher batch count.
      const latest = new Map<string, RecentPickup>();
      for (const row of combined.filter((r) => r.expires > now)) {
        const key = normalizeKey(row.name),
          prior = latest.get(key);
        latest.delete(key);
        latest.set(key, { ...row, collected: row.collected + (prior?.collected ?? 0) });
      }
      return { scope, rows: [...latest.values()].reverse().slice(0, 3) };
    });
  }, [scope, pickups, c, demo, watching]);
  useEffect(() => {
    if (!recent.rows.length) return;
    const timeout = setTimeout(
      () =>
        setRecent((value) => ({
          ...value,
          rows: value.rows.filter((row) => row.expires > Date.now()),
        })),
      Math.max(1, Math.min(...recent.rows.map((row) => row.expires)) - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [recent]);
  const visible = !demo && watching && recent.scope === scope ? recent.rows : [];
  return (
    <div className="material-collection-region" role="status" aria-live="polite" aria-atomic="true">
      {!!c && visible.length > 0 && (
        <section className="material-collection-notice" aria-label="Material collection storage">
          <header>
            <span>
              <PackagePlus size={18} /> MATERIALS COLLECTED
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Dismiss material collection notice"
              onClick={() => setRecent({ scope, rows: [] })}
            >
              <X size={16} />
            </Button>
          </header>
          <div className="material-pickup-list">
            {visible.map((pickup) => {
              const storage = pickupStorage(c, pickup),
                art = materialArtwork(pickup.name.toLowerCase());
              const tone =
                storage.percentFree === 0
                  ? 'full'
                  : storage.percentFree != null && storage.percentFree <= 10
                    ? 'low'
                    : 'normal';
              return (
                <article key={normalizeKey(pickup.name)} className={`material-pickup ${tone}`}>
                  {art ? <img src={art} alt="" /> : <PackagePlus size={26} aria-hidden="true" />}
                  <div className="material-pickup-info">
                    <strong>
                      {storage.name} <span>+{pickup.collected}</span>
                    </strong>
                    <small>
                      {storage.category} ·{' '}
                      {storage.owned != null
                        ? `${storage.owned}${storage.capacity ? ` / ${storage.capacity}` : ''} stored`
                        : 'Inventory total unknown'}
                    </small>
                    {storage.percentFree != null && (
                      <progress
                        aria-label={`${storage.name} storage used`}
                        max={storage.capacity ?? 0}
                        value={Math.min(storage.owned ?? 0, storage.capacity ?? 0)}
                      />
                    )}
                  </div>
                  <div className="material-pickup-free">
                    <strong>{storage.percentFree != null ? `${storage.percentFree}%` : '—'}</strong>
                    <small>
                      {storage.percentFree == null
                        ? 'limit unverified'
                        : storage.percentFree === 0
                          ? 'FULL'
                          : 'space left'}
                    </small>
                  </div>
                </article>
              );
            })}
          </div>
          <footer>
            Storage limits apply to each material · Latest pickups · Clears after 30 seconds
          </footer>
        </section>
      )}
    </div>
  );
}
const normalizeKey = (name: string) => name.toLowerCase();
