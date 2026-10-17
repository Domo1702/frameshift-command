import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { HgeOperations } from './HgeOperations';
import { useApp } from '../lib/store';
import { useHgeWorkspace } from '../lib/hge-workspace';
import type { Commander } from '../lib/types';

vi.mock('../lib/bridge', () => ({ command: vi.fn() }));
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
    act(() => vi.advanceTimersByTime(2000));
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
