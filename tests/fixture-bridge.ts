import type { Page } from '@playwright/test';
import type { Snapshot } from '../src/lib/types';
import { fixtureReport, installFixtureBridge } from './dashboard-fixture.mjs';

/** Installs the fake backend in the page with this state (and provider report function) before the app loads. */
export function installBridge(
  page: Page,
  snapshot: Snapshot,
  report: (search: never) => unknown = fixtureReport,
) {
  // WHY: the bridge takes the state as plain serialised data (`snapshot: unknown` in its JSDoc). Passing it through an
  // `unknown` variable stops Playwright's argument typing from walking the whole Snapshot type, which recurses too
  // deeply for the compiler (TS2589).
  const state: unknown = snapshot;
  return page.addInitScript(installFixtureBridge, {
    snapshot: state,
    reportFunction: report.toString(),
  });
}
