import { tHud } from './copy';
import type { PanelAngles } from './perspective';
import {
  hasPanelAngles,
  panelBounds,
  referenceSize,
  type Activity,
  type Config,
  type Panel,
  type Rect,
} from './model';
import { activeNotices, alerts, type AlertId, type Simulation } from './simulation';
import sprites from './sprites.json';

export type Icon = keyof typeof sprites;
type Tone = 'amber' | 'green' | 'red' | 'cyan' | 'violet' | 'muted';
type Reading = {
  label: string;
  value?: string;
  icon?: Icon;
  tone?: Tone;
  meter?: number;
  large?: boolean;
};
type Segment = { icon?: Icon; label?: string; value: string; tone?: Tone; progress?: number };
type Standard = { kind: 'panel'; icon?: Icon; rows: Reading[]; columns?: 'ship' | 'route' };
type Graphic =
  | Standard
  | { kind: 'samples'; progress: number; body: string }
  | { kind: 'target'; scan: boolean; name: string; age: string }
  | { kind: 'session'; shields: boolean; hull: number; bounties: string; kills: number }
  | { kind: 'banner'; icon: Icon; label: string; detail: string; tone?: Tone }
  | { kind: 'footer'; segments: Segment[] }
  | { kind: 'chrome'; role: 'brand' | 'demo' }
  | { kind: 'notice'; icon: Icon; detail: string; tone: Tone; age?: string }
  | { kind: 'notice-list' }
  | { kind: 'notice-row'; item: ReferenceNotice }
  | { kind: 'prospect-cue'; advice: string; subject?: string; positive?: boolean };
export type Card = Rect & {
  id: string;
  title: string;
  graphic: Graphic;
  expiresAt: number;
  design: Rect;
  angles?: PanelAngles;
  accent: string;
  opacity: number;
  background: number;
  fontSize: number;
  border: number;
  glow: number;
};
type ReferenceNotice = { title: string; detail: string; icon: Icon; tone: Tone; age: string };
export const notificationExamples: ReferenceNotice[] = [
  {
    title: 'Material collected',
    detail: 'Chemical Manipulators     +3',
    icon: 'material',
    tone: 'green',
    age: '3s ago',
  },
  {
    title: 'Mission update',
    detail: 'Recover Prototype Components   2 / 4',
    icon: 'mission',
    tone: 'amber',
    age: '4s ago',
  },
  {
    title: 'Wing invite',
    detail: 'Demo commander invites you to a wing',
    icon: 'wing',
    tone: 'violet',
    age: '8s ago',
  },
  {
    title: 'High Grade Emissions detected',
    detail: 'HGE (Encoded Materials)',
    icon: 'hge',
    tone: 'red',
    age: '11s ago',
  },
  {
    title: 'FSD cooldown complete',
    detail: 'Frame Shift Drive ready',
    icon: 'cooldown',
    tone: 'cyan',
    age: '16s ago',
  },
  {
    title: 'Fuel scoop complete',
    detail: 'Fuel tanks at 100%',
    icon: 'fuel',
    tone: 'cyan',
    age: '21s ago',
  },
];
export const tones: Record<Tone, string> = {
  amber: '#ffb526',
  green: '#36ff96',
  red: '#ff4536',
  cyan: '#68e5ff',
  violet: '#eb84ff',
  muted: '#c6b7a5',
};
const noticeIcons: Record<AlertId, Icon> = {
  material: 'material',
  mission: 'mission',
  wing: 'wing',
  hge: 'hge',
  cooldown: 'cooldown',
  full: 'fuel',
  fuel: 'fuel',
  heat: 'alert',
  shields: 'alert',
  message: 'mail',
  organic: 'check',
  asteroid: 'limpet',
};
const noticeTones: Record<(typeof alerts)[AlertId][0], Tone> = {
  critical: 'red',
  warning: 'amber',
  success: 'green',
  information: 'cyan',
};
const label = (
  name: string,
  value: string,
  icon?: Icon,
  tone?: Tone,
  extra?: Partial<Reading>,
): Reading => ({ label: name, value, icon, tone, ...extra });
const credit = (value: number) => value.toLocaleString('en-US') + ' CR';
const pixels = (x: number, y: number, w: number, h: number): Rect => ({
  x: x / referenceSize[0],
  y: y / referenceSize[1],
  width: w / referenceSize[0],
  height: h / referenceSize[1],
});
const referenceAlerts: Partial<
  Record<Activity, { title: string; detail: string; icon: Icon; tone: Tone }>
> = {
  mining: { title: 'PROSPECTOR LIMPET', detail: 'analysis complete', icon: 'check', tone: 'green' },
  exobiology: {
    title: 'SAMPLE LOGGED',
    detail: 'Valid sample: Stratum Tectonicas (2/3)',
    icon: 'check',
    tone: 'green',
  },
  combat: { title: 'UNDER ATTACK', detail: 'incoming damage detected', icon: 'alert', tone: 'red' },
};

export function buildScene(
  mode: Activity | 'minimal' | 'disabled',
  config: Config,
  state: Simulation,
  now: number,
  showReference = false,
  locale?: string,
): Card[] {
  if (mode === 'disabled') return [];
  const labelText = (key: Parameters<typeof tHud>[0]) => tHud(key, {}, locale);
  const base = {
    accent: config.accent,
    opacity: config.opacity,
    background: config.background,
    fontSize: config.fontSize,
    border: config.border,
    glow: config.glow,
  };
  const result: Card[] = [];
  const add = (
    id: string,
    title: string,
    graphic: Graphic,
    bounds: Rect,
    expiresAt = 0,
    opacity = 1,
    design = bounds,
    angles?: PanelAngles,
  ) => {
    result.push({
      ...bounds,
      ...base,
      opacity: base.opacity * opacity,
      id,
      title,
      graphic,
      expiresAt,
      design,
      angles,
    });
  };
  if (mode !== 'minimal') {
    const panel = (id: Panel, title: string, graphic: Graphic) => {
      const slot = config.layouts[mode][id];
      if (!slot?.enabled) return;
      const angles = hasPanelAngles(id) ? { twist: slot.twist, tilt: slot.tilt } : undefined;
      add(
        id,
        title,
        graphic,
        panelBounds(id, slot, mode),
        0,
        slot.opacity,
        panelBounds(id, { ...slot, scale: 1 }, mode),
        angles,
      );
    };
    const banner = (icon: Icon, name: string, detail: string, tone?: Tone) =>
      panel('top', name, { kind: 'banner', icon, label: name, detail, tone });
    const footer = (segments: Segment[]) =>
      panel('bottom', 'Information strip', { kind: 'footer', segments });
    const standard = (
      id: Panel,
      title: string,
      icon: Icon | undefined,
      rows: Reading[],
      columns?: Standard['columns'],
    ) => panel(id, title, { kind: 'panel', icon, rows, columns });
    const reference = showReference && !state.hasScenario;

    switch (mode) {
      case 'mining': {
        const refined = reference ? 64 : state.refined;
        const platinum = Math.floor(refined / 2);
        const painite = Math.floor((refined - platinum) / 2);
        const osmium = refined - platinum - painite;
        banner(
          'pick',
          labelText('miningMode'),
          state.prospect >= config.mineThreshold
            ? 'HIGH-YIELD ASTEROID DETECTED'
            : 'PROSPECTOR ANALYSIS',
        );
        standard('left', 'PROSPECTOR ANALYSIS', 'aim', [
          label('ASTEROID TYPE', 'Metallic'),
          label(labelText('materialContent'), 'High', undefined, 'green'),
          label('MOTHERLODE MINERAL', 'Platinum'),
          label(labelText('remaining'), '57.2%'),
          label('TOP 3 MINERALS', '', undefined, 'amber'),
          label('Platinum', state.prospect.toFixed(1) + '%', 'platinum'),
          label('Painite', '12.7%', 'painite'),
          label('Osmium', '8.9%', 'osmium'),
        ]);
        standard('right', labelText('miningSession'), 'graph', [
          label('CARGO USED', (reference ? 84 : state.cargo) + ' / 192 t', 'crate'),
          label('LIMPETS REMAINING', String(state.limpets), 'limpet'),
          label('REFINED (SESSION)', refined + ' t', 'refinery'),
          label(
            'SESSION VALUE (EST.)',
            '≈ ' + (reference ? '97,280,000 CR' : credit(state.refined * 1518)),
            'credits',
            'amber',
            { large: true },
          ),
        ]);
        footer([
          { icon: 'refinery', label: 'REFINED THIS SESSION', value: '' },
          { icon: 'platinum', value: 'Platinum  ' + platinum + ' t' },
          { icon: 'painite', value: 'Painite  ' + painite + ' t' },
          { icon: 'osmium', value: 'Osmium  ' + osmium + ' t' },
          {
            icon: 'limpet',
            label: labelText('limpets'),
            value: String(state.limpets),
            tone: 'green',
          },
        ]);
        panel('prospect-cue', labelText('prospectorAdvisory'), {
          kind: 'prospect-cue',
          advice: state.prospect >= config.mineThreshold ? 'MINE' : 'SKIP',
        });

        break;
      }
      case 'exobiology': {
        const progress = reference ? 2 : state.samples;
        banner('leaf', labelText('exobiologyMode'), 'ORGANIC SIGNAL CONFIRMED');
        panel('left', labelText('sampleTracking'), {
          kind: 'samples',
          progress,
          body: 'HIP 118213 3 b',
        });
        standard('right', 'SURVEY SESSION', 'flower', [
          label(labelText('latitude'), '+' + state.latitude.toFixed(4) + '°', 'aim'),
          label(labelText('longitude'), state.longitude.toFixed(4) + '°', 'aim'),
          label(labelText('heading'), state.heading + '°', 'heading'),
          label(labelText('altitude'), '37 m', 'altitude'),
          label('GRAVITY', '0.37 g', 'gravity'),
          label(labelText('atmosphere'), '0.02 atm (CO₂)', 'cloud'),
          label('SURFACE TEMP.', '−27 °C', 'temperature'),
          label(
            labelText('health'),
            state.game.surface || reference ? '100%' : '—',
            'heart',
            'green',
          ),
          label(
            labelText('oxygen'),
            state.game.surface || reference ? '98%' : '—',
            'oxygen',
            'green',
          ),
        ]);
        footer([
          { icon: 'field', label: 'SAMPLE-CHAIN HINT', value: '', progress },
          { label: 'Next sample:', value: '≥ 300 m heading ' + state.heading + '°', tone: 'green' },
          { value: 'Calculated guidance (estimate).', tone: 'muted' },
          {
            icon: 'credits',
            label: 'Vista Genomics (est.)',
            value: '≈ 12,750,000 CR',
            tone: 'amber',
          },
        ]);
        break;
      }
      case 'combat': {
        const name = state.target ? 'Cobra Mk IV' : 'Federal Gunship';
        banner(
          'aim',
          labelText('combatMode'),
          state.shields && !reference ? 'SCAN SNAPSHOT' : 'THREAT PRIORITY HIGH',
          state.shields && !reference ? undefined : 'red',
        );
        panel('left', labelText('targetIntelligence'), {
          kind: 'target',
          scan: state.hasScan,
          name,
          age: state.scanAt ? Math.max(0, Math.floor((now - state.scanAt) / 1000)) + 's ago' : '',
        });
        panel('right', 'COMBAT SESSION', {
          kind: 'session',
          shields: state.shields && !reference,
          hull: state.hull,
          bounties: credit(reference ? 2460000 : state.bounties),
          kills: state.kills,
        });
        footer([
          { icon: 'aim', label: 'TARGET:', value: name },
          { icon: 'mission', label: 'MISSION:', value: 'massacre progress 12 / 30' },
          { icon: 'faction', label: 'FACTION:', value: 'hostile pirates', tone: 'red' },
          {
            icon: 'alert',
            label: 'DEFENSIVE ADVISORY:',
            value: 'consider boosting or rebalancing SYS pips',
          },
        ]);
        break;
      }
      case 'notifications':
        banner('bell', 'FRAMESHIFT COMMAND', labelText('liveNotices'));
        standard(
          'left',
          'COBRA MK IV',
          'cobra',
          [
            label('STATUS:', 'In Flight (Cruise)'),
            label('TASK:', 'Deliver Components'),
            label('CARGO:', '18 / 64 t (28%)'),
            label('FUEL:', '32.8 t'),
          ],
          'ship',
        );
        standard(
          'right',
          'Route summary',
          undefined,
          [
            label('Route:', 'Sol → HIP 12099', 'route'),
            label('Dist:', '76.4 ly (7 jumps)'),
            label('ETA:', '14:28'),
            label('Session:', '1 h 12 m'),
          ],
          'route',
        );
        footer([
          { icon: 'aim', value: 'TACTICAL (MINIMAL)' },
          { label: 'THREAT:', value: 'NONE', tone: 'green' },
          { label: 'CONTACTS:', value: '—' },
          { label: 'SIGNATURES:', value: '—' },
        ]);
        break;
    }
    if (config.layouts[mode].top.enabled) {
      add(
        'brand',
        'FrameShift Command',
        { kind: 'chrome', role: 'brand' },
        pixels(1465, 10, 190, 45),
      );
    }
  }

  add('demo', 'DEMO DATA', { kind: 'chrome', role: 'demo' }, pixels(1515, 54, 126, 25));
  const notices = activeNotices(state, config, now);
  const reference = mode !== 'minimal' && showReference && !state.hasScenario && !notices.length;
  const left = config.notificationAnchor.endsWith('left');
  const bottom = config.notificationAnchor.startsWith('bottom');
  if (mode === 'notifications') {
    const entries = reference
      ? notificationExamples
      : notices.map((notice) => {
          const [priority, title] = alerts[notice.id];
          const age = Math.max(0, Math.floor((now - notice.at) / 1000));
          return {
            title,
            detail: notice.detail,
            icon: noticeIcons[notice.id],
            tone: noticeTones[priority],
            age: age + 's ago',
          };
        });
    if (entries.length) {
      const height = 54 + entries.length * 62;
      const x = left ? 16 : 1319,
        y = bottom ? 836 - height : 105;
      add(
        'notification-list',
        labelText('liveNotices'),
        { kind: 'notice-list' },
        pixels(x, y, 342, height),
        notices.length ? Math.max(...notices.map((n) => n.until)) : 0,
      );
      entries.forEach((item, index) =>
        add(
          'notice-row-' + index,
          item.title,
          { kind: 'notice-row', item },
          pixels(x + 12, y + 48 + index * 62, 319, 62),
          notices[index]?.until ?? 0,
        ),
      );
    }
  } else {
    const banner = reference ? referenceAlerts[mode] : undefined;
    if (banner)
      add(
        'reference-alert',
        banner.title,
        { kind: 'notice', ...banner },
        pixels(left ? 15 : 1238, bottom ? 784 : 82, 421, 63),
        0,
        1,
        undefined,
        { twist: 0, tilt: -1 },
      );
    notices.forEach((notice, i) => {
      const [priority, title] = alerts[notice.id];
      add(
        notice.id,
        title,
        {
          kind: 'notice',
          icon: noticeIcons[notice.id],
          detail: notice.detail,
          tone: noticeTones[priority],
        },
        pixels(left ? 15 : 1238, bottom ? 784 - i * 60 : 82 + i * 59, 421, 58),
        notice.until,
        1,
        undefined,
        { twist: 0, tilt: -1 },
      );
    });
  }
  return result;
}

export function describeCard({ graphic }: Card): string {
  switch (graphic.kind) {
    case 'panel':
      return graphic.rows
        .map(({ label, value }) => [label, value].filter(Boolean).join(' '))
        .join('. ');
    case 'samples':
      return (
        'Stratum Tectonicas. ' + graphic.progress + ' of 3 samples. Current body ' + graphic.body
      );
    case 'target':
      return (
        graphic.name +
        '. ' +
        (graphic.scan ? 'Scan snapshot. ' + graphic.age : 'Awaiting target scan.')
      );
    case 'session':
      return (
        'Shields ' +
        (graphic.shields ? 'online' : 'offline') +
        '. Hull ' +
        graphic.hull +
        ' percent. Bounties ' +
        graphic.bounties +
        '. Rewarded kills ' +
        graphic.kills
      );
    case 'banner':
      return graphic.detail;
    case 'footer':
      return graphic.segments
        .map((part) =>
          [part.label, part.value, part.progress === undefined ? '' : part.progress + ' of 3']
            .filter(Boolean)
            .join(' '),
        )
        .join('. ');
    case 'notice':
      return graphic.detail;
    case 'notice-row':
      return graphic.item.detail + '. ' + graphic.item.age;
    case 'prospect-cue':
      return (graphic.subject ?? 'Metallic asteroid') + '. Advisory ' + graphic.advice;
    default:
      return '';
  }
}
