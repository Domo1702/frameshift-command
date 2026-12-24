import { describe, expect, it } from 'vitest';
import {
  applySnapshotChange,
  readSnapshotChunks,
  SnapshotReceiver,
  type ReadChunk,
  type SnapshotChange,
} from './snapshot-stream';
import { CommandError } from './command-error';
import type { Snapshot } from './types';
const snapshot = (revision = 1, demo = false): Snapshot => ({
  stream_revision: revision,
  demo,
  state: { commanders: {}, active: null, events_processed: 1 },
  connection: { status: 'Watching' },
});
describe('incremental desktop snapshots', () => {
  it('changes only updated branches, retains history identity and handles null/deletion/arrays', () => {
    const history = { old: { body: 'Synthetic' } };
    const before = { history, nullable: 1, remove: true, route: [1, 2] };
    const after = applySnapshotChange(before, {
      fields: {
        nullable: { value: null },
        remove: { remove: true },
        route: { value: [3] },
      },
    }) as typeof before;
    expect(after.history).toBe(history);
    expect(after.nullable).toBeNull();
    expect(after).not.toHaveProperty('remove');
    expect(after.route).toEqual([3]);
    expect(before.route).toEqual([1, 2]);
  });
  it('accepts ordered updates and ignores duplicate/late frames including late initial reads', async () => {
    const changed: Snapshot[] = [];
    const receiver = new SnapshotReceiver(
      () => Promise.resolve(snapshot()),
      (s) => changed.push(s),
    );
    receiver.accept(snapshot());
    await receiver.receive({
      revision: 2,
      base_revision: 1,
      patch: { fields: { demo: { value: true } } },
    });
    expect(receiver.current?.demo).toBe(true);
    await receiver.receive({ revision: 2, base_revision: 1, patch: { value: snapshot() } });
    receiver.accept(snapshot(1));
    expect(changed).toHaveLength(1);
    expect(receiver.current?.stream_revision).toBe(2);
  });
  it('resynchronizes on a missed update or cold subscription without mixing replay state', async () => {
    let calls = 0;
    const receiver = new SnapshotReceiver(
      () => {
        calls++;
        return Promise.resolve(snapshot(4, true));
      },
      () => {},
    );
    await receiver.receive({ revision: 4, base_revision: 3, patch: { value: {} } });
    expect(calls).toBe(1);
    expect(receiver.current?.demo).toBe(true);
    await receiver.receive({
      revision: 5,
      base_revision: 4,
      patch: { fields: { demo: { value: false } } },
    });
    expect(receiver.current?.demo).toBe(false);
  });
  it('coalesces recovery requests and fetches again if a newer event arrived while recovering', async () => {
    let resolve!: (s: Snapshot) => void,
      calls = 0;
    const receiver = new SnapshotReceiver(
      () => {
        calls++;
        return calls === 1
          ? new Promise((r) => {
              resolve = r;
            })
          : Promise.resolve(snapshot(5));
      },
      () => {},
    );
    const first = receiver.receive({ revision: 3, base_revision: 2 });
    const second = receiver.receive({ revision: 5, base_revision: 4 });
    resolve(snapshot(3));
    await Promise.all([first, second]);
    expect(calls).toBe(2);
    expect(receiver.current?.stream_revision).toBe(5);
  });
  it('hands each fetched snapshot to the window while newer revisions keep arriving', async () => {
    const changed: number[] = [];
    let calls = 0;
    const receiver: SnapshotReceiver = new SnapshotReceiver(
      async () => {
        calls++;
        const revision = calls;
        await Promise.resolve();
        // A large change is announced while this transfer is still running.
        if (revision < 3) void receiver.receive({ revision: revision + 1 });
        return snapshot(revision);
      },
      (s) => changed.push(s.stream_revision ?? 0),
    );
    const latest = await receiver.refresh();
    expect(changed).toEqual([1, 2, 3]);
    expect(latest.stream_revision).toBe(3);
  });
  it('brings a fetched snapshot forward with patches that arrived during the fetch', async () => {
    let calls = 0;
    const receiver: SnapshotReceiver = new SnapshotReceiver(
      async () => {
        calls++;
        await Promise.resolve();
        void receiver.receive({
          revision: 2,
          base_revision: 1,
          patch: { fields: { demo: { value: true } } },
        });
        return snapshot(1);
      },
      () => {},
    );
    const latest = await receiver.refresh();
    expect(calls).toBe(1);
    expect(latest.stream_revision).toBe(2);
    expect(latest.demo).toBe(true);
  });
  it('reads a snapshot again when another window replaced its transfer', async () => {
    const replaced = new CommandError('state_changed', 'Snapshot transfer changed');
    let attempts = 0;
    const read: ReadChunk = (offset) => {
      if (offset === undefined) {
        attempts++;
        return Promise.resolve(
          attempts === 1
            ? { revision: 1, offset: 0, data: '{"stream_revision":', next: 19 }
            : snapshot(2),
        );
      }
      return Promise.reject(replaced);
    };
    expect((await readSnapshotChunks(read)).stream_revision).toBe(2);
    expect(attempts).toBe(2);
    const broken: ReadChunk = () => Promise.reject(new CommandError('storage', 'Disk failed'));
    await expect(readSnapshotChunks(broken)).rejects.toThrow('Disk failed');
  });
  it('does not mutate prototypes for journal-owned object keys', () => {
    // Parsed from JSON, as a frame arrives: an object literal would set the prototype instead of a key.
    const patch = JSON.parse(
      '{"fields":{"__proto__":{"value":{"polluted":true}}}}',
    ) as SnapshotChange;
    const result = applySnapshotChange({}, patch) as object;
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    expect(Object.hasOwn(result, '__proto__')).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
