import { record } from './source-row';
import { snapshotEvent } from './flight-recorder';
import { CommandError } from './command-error';
import type { Snapshot } from './types';

export type SnapshotChange =
  { value: unknown } | { remove: true } | { fields: Record<string, SnapshotChange> };
export type SnapshotFrame = {
  revision: number;
  base_revision?: number;
  patch?: SnapshotChange;
  snapshot?: Snapshot;
};

export type SnapshotChunk = { revision: number; offset: number; data: string; next: number | null };
/** One `get_snapshot` call: the first chunk when `offset` is absent, else the chunk at `offset` of `revision`. */
export type ReadChunk = (offset?: number, revision?: number) => Promise<Snapshot | SnapshotChunk>;

const TRANSFER_ATTEMPTS = 3;

/**
 * Reads a whole snapshot in chunks. WHY: another window can start a transfer of a newer revision part-way
 * through this one; the backend then says the state changed, and reading again from the start is fine.
 */
export async function readSnapshotChunks(read: ReadChunk): Promise<Snapshot> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await readChunksOnce(read);
    } catch (error) {
      if (!(error instanceof CommandError && error.code === 'state_changed')) throw error;
      if (attempt === TRANSFER_ATTEMPTS) throw error;
    }
  }
}

async function readChunksOnce(read: ReadChunk): Promise<Snapshot> {
  const first = await read();
  if ('state' in first) return first;
  const { revision } = first;
  const parts = [first.data];
  let chunk = first;
  while (chunk.next !== null) {
    const offset = chunk.next;
    const next = await read(offset, revision);
    if (
      'state' in next ||
      next.revision !== revision ||
      next.offset !== offset ||
      (next.next !== null && next.next <= offset)
    ) {
      throw new CommandError('state_changed', 'Snapshot changed during transfer');
    }
    chunk = next;
    parts.push(chunk.data);
  }
  return JSON.parse(parts.join('')) as Snapshot;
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
  /** Frames that arrived while a full snapshot was being fetched. */
  private queued: SnapshotFrame[] = [];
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
      this.pending = this.catchUp()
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
  /**
   * Fetches until the newest announced revision is reached. WHY: each fetched snapshot goes to the window at once.
   * With a large history, revisions can arrive faster than a full snapshot transfers, and waiting to catch up
   * first left the window on "Starting".
   */
  private async catchUp(): Promise<Snapshot> {
    snapshotEvent('Refresh', this.wanted, this.current?.stream_revision);
    let latest: Snapshot;
    do {
      this.queued = [];
      latest = this.applyQueued(this.accept(await this.fetch()));
      this.changed(latest);
    } while ((latest.stream_revision ?? Infinity) < this.wanted);
    return latest;
  }
  /** Brings a fetched snapshot forward with the frames that arrived during the fetch, as far as they chain. */
  private applyQueued(fetched: Snapshot): Snapshot {
    let latest = fetched;
    const frames = this.queued.sort((a, b) => a.revision - b.revision);
    this.queued = [];
    for (const frame of frames) {
      const revision = latest.stream_revision ?? 0;
      if (frame.revision <= revision) continue;
      if (frame.snapshot) {
        latest = this.accept({ ...frame.snapshot, stream_revision: frame.revision });
      } else if (frame.patch && frame.base_revision === revision) {
        const next = applySnapshotChange(latest, frame.patch) as Snapshot;
        latest = this.accept({ ...next, stream_revision: frame.revision });
      } else {
        break;
      }
    }
    return latest;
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
    if (this.pending) {
      this.queued.push(frame);
      await this.pending;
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
      await this.refresh();
    }
  }
}
