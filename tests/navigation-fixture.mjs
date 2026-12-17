import { fixtureSnapshot } from './dashboard-fixture.mjs';
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function navigationSnapshot() {
  const s = fixtureSnapshot(),
    c = s.state.commanders[s.state.active],
    at = new Date().toISOString();
  c.name = 'SYNTHETIC NAVIGATION QA';
  c.navigation = {
    routes: [
      {
        id: 'test',
        name: 'Synthetic deep-space itinerary',
        kind: 'carrier',
        source: 'Synthetic documented import',
        source_at: at,
        fuel_basis: 'Synthetic provider estimates for QA only',
        granularity: 'jumps',
        range: 500,
        ship_id: null,
        carrier_id: '99',
        next: 1,
        completed: [],
        status: 'scheduled',
        activated: at,
        reviewed: true,
        observed_jumps: 0,
        waypoints: Array.from({ length: 15 }, (_, i) => ({
          system: `SYNTHETIC LONG SYSTEM ${i + 1} SECTOR AA-A`,
          coords: [i * 200, 0, 0],
          distance: i ? 200 : 0,
          fuel: i ? 50 : null,
          neutron: false,
          refuel: false,
        })),
      },
    ],
    active: 'test',
    settings: {
      network: false,
      carrier_range: 500,
      ship_range: 45,
      tank: 750,
      cargo_tritium: 500,
      cargo_load: 1500,
      reserve: 100,
      manual_carrier_location: 'SYNTHETIC ORIGIN',
      manual_ship_location: '',
      values_at: at,
      preparation_minutes: 15,
      transit_minutes: 1,
      cooldown_minutes: 5,
      ship_seconds: 60,
      notifications: {},
      game: {},
      voice: {},
      fsd_threshold: 0.8,
      reminders: false,
    },
    telemetry: {
      carrier_fuel: { tank: 750, timestamp: at, carrier: '99' },
      schedule: {
        carrier: '99',
        timestamp: at,
        departure: new Date(Date.now() + 600000).toISOString(),
      },
    },
    history: [],
    notices: [],
  };
  return s;
}
/**
 * The backend's `navigation_action` for the fixture: applies one typed request (`{ action, value }`) to the
 * navigation state. Checked against the Rust implementation by `src/test/navigation-fixture.test.ts`, which runs it
 * over vectors the backend generates (`src/lib/generated/navigation-action-vectors.json`).
 */
export function applyNavigationAction(
  n,
  request,
  at = new Date().toISOString(),
  currentShip = null,
) {
  // Follows `navigation::action` in src-tauri/src/navigation.rs. History and notices are not kept: no spec reads them.
  // The fixture's commander owns no carrier, so the carrier ownership check never applies.
  const { action, value } = request;
  const find = (id) => n.routes.find((r) => r.id === id);
  switch (action) {
    case 'settings':
      n.settings = value;
      return;
    case 'save': {
      if (n.active === value.id) throw new Error('Pause the active route before replacing it');
      const saved = {
        ...structuredClone(value),
        next: 1,
        completed: [],
        activated: '',
        status: 'draft',
        observed_jumps: 0,
      };
      n.routes = [saved, ...n.routes.filter((r) => r.id !== saved.id)];
      return;
    }
    case 'activate':
    case 'track': {
      const r = find(value);
      if (!r) throw new Error('Route not found');
      if (!r.reviewed && action !== 'track')
        throw new Error(
          "Review the imported plan's range, fuel, permits and escape feasibility before activating it",
        );
      if (r.kind !== 'carrier') {
        if (r.ship_id != null && r.ship_id !== currentShip)
          throw new Error("Switch to the plan's ship or duplicate it for the current ship");
        r.ship_id = currentShip;
      }
      // Tracking a finished route starts it over.
      if (r.next >= r.waypoints.length)
        Object.assign(r, { next: 1, completed: [], observed_jumps: 0 });
      Object.assign(r, { reviewed: true, activated: at, status: 'active' });
      // The route tracked before this one is paused, keeping its progress.
      const old = n.active != null && n.active !== value ? find(n.active) : undefined;
      if (old && (old.status === 'active' || old.status === 'scheduled')) old.status = 'paused';
      n.active = value;
      return;
    }
    case 'pause':
    case 'cancel': {
      const r = n.active != null ? find(n.active) : undefined;
      if (r) r.status = action === 'pause' ? 'paused' : 'cancelled';
      n.active = null;
      return;
    }
    case 'rename': {
      const name = String(value.name ?? '');
      if (!name.trim() || [...name].length > 120 || /\p{Cc}/u.test(name))
        throw new Error('Enter a route name up to 120 characters');
      const r = find(value.id);
      if (!r) throw new Error('Route not found');
      r.name = name;
      return;
    }
    case 'delete':
      if (n.active === value) throw new Error('Cancel or pause this route first');
      n.routes = n.routes.filter((r) => r.id !== value);
      return;
    case 'duplicate':
    case 'reverse': {
      const original = find(value.id);
      if (!original) throw new Error('Route not found');
      const r = structuredClone(original);
      if (action === 'reverse') {
        if (r.kind !== 'carrier' && r.granularity !== 'jumps')
          throw new Error('Sparse neutron waypoints cannot be safely reversed. Replot externally');
        r.waypoints = r.waypoints.reverse().map((w) => ({
          ...w,
          fuel: null,
          distance: null,
          jumps: null,
          refuel: false,
          neutron: false,
        }));
        r.fuel_basis = '';
      }
      Object.assign(r, {
        id: value.new_id,
        ship_id: null,
        carrier_id: null,
        name: `${[...r.name].slice(0, 105).join('')} ${action === 'reverse' ? '(reverse)' : '(copy)'}`,
        reviewed: false,
      });
      applyNavigationAction(n, { action: 'save', value: r }, at, currentShip);
      return;
    }
    case 'confirm':
    case 'previous':
    case 'set_next': {
      const r = n.active != null ? find(n.active) : undefined;
      if (!r) throw new Error('Activate a route first');
      if (action === 'confirm') {
        if (r.next < r.waypoints.length) {
          r.completed.push({ index: r.next, method: 'manual', at, source: 'User confirmation' });
          r.next += 1;
        }
      } else {
        const i = action === 'previous' ? Math.max(r.next - 1, 1) : value;
        if (!Number.isInteger(i) || i === 0 || i >= r.waypoints.length)
          throw new Error('Waypoint index is outside the route');
        r.next = i;
        r.completed = r.completed.filter((c) => c.index < i);
      }
      r.status = r.next >= r.waypoints.length ? 'completed' : 'active';
      return;
    }
    case 'dismiss_warning':
      n.telemetry.warning = null;
      return;
    default:
      throw new Error('Unknown navigation action');
  }
}
/** The page script installing the bridge: the reducer and the bridge, as one script (init scripts run in the page). */
export function navigationBridgeScript() {
  return `${applyNavigationAction.toString()}\n(${installNavigationBridge.toString()})(applyNavigationAction);`;
}
export function installNavigationBridge(applyNavigationAction) {
  const base = window.__TAURI_INTERNALS__,
    invoke = base.invoke;
  let hud = {
    settings: {
      visible: false,
      locked: false,
      clickThrough: false,
      mode: 'carrier',
      width: 420,
      height: 260,
      scale: 1,
      fontSize: 16,
      opacity: 0.88,
      hotkeys: false,
      toggleKey: 'Ctrl+Alt+N',
      copyKey: 'Ctrl+Alt+C',
    },
    commanderId: 'QA:Live',
    demo: false,
    supported: true,
  };
  base.invoke = async (name, args = {}) => {
    const snapshot = window.__dashboardFixture.snapshot(),
      c = snapshot.state.commanders[args.commanderId ?? snapshot.state.active],
      n = c.navigation;
    if (name === 'get_navigation_overlay')
      return {
        ...hud,
        route: n.routes.find((r) => r.id === n.active),
        preferences: n.settings,
        telemetry: n.telemetry,
      };
    if (name === 'configure_navigation_overlay') {
      hud.settings = { ...args.value, locked: args.value.locked || args.value.clickThrough };
      return {
        ...hud,
        route: n.routes.find((r) => r.id === n.active),
        preferences: n.settings,
        telemetry: n.telemetry,
      };
    }
    if (name === 'navigation_overlay_action') return;
    if (name === 'navigation_action') {
      applyNavigationAction(n, args.request, new Date().toISOString(), c.current_ship ?? null);
      window.__dashboardFixture.update(snapshot);
      return;
    }
    return invoke(name, args);
  };
}
