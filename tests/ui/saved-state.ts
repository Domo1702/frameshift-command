import type { Page } from '@playwright/test';
import type { SurfaceTarget } from '../../src/lib/surface-navigation';

type Layout = { order: string[]; hidden: string[] };
/** The app's saved UI settings (`frameshift-ui-v1`), with the fields the specs check. */
export type SavedUi = {
  version: number;
  state: {
    layout: Layout;
    previousDashboardLayout: Layout;
    previousSavedDashboardLayout: Layout | null;
    searchRadii: Record<string, number>;
    materialsWidget: unknown;
    arrivalAlerts: boolean;
    favorites: string[];
  };
};

/** Reads a value the app stored in the page's local storage; null when nothing is stored. */
async function stored(page: Page, key: string): Promise<unknown> {
  const raw = await page.evaluate((k) => localStorage.getItem(k), key);
  return raw == null ? null : (JSON.parse(raw) as unknown);
}
// WHY (both casts): these read back what the app itself just saved, in the shape the specs then assert on.
export const savedUi = async (page: Page) => (await stored(page, 'frameshift-ui-v1')) as SavedUi;
export const savedSurfaceTarget = async (page: Page, key: string) =>
  (await stored(page, key)) as SurfaceTarget | null;
