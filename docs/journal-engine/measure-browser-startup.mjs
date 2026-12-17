// Compare two locally served bundles with the same synthetic IPC delay.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import {
  fixtureReport,
  fixtureSnapshot,
  installFixtureBridge,
} from '../../tests/dashboard-fixture.mjs';

const [, , baseline, candidate] = process.argv;
const delayMs = 6_000;
for (const address of [baseline, candidate]) {
  const url = new URL(address);
  assert.equal(url.hostname, '127.0.0.1');
}

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
});
const options = { snapshot: fixtureSnapshot(), reportFunction: fixtureReport.toString() };
try {
  const version = browser.version();
  await measure(baseline, 0);
  await measure(candidate, 0);
  for (let run = 1; run <= 3; run++) {
    for (const [phase, address] of [
      ['J0', baseline],
      ['J1', candidate],
    ]) {
      console.log(
        JSON.stringify({
          run,
          phase,
          browser: version,
          delayMs,
          ...(await measure(address, delayMs)),
        }),
      );
    }
  }
} finally {
  await browser.close();
}

async function measure(address, delay) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  try {
    const page = await context.newPage();
    await page.addInitScript({
      content: `
      (${installFixtureBridge.toString()})(${JSON.stringify(options)});
      const ipc = window.__TAURI_INTERNALS__;
      const invoke = ipc.invoke;
      const blocked = new Promise((release) => window.setTimeout(release, ${delay}));
      ipc.invoke = async (name, args) => {
        if (name === 'get_preference') await blocked;
        return invoke(name, args);
      };
    `,
    });
    await page.goto(address, { waitUntil: 'domcontentloaded' });
    const settings = page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('button', { name: 'Settings', exact: true });
    await settings.click({ timeout: 20_000 });
    await settings.and(page.locator('[aria-current="page"]')).waitFor({ timeout: 10_000 });
    const navigationMs = await page.evaluate(() => performance.now());
    await page.waitForFunction(
      () => performance.getEntriesByName('first-contentful-paint').length > 0,
    );
    const paints = await page.evaluate(() =>
      Object.fromEntries(
        performance.getEntriesByType('paint').map(({ name, startTime }) => [name, startTime]),
      ),
    );
    return {
      firstPaintMs: paints['first-paint'],
      contentfulPaintMs: paints['first-contentful-paint'],
      navigationMs,
    };
  } finally {
    await context.close();
  }
}
