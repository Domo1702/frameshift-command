import type { Snapshot } from './types';

export type SnapshotChange =
  { value: unknown } | { remove: true } | { fields: Record<string, SnapshotChange> };
export type SnapshotFrame = {
  revision: number;
  base_revision?: number;
  patch?: SnapshotChange;
  snapshot?: Snapshot;
};

/** Copy only changed branches: large history indexes retain their object identity. */
export function applySnapshotChange(before: unknown, patch: SnapshotChange): unknown {
  if ('value' in patch) return patch.value;
  if (!('fields' in patch)) return undefined;
  const old =
    before && typeof before === 'object' && !Array.isArray(before)
      ? (before as Record<string, unknown>)
      : {};
  const next = { ...old };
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
  accept(snapshot: Snapshot) {
    if (
      !this.current ||
      snapshot.stream_revision == null ||
      snapshot.stream_revision >= (this.current.stream_revision ?? 0)
    ) {
      this.current = snapshot;
    }
    return this.current;
  }
  async refresh(): Promise<Snapshot> {
    if (!this.pending) {
      this.pending = (async () => {
        do {
          this.accept(await this.fetch());
        } while ((this.current?.stream_revision ?? Infinity) < this.wanted);
        return this.current!;
      })().finally(() => {
        this.pending = undefined;
      });
    }
    return this.pending;
  }
  async receive(frame: SnapshotFrame | Snapshot) {
    // Browser fixtures and earlier desktop event contracts remain compatible.
    if ('state' in frame) {
      this.changed(this.accept(frame));
      return;
    }
    this.wanted = Math.max(this.wanted, frame.revision);
    if (frame.revision <= (this.current?.stream_revision ?? 0)) return;
    if (frame.snapshot) {
      this.changed(this.accept({ ...frame.snapshot, stream_revision: frame.revision }));
    } else if (
      this.current &&
      frame.patch &&
      frame.base_revision === this.current.stream_revision
    ) {
      const next = applySnapshotChange(this.current, frame.patch) as Snapshot;
      this.changed(this.accept({ ...next, stream_revision: frame.revision }));
    } else this.changed(await this.refresh());
  }
}
