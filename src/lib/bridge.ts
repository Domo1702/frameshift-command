import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Snapshot } from './types';
import { previewCommand, subscribePreview } from './preview-backend';
import { SnapshotReceiver, type SnapshotFrame } from './snapshot-stream';
import { commandError } from './command-error';
import type { CommandName } from './generated/commands';
export const desktop = isTauri();
const listeners = new Set<(s: Snapshot) => void>();
const snapshotReceiver = new SnapshotReceiver(
  () => invoke<Snapshot>('get_snapshot'),
  (s) => listeners.forEach((fn) => fn(s)),
);
/** Calls a backend command. Only commands the backend registers compile (`generated/commands.ts`). */
export async function command<T>(
  name: CommandName,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (desktop)
    return (
      // WHY: a `get_snapshot` caller asks for a Snapshot, which is what the receiver returns.
      (
        name === 'get_snapshot' ? (snapshotReceiver.refresh() as Promise<T>) : invoke<T>(name, args)
      ).catch((e: unknown) => {
        throw commandError(e);
      })
    );
  // WHY: as with `invoke<T>` above, the caller names the answer's type; the preview answers each command it supports
  // in the shape the desktop backend does.
  return Promise.resolve().then(() => previewCommand(name, args) as T);
}
export async function subscribe(fn: (s: Snapshot) => void): Promise<() => void> {
  if (desktop) {
    listeners.add(fn);
    try {
      const off = await listen<SnapshotFrame | Snapshot>('commander-state', (e) => {
        void snapshotReceiver.receive(e.payload).catch((error) => {
          console.error('Live snapshot recovery failed', error);
        });
      });
      return () => {
        listeners.delete(fn);
        off();
      };
    } catch (error) {
      listeners.delete(fn);
      throw error;
    }
  }
  return subscribePreview(fn);
}
/** Reads the whole state from the backend again (normally it arrives as a stream of changes). */
export const refreshSnapshot = () => command<Snapshot>('get_snapshot');
