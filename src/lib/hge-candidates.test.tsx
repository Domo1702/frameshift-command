import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { hgeGroups, nearestHgeCandidate, useHgeCandidates } from './hge-candidates';
import { hgeRules } from './intelligence';
import { queuedSpansh } from './spansh-queue';
import { spanshRows } from './spansh';
import type { Commander, ProviderResult } from './types';
vi.mock('./spansh-queue', () => ({ queuedSpansh: vi.fn() }));
const c = {
  id: 'TEST',
  system: {
    StarSystem: 'Sol',
    SystemAddress: 1,
    evidence: {
      provider: 'Journal',
      source_id: 'test',
      retrieved_at: '2026-10-12T12:00:00Z',
      observed_at: '2026-10-12T12:00:00Z',
      classification: 'LIVE_CONFIRMED',
    },
  },
} as unknown as Commander;
function response(material: string, name = 'Closest', distance = 10): ProviderResult {
  const rule = hgeRules.find((r) => r.material === material)!;
  return {
    provider: 'Spansh',
    classification: 'COMMUNITY_REPORTED',
    source_id: 'test',
    retrieved_at: '2026-10-12T12:00:01Z',
    expires_at: '2099-01-01',
    data: {
      count: 1,
      results: [
        {
          name,
          distance,
          needs_permit: false,
          minor_faction_presences: [
            { name: 'Match', state: rule.states[0], allegiance: rule.allegiances[0] },
          ],
        },
      ],
    },
  };
}
function Wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  vi.mocked(queuedSpansh).mockReset();
});
afterEach(cleanup);
describe('automatic HGE material candidates', () => {
  it('shares six condition searches across all eight materials', () => {
    expect(hgeRules).toHaveLength(8);
    expect(hgeGroups).toHaveLength(6);
    expect(hgeGroups.find((r) => r.material === 'Military Grade Alloys')?.states).toEqual([
      'War',
      'Civil War',
    ]);
  });
  it('chooses one nearest same-faction match and excludes permits and out-of-range reports', () => {
    const rule = hgeRules[5];
    const result = response(rule.material, 'Far', 500);
    // The same rows the result holds, so adding to them adds to the result.
    const rows = spanshRows(result);
    rows.push({ ...rows[0], name: 'Near', distance: 20 });
    rows.push({
      ...rows[0],
      name: 'Permit',
      distance: 1,
      needs_permit: true,
    });
    rows.push({ ...rows[0], name: 'Outside', distance: 5001 });
    rows.push({
      name: 'Split factions',
      distance: 2,
      needs_permit: false,
      minor_faction_presences: [
        { state: 'Outbreak', allegiance: 'Empire' },
        { state: 'Boom', allegiance: 'Independent' },
      ],
    });
    expect(nearestHgeCandidate(result, rule)?.name).toBe('Near');
  });
  it('respects consent/replay and produces one row per material when enabled', async () => {
    vi.mocked(queuedSpansh).mockImplementation((q) => Promise.resolve(response(q.mineral ?? '')));
    const view = renderHook(({ demo, enabled }) => useHgeCandidates(c, demo, enabled), {
      wrapper: Wrapper,
      initialProps: { demo: false, enabled: false },
    });
    expect(queuedSpansh).not.toHaveBeenCalled();
    view.rerender({ demo: true, enabled: true });
    expect(queuedSpansh).not.toHaveBeenCalled();
    view.rerender({ demo: false, enabled: true });
    await waitFor(() => expect(view.result.current.rows.every((r) => r.candidate)).toBe(true));
    expect(queuedSpansh).toHaveBeenCalledTimes(6);
    expect(view.result.current.rows).toHaveLength(8);
    expect(
      vi
        .mocked(queuedSpansh)
        .mock.calls.every(
          ([q]) => q.system === 'Sol' && q.radius === 100 && q.kind === 'hge' && q.state === '',
        ),
    ).toBe(true);
  });
  it('abandons old-location requests and never displays their results after a jump', async () => {
    const old: Array<() => void> = [];
    const signals: AbortSignal[] = [];
    vi.mocked(queuedSpansh).mockImplementation((q, signal) => {
      signals.push(signal);
      return q.system === 'Sol'
        ? new Promise((resolve) =>
            old.push(() => resolve(response(q.mineral ?? '', 'Old Sol result'))),
          )
        : Promise.resolve(response(q.mineral ?? '', 'New Sirius result'));
    });
    const view = renderHook(({ commander }) => useHgeCandidates(commander, false, true), {
      wrapper: Wrapper,
      initialProps: { commander: c },
    });
    await waitFor(() => expect(old).toHaveLength(6));
    view.rerender({
      commander: {
        ...c,
        system: {
          StarSystem: 'Sirius',
          SystemAddress: 2,
          evidence: {
            provider: 'Journal',
            source_id: 'test',
            retrieved_at: '2026-10-12T12:10:00Z',
            observed_at: '2026-10-12T12:10:00Z',
            classification: 'LIVE_CONFIRMED',
          },
        },
      },
    });
    await waitFor(() =>
      expect(view.result.current.rows.every((r) => r.candidate?.name === 'New Sirius result')).toBe(
        true,
      ),
    );
    expect(signals.slice(0, 6).every((s) => s.aborted)).toBe(true);
    old.forEach((resolve) => resolve());
    await waitFor(() =>
      expect(view.result.current.rows.every((r) => r.candidate?.name === 'New Sirius result')).toBe(
        true,
      ),
    );
  });
});
