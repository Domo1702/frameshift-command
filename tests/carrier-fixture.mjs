import { fixtureSnapshot } from './dashboard-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function carrierSnapshot() {
  const snapshot = fixtureSnapshot();
  const c = snapshot.state.commanders[snapshot.state.active];
  c.carrier = {
    owned_id: '42',
    carriers: {
      42: {
        id: '42',
        name: 'SYNTHETIC STARBOUND',
        callsign: 'X7Q-2VN',
        location: 'Shinrarta Dezhra',
        stats: { FuelLevel: 742, SpaceUsage: { FreeSpace: 8420 }, DockingAccess: 'All' },
        services: {
          Repair: { Activated: true, Enabled: true },
          Refuel: { Activated: true, Enabled: true },
          Rearm: { Activated: true, Enabled: true },
          Shipyard: { Activated: true, Enabled: true },
          Outfitting: { Activated: true, Enabled: false },
          Commodities: { Activated: true, Enabled: true },
        },
        jump: {
          status: 'scheduled',
          origin: 'Shinrarta Dezhra',
          destination: 'LHS 20',
          requested: new Date(Date.now() - 378000).toISOString(),
          departure: new Date(Date.now() + 522000).toISOString(),
        },
        history: [],
        updated: new Date().toISOString(),
      },
    },
  };
  snapshot.state.commanders['OTHER:Live'] = {
    ...structuredClone(c),
    id: 'OTHER:Live',
    name: 'Other Commander',
    carrier: { carriers: {} },
  };
  return snapshot;
}
export function installCarrierBridge() {
  const scope = window,
    base = scope.__TAURI_INTERNALS__,
    invoke = base.invoke,
    transform = base.transformCallback;
  const callbacks = new Map(),
    handlers = new Map();
  let sequence = -100,
    selected = '';
  const defaults = {
    visible: false,
    locked: false,
    clickThrough: false,
    services: true,
    width: 420,
    scale: 1,
    opacity: 0.94,
  };
  const view = () => {
    const snapshot = scope.__dashboardFixture.snapshot();
    const id = selected || snapshot.state.active;
    const fleet = snapshot.state.commanders[id]?.carrier;
    return {
      settings: JSON.parse(localStorage.getItem('qa:carrier-settings') || 'null') || defaults,
      carrier: fleet?.carriers[fleet.owned_id] || null,
      commanderId: id,
      demo: snapshot.demo,
      supported: true,
    };
  };
  function emit() {
    for (const id of handlers.values())
      callbacks.get(id)?.({ event: 'carrier-state', payload: view() });
  }
  base.transformCallback = (fn) => {
    const id = transform(fn);
    callbacks.set(id, fn);
    return id;
  };
  base.invoke = async (name, args = {}) => {
    if (name === 'plugin:event|listen' && args.event === 'carrier-state') {
      const id = --sequence;
      handlers.set(id, args.handler);
      return id;
    }
    if (name === 'plugin:event|unlisten' && handlers.has(args.eventId)) {
      handlers.delete(args.eventId);
      return;
    }
    if (name === 'get_carrier_state') return view();
    if (name === 'configure_carrier_overlay') {
      const s = { ...args.value };
      if (s.clickThrough) s.locked = true;
      localStorage.setItem('qa:carrier-settings', JSON.stringify(s));
      emit();
      return view();
    }
    if (name === 'carrier_overlay_action') {
      if (args.action === 'recover') {
        const s = { ...view().settings, visible: true, locked: false, clickThrough: false };
        localStorage.setItem('qa:carrier-settings', JSON.stringify(s));
        emit();
      }
      return;
    }
    if (name === 'select_commander') {
      selected = args.id;
      emit();
    }
    return invoke(name, args);
  };
  const original = scope.__dashboardFixture.update;
  scope.__dashboardFixture.update = (...args) => {
    original(...args);
    emit();
  };
  scope.__carrierFixture = { view, emit };
}
