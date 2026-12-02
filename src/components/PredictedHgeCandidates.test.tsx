import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PredictedHgeCandidates } from './PredictedHgeCandidates';
import { pinpointedHge, type HgeCandidateScan } from '../lib/hge-candidates';
import type { Commander } from '../lib/types';
import { journalEvidence } from '../test/arrival-fixtures';

const now = Date.parse('2026-10-12T15:00:00Z');
const candidate = { name: 'Sol', id64: 1, distance: 0, updated_at: '2026-10-11' };
const c = {
  system: { StarSystem: 'Sol', SystemAddress: 1 },
  signals: {
    hge: {
      system: 'Sol',
      SystemAddress: 1,
      USSType: '$USS_Type_VeryValuableSalvage;',
      evidence: {
        provider: 'Journal',
        observed_at: new Date(now - 1000).toISOString(),
        expires_at: new Date(now + 1000).toISOString(),
      },
    },
  },
} as unknown as Commander;
const scan = {
  origin: 'Sol',
  radius: 100,
  eligible: true,
  busy: false,
  refresh: vi.fn(),
  rows: [
    {
      material: 'Imperial Shielding',
      candidate,
      loading: false,
      queried: true,
      result: {
        classification: 'CACHED',
        retrieved_at: '2020-01-01',
        expires_at: '2020-01-02',
        data: { count: 1, results: [candidate] },
      },
    },
  ],
} as unknown as HgeCandidateScan;
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Polished dashboard HGE rows', () => {
  it('requires an active journal HGE in the exact current system for Pinpointed', () => {
    expect(pinpointedHge(candidate, c, now, false)).toBe(true);
    expect(pinpointedHge({ ...candidate, name: 'Sirius' }, c, now, false)).toBe(false);
    expect(pinpointedHge({ ...candidate, id64: 2 }, c, now, false)).toBe(false);
    expect(pinpointedHge(candidate, c, now, true)).toBe(false);
    expect(pinpointedHge(candidate, c, now + 1000, false)).toBe(false);
    expect(
      pinpointedHge(
        candidate,
        {
          ...c,
          signals: {
            hge: {
              ...c.signals.hge,
              evidence: journalEvidence({
                observed_at: new Date(now).toISOString(),
                classification: 'CACHED',
              }),
            },
          },
        },
        now,
        false,
      ),
    ).toBe(false);
  });
  it('shows only the material label, system, distance and prediction state while preserving source details on hover', () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    render(<PredictedHgeCandidates scan={scan} demo={false} enabled />);
    expect(screen.getByText('Sol', { selector: '.hge-candidate-name' })).toBeVisible();
    expect(screen.getByText('0 LY')).toBeVisible();
    expect(screen.getByText('Predicted', { selector: '.hge-candidate-state' })).toBeVisible();
    expect(document.querySelector('.hge-candidate-date')).toBeNull();
    expect(document.querySelector('.hge-candidate-row')).toHaveAttribute(
      'title',
      expect.stringContaining('Stale cached report'),
    );
    expect(document.querySelector('.hge-candidate-row')?.textContent).not.toMatch(
      /Record|Retrieved|Cached/,
    );
  });
  it('reverts Pinpointed to Predicted when the journal lifetime expires', () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    render(<PredictedHgeCandidates scan={scan} c={c} demo={false} enabled />);
    expect(screen.getByText('Pinpointed', { selector: '.hge-candidate-state' })).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText('Predicted', { selector: '.hge-candidate-state' })).toBeVisible();
  });
  it('keeps the copy action and places compact feedback outside the visible row layout', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText: write } });
    render(<PredictedHgeCandidates scan={scan} demo={false} enabled />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy system Sol' }));
    expect(await screen.findByText('Copied')).toBeVisible();
    expect(write).toHaveBeenCalledWith('Sol');
    expect(screen.getByText('System name copied')).toHaveClass('sr-only');
    expect(document.querySelector('.opportunity-copy')).toContainElement(
      screen.getByRole('button', { name: 'Copy system Sol' }),
    );
  });
});
