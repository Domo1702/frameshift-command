import type { Page } from '@playwright/test';
import type { Snapshot } from '../src/lib/types';
import { fixtureReport, installFixtureBridge } from './dashboard-fixture.mjs';

/** Installs the fake backend in the page with this state (and provider report function) before the app loads. */
export function installBridge(
  page: Page,
  snapshot: Snapshot,
  report: (search: never) => unknown = fixtureReport,
) {
  // WHY: the state crosses into the page as plain serialised data, and Playwright's argument typing cannot walk the
  // whole Snapshot type (it recurses too deeply), so it is passed on untyped.
  return page.addInitScript(installFixtureBridge, {
    snapshot: snapshot as unknown,
    reportFunction: report.toString(),
  });
}
