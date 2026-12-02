import { command } from './bridge';

/** Connecting to the game's journal folder, and the simulated replay used without one. */

/** The journal folder Windows keeps for the game, when it exists. */
export const detectJournalDirectory = () => command<string | null>('detect_directory');
/** Imports the journals in `directory` and watches it for new events. */
export const connectJournal = (directory: string) =>
  command<void>('connect_journal', { directory });
export const disconnectJournal = () => command<void>('disconnect_journal');
/** Starts the simulated replay (no journal needed). */
export const startDemo = () => command<void>('start_demo');
/** Plays the next part of the simulated replay. */
export const advanceDemo = () => command<void>('advance_demo');
/** Tells the backend which commander the screens show (it follows the journal's active one otherwise). */
export const selectCommander = (id: string) => command<void>('select_commander', { id });
