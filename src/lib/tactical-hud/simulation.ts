import { isOneOf } from '../closed-sets';
import { record } from '../source-row';
import { priorities, type Activity, type Config, type GameState, type Priority } from './model';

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
const isAlertId = (name: string): name is AlertId => Object.hasOwn(alerts, name);
/** `detail` is the English text; `samples` is the count an `organic` detail reports. */
export type Notice = { id: AlertId; detail: string; at: number; until: number; samples?: number };
export type Simulation = {
  seq: number;
  at: number;
  hasScenario: boolean;
  last: string;
  recent: Activity;
  notices: Notice[];
  history: Notice[];
  game: GameState;
  prospect: number;
  cargo: number;
  limpets: number;
  refined: number;
  samples: number;
  latitude: number;
  longitude: number;
  heading: number;
  target: number;
  scanAt: number;
  hasScan: boolean;
  bounties: number;
  kills: number;
  shields: boolean;
  hull: number;
};
export function newSimulation(): Simulation {
  return {
    seq: 0,
    at: 0,
    hasScenario: false,
    last: 'Session reset',
    recent: 'notifications',
    notices: [],
    history: [],
    game: {
      running: true,
      valid: true,
      supported: true,
      surface: false,
      guiFocus: 0,
      focused: true,
      minimized: false,
      hyperspace: false,
    },
    prospect: 41.3,
    cargo: 54,
    limpets: 38,
    refined: 54,
    samples: 1,
    latitude: 17.6423,
    longitude: -64.8731,
    heading: 112,
    target: 0,
    scanAt: 0,
    hasScan: true,
    bounties: 240000,
    kills: 1,
    shields: true,
    hull: 78,
  };
}
export const events = [
  'prospect',
  'cargo',
  'limpet',
  'refine',
  'sample',
  'navigate',
  'target',
  'scan',
  'bounty',
  'shields',
  'alert',
  'menu',
  'connect',
  'disconnect',
  'visibility',
  'missing',
] as const;
type EventName = (typeof events)[number];
const expectedActivity: Partial<Record<EventName, Activity>> = {
  prospect: 'mining',
  cargo: 'mining',
  limpet: 'mining',
  refine: 'mining',
  sample: 'exobiology',
  navigate: 'exobiology',
  target: 'combat',
  scan: 'combat',
  bounty: 'combat',
  shields: 'combat',
};
type FixtureEvent = { seq: number; at: number; type: EventName; value?: unknown };
export function event(
  state: Simulation,
  type: EventName,
  at: number,
  value?: unknown,
): FixtureEvent {
  return { seq: state.seq + 1, at, type, value };
}
export function applyFixture(state: Simulation, input: unknown, config: Config): Simulation {
  const fixture = record(input);
  if (!fixture) return state;
  const { seq, at, type, value } = fixture;
  if (
    typeof seq !== 'number' ||
    !Number.isSafeInteger(seq) ||
    seq <= state.seq ||
    typeof at !== 'number' ||
    !Number.isSafeInteger(at) ||
    at < state.at ||
    !isOneOf(events, type)
  )
    return state;
  let next: Simulation = {
    ...state,
    seq,
    at,
    hasScenario: state.hasScenario || type === 'alert' || Boolean(expectedActivity[type]),
    last: type,
    recent: expectedActivity[type] ?? state.recent,
    notices: state.notices.filter((notice) => notice.until > at),
  };
  const send = (id: AlertId, detail: string = alerts[id][2], samples?: number) => {
    next.recent = expectedActivity[type] ?? 'notifications';
    if (!config.priorities[alerts[id][0]] || next.notices.some((item) => item.id === id)) return;
    const item: Notice = {
      id,
      detail,
      at,
      until: at + config.notificationSeconds * 1000,
      ...(samples === undefined ? {} : { samples }),
    };
    next = {
      ...next,
      notices: [...next.notices, item].slice(-24),
      history: [item, ...next.history].slice(0, 40),
    };
  };
  switch (type) {
    case 'prospect':
      next.prospect = state.prospect === 41.3 ? 58.6 : 41.3;
      if (next.prospect >= config.mineThreshold) send('asteroid');
      break;
    case 'cargo':
      next.cargo = state.cargo >= 192 ? 54 : Math.min(192, state.cargo + 4);
      break;
    case 'limpet':
      next.limpets = Math.max(0, state.limpets - 1);
      break;
    case 'refine':
      next.refined = state.refined + 2;
      break;
    case 'sample':
      next.samples = (state.samples % 3) + 1;
      send('organic', next.samples + ' of 3 samples recorded', next.samples);
      break;
    case 'navigate':
      next.latitude = state.latitude + 0.014;
      next.longitude = state.longitude - 0.017;
      next.heading = (state.heading + 19) % 360;
      break;
    case 'target':
      next.target = (state.target + 1) % 2;
      next.scanAt = 0;
      next.hasScan = false;
      break;
    case 'scan':
      next.scanAt = at;
      next.hasScan = true;
      break;
    case 'bounty':
      next.bounties += 84000;
      next.kills++;
      break;
    case 'shields':
      next.shields = !state.shields;
      if (!next.shields) send('shields');
      break;
    case 'alert':
      if (typeof value !== 'string' || !isAlertId(value)) return state;
      send(value);
      break;
    case 'menu':
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 99)
        return state;
      next.game = { ...state.game, guiFocus: value };
      break;
    case 'connect':
      next.game = { ...newSimulation().game };
      break;
    case 'disconnect':
      next.game = { ...state.game, running: false };
      break;
    case 'missing':
      next.game = { ...state.game, valid: false };
      break;
    case 'visibility':
      if (!isOneOf(['focused', 'minimized', 'hyperspace', 'surface'], value)) return state;
      next.game = { ...state.game, [value]: !state.game[value] };
      break;
  }
  return next;
}
export function runScenario(
  state: Simulation,
  mode: Activity,
  at: number,
  config: Config,
): Simulation {
  const scenarios: Record<Activity, EventName[]> = {
    mining: ['limpet', 'refine', 'cargo', 'prospect'],
    exobiology: ['navigate', 'sample'],
    combat: ['target', 'scan', 'bounty', 'shields'],
    notifications: ['alert', 'alert', 'alert'],
  };
  const sequence = scenarios[mode];
  const examples = ['mission', 'material', 'fuel'];
  return sequence.reduce(
    (next, type, i) => applyFixture(next, event(next, type, at, examples[i]), config),
    state,
  );
}
export function activeNotices(state: Simulation, config: Config, now: number): Notice[] {
  return state.notices
    .filter((n) => n.until > now && config.priorities[alerts[n.id][0]])
    .sort(
      (a, b) =>
        priorities.indexOf(alerts[a.id][0]) - priorities.indexOf(alerts[b.id][0]) || b.at - a.at,
    )
    .slice(0, config.notificationLimit);
}
