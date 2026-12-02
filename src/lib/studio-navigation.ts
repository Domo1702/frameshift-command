import { create } from 'zustand';
import { useApp } from './store';
import type { Assignment } from './builder';
import type { Page } from './types';
import { openSystemSearch } from './system-workspace';

type Request = {
  serial: number;
  /** Unique per request; a goal the request creates takes it as its id. */
  id: string;
  /** When the request was made (ISO time). */
  at: string;
  owner: string;
  demo: boolean;
  page: Page;
  material?: string;
  moduleId?: string;
  engineer?: string;
  assignment?: Assignment;
};
export const useStudioNavigation = create<{ request?: Request }>(() => ({}));
export function openStudioFeature(
  page: Page,
  owner: string,
  demo: boolean,
  context: Partial<Omit<Request, 'serial' | 'id' | 'at' | 'page' | 'owner' | 'demo'>> = {},
) {
  if (page === 'Components') {
    openSystemSearch({
      mode: 'Outfitting',
      moduleId: context.moduleId,
      returnTo: 'Ships & Builds',
    });
    return;
  }
  const now = Date.now();
  useStudioNavigation.setState({
    request: {
      ...context,
      serial: now,
      id: crypto.randomUUID(),
      at: new Date(now).toISOString(),
      page,
      owner,
      demo,
    },
  });
  useApp.getState().setPage(page);
}
