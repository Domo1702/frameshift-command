import { describe, expect, it } from 'vitest';
import {
  activities,
  decide,
  defaults,
  demoGame,
  effectiveMode,
  readConfig,
  referenceSize,
} from './model';
import { panelProjection } from './perspective';
import { activeNotices, applyFixture, event, newSimulation, runScenario } from './simulation';
import { buildScene } from './skin';
import { productionScene } from './live-scene';
import { translator } from '../../localization/i18n';
import { applyPreset, defaultNotifications, type Production } from './production';

describe('Tactical HUD controller', () => {
  it('uses the same semantic demo marker and a translated label in all six languages', async () => {
    try {
      for (const [locale, title] of [
        ['en-GB', 'DEMO DATA'],
        ['ru-RU', 'ДЕМО-ДАННЫЕ'],
        ['de-DE', 'DEMODATEN'],
        ['fr-FR', 'DONNÉES DE DÉMONSTRATION'],
        ['es-ES', 'DATOS DE DEMOSTRACIÓN'],
        ['pt-BR', 'DADOS DE DEMONSTRAÇÃO'],
      ] as const) {
        await translator.change(locale);
        const cards = buildScene('mining', defaults(), newSimulation(), 0, true, locale);
        const markers = cards.filter((card) => card.id === 'demo');
        expect(markers).toHaveLength(1);
        expect(markers[0]).toMatchObject({
          title,
          expiresAt: 0,
          graphic: { kind: 'chrome', role: 'demo' },
        });
      }
    } finally {
      await translator.change('en-GB');
    }
  });
  it('defaults off, keeps manual selection on simulation activity and restores after menus', () => {
    const config = { ...defaults(), mode: 'mining' as const };
    expect(decide(config, demoGame(), false)).toBe('Feature disabled');
    config.enabled = true;
    expect(effectiveMode(config.mode, 'combat')).toBe('mining');
    expect(effectiveMode('automatic', 'combat')).toBe('combat');
    for (let guiFocus = 1; guiFocus <= 11; guiFocus++) {
      expect(decide(config, { ...demoGame(), guiFocus }, false)).toMatch(/suppression/);
    }
    expect(decide(config, { ...demoGame(), guiFocus: 99 }, false)).toBe(
      'Essential game state unknown',
    );
    expect(decide(config, demoGame(), false)).toBe('Eligible to render');
  });
  it('honours precedence, eligibility, and configured menu exceptions', () => {
    const config = defaults();
    expect(decide(config, { ...demoGame(), running: false }, true)).toBe(
      'Emergency hide is active',
    );
    config.enabled = true;
    expect(decide(config, { ...demoGame(), running: false, valid: false }, false)).toBe(
      'Game window unavailable',
    );
    expect(decide(config, { ...demoGame(), valid: false }, false)).toBe(
      'Essential game state unknown',
    );
    expect(decide(config, { ...demoGame(), surface: true, minimized: true }, false)).toBe(
      'Unsupported player context',
    );
    expect(decide(config, { ...demoGame(), minimized: true }, false)).toBe('Game minimized');
    expect(decide(config, { ...demoGame(), focused: false }, false)).toBe('Game inactive');
    expect(decide(config, { ...demoGame(), hyperspace: true }, false)).toBe(
      'Hyperspace suppression',
    );
    config.visibility.services = false;
    expect(decide(config, { ...demoGame(), guiFocus: 5 }, false)).toBe('Eligible to render');
  });
  it('pinning overrides focus loss but keeps the other gameplay safety gates', () => {
    const config = defaults();
    config.enabled = true;
    config.visibility.inactive = false;
    const inactive = { ...demoGame(), focused: false };
    expect(decide(config, inactive, false)).toBe('Eligible to render');
    expect(decide(config, { ...inactive, minimized: true }, false)).toBe('Game minimized');
    expect(decide(config, { ...inactive, running: false }, false)).toBe('Game window unavailable');
    expect(decide(config, { ...inactive, guiFocus: 6 }, false)).toBe('Galaxy map suppression');
    expect(decide(config, inactive, true)).toBe('Emergency hide is active');
  });
});

describe('production HUD presentation', () => {
  it.each([15, 23])('fits four live Navigation rows at text size %i', (fontSize) => {
    const config = { ...defaults(), fontSize };
    const mode = 'notifications';
    Object.assign(config.layouts[mode].right, { y: 0.75, scale: 1.3 });
    const reading = { at: 100, expiresAt: null, source: 'Player Journal' };
    const data = {
      sessionMs: 1,
      facts: { 'nav.destination': { ...reading, value: 'Fong Wang' } },
      active: [],
      // WHY: Navigation only needs the session, facts and active notices.
    } as unknown as Production;
    const navigation = () =>
      productionScene(mode, config, data, 100).find(({ id }) => id === 'right');
    const compact = navigation();
    Object.assign(data.facts, {
      'nav.body': { ...reading, value: 'Jameson Memorial' },
      'nav.station': { ...reading, value: 'Jameson Memorial' },
      'player.context': { ...reading, value: 'Cockpit' },
    });
    const expanded = navigation();
    if (!compact || !expanded || expanded.graphic.kind !== 'panel')
      throw new Error('Navigation readouts missing from the live HUD');

    expect(expanded.graphic.rows.map(({ value }) => value)).toEqual([
      'Fong Wang',
      'Jameson Memorial',
      'Jameson Memorial',
      'Cockpit',
    ]);
    expect(expanded.design.height).toBeGreaterThan(compact.design.height);
    expect(expanded.height / expanded.design.height).toBeCloseTo(1.3);
    expect(expanded.y + expanded.height).toBeCloseTo(0.875);
    expect((expanded.design.height * referenceSize[1] - 69) / 4).toBeGreaterThan(
      (17 * fontSize) / 15,
    );

    delete data.facts['nav.body'];
    delete data.facts['nav.station'];
    delete data.facts['player.context'];
    expect(navigation()).toEqual(compact);
  });

  it('uses the current ship’s custom name and falls back to the hull model', () => {
    const reading = { at: 100, expiresAt: null, source: 'Player Journal' };
    const data = {
      sessionMs: 1,
      facts: {
        'session.ship': { ...reading, value: 'python' },
        'session.shipName': { ...reading, value: 'Étoile du Nord' },
      },
      active: [],
      // WHY: the Ship Readout only needs the session, facts and active notices.
    } as unknown as Production;
    const ship = () => {
      const card = productionScene('notifications', defaults(), data, 100).find(
        (card) => card.id === 'left',
      );
      return card?.graphic.kind === 'panel' ? card.graphic.rows[0]?.value : undefined;
    };
    expect(ship()).toBe('Étoile du Nord');
    delete data.facts['session.shipName'];
    expect(ship()).toBe('Python');
  });

  it('keeps unknown live values empty and excludes expired snapshots and demo artwork', () => {
    const config = defaults();
    const data = {
      sessionMs: 1,
      facts: {
        'player.context': { value: 'Cockpit', at: 100, expiresAt: null, source: 'Status.json' },
        'ship.shields': { value: false, at: 100, expiresAt: null, source: 'Status.json' },
        'ship.cargo': { value: 0, at: 100, expiresAt: null, source: 'Status.json' },
        'combat.target': {
          value: { ship: 'Anaconda', shieldPercent: 25 },
          at: 100,
          expiresAt: 105,
          source: 'Player Journal',
        },
      },
      active: [],
    } as unknown as Production;
    expect(productionScene('combat', config, null, 100)).toEqual([]);
    const scene = productionScene('combat', config, data, 110);
    const visible = JSON.stringify(scene);
    expect(scene.some((card) => card.id === 'demo' || card.id === 'left')).toBe(false);
    expect(visible).toContain('Offline');
    expect(visible).toContain('0.0 t');
    expect(visible).not.toContain('Anaconda');
    expect(visible).not.toContain('FUEL');
  });
  it('uses the game clock for combat scan freshness and the current lock only', () => {
    const config = defaults();
    const data = {
      sessionMs: 1,
      clockCorrectionMs: 2000,
      facts: {
        'combat.target': {
          at: 10000,
          expiresAt: 600000,
          value: {
            ship: 'Federal Gunship',
            stage: 3,
            legalStatus: 'Wanted',
            hullPercent: 78,
            subsystem: 'Power Plant',
            subsystemPercent: 63,
            bounty: 2460000,
          },
        },
      },
      active: [],
    } as unknown as Production;
    const preview = (now: number) =>
      productionScene('combat', config, data, now).find((card) => card.id === 'left');
    const graphic = preview(31000)?.graphic;
    const rows = graphic?.kind === 'panel' ? graphic.rows : [];
    expect(rows.find((row) => row.label === 'LEGAL STATUS')).toMatchObject({
      value: 'Wanted',
      tone: 'red',
    });
    expect(rows.find((row) => row.label === 'SUBSYSTEM AT SCAN')?.value).toBe('Power Plant · 63%');
    expect(preview(32000)).toBeUndefined();
    data.facts['combat.target'] = {
      at: 33000,
      expiresAt: 600000,
      source: 'Player Journal',
      value: { ship: 'Federal Gunship', stage: 0 },
    };
    expect(JSON.stringify(preview(35001))).not.toContain('Wanted');
    expect(JSON.stringify(preview(35001))).toContain('Scanning');
  });
  it('keeps a custom rule while switching presets and leaves activity profiles independent', () => {
    const original = defaultNotifications();
    const custom = {
      ...original,
      preset: 'Custom' as const,
      categories: {
        ...original.categories,
        missions: { ...original.categories.missions, cooldownSeconds: 37, enabled: false },
      },
    };
    const critical = applyPreset(custom, 'Critical only');
    expect(critical.categories.missions.minimum).toBe('critical');
    expect(applyPreset(critical, 'Custom').categories.missions).toEqual(custom.categories.missions);
  });
});

describe('Tactical HUD simulation', () => {
  it('plays all reproducible scenarios, preserves relevant fields, and isolates malformed or stale input', () => {
    const config = defaults();
    const initial = newSimulation();
    const scenario = runScenario(initial, 'mining', 1000, config);
    expect(scenario).toEqual(runScenario(newSimulation(), 'mining', 1000, config));
    expect(scenario).toMatchObject({ prospect: 58.6, limpets: 37, cargo: 58, refined: 56 });
    expect(runScenario(initial, 'exobiology', 1000, config)).toMatchObject({
      samples: 2,
      heading: 131,
    });
    expect(runScenario(initial, 'combat', 1000, config)).toMatchObject({
      target: 1,
      scanAt: 1000,
      kills: 2,
      shields: false,
    });
    expect(runScenario(initial, 'notifications', 1000, config).history).toHaveLength(3);
    expect(applyFixture(scenario, { ...event(scenario, 'sample', 999) }, config)).toBe(scenario);
    expect(
      applyFixture(scenario, { ...event(scenario, 'sample', 1000), seq: scenario.seq }, config),
    ).toBe(scenario);
    expect(applyFixture(scenario, event(scenario, 'menu', 1001, 'bad'), config)).toBe(scenario);
    expect(applyFixture(scenario, { type: 'cargo' }, config)).toBe(scenario);
    const lost = applyFixture(scenario, event(scenario, 'missing', 1100), config);
    expect(lost.game.valid).toBe(false);
    const recovered = applyFixture(lost, event(lost, 'connect', 1200), config);
    expect(recovered.game).toEqual(demoGame());
  });
  it('deduplicates, expires, enforces priority and maximum, and retains history', () => {
    const config = defaults();
    let s = newSimulation();
    for (const id of ['mission', 'material', 'fuel', 'shields', 'shields']) {
      s = applyFixture(s, event(s, 'alert', 1000, id), config);
    }
    expect(s.history).toHaveLength(4);
    expect(activeNotices(s, config, 1001).map((item) => item.id)).toEqual([
      'shields',
      'fuel',
      'material',
    ]);
    expect(activeNotices(s, config, 6000)).toHaveLength(0);
    config.priorities.critical = false;
    expect(activeNotices(s, config, 1001).map((item) => item.id)).toEqual([
      'fuel',
      'material',
      'mission',
    ]);
  });
});

describe('Tactical HUD layout model', () => {
  it('round-trips saved settings and sanitizes invalid geometry, opacity, theme and shortcuts', () => {
    const config = defaults();
    config.layouts.mining.left.y = 0.54;
    config.fontSize = 20;
    config.accent = '#34aaed';
    expect(readConfig(JSON.parse(JSON.stringify(config)))).toEqual(config);
    const migrated = readConfig({
      version: 1,
      notificationLimit: 100,
      enabled: 1,
      fontSize: Infinity,
      layouts: { mining: { right: { x: 7, y: -7, scale: 3, opacity: 0.01 } } },
      hotkey: 'Ctrl+W',
      accent: 'invalid',
    });
    expect(migrated.enabled).toBe(false);
    expect(migrated.notificationLimit).toBe(3);
    expect(migrated.accent).toBe(defaults().accent);
    expect(migrated.hotkey).toBe('');
    expect(migrated.layouts.mining.right).toMatchObject({ y: 0.139, scale: 1.3, opacity: 0.2 });
    expect(readConfig({ version: 99 })).toEqual(defaults());
  });
  it('keeps the center clear with reference geometry and names all fixture data', () => {
    const config = defaults();
    for (const mode of activities) {
      const scene = buildScene(mode, config, newSimulation(), 0);
      expect(scene.find(({ id }) => id === 'demo')?.title).toBe('DEMO DATA');
      for (const card of scene) {
        expect(card.height).toBeLessThanOrEqual(0.46);
        expect(card.x + card.width).toBeLessThanOrEqual(1);
        expect(card.y + card.height).toBeLessThanOrEqual(1);
        if (card.id === 'left') expect(card.x + card.width).toBeLessThanOrEqual(0.227);
        if (card.id === 'right') expect(card.x).toBeGreaterThanOrEqual(0.773);
      }
      if (mode === 'notifications') {
        expect(scene.some((card) => card.graphic.kind === 'notice-list')).toBe(false);
        const reference = buildScene(mode, config, newSimulation(), 0, true);
        expect(reference.filter((card) => card.graphic.kind === 'notice-row')).toHaveLength(6);
        expect(reference).toContainEqual(expect.objectContaining({ title: 'Wing invite' }));
      }
    }
    expect(buildScene('disabled', config, newSimulation(), 0)).toEqual([]);
  });
  it('preserves user accent, scale and alpha in the shared display list', () => {
    const config = defaults();
    config.accent = '#112233';
    config.layouts.mining.left.scale = 0.7;
    config.layouts.mining.left.opacity = 0.5;
    const card = buildScene('mining', config, newSimulation(), 0).find(({ id }) => id === 'left');
    expect(card).toMatchObject({ accent: '#112233', opacity: 0.47 });
    expect(card?.width).toBeCloseTo((324 * 0.7) / 1672);
  });
  it('adds reference angles to earlier layouts and preserves valid saved angles', () => {
    const priorLayouts = { combat: { left: { x: 0.012, y: 0.3 } } };
    const config = readConfig({
      version: 1,
      skin: 2,
      layouts: priorLayouts,
      profiles: { Custom: priorLayouts },
    });
    const left = defaults().layouts.combat.left;
    expect(config.layouts.combat.left).toMatchObject({ ...left, x: 0.012, y: 0.3 });
    expect(config.profiles.Custom.combat.left).toEqual(config.layouts.combat.left);
    config.profiles.Custom.combat.left.twist = -22;
    config.layouts.combat.right.tilt = 100;
    config.layouts.combat.top.twist = 15;
    const loaded = readConfig(config);
    expect(loaded.profiles.Custom.combat.left.twist).toBe(-22);
    expect(loaded.layouts.combat.right.tilt).toBe(10);
    expect(loaded.layouts.combat.top.twist).toBe(0);
  });
  it('retains the old advisory visibility until a separate Mining preference is saved', () => {
    const config = readConfig({
      version: 1,
      skin: 3,
      layouts: { mining: { left: { enabled: false } } },
    });
    const slot = config.layouts.mining['prospect-cue']!;
    expect(slot).toMatchObject({ enabled: false, twist: -2, tilt: -3 });
    slot.enabled = true;
    slot.opacity = 0.5;
    slot.y = 0.65;
    const loaded = readConfig(config);
    const scene = buildScene('mining', loaded, newSimulation(), 0);
    expect(scene.some(({ id }) => id === 'left' || id === 'rail')).toBe(false);
    expect(scene.find(({ id }) => id === 'prospect-cue')).toMatchObject({
      y: 0.65,
      opacity: 0.47,
      angles: { twist: -2, tilt: -3 },
    });
    expect(loaded.layouts.combat['prospect-cue']).toBeUndefined();
  });
  it('uses the independent advisory position for a live scan and expires both scan cards', () => {
    const config = defaults();
    const slot = config.layouts.mining['prospect-cue']!;
    Object.assign(slot, { y: 0.65, twist: 12, tilt: -4 });
    const data = {
      facts: {},
      active: [],
      sessionMs: 1,
      mining: {
        scan: { at: 1000, minerals: [{ name: 'Platinum', percent: 46.5 }], remaining: 80 },
        advice: { label: 'EXCELLENT YIELD', tier: 'excellent' },
        used: null,
        capacity: null,
        limpets: null,
        trip: null,
      },
    } as unknown as Production;
    const scene = productionScene('mining', config, data, 2000);
    expect(scene.find((card) => card.id === 'left')?.title).toBe('LAST PROSPECTOR SCAN');
    expect(scene.find((card) => card.id === 'prospect-cue')).toMatchObject({
      y: 0.65,
      angles: { twist: 12, tilt: -4 },
      graphic: { advice: 'EXCELLENT YIELD', subject: 'Platinum 46.5%' },
    });
    expect(scene.some((card) => ['right', 'rail', 'demo'].includes(card.id))).toBe(false);
    expect(productionScene('mining', config, data, 1_201_000).map((card) => card.id)).toEqual([
      'top',
    ]);
  });
  it('shows observed Exobiology progress and removes position guidance when it expires', () => {
    const config = defaults();
    const data = {
      facts: {},
      active: [],
      sessionMs: 1,
      exobiology: {
        chain: {
          speciesName: 'Fixture species',
          variantName: null,
          progress: 2,
          status: 'sampling',
        },
        survey: { body: 'Fixture A 3', signals: 2 },
        position: { point: { latitude: 0, longitude: 1, at: 1000 }, heading: 90 },
        guidance: {
          status: 'moreSeparation',
          referenceM: 500,
          nearestM: 300,
          heading: { degrees: 90 },
        },
        freshnessSeconds: 10,
        distanceUnit: 'metric',
        showEnvironment: true,
        inventory: { baseEstimate: 1000 },
      },
    } as unknown as Production;
    const scene = productionScene('exobiology', config, data, 2000);
    expect(scene.find((card) => card.id === 'left')).toMatchObject({
      title: 'SAMPLE TRACKING',
      angles: {
        twist: config.layouts.exobiology.left.twist,
        tilt: config.layouts.exobiology.left.tilt,
      },
    });
    expect(JSON.stringify(scene)).toContain('EST. HEADING');
    const stale = productionScene('exobiology', config, data, 12000);
    expect(JSON.stringify(stale)).not.toContain('EST. HEADING');
    expect(JSON.stringify(stale)).toContain('Fixture species');
  });
  it('keeps the border and interior on one plane as the panel turns inward', () => {
    const width = 349,
      height = 345;
    const { project, unproject } = panelProjection(width, height, defaults().layouts.combat.left);
    expect(project(width / 2, height / 2)).toEqual({ x: width / 2, y: height / 2 });
    expect(project(width, 0).y).toBeGreaterThan(project(0, 0).y);
    expect(project(width, height).y).toBeLessThan(project(0, height).y);
    const start = project(0, 38),
      middle = project(77, 38),
      end = project(width, 38);
    expect((middle.y - start.y) / (middle.x - start.x)).toBeCloseTo(
      (end.y - start.y) / (end.x - start.x),
      10,
    );
    const original = unproject(middle.x, middle.y);
    expect(original.x).toBeCloseTo(77);
    expect(original.y).toBeCloseTo(38);
  });
});
