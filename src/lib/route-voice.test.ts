import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('./bridge', () => ({ command: vi.fn(), desktop: false }));
import { command } from './bridge';
import { routeVoice, voiceRoutes, voiceWaypoints } from './route-voice';
import { emptyNavigation, type RoutePlan } from './navigation-plan';
import { useApp } from './store';
import type { Commander, Snapshot } from './types';
import { CommandError } from './command-error';

const route = (id: string, kind: RoutePlan['kind'], systems: string[]): RoutePlan => ({
  id,
  name: `Route ${id}`,
  kind,
  source: 'Spansh JSON',
  source_at: '',
  fuel_basis: '',
  granularity: kind === 'neutron' ? 'waypoints' : 'jumps',
  range: null,
  next: 1,
  completed: [],
  status: 'draft',
  activated: '',
  reviewed: false,
  observed_jumps: 0,
  waypoints: systems.map((system, i) => ({
    system,
    address: String(1000 + i),
    neutron: false,
    refuel: i === 1,
    ...(kind === 'carrier' && i === 1 ? { icy_ring: true } : {}),
  })),
});

it('lists carrier and neutron routes in screen order with their on-screen place, never galaxy routes', () => {
  const n = emptyNavigation();
  n.routes = [
    route('a', 'carrier', ['Sol', 'Mid', 'Colonia']),
    route('b', 'galaxy', ['Sol', 'Lave']),
    route('c', 'neutron', ['Sol', 'Sag A*']),
  ];
  expect(voiceRoutes(n)).toEqual([
    {
      id: 'a',
      position: 1,
      name: 'Route a',
      kind: 'carrier',
      origin: 'Sol',
      destination: 'Colonia',
      waypoints: 3,
    },
    {
      id: 'c',
      position: 3,
      name: 'Route c',
      kind: 'neutron',
      origin: 'Sol',
      destination: 'Sag A*',
      waypoints: 2,
    },
  ]);
  expect(voiceRoutes(undefined)).toEqual([]);
});

it('reads the full waypoint list, unknown tritium fields as null, and refuses galaxy routes', () => {
  const n = emptyNavigation();
  n.routes = [
    route('a', 'carrier', ['Sol', 'Mid', 'Colonia']),
    route('b', 'galaxy', ['Sol', 'Lave']),
  ];
  n.routes[0].next = 3;
  const read = voiceWaypoints(n, 'a');
  expect('ok' in read).toBe(false);
  if ('ok' in read) return;
  expect(read.kind).toBe('carrier');
  expect(read.waypoints.map((w) => w.system)).toEqual(['Sol', 'Mid', 'Colonia']);
  expect(read.waypoints[1]).toMatchObject({
    address: '1001',
    icy_ring: true,
    pristine: null,
    refuel: true,
  });
  expect(read.waypoints[0]).toMatchObject({ icy_ring: null, coords: null });
  expect(voiceWaypoints(n, 'b')).toMatchObject({ ok: false, code: 'unknown_route' });
  expect(voiceWaypoints(n, 'nope')).toMatchObject({ ok: false, code: 'unknown_route' });
});

describe('routeVoice', () => {
  const commander = (routes: RoutePlan[]) =>
    ({
      id: 'F1:Live',
      fid: 'F1',
      navigation: { ...emptyNavigation(), routes },
    }) as unknown as Commander;
  const load = (c: Commander | null, demo = false) =>
    useApp.setState({
      snapshot: {
        demo,
        state: { commanders: c ? { [c.id]: c } : {}, active: c?.id ?? null, events_processed: 0 },
        connection: { status: 'ok' },
      } as unknown as Snapshot,
    });
  beforeEach(() => {
    vi.mocked(command).mockReset();
    load(
      commander([route('a', 'carrier', ['Sol', 'Colonia']), route('b', 'galaxy', ['Sol', 'Lave'])]),
    );
  });

  it('refuses before reading when the journal is not loaded, simulated, or has no commander', async () => {
    useApp.setState({ snapshot: null });
    expect(await routeVoice.list()).toMatchObject({ ok: false, code: 'not_ready' });
    load(commander([]), true);
    expect(await routeVoice.waypoints('a')).toMatchObject({ ok: false, code: 'simulated' });
    load(null);
    expect(await routeVoice.track('a')).toMatchObject({ ok: false, code: 'no_commander' });
    expect(command).not.toHaveBeenCalled();
  });

  it('answers list and waypoints for the active commander', async () => {
    expect(await routeVoice.list()).toMatchObject({ ok: true, routes: [{ id: 'a', position: 1 }] });
    expect(await routeVoice.waypoints('a')).toMatchObject({ ok: true, id: 'a', kind: 'carrier' });
  });

  it('tracks a flown route exactly as the Track button does', async () => {
    vi.mocked(command).mockResolvedValueOnce(undefined);
    expect(await routeVoice.track('a')).toMatchObject({ ok: true, id: 'a' });
    expect(command).toHaveBeenCalledWith('navigation_action', {
      commanderId: 'F1:Live',
      demo: false,
      request: { action: 'track', value: 'a' },
    });
  });

  it('refuses galaxy and unknown routes without asking the backend', async () => {
    expect(await routeVoice.track('b')).toMatchObject({ ok: false, code: 'unknown_route' });
    expect(await routeVoice.track('nope')).toMatchObject({ ok: false, code: 'unknown_route' });
    expect(command).not.toHaveBeenCalled();
  });

  it("passes the backend's English refusal text on as track_refused, and other failures on as failures", async () => {
    vi.mocked(command).mockRejectedValueOnce(
      new CommandError('refused', 'This plan belongs to another carrier'),
    );
    expect(await routeVoice.track('a')).toEqual({
      ok: false,
      code: 'track_refused',
      message: 'This plan belongs to another carrier',
    });
    vi.mocked(command).mockRejectedValueOnce(
      new CommandError(
        'refused',
        'Dieser Plan gehört zu einem anderen Flottenträger',
        undefined,
        'This plan belongs to another carrier',
      ),
    );
    expect(await routeVoice.track('a')).toMatchObject({
      message: 'This plan belongs to another carrier',
    });
    const broken = new TypeError('IPC unavailable');
    vi.mocked(command).mockRejectedValueOnce(broken);
    await expect(routeVoice.track('a')).rejects.toBe(broken);
    const storage = new CommandError('storage', 'Database unavailable');
    vi.mocked(command).mockRejectedValueOnce(storage);
    await expect(routeVoice.track('a')).rejects.toBe(storage);
  });
});
