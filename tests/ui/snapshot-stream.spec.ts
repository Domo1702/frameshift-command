import type { SurfaceBody } from '../../src/lib/types';
import { installBridge } from '../fixture-bridge';
import { test, expect } from '@playwright/test';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';

test('a large unchanged body index stays shared across 200 live deltas; missing frames recover', async ({
  page,
}) => {
  const initial = explorerSnapshot();
  initial.stream_revision = 1;
  const commander = initial.state.commanders[initial.state.active!];
  for (let i = 0; i < 24000; i++)
    // WHY: bulk records, not real bodies: they only make the stored index large, and must stay shared unread.
    commander.surface_bodies![`large-${i}`] = {
      id: `large-${i}`,
      event: 'Scan',
      system_key: '1',
      system: 'Synthetic Alpha',
      timestamp: '2026-10-27T12:00:00Z',
      details: 'x'.repeat(1200),
    } as unknown as SurfaceBody;
  await installBridge(page, initial);
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await expect(page.getByLabel('Simple Explorer overview')).toBeVisible();
  const client = await page.context().newCDPSession(page);
  await client.send('HeapProfiler.collectGarbage');
  const before = await client.send('Runtime.getHeapUsage');
  const result = await page.evaluate(async () => {
    const { useApp } = await import('/src/lib/store.ts');
    const f = window.__dashboardFixture;
    const first = useApp.getState().snapshot!,
      id = first.state.active!;
    const bodies = first.state.commanders[id].surface_bodies!;
    let sameBodies = true,
      totalTransportBytes = 0;
    for (let i = 2; i <= 201; i++) {
      const previous = useApp.getState().snapshot!,
        c = previous.state.commanders[id];
      const next = {
        ...previous,
        stream_revision: i,
        state: {
          ...previous.state,
          commanders: {
            ...previous.state.commanders,
            [id]: { ...c, credits: i },
          },
        },
      };
      const frame = {
        revision: i,
        base_revision: i - 1,
        patch: {
          fields: {
            state: {
              fields: { commanders: { fields: { [id]: { fields: { credits: { value: i } } } } } },
            },
          },
        },
      };
      totalTransportBytes += JSON.stringify(frame).length;
      f.update(next, frame);
      sameBodies &&= useApp.getState().snapshot!.state.commanders[id].surface_bodies === bodies;
      if (i % 20 === 0) await new Promise(requestAnimationFrame);
    }
    // The server has revision 203; revision 202 was missed by this listener.
    const latest = { ...useApp.getState().snapshot!, stream_revision: 203, demo: true };
    f.update(latest, {
      revision: 203,
      base_revision: 202,
      patch: { fields: { demo: { value: true } } },
    });
    return { sameBodies, totalTransportBytes, bodyRecords: Object.keys(bodies).length };
  });
  expect(result.sameBodies).toBe(true);
  expect(result.bodyRecords).toBeGreaterThanOrEqual(24000);
  expect(result.totalTransportBytes).toBeLessThan(50000);
  await expect(page.getByLabel('Simple Explorer overview')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        async () => (await import('/src/lib/store.ts')).useApp.getState().snapshot?.stream_revision,
      ),
    )
    .toBe(203);
  await expect(page.getByText('SIMULATED REPLAY', { exact: false }).first()).toBeVisible();
  await client.send('HeapProfiler.collectGarbage');
  const after = await client.send('Runtime.getHeapUsage');
  expect(after.usedSize - before.usedSize).toBeLessThan(64 * 1024 * 1024);
});
