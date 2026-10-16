import { create } from 'zustand';
import { useApp } from './store';
import type { Assignment } from './builder';
import type { Page } from './types';

type Request = {
  serial: number;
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
  context: Partial<Request> = {},
) {
  useStudioNavigation.setState({ request: { ...context, serial: Date.now(), page, owner, demo } });
  useApp.getState().setPage(page);
}
