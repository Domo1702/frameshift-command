import { panelBounds, priorities, type Activity, type Config, type GameState, type Panel, type Priority } from './model';

export const alerts = {
  material: ['success', 'MATERIAL COLLECTED', 'Conductive components +3'],
  mission: ['information', 'MISSION UPDATE', 'Delivery objective 2 of 4'],
  wing: ['information', 'WING INVITATION', 'Demo commander sent an invitation'],
  hge: ['information', 'HIGH GRADE EMISSIONS', 'Signal reported by scanner'],
  cooldown: ['success', 'FSD COOLDOWN COMPLETE', 'Frame shift drive ready'],
  full: ['success', 'FUEL TANK FULL', 'Refuelling complete'],
  fuel: ['warning', 'LOW FUEL', 'Review route and refuel options'],
  heat: ['critical', 'OVERHEATING', 'Review ship temperature'],
  shields: ['critical', 'SHIELDS OFFLINE', 'Own shields reported offline'],
  message: ['information', 'COMMANDER MESSAGE', 'Incoming demo transmission'],
  organic: ['success', 'ORGANIC SAMPLE LOGGED', 'Biological sample recorded'],
  asteroid: ['success', 'HIGH-YIELD ASTEROID', 'Platinum above demo threshold'],
} as const satisfies Record<string, readonly [Priority, string, string]>;
export type AlertId = keyof typeof alerts;
export type Notice = { id: AlertId; detail: string; at: number; until: number };
export type Simulation = {
  seq: number; at: number; last: string; recent: Activity; notices: Notice[]; history: Notice[];
  game: GameState; prospect: number; cargo: number; limpets: number; refined: number; samples: number;
  latitude: number; longitude: number; heading: number; target: number; scanAt: number;
  bounties: number; kills: number; shields: boolean; hull: number;
};
export function newSimulation(): Simulation {
  return {
    seq: 0, at: 0, last: 'Session reset', recent: 'notifications', notices: [], history: [],
    game: { running: true, valid: true, supported: true, surface: false, guiFocus: 0, focused: true, minimized: false, hyperspace: false },
    prospect: 41.3, cargo: 54, limpets: 38, refined: 54, samples: 1, latitude: 17.6423,
    longitude: -64.8731, heading: 112, target: 0, scanAt: 0, bounties: 240000, kills: 1,
    shields: true, hull: 78,
  };
}
export const events = ['prospect', 'cargo', 'limpet', 'refine', 'sample', 'navigate', 'target', 'scan', 'bounty',
  'shields', 'alert', 'menu', 'connect', 'disconnect', 'visibility', 'missing'] as const;
type EventName = (typeof events)[number];
const expectedActivity: Partial<Record<EventName, Activity>> = {
  prospect: 'mining', cargo: 'mining', limpet: 'mining', refine: 'mining', sample: 'exobiology',
  navigate: 'exobiology', target: 'combat', scan: 'combat', bounty: 'combat', shields: 'combat',
};
type FixtureEvent = { seq: number; at: number; type: EventName; value?: unknown };
export function event(state: Simulation, type: EventName, at: number, value?: unknown): FixtureEvent {
  return { seq: state.seq + 1, at, type, value };
}
export function applyFixture(state: Simulation, input: unknown, config: Config): Simulation {
  if (!input || typeof input !== 'object') return state;
  const { seq, at, type, value } = input as FixtureEvent;
  if (!Number.isSafeInteger(seq) || seq <= state.seq || !Number.isSafeInteger(at) || at < state.at ||
      !events.includes(type)) return state;
  let next: Simulation = { ...state, seq, at, last: type, recent: expectedActivity[type] ?? state.recent,
    notices: state.notices.filter((notice) => notice.until > at) };
  const send = (id: AlertId, detail: string = alerts[id][2]) => {
    next.recent = expectedActivity[type] ?? 'notifications';
    if (!config.priorities[alerts[id][0]] || next.notices.some((item) => item.id === id)) return;
    const item = { id, detail, at, until: at + config.notificationSeconds * 1000 };
    next = { ...next, notices: [...next.notices, item].slice(-24), history: [item, ...next.history].slice(0, 40) };
  };
  switch (type) {
    case 'prospect':
      next.prospect = state.prospect === 41.3 ? 58.6 : 41.3;
      if (next.prospect >= config.mineThreshold) send('asteroid');
      break;
    case 'cargo': next.cargo = state.cargo >= 192 ? 54 : Math.min(192, state.cargo + 4); break;
    case 'limpet': next.limpets = Math.max(0, state.limpets - 1); break;
    case 'refine': next.refined = state.refined + 2; break;
    case 'sample':
      next.samples = state.samples % 3 + 1;
      send('organic', next.samples + ' of 3 samples recorded');
      break;
    case 'navigate':
      next.latitude = state.latitude + .014;
      next.longitude = state.longitude - .017;
      next.heading = (state.heading + 19) % 360;
      break;
    case 'target': next.target = (state.target + 1) % 2; next.scanAt = 0; break;
    case 'scan': next.scanAt = at; break;
    case 'bounty': next.bounties += 84000; next.kills++; break;
    case 'shields': next.shields = !state.shields; if (!next.shields) send('shields'); break;
    case 'alert':
      if (typeof value !== 'string' || !Object.hasOwn(alerts, value)) return state;
      send(value as AlertId); break;
    case 'menu':
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 99) return state;
      next.game = { ...state.game, guiFocus: value }; break;
    case 'connect': next.game = { ...newSimulation().game }; break;
    case 'disconnect': next.game = { ...state.game, running: false }; break;
    case 'missing': next.game = { ...state.game, valid: false }; break;
    case 'visibility':
      if (typeof value !== 'string' || !['focused', 'minimized', 'hyperspace', 'surface'].includes(value)) return state;
      const key = value as 'focused' | 'minimized' | 'hyperspace' | 'surface';
      next.game = { ...state.game, [key]: !state.game[key] };
      break;
  }
  return next;
}
export function runScenario(state: Simulation, mode: Activity, at: number, config: Config): Simulation {
  const sequence: FixtureEvent['type'][] = {
    mining: ['limpet', 'refine', 'cargo', 'prospect'],
    exobiology: ['navigate', 'sample'],
    combat: ['target', 'scan', 'bounty', 'shields'],
    notifications: ['alert', 'alert', 'alert'],
  }[mode] as FixtureEvent['type'][];
  const examples = ['mission', 'material', 'fuel'];
  return sequence.reduce((next, type, i) => applyFixture(next, event(next, type, at, examples[i]), config), state);
}
export type Card = ReturnType<typeof panelBounds> & {
  id: Panel | 'demo' | AlertId; font: number; border: number; glow: number;
  accent: string; text: string; background: string; title: string; lines: string[]; expiresAt: number;
};
const rgb = { critical: '#ff6562', warning: '#ffbb59', success: '#7fe4a0', information: '#6ed6ee' };
function alpha(tint: string, opacity: number) {
  return tint + Math.round(255 * opacity).toString(16).padStart(2, '0');
}
const credits = (value: number) => value.toLocaleString('en-US') + ' CR';
const row = (key: string, value: string | number) => key + '  ' + value;
function panelContent(mode: Activity, s: Simulation, now: number, threshold: number): Record<Panel, [string, string[]]> {
  const scanAge = s.scanAt ? Math.max(0, Math.floor((now - s.scanAt) / 1000)) + 's ago' : 'Awaiting scan';
  switch (mode) {
    case 'mining': return {
      top: ['MINING / PROSPECTING', []],
      left: ['PROSPECTOR ANALYSIS', [row('Platinum', s.prospect.toFixed(1) + '%'), 'Painite  12.7%', 'Osmium  8.9%',
        'Material content  High', 'Motherlode  Platinum', 'Last scan remains  57.2%', s.prospect >= threshold ? 'Advisory  Mine' : 'Advisory  Skip']],
      right: ['MINING SESSION', [row('Cargo', s.cargo + ' / 192 t'), row('Limpets', s.limpets),
        row('Refined', s.refined + ' t'), row('Value est.', credits(s.refined * 1518))]],
      bottom: ['REFINED ' + s.refined + ' T   /   DEMO SESSION  00:42   /   EST.  ' + credits(s.refined * 2169) + '/H', []],
    };
    case 'exobiology': return {
      top: ['EXOBIOLOGY / SURFACE SURVEY', []],
      left: ['SAMPLE TRACKING', ['Species  Stratum Tectonicas', 'Genus  Stratum', 'Variant  Green',
        row('Samples', s.samples + ' / 3'), 'Biological signals  3', 'Body  Survey A 3 b']],
      right: ['SURFACE SURVEY', [row('Latitude', s.latitude.toFixed(4)), row('Longitude', s.longitude.toFixed(4)),
        row('Heading', s.heading + ' deg'), 'Altitude  37 m', 'Gravity  0.77 g', 'Pressure  0.02 atm',
        s.game.surface ? 'On foot  exterior' : 'Survey context  cockpit']],
      bottom: ['CALCULATED  240 M FROM SAMPLE   /   500 M MIN   /   EST.  19,010,800 CR', []],
    };
    case 'combat': return {
      top: ['COMBAT / SCAN SNAPSHOT', []],
      left: ['TARGET INTELLIGENCE', [row('Ship', s.target ? 'Vulture' : 'Federal Gunship'), 'Pilot  Demo contact',
        'Rank  Dangerous', 'Status  Wanted', 'Bounty  184,000 CR', 'Subsystem  Power Plant',
        row('Recorded', scanAge), ...(s.scanAt ? ['Snapshot  S 42% / H 78%'] : [])]],
      right: ['COMBAT SESSION', [row('Shields', s.shields ? 'Online' : 'Offline'), row('Reported hull', s.hull + '%'),
        'Pips  SYS 2 / ENG 2 / WEP 2', row('Bounties', credits(s.bounties)), row('Rewarded kills', s.kills), 'Wing  Demo flight']],
      bottom: ['MISSION  ' + s.kills + ' / 12   /   BOUNTIES  ' + credits(s.bounties) + '   /   REVIEW SHIELD STATE', []],
    };
    case 'notifications': return {
      top: ['FLIGHT / NOTIFICATIONS', []],
      left: ['SHIP SUMMARY', ['Demo freighter', 'Fuel  32.8 t', 'Cargo  18 / 64 t']],
      right: ['ROUTE SUMMARY', ['Demo route', 'Jumps remaining  7', 'Distance  76.4 ly']],
      bottom: ['NORMAL FLIGHT   /   DEMO ROUTE   /   7 JUMPS REMAINING', []],
    };
  }
}
export function activeNotices(state: Simulation, config: Config, now: number): Notice[] {
  return state.notices.filter((n) => n.until > now && config.priorities[alerts[n.id][0]])
    .sort((a, b) => priorities.indexOf(alerts[a.id][0]) - priorities.indexOf(alerts[b.id][0]) || b.at - a.at)
    .slice(0, config.notificationLimit);
}
export function buildScene(mode: Activity | 'minimal' | 'disabled', config: Config, state: Simulation, now: number): Card[] {
  if (mode === 'disabled') return [];
  const color = (tint: string, opacity = 1, scale = 1) => ({
    font: config.fontSize * scale / 1080, border: config.border / 1080, glow: config.glow,
    accent: alpha(tint, config.opacity * opacity), text: alpha('#f1e6d4', config.opacity * opacity),
    background: alpha('#0e0c0b', config.opacity * config.background * opacity),
  });
  const result: Card[] = [];
  if (mode !== 'minimal') {
    const values = panelContent(mode, state, now, config.mineThreshold);
    for (const id of ['left', 'right', 'top', 'bottom'] as const) {
      const position = config.layouts[mode][id];
      if (!position.enabled) continue;
      const [title, lines] = values[id];
      result.push({ ...panelBounds(id, position, mode, lines.length), ...color(config.accent, position.opacity, position.scale),
        id, title, lines, expiresAt: 0 });
    }
  }
  result.push({ id: 'demo', x: .018, y: .025, width: .105, height: .034, ...color(config.accent), title: 'DEMO DATA', lines: [], expiresAt: 0 });
  const left = config.notificationAnchor.endsWith('left');
  const bottom = config.notificationAnchor.startsWith('bottom');
  activeNotices(state, config, now).forEach((notice, i) => {
    const [priority, title] = alerts[notice.id];
    result.push({ id: notice.id, x: left ? .018 : .802, y: bottom ? .926 - i * .058 : .024 + i * .058 + (left ? .04 : 0),
      width: .18, height: .052, ...color(rgb[priority], 1, .88), title, lines: [notice.detail], expiresAt: notice.until });
  });
  return result;
}
