// Synthetic QA data only. Never included in the installed application's assets.
/** A synthetic snapshot in the app's shape. @returns {import('../src/lib/types').Snapshot} */
export function fixtureSnapshot() {
  const observed = new Date().toISOString();
  const evidence = {
    provider: 'Journal',
    observed_at: observed,
    retrieved_at: observed,
    classification: 'LIVE_CONFIRMED',
  };
  const commander = {
    id: 'QA:Live',
    name: 'Preview Test Commander',
    mode: 'Live Odyssey',
    credits: 4135684275,
    current_ship: '20',
    ships: {
      20: { Ship: 'federation_corvette', ShipName: 'Starbound', MaxJumpRange: 30.3, Modules: [] },
    },
    materials: { iron: { name: 'iron', category: 'Raw', count: 14, evidence } },
    stored_modules: [],
    missions: {},
    engineers: {},
    signals: {},
    hotspots: {},
    surface_bodies: {},
    known_systems: {},
    companion: {},
    system: {
      StarSystem: 'Karama',
      SystemAddress: 123,
      StarPos: [72.34, -103.5, 67.88],
      SystemFaction: { Name: "Aisling's Angels" },
      SystemGovernment_Localised: 'Patronage',
      SystemEconomy_Localised: 'Industrial',
      Population: 10441334,
      StationName: 'i Sola Ring',
      StationType: 'Ocellus',
      StationServices: ['Refuel', 'Repair', 'Outfitting'],
      station_services_name: 'i Sola Ring',
      station_evidence: evidence,
      evidence,
    },
  };
  return {
    demo: false,
    state: {
      commanders: { [commander.id]: commander },
      active: commander.id,
      events_processed: 12,
    },
    connection: { status: 'Watching', last_sync: observed },
  };
}

export function fixtureReport(search) {
  const observed = new Date().toISOString();
  const report = {
    provider: 'Spansh',
    source_id: 'Synthetic QA report',
    classification: 'COMMUNITY_REPORTED',
    retrieved_at: observed,
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    warning: 'Synthetic QA report',
    data: { count: 1, results: [] },
  };
  if (search.kind === 'hge') {
    report.data.results = [
      {
        name: 'Shui Wei Sector UJ-Q b5-5',
        distance: 28.9,
        needs_permit: false,
        updated_at: observed,
        minor_faction_presences: ['Empire', 'Federation', 'Independent', 'Alliance'].flatMap(
          (allegiance) =>
            ['None', 'Election', 'Boom', 'Outbreak', 'Civil Unrest', 'War', 'Civil War'].map(
              (state) => ({ allegiance, state }),
            ),
        ),
      },
    ];
  } else if (search.kind === 'hotspots') {
    report.data.results = [
      {
        system_name: 'Col 285 Sector CC-K a38-2',
        name: 'Col 285 Sector CC-K a38-2 A 2',
        distance: 24.7,
        reserve_level: search.mineral === 'Platinum' ? 'Pristine' : undefined,
        rings: [
          {
            name: 'Col 285 Sector CC-K a38-2 A 2 A Ring',
            type: 'Metallic',
            signals_updated_at: observed,
            signals: [{ name: search.mineral, count: 2 }],
          },
        ],
      },
    ];
  } else {
    report.data.count = 0;
  }
  return report;
}

/**
 * Installs the fake backend in the page. Runs inside the page, so the snapshot arrives as plain serialised data.
 * @param {{ snapshot: unknown; reportFunction: string }} options
 */
export function installFixtureBridge({ snapshot, reportFunction }) {
  const scope = window;
  const report = new Function('return (' + reportFunction + ')')();
  const callbacks = new Map();
  const listeners = new Map();
  let sequence = 0;
  let current = snapshot;
  let copied = '';
  scope.isTauri = true;
  scope.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
    unregisterListener(_event, id) {
      listeners.delete(id);
    },
  };
  localStorage.setItem('frameshift-updates-v1', 'false');
  const calls = [];
  const emit = (event, payload) => {
    for (const listener of listeners.values()) {
      if (listener.event === event) callbacks.get(listener.handler)?.({ event, payload });
    }
  };
  scope.__dashboardFixture = {
    calls,
    update(value, frame = value) {
      current = value;
      emit('commander-state', frame);
    },
    startup: (phase) => emit('startup-phase', phase),
    copied: () => copied,
    snapshot: () => structuredClone(current),
  };
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (value) => {
        copied = value;
      },
      readText: async () => copied,
    },
  });
  scope.__TAURI_INTERNALS__ = {
    transformCallback(fn) {
      const id = ++sequence;
      callbacks.set(id, fn);
      return id;
    },
    unregisterCallback(id) {
      callbacks.delete(id);
    },
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main' } },
    async invoke(name, args = {}) {
      calls.push({ name, args });
      if (name === 'plugin:event|listen') {
        const id = ++sequence;
        listeners.set(id, { event: args.event, handler: args.handler });
        return id;
      }
      if (name === 'plugin:event|unlisten') {
        listeners.delete(args.eventId);
        return;
      }
      if (name === 'get_startup_phase') return 'ready';
      if (name === 'get_snapshot') return structuredClone(current);
      if (name === 'select_commander') return;
      if (name === 'get_preference') {
        if (
          args.key.startsWith('ui:') ||
          args.key.startsWith('engineering_goals:') ||
          args.key.startsWith('engineer_plan:') ||
          args.key.startsWith('notifications_') ||
          args.key.startsWith('operations_combat_layout:')
        )
          return JSON.parse(localStorage.getItem('qa:preference:' + args.key) || 'null');
        return args.key === 'spansh_opt_in' ? true : null;
      }
      if (name === 'set_preference') {
        if (
          args.key.startsWith('ui:') ||
          args.key.startsWith('engineering_goals:') ||
          args.key.startsWith('engineer_plan:') ||
          args.key.startsWith('notifications_') ||
          args.key.startsWith('operations_combat_layout:')
        )
          localStorage.setItem('qa:preference:' + args.key, JSON.stringify(args.value));
        return;
      }
      if (name === 'notification_overlay_status')
        return (
          scope.__dashboardFixture.overlayStatus ?? {
            supported: true,
            gameDetected: false,
            gameAvailable: false,
            displays: [{ id: 'display-2', label: 'Display 2 · 1920 × 1080' }],
          }
        );
      if (name === 'notification_overlay_present') return true;
      if (name === 'notification_sound') return;
      if (name === 'voice_elite_intel_ready' || name === 'voice_elite_intel_finished') return;
      if (name === 'api_key_configured') return false;
      if (name === 'detect_directory') return null;
      if (name === 'list_builds')
        return JSON.parse(localStorage.getItem('qa:builds') || '[]').filter(
          (b) => !b.commanderId || b.commanderId === 'local' || b.commanderId === args.commanderId,
        );
      if (name === 'save_build') {
        const rows = JSON.parse(localStorage.getItem('qa:builds') || '[]');
        localStorage.setItem(
          'qa:builds',
          JSON.stringify([args.build, ...rows.filter((b) => b.id !== args.build.id)]),
        );
        return;
      }
      if (name === 'delete_build') {
        const rows = JSON.parse(localStorage.getItem('qa:builds') || '[]');
        localStorage.setItem(
          'qa:builds',
          JSON.stringify(
            rows.filter(
              (b) =>
                !(
                  b.id === args.id &&
                  (!b.commanderId ||
                    b.commanderId === 'local' ||
                    b.commanderId === args.commanderId)
                ),
            ),
          ),
        );
        return;
      }
      if (name === 'query_spansh') {
        if (scope.__dashboardFixture.failSearch) throw new Error('Synthetic provider error');
        return report(args.search);
      }
      throw new Error('Unsupported synthetic test command: ' + name);
    },
  };
}
