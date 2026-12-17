import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MaterialCollectionNotice } from './MaterialCollectionNotice';
import { pickupStorage, type MaterialPickup } from '../lib/material-collection';
import { useApp } from '../lib/store';
import type { Commander, Snapshot } from '../lib/types';

function pickup(id = '1', name = 'iron', collected = 3): MaterialPickup {
  return {
    id,
    name,
    category: 'Raw',
    collected,
    evidence: {
      provider: 'Journal',
      source_id: 'synthetic',
      classification: 'LIVE_CONFIRMED',
      observed_at: new Date().toISOString(),
      retrieved_at: new Date().toISOString(),
    },
  };
}
function commander(pickups: MaterialPickup[] = [], count = 297): Commander {
  return {
    id: 'QA:Live',
    mode: 'Live',
    system: { StarSystem: 'QA system' },
    materials: { iron: { name: 'iron', count } },
    companion: {
      MaterialsSnapshot: { categories: ['Raw', 'Manufactured', 'Encoded'] },
      MaterialCollections: pickups,
    },
  } as unknown as Commander;
}
beforeEach(() => {
  vi.useFakeTimers();
  useApp.setState({ snapshot: { connection: { status: 'Watching' } } as Snapshot });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('shows live per-material free capacity, updates while collecting and expires after the last pickup', () => {
  const view = render(<MaterialCollectionNotice c={commander()} demo={false} />);
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
  view.rerender(<MaterialCollectionNotice c={commander([pickup()])} demo={false} />);
  expect(screen.getByText('1%')).toBeVisible();
  expect(screen.getByText('Raw · 297 / 300 stored')).toBeVisible();
  expect(screen.getByRole('progressbar', { name: 'Iron storage used' })).toHaveAttribute(
    'value',
    '297',
  );
  act(() => {
    vi.advanceTimersByTime(20_000);
  });
  view.rerender(
    <MaterialCollectionNotice c={commander([pickup(), pickup('2')], 300)} demo={false} />,
  );
  expect(screen.getByText('0%')).toBeVisible();
  expect(screen.getByText('FULL')).toBeVisible();
  expect(screen.getByText('+6')).toBeVisible();
  // An unrelated journal update must neither repeat the pickup nor extend its life.
  view.rerender(
    <MaterialCollectionNotice
      c={{ ...commander([pickup(), pickup('2')], 300), credits: 10 }}
      demo={false}
    />,
  );
  expect(screen.getByText('+6')).toBeVisible();
  act(() => {
    vi.advanceTimersByTime(30_001);
  });
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
});

it('uses journal names and counts for uncatalogued Thargoid pickups without claiming free space', () => {
  const c = commander();
  c.materials.tg_causticshard = {
    name: '$tg_causticshard_name;',
    display_name: 'Caustic Shard',
    category: 'Manufactured',
    count: 7,
  };
  const collected = { ...pickup('alien', 'tg_causticshard'), category: 'Manufactured' };
  expect(pickupStorage(c, collected)).toMatchObject({
    name: 'Caustic Shard',
    owned: 7,
    capacity: null,
    percentFree: null,
  });
  const view = render(<MaterialCollectionNotice c={c} demo={false} />);
  view.rerender(
    <MaterialCollectionNotice
      c={{ ...c, companion: { ...c.companion, MaterialCollections: [collected] } }}
      demo={false}
    />,
  );
  expect(screen.getByText('Manufactured · 7 stored')).toBeVisible();
  expect(screen.getByText('limit unverified')).toBeVisible();
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('preserves batched pickups and uses each material’s catalog limit, with honest unknowns', () => {
  const c = commander();
  c.materials.pharmaceuticalisolators = {
    name: 'pharmaceuticalisolators',
    category: 'Manufactured',
    count: 75,
  };
  expect(pickupStorage(c, pickup('2', 'pharmaceuticalisolators'))).toMatchObject({
    capacity: 100,
    percentFree: 25,
  });
  expect(pickupStorage(c, pickup('3', 'unsupported'))).toMatchObject({
    capacity: null,
    percentFree: null,
  });
  const view = render(<MaterialCollectionNotice c={commander()} demo={false} />);
  c.companion.MaterialCollections = [pickup(), pickup('2', 'pharmaceuticalisolators')];
  view.rerender(<MaterialCollectionNotice c={c} demo={false} />);
  expect(screen.getByText('Iron')).toBeVisible();
  expect(screen.getByText('Pharmaceutical Isolators')).toBeVisible();
  expect(screen.getByText('25%')).toBeVisible();
  const unknown = commander([pickup('4')]);
  delete unknown.companion.MaterialsSnapshot;
  view.rerender(<MaterialCollectionNotice c={unknown} demo={false} />);
  expect(screen.getAllByText(/Inventory total unknown/)[0]).toBeVisible();
  expect(screen.queryByText('1%')).toBeNull();
  expect(pickupStorage(commander([], 299), pickup()).percentFree).toBe(0.3);
});

it('does not alert on initial history, replay, reconnect, profile switching or stale receipts', () => {
  const initial = commander([pickup()]);
  const view = render(<MaterialCollectionNotice c={initial} demo={false} />);
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
  const historical = pickup('2');
  historical.evidence.classification = 'CACHED';
  const stale = pickup('3');
  stale.evidence.retrieved_at = new Date(Date.now() - 60_000).toISOString();
  view.rerender(<MaterialCollectionNotice c={commander([historical, stale])} demo={false} />);
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
  view.rerender(<MaterialCollectionNotice c={commander([pickup('4')])} demo />);
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
  view.rerender(<MaterialCollectionNotice c={commander([pickup('5')])} demo={false} />);
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
  view.rerender(<MaterialCollectionNotice c={commander([pickup('6')])} demo={false} />);
  expect(screen.getByLabelText('Material collection storage')).toBeVisible();
  view.rerender(
    <MaterialCollectionNotice c={{ ...commander([pickup('7')]), id: 'OTHER:Live' }} demo={false} />,
  );
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
  act(() => {
    useApp.setState({ snapshot: { connection: { status: 'Disconnected' } } as Snapshot });
  });
  view.rerender(<MaterialCollectionNotice c={commander([pickup('8')])} demo={false} />);
  act(() => {
    useApp.setState({ snapshot: { connection: { status: 'Watching' } } as Snapshot });
  });
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
});

it('dismisses without resurfacing and clears on a system change', () => {
  const view = render(<MaterialCollectionNotice c={commander()} demo={false} />);
  view.rerender(<MaterialCollectionNotice c={commander([pickup()])} demo={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss material collection notice' }));
  view.rerender(<MaterialCollectionNotice c={commander([pickup()])} demo={false} />);
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
  view.rerender(<MaterialCollectionNotice c={commander([pickup('2')])} demo={false} />);
  expect(screen.getByLabelText('Material collection storage')).toBeVisible();
  view.rerender(
    <MaterialCollectionNotice
      c={{ ...commander([pickup('2')]), system: { StarSystem: 'Next' } }}
      demo={false}
    />,
  );
  expect(screen.queryByLabelText('Material collection storage')).toBeNull();
});

it('spells out a material no catalogue names rather than showing its symbol', () => {
  expect(pickupStorage(commander(), pickup('9', 'tg_futuredata')).name).toBe('Tg futuredata');
});
