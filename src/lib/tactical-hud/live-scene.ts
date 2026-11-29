import { panelBounds, referenceSize, hasPanelAngles, type Activity, type Config, type Panel } from './model';
import { severity, type Production } from './production';
import { type Card, type Icon } from './skin';
import sprites from './sprites.json';

export function productionScene(mode: Activity | 'minimal' | 'disabled', config: Config, data: Production | null, now: number): Card[] {
  if (!data?.sessionMs || mode === 'disabled') return [];
  const result: Card[] = [];
  const base = { accent: config.accent, opacity: config.opacity, background: config.background,
    fontSize: config.fontSize, border: config.border, glow: config.glow };
  const fact = (name: string) => {
    const item = data.facts[name];
    return item && (item.expiresAt === null || item.expiresAt > now) ? item.value : undefined;
  };
  const text = (value: unknown) => typeof value === 'string' ? value : undefined;
  const formatted = (value: unknown, unit: string, decimals = 0) =>
    typeof value === 'number' && Number.isFinite(value) ? value.toFixed(decimals) + unit : undefined;
  const field = (name: string) => text(fact(name));
  const rows = (id: Panel, title: string, icon: Icon, readouts: [string, string | undefined][]) => {
    const readings = readouts.flatMap(([label, value]) => value ? [{ label, value }] : []);
    if (readings.length) panel(id, title, { kind: 'panel', rows: readings, icon });
  };
  function panel(id: Panel, title: string, graphic: Card['graphic']) {
    if (mode === 'minimal' || mode === 'disabled') return;
    const slot = config.layouts[mode][id];
    if (!slot?.enabled) return;
    const bounds = panelBounds(id, slot, mode);
    const design = panelBounds(id, { ...slot, scale: 1 }, mode);
    const angles = hasPanelAngles(id) ? { twist: slot.twist, tilt: slot.tilt } : undefined;
    result.push({ ...base, ...bounds, opacity: base.opacity * slot.opacity, id, title, graphic,
      design, angles, expiresAt: 0 });
  }
  const system = field('nav.system');
  const body = field('nav.body');
  const ship = field('session.ship');
  const context = field('player.context');
  if (mode !== 'minimal') {
    const layouts = {
      mining: ['MINING MODE', 'pick'], exobiology: ['EXOBIOLOGY MODE', 'leaf'],
      combat: ['COMBAT MODE', 'aim'], notifications: ['FRAMESHIFT COMMAND', 'bell'],
    } as const;
    const [label, icon] = layouts[mode];
    panel('top', label, { kind: 'banner', icon, label, detail: 'LIVE TELEMETRY' });
    const reading = [
      ['SYSTEM', system], ['BODY', body], ['STATION', field('nav.station')], ['CONTEXT', context],
    ] satisfies [string, string | undefined][];
    const shields = fact('ship.shields');
    const shipRows: [string, string | undefined][] = [
      ['SHIP', ship], ['SHIELDS', typeof shields === 'boolean' ? shields ? 'Online' : 'Offline' : undefined],
      ['HULL AT REPORT', formatted(fact('ship.hull'), '%')],
      ['FUEL', formatted(fact('ship.fuel'), ' t', 1)], ['CARGO', formatted(fact('ship.cargo'), ' t', 1)],
      ['FUEL WARNING', fact('ship.lowFuel') === true ? 'Low fuel' : undefined],
    ];
    if (mode === 'mining') {
      const prospector = fact('mining.prospector') as { motherlode?: unknown; remaining?: unknown; materials?: { name?: unknown; percent?: unknown; id?: unknown }[] } | undefined;
      const materials = prospector?.materials?.slice(0, 3) ?? [];
      rows('left', 'PROSPECTOR SNAPSHOT', 'aim', [
        ['MOTHERLODE', text(prospector?.motherlode)], ['REMAINING', formatted(prospector?.remaining, '%', 1)],
        ...materials.flatMap((item): [string, string | undefined][] => typeof item.name === 'string' ? [[item.name, formatted(item.percent, '%', 1)]] : []),
      ]);
      rows('right', 'SHIP READOUT', 'graph', [...shipRows, ['LIMPETS', formatted(fact('mining.limpets'), '')]]);
      const platinum = prospector?.materials?.find((item) => text(item.id)?.toLowerCase() === 'platinum');
      if (typeof platinum?.percent === 'number') {
        panel('prospect-cue', 'Prospector snapshot', { kind: 'prospect-cue',
          subject: 'Platinum ' + platinum.percent.toFixed(1) + '%',
          advice: platinum.percent >= config.mineThreshold ? 'THRESHOLD MET' : 'BELOW THRESHOLD' });
      }
    } else if (mode === 'exobiology') {
      const sample = fact('exo.sample') as { species?: unknown; stage?: unknown } | undefined;
      const stage = sample?.stage === 'Log' ? 'Log' : sample?.stage === 'Sample' ? 'Sample' : sample?.stage === 'Analyse' ? 'Analysis complete' : undefined;
      rows('left', 'ORGANIC SNAPSHOT', 'dna', [['SPECIES', text(sample?.species)], ['STAGE', stage], ['CURRENT BODY', body]]);
      rows('right', 'SURVEY READOUT', 'flower', [
        ['LATITUDE', formatted(fact('player.latitude'), '°', 4)], ['LONGITUDE', formatted(fact('player.longitude'), '°', 4)],
        ['HEADING', formatted(fact('player.heading'), '°')], ['ALTITUDE', formatted(fact('player.altitude'), ' m')],
        ['HEALTH', formatted(fact('player.health'), '%')], ['OXYGEN', formatted(fact('player.oxygen'), '%')],
      ]);
    } else if (mode === 'combat') {
      const target = fact('combat.target') as { ship?: unknown; hullPercent?: unknown; shieldPercent?: unknown } | undefined;
      rows('left', 'TARGET SNAPSHOT', 'aim', [
        ['TYPE', text(target?.ship)], ['HULL AT SCAN', formatted(target?.hullPercent, '%')],
        ['SHIELDS AT SCAN', formatted(target?.shieldPercent, '%')],
      ]);
      rows('right', 'SHIP READOUT', 'graph', [...shipRows, ['LAST BOUNTY', formatted(fact('combat.bounty'), ' Cr')]]);
    } else {
      rows('left', 'SHIP READOUT', 'cobra', shipRows);
      rows('right', 'NAVIGATION', 'route', [['DESTINATION', field('nav.destination')], ...reading.slice(1)]);
    }
    if (system) panel('bottom', 'Location', { kind: 'footer', segments: [
      { icon: 'route', label: 'SYSTEM', value: system }, ...(body ? [{ label: 'BODY', value: body }] : []),
    ] });
  }

  const prefs = config.notifications;
  if (!prefs.visual) return result;
  const active = data.active.filter((n) => n.expiresAt > now && config.priorities[n.priority] && prefs.categories[n.category]?.enabled &&
    prefs.categories[n.category].visual && severity[n.priority] >= severity[prefs.categories[n.category].minimum])
    .sort((a, b) => severity[b.priority] - severity[a.priority] || b.createdAt - a.createdAt).slice(0, prefs.maxVisible);
  const left = config.notificationAnchor.endsWith('left');
  const bottom = config.notificationAnchor.startsWith('bottom');
  const w = Math.min(.251, 408 * prefs.scale / referenceSize[0]);
  const h = Math.min(.065, (prefs.compact ? 47 : 59) * prefs.scale / referenceSize[1]);
  const gap = .006;
  const stack = Math.max(0, active.length * (h + gap) - gap);
  const side = result.find((card) => card.id === (left ? 'left' : 'right'));
  let top = bottom ? .851 - stack : .087;
  if (side && top < side.y + side.height && top + stack > side.y) {
    top = bottom ? Math.max(.087, side.y - stack - gap) : Math.min(.851 - stack, side.y + side.height + gap);
  }
  active.forEach((notice, index) => {
    const tone = { critical: 'red', warning: 'amber', success: 'green', information: 'cyan' } as const;
    const icon = Object.hasOwn(sprites, notice.icon) ? notice.icon as Icon : 'bell';
    const bounds = { x: left ? .009 : .991 - w, y: top + index * (h + gap), width: w, height: h };
    const design = { ...bounds, width: 408 / referenceSize[0], height: (prefs.compact ? 47 : 59) / referenceSize[1] };
    result.push({ ...base, ...bounds, id: notice.id, design, title: notice.title, expiresAt: notice.expiresAt,
      opacity: base.opacity * prefs.opacity, graphic: { kind: 'notice', icon, tone: tone[notice.priority],
        detail: prefs.compact ? '' : prefs.streamer && ['communications', 'wing'].includes(notice.category) ? 'Details hidden' : notice.message } });
  });
  return result;
}
