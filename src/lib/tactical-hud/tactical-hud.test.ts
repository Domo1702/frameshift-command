import { describe, expect, it } from 'vitest';
import { activities, decide, defaults, demoGame, effectiveMode, readConfig } from './model';
import { activeNotices, applyFixture, event, newSimulation, runScenario } from './simulation';
import { buildScene } from './skin';

describe('Tactical HUD controller', () => {
  it('defaults off, keeps manual selection on simulation activity and restores after menus', () => {
    const config = { ...defaults(), mode: 'mining' as const };
    expect(decide(config, demoGame(), false)).toBe('Feature disabled');
    config.enabled = true;
    expect(effectiveMode(config.mode, 'combat')).toBe('mining');
    expect(effectiveMode('automatic', 'combat')).toBe('combat');
    for (let guiFocus = 1; guiFocus <= 11; guiFocus++) {
      expect(decide(config, { ...demoGame(), guiFocus }, false)).toMatch(/suppression/);
    }
    expect(decide(config, { ...demoGame(), guiFocus: 99 }, false)).toBe('Essential game state unknown');
    expect(decide(config, demoGame(), false)).toBe('Eligible to render');
  });
  it('honours precedence, eligibility, and configured menu exceptions', () => {
    const config = defaults();
    expect(decide(config, { ...demoGame(), running: false }, true)).toBe('Emergency hide is active');
    config.enabled = true;
    expect(decide(config, { ...demoGame(), running: false, valid: false }, false)).toBe('Game window unavailable');
    expect(decide(config, { ...demoGame(), valid: false }, false)).toBe('Essential game state unknown');
    expect(decide(config, { ...demoGame(), surface: true, minimized: true }, false)).toBe('Unsupported player context');
    expect(decide(config, { ...demoGame(), minimized: true }, false)).toBe('Game minimized');
    expect(decide(config, { ...demoGame(), focused: false }, false)).toBe('Game inactive');
    expect(decide(config, { ...demoGame(), hyperspace: true }, false)).toBe('Hyperspace suppression');
    config.visibility.services = false;
    expect(decide(config, { ...demoGame(), guiFocus: 5 }, false)).toBe('Eligible to render');
  });
});

describe('Tactical HUD simulation', () => {
  it('plays all reproducible scenarios, preserves relevant fields, and isolates malformed or stale input', () => {
    const config = defaults();
    const initial = newSimulation();
    const scenario = runScenario(initial, 'mining', 1000, config);
    expect(scenario).toEqual(runScenario(newSimulation(), 'mining', 1000, config));
    expect(scenario).toMatchObject({ prospect: 58.6, limpets: 37, cargo: 58, refined: 56 });
    expect(runScenario(initial, 'exobiology', 1000, config)).toMatchObject({ samples: 2, heading: 131 });
    expect(runScenario(initial, 'combat', 1000, config)).toMatchObject({ target: 1, scanAt: 1000, kills: 2, shields: false });
    expect(runScenario(initial, 'notifications', 1000, config).history).toHaveLength(3);
    expect(applyFixture(scenario, { ...event(scenario, 'sample', 999) }, config)).toBe(scenario);
    expect(applyFixture(scenario, { ...event(scenario, 'sample', 1000), seq: scenario.seq }, config)).toBe(scenario);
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
    expect(activeNotices(s, config, 1001).map((item) => item.id)).toEqual(['shields', 'fuel', 'material']);
    expect(activeNotices(s, config, 6000)).toHaveLength(0);
    config.priorities.critical = false;
    expect(activeNotices(s, config, 1001).map((item) => item.id)).toEqual(['fuel', 'material', 'mission']);
  });
});

describe('Tactical HUD layout model', () => {
  it('round-trips saved settings and sanitizes invalid geometry, opacity, theme and shortcuts', () => {
    const config = defaults();
    config.layouts.mining.left.y = .54;
    config.fontSize = 20;
    config.accent = '#34aaed';
    expect(readConfig(JSON.parse(JSON.stringify(config)))).toEqual(config);
    const migrated = readConfig({ version: 1, notificationLimit: 100, enabled: 1, fontSize: Infinity,
      layouts: { mining: { right: { x: 7, y: -7, scale: 3, opacity: .01 } } }, hotkey: 'Ctrl+W', accent: 'invalid' });
    expect(migrated.enabled).toBe(false);
    expect(migrated.notificationLimit).toBe(3);
    expect(migrated.accent).toBe(defaults().accent);
    expect(migrated.hotkey).toBe('');
    expect(migrated.layouts.mining.right).toMatchObject({ y: .139, scale: 1.3, opacity: .2 });
    expect(readConfig({ version: 99 })).toEqual(defaults());
  });
  it('keeps the center clear with reference geometry and names all fixture data', () => {
    const config = defaults();
    for (const mode of activities) {
      const scene = buildScene(mode, config, newSimulation(), 0);
      expect(scene.find(({ id }) => id === 'demo')?.title).toBe('DEMO DATA');
      for (const card of scene) {
        expect(card.height).toBeLessThanOrEqual(.46);
        expect(card.x + card.width).toBeLessThanOrEqual(1);
        expect(card.y + card.height).toBeLessThanOrEqual(1);
        if (card.id === 'left') expect(card.x + card.width).toBeLessThanOrEqual(.227);
        if (card.id === 'right') expect(card.x).toBeGreaterThanOrEqual(.773);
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
    config.layouts.mining.left.scale = .7;
    config.layouts.mining.left.opacity = .5;
    const card = buildScene('mining', config, newSimulation(), 0).find(({ id }) => id === 'left');
    expect(card).toMatchObject({ accent: '#112233', opacity: .47 });
    expect(card?.width).toBeCloseTo(324 * .7 / 1672);
  });
});
