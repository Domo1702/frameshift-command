import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { HgeOperations } from './HgeOperations';
import { useApp } from '../lib/store';
import { useHgeWorkspace } from '../lib/hge-workspace';
import { requestHgeSearch } from '../lib/hge-voice-search';
import type { Commander } from '../lib/types';

vi.mock('../lib/bridge', () => ({ command: vi.fn(), desktop: false }));
const now = Date.parse('2026-10-17T12:00:00Z');
const c = {
  id: 'QA',
  name: 'Synthetic',
  system: { StarSystem: 'Sol', SystemAddress: 1 },
  signals: {
    known: {
      SignalName: 'HGE',
      USSType: '$USS_Type_VeryValuableSalvage;',
      system: 'Sol',
      evidence: {
        provider: 'Journal',
        observed_at: new Date(now - 10000).toISOString(),
        expires_at: new Date(now + 1500).toISOString(),
      },
    },
    unknown: {
      SignalName: 'HGE unknown',
      USSType: '$USS_Type_VeryValuableSalvage;',
      system: 'Sol',
      evidence: { provider: 'Journal', observed_at: new Date(now).toISOString() },
    },
  },
} as unknown as Commander;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  useApp.setState({ hgeMaterial: undefined, discoveryRequest: undefined });
  useHgeWorkspace.setState({ entries: {} });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
describe('HGE shared clock', () => {
  it('expires from the original observation without assigning lifetime to unknown signals', () => {
    const view = render(<HgeOperations c={c} demo={false} enabled />);
    expect(document.querySelectorAll('.hge-signal')).toHaveLength(2);
    expect(screen.getByText('0:02 left')).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(document.querySelectorAll('.hge-signal')).toHaveLength(1);
    expect(screen.getByText('Lifetime unknown')).toBeVisible();
    view.unmount();
    render(<HgeOperations c={c} demo={false} enabled />);
    expect(document.querySelectorAll('.hge-signal')).toHaveLength(1);
  });
  it('clears the active system view immediately on a changed journal snapshot', () => {
    const view = render(<HgeOperations c={c} demo={false} enabled />);
    view.rerender(
      <HgeOperations
        c={{ ...c, system: { StarSystem: 'Sirius', SystemAddress: 2 } }}
        demo={false}
        enabled
      />,
    );
    expect(document.querySelectorAll('.hge-signal')).toHaveLength(0);
    expect(screen.getByText('No confirmed HGE recorded in this system.')).toBeVisible();
    expect(Object.keys(c.signals)).toHaveLength(2);
  });
});
describe('HGE search asked for by Elite Intel', () => {
  const report = (systems: object[]) => ({
    provider: 'Spansh',
    retrieved_at: new Date(now).toISOString(),
    expires_at: new Date(now + 3600000).toISOString(),
    classification: 'COMMUNITY_REPORTED',
    source_id: 'test',
    data: { count: systems.length, results: systems },
  });
  const outbreak = (name: string, distance: number) => ({
    name,
    distance,
    needs_permit: false,
    updated_at: new Date(now).toISOString(),
    minor_faction_presences: [{ name: 'F', allegiance: 'Independent', state: 'Outbreak' }],
  });

  it('fills the form in, searches, and answers with the rows it shows', async () => {
    const { command } = await import('../lib/bridge');
    vi.mocked(command).mockResolvedValue(
      report([outbreak('LHS 2459', 17.5), outbreak('La Rochelle', 16.1)]),
    );
    useApp.getState().setSearchRadius('hge', 100);
    render(<HgeOperations c={c} demo={false} enabled />);
    const answer = requestHgeSearch('Pharmaceutical Isolators', 250, new AbortController().signal);
    const outcome = await vi.waitFor(() => answer, { timeout: 1000 });

    expect(outcome).toEqual({
      ok: true,
      material: 'Pharmaceutical Isolators',
      reference: 'Sol',
      radius: 250,
      systems: [
        { name: 'La Rochelle', distance: 16.1 },
        { name: 'LHS 2459', distance: 17.5 },
      ],
    });
    expect(screen.getByLabelText('HGE desired material')).toHaveValue('Pharmaceutical Isolators');
    expect(screen.getByText('La Rochelle')).toBeVisible();
    expect(vi.mocked(command).mock.calls.at(-1)?.[1]).toMatchObject({
      search: {
        mineral: 'Pharmaceutical Isolators',
        radius: 250,
        system: 'Sol',
        state: 'Outbreak',
      },
    });
  });

  it('says why it cannot search instead of searching', async () => {
    render(<HgeOperations c={c} demo={false} enabled={false} />);
    const outcome = await requestHgeSearch(
      'Pharmaceutical Isolators',
      undefined,
      new AbortController().signal,
    );
    expect(outcome).toMatchObject({ ok: false, code: 'searches_disabled' });
  });
});
