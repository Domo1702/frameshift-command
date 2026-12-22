import { command } from './bridge';
import type { Diagnostics } from './generated/Diagnostics';
export { recorderControl } from './bridge';

/** Writes a consistent copy of the database to `path` (a new `.sqlite` file outside the journal folders). */
export const exportBackup = (path: string) => command<void>('export_backup', { path });
/** Where the database is, how many events it holds, and recent journal lines that could not be read. */
export const readDiagnostics = () => command<Diagnostics>('diagnostics');
