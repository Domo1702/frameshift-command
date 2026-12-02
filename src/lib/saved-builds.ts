import { command } from './bridge';
import type { Build } from './builder';

/** The commander's saved ship builds (stored by the backend; `local` when no commander is loaded). */
export const listBuilds = (commanderId: string | null) =>
  command<Build[]>('list_builds', { commanderId });
export const saveBuild = (build: Build) => command<void>('save_build', { build });
export const deleteBuild = (id: string, commanderId: string) =>
  command<void>('delete_build', { id, commanderId });
