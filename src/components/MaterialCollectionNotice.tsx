import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { useJournalGameTerms } from '../localization/terminology/journal';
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
import { materialCategoryText } from '../lib/materials-inventory';
import { localizedText } from '../lib/localized-text';
import { Button } from './ui/button';
import './material-collection.css';

type RecentPickup = MaterialPickup & { expires: number };
export function MaterialCollectionNotice({
  c,
  demo,
}: {
  c?: Commander | undefined;
  demo: boolean;
}) {
  const { t: l10n, i18n } = useTranslation('engineering');
  const termLocale = useGameTermLocale();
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
  const terms = useJournalGameTerms(visible.map((row) => row.evidence));
  return (
    <div className="material-collection-region" role="status" aria-live="polite" aria-atomic="true">
      {!!c && visible.length > 0 && (
        <section
          className="material-collection-notice"
          aria-label={l10n('materialCollectionNotice.accessible.materialCollectionStorage')}
        >
          <header>
            <span>
              <PackagePlus size={18} />
              {l10n('materialCollectionNotice.text.materialsCollected')}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={l10n('materialCollectionNotice.accessible.dismissMaterialCollection')}
              onClick={() => setRecent({ scope, rows: [] })}
            >
              <X size={16} />
            </Button>
          </header>
          <div className="material-pickup-list">
            {visible.map((pickup) => {
              const storage = pickupStorage(c, pickup),
                art = materialArtwork(pickup.name.toLowerCase());
              const label = gameLabel(termLocale, 'material', pickup.name, storage.name, {
                sourceId: pickup.evidence.source_id,
                terms,
              });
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
                      {label} <span>+{pickup.collected}</span>
                    </strong>
                    <small>
                      {localizedText(i18n, materialCategoryText(storage.category))} ·{' '}
                      {storage.owned != null
                        ? l10n('materialCollectionNotice.text.stored', {
                            owned: storage.owned,
                            value: storage.capacity ? ` / ${storage.capacity}` : '',
                          })
                        : l10n('materialCollectionNotice.text.inventoryTotalUnknown')}
                    </small>
                    {storage.percentFree != null && (
                      <progress
                        aria-label={l10n('materialCollectionNotice.accessible.storageUsed', {
                          name: label,
                        })}
                        max={storage.capacity ?? 0}
                        value={Math.min(storage.owned ?? 0, storage.capacity ?? 0)}
                      />
                    )}
                  </div>
                  <div className="material-pickup-free">
                    <strong>{storage.percentFree != null ? `${storage.percentFree}%` : '—'}</strong>
                    <small>
                      {storage.percentFree == null
                        ? l10n('materialCollectionNotice.text.limitUnverified')
                        : storage.percentFree === 0
                          ? l10n('materialTerms.storageFull')
                          : l10n('materialCollectionNotice.text.spaceLeft')}
                    </small>
                  </div>
                </article>
              );
            })}
          </div>
          <footer>{l10n('materialCollectionNotice.text.storageLimitsApply')}</footer>
        </section>
      )}
    </div>
  );
}
const normalizeKey = (name: string) => name.toLowerCase();
