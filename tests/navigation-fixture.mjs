import { fixtureSnapshot } from './dashboard-fixture.mjs';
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
export function installNavigationBridge() {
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
      // The backend's typed request: `{ action, value }` (navigation::NavigationAction).
      const { action, value: v } = args.request,
        r = n.routes.find((r) => r.id === n.active);
      switch (action) {
        case 'pause':
        case 'cancel':
          r.status = action === 'pause' ? 'paused' : 'cancelled';
          n.active = null;
          break;
        case 'track': {
          const t = n.routes.find((r) => r.id === v);
          t.reviewed = true;
          // As the backend does: tracking a finished route starts it over.
          if (t.next >= t.waypoints.length) Object.assign(t, { next: 1, completed: [] });
        }
        // falls through
        case 'activate':
          n.active = v;
          n.routes.find((r) => r.id === v).status = 'active';
          break;
        case 'save':
          n.routes = n.routes.filter((r) => r.id !== v.id);
          n.routes.unshift({ ...v, next: 1, completed: [], status: 'draft' });
          break;
        case 'rename':
          n.routes.find((r) => r.id === v.id).name = v.name;
          break;
        case 'duplicate':
        case 'reverse': {
          const p = structuredClone(n.routes.find((r) => r.id === v.id));
          p.id = v.new_id;
          p.name += ' (copy)';
          p.reviewed = false;
          n.routes.push(p);
          break;
        }
        case 'delete':
          n.routes = n.routes.filter((r) => r.id !== v);
          break;
        case 'confirm':
          r.completed.push({ index: r.next, method: 'manual', at: new Date().toISOString() });
          r.next++;
          break;
        case 'previous':
          r.next = Math.max(1, r.next - 1);
          r.completed = r.completed.filter((c) => c.index < r.next);
          break;
        case 'settings':
          n.settings = v;
          break;
        case 'set_next':
          r.next = v;
          r.completed = r.completed.filter((c) => c.index < r.next);
          break;
      }
      window.__dashboardFixture.update(snapshot);
      return;
    }
    return invoke(name, args);
  };
}
