import { command } from './bridge';
import type { Diagnostics } from './generated/Diagnostics';
import type { RecorderAction } from './generated/RecorderAction';
import type { RecorderStatus } from './generated/RecorderStatus';

export const recorderControl = (action: RecorderAction) =>
  command<RecorderStatus>('flight_recorder', { action });

/** Writes a consistent copy of the database to `path` (a new `.sqlite` file outside the journal folders). */
export const exportBackup = (path: string) => command<void>('export_backup', { path });
/** Where the database is, how many events it holds, and recent journal lines that could not be read. */
export const readDiagnostics = () => command<Diagnostics>('diagnostics');
