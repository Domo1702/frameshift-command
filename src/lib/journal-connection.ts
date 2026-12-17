import type { ParseKeys } from 'i18next';
import { command } from './bridge';
import type { Snapshot } from './types';

/** Connecting to the game's journal folder, and the simulated replay used without one. */

let discovery: Promise<string | null> | undefined;

/** Detects the default device path. The app shell and Journal Connection can share the same request. */
export function detectJournalDirectory() {
  discovery ??= command<string | null>('detect_directory').finally(() => {
    discovery = undefined;
  });
  return discovery;
}
/** Requests discovery, archive import and monitoring. The result is published in the journal status. */
export const connectJournal = (directory: string) =>
  command<void>('connect_journal', { directory });
export const disconnectJournal = () => command<void>('disconnect_journal');
/** Starts the simulated replay (no journal needed). */
export const startDemo = () => command<void>('start_demo');
/** Plays the next part of the simulated replay. */
export const advanceDemo = () => command<void>('advance_demo');
/** Tells the backend which commander the screens show (it follows the journal's active one otherwise). */
export const selectCommander = (id: string) => command<void>('select_commander', { id });
/** The watcher's state (`Watching`, `Importing`) by its `navigation` catalogue key, as the header names it. */
export const connectionStatusKeys = {
  Disconnected: 'app.text.disconnected',
  Importing: 'app.text.importing',
  Watching: 'app.text.watching',
  Simulated: 'app.text.simulated',
  Error: 'app.text.connectionError',
  'Browser preview': 'app.text.browserConnectionPreview',
} as const satisfies Record<Snapshot['connection']['status'], ParseKeys<'navigation'>>;
