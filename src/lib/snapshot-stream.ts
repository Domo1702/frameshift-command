import { record } from './source-row';
import { snapshotEvent } from './flight-recorder';
import type { Snapshot } from './types';

export type SnapshotChange =
  { value: unknown } | { remove: true } | { fields: Record<string, SnapshotChange> };
export type SnapshotFrame = {
  revision: number;
  base_revision?: number;
  patch?: SnapshotChange;
  snapshot?: Snapshot;
};

const MAX_RECOVERY_ATTEMPTS_WITHOUT_PROGRESS = 3;

/** A stale snapshot source can be retried later, but must not keep one refresh alive indefinitely. */
export class SnapshotSyncError extends Error {
  readonly recoverable = true;
  constructor() {
    super(
      'Snapshot recovery could not reach the latest stream revision. Retry synchronization later.',
    );
    this.name = 'SnapshotSyncError';
  }
}

/** Copy only changed branches: large history indexes retain their object identity. */
export function applySnapshotChange(before: unknown, patch: SnapshotChange): unknown {
  if ('value' in patch) return patch.value;
  if (!('fields' in patch)) return undefined;
  const old = record(before) ?? {};
  const next: Record<string, unknown> = { ...old };
  for (const [key, change] of Object.entries(patch.fields)) {
    if ('remove' in change) delete next[key];
    else
      Object.defineProperty(next, key, {
        value: applySnapshotChange(Object.hasOwn(old, key) ? old[key] : undefined, change),
        enumerable: true,
        writable: true,
        configurable: true,
      });
  }
  return next;
}

export class SnapshotReceiver {
  current?: Snapshot;
  private wanted = 0;
  private pending?: Promise<Snapshot>;
  constructor(
    private fetch: () => Promise<Snapshot>,
    private changed: (s: Snapshot) => void,
  ) {}
  /** Keeps the snapshot unless it is older than the current one; returns the one kept. */
  accept(snapshot: Snapshot): Snapshot {
    const current = this.current;
    if (
      current &&
      snapshot.stream_revision != null &&
      snapshot.stream_revision < (current.stream_revision ?? 0)
    ) {
      snapshotEvent('Stale', snapshot.stream_revision, current.stream_revision);
      return current;
    }
    snapshotEvent('Accepted', snapshot.stream_revision, current?.stream_revision);
    this.current = snapshot;
    return snapshot;
  }
  async refresh(): Promise<Snapshot> {
    if (!this.pending) {
      this.pending = (async () => {
        snapshotEvent('Refresh', this.wanted, this.current?.stream_revision);
        let latest: Snapshot;
        let noProgress = 0;
        while (true) {
          const previousRevision = this.current?.stream_revision ?? 0;
          latest = this.accept(await this.fetch());
          const revision = latest.stream_revision ?? Infinity;
          if (revision >= this.wanted) return latest;
          if (revision > previousRevision) noProgress = 0;
          else noProgress++;
          if (noProgress >= MAX_RECOVERY_ATTEMPTS_WITHOUT_PROGRESS) {
            throw new SnapshotSyncError();
          }
        }
      })()
        .catch((error: unknown) => {
          snapshotEvent('RefreshFailed', this.wanted, this.current?.stream_revision);
          throw error;
        })
        .finally(() => {
          this.pending = undefined;
        });
    }
    return this.pending;
  }
  async receive(frame: SnapshotFrame | Snapshot) {
    // Browser fixtures and earlier desktop event contracts remain compatible.
    if ('state' in frame) {
      snapshotEvent('Received', frame.stream_revision);
      this.changed(this.accept(frame));
      return;
    }
    snapshotEvent('Received', frame.revision, frame.base_revision);
    this.wanted = Math.max(this.wanted, frame.revision);
    if (frame.revision <= (this.current?.stream_revision ?? 0)) {
      snapshotEvent('Stale', frame.revision, this.current?.stream_revision);
      return;
    }
    if (frame.snapshot) {
      this.changed(this.accept({ ...frame.snapshot, stream_revision: frame.revision }));
    } else if (
      this.current &&
      frame.patch &&
      frame.base_revision === this.current.stream_revision
    ) {
      // WHY: the backend computed the patch between two snapshots, so applying it to this one gives a snapshot.
      const next = applySnapshotChange(this.current, frame.patch) as Snapshot;
      this.changed(this.accept({ ...next, stream_revision: frame.revision }));
    } else {
      if (frame.patch) snapshotEvent('BaseMismatch', frame.revision, frame.base_revision);
      this.changed(await this.refresh());
    }
  }
}
