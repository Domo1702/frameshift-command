import { englishCopy, tCopy, tHud, type HudCopyKey } from './copy';
import { translator } from '../../localization/i18n';
import { formatters } from '../../localization/formatters';
import { englishLocale, isLocale, type LocaleId } from '../../localization/locale-registry';
import { gameLabel, miningGameLabel } from '../../localization/terminology/presentation';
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
import { activeNotices, alerts, type AlertId, type Notice, type Simulation } from './simulation';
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
function notificationExamples(locale?: string): ReferenceNotice[] {
  const text = (key: HudCopyKey) => tCopy(key, {}, locale);
  const age = (value: number) => tCopy('demoHud.text.secondsAgo', { value }, locale);
  const material = gameLabel(
    displayLanguage(locale),
    'material',
    'chemicalmanipulators',
    'Chemical Manipulators',
  );
  return [
    {
      title: text('demoHud.text.materialCollected'),
      detail: material + '     +3',
      icon: 'material',
      tone: 'green',
      age: age(3),
    },
    {
      title: text('demoHud.text.missionUpdate'),
      detail: text('demoHud.text.recoverPrototype') + '   2 / 4',
      icon: 'mission',
      tone: 'amber',
      age: age(4),
    },
    {
      title: text('demoHud.text.wingInvite'),
      detail: text('demoHud.text.wingInviteDetail'),
      icon: 'wing',
      tone: 'violet',
      age: age(8),
    },
    {
      title: text('demoHud.text.hgeDetected'),
      detail: text('demoHud.text.hgeEncoded'),
      icon: 'hge',
      tone: 'red',
      age: age(11),
    },
    {
      title: text('demoHud.text.fsdCooldown'),
      detail: text('demoHud.text.fsdReady'),
      icon: 'cooldown',
      tone: 'cyan',
      age: age(16),
    },
    {
      title: text('demoHud.text.fuelScoopComplete'),
      detail: text('demoHud.text.fuelTanksFull'),
      icon: 'fuel',
      tone: 'cyan',
      age: age(21),
    },
  ];
}
function displayLanguage(locale?: string): LocaleId {
  const language = locale ?? translator.engine.language;
  return isLocale(language) ? language : englishLocale;
}
/** A demonstration notification's title in the display language. */
export function alertTitle(id: AlertId, locale?: string) {
  return englishCopy(locale) ? alerts[id][1] : tCopy(`demoHud.alert.${id}.title`, {}, locale);
}
/** A demonstration notification's detail in the display language; English is the recorded text. */
export function alertDetail(notice: Pick<Notice, 'id' | 'detail' | 'samples'>, locale?: string) {
  if (englishCopy(locale)) return notice.detail;
  return notice.samples === undefined
    ? tCopy(`demoHud.alert.${notice.id}.detail`, {}, locale)
    : tCopy('demoHud.alert.samplesRecorded', { value: notice.samples }, locale);
}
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
const pixels = (x: number, y: number, w: number, h: number): Rect => ({
  x: x / referenceSize[0],
  y: y / referenceSize[1],
  width: w / referenceSize[0],
  height: h / referenceSize[1],
});
function referenceAlert(
  mode: Activity,
  locale?: string,
): { title: string; detail: string; icon: Icon; tone: Tone } | undefined {
  const text = (key: HudCopyKey, arguments_: Record<string, string> = {}) =>
    tCopy(key, arguments_, locale);
  switch (mode) {
    case 'mining':
      return {
        title: text('demoHud.text.prospectorLimpet'),
        detail: text('demoHud.text.analysisComplete'),
        icon: 'check',
        tone: 'green',
      };
    case 'exobiology':
      return {
        title: text('demoHud.text.sampleLogged'),
        detail: text('demoHud.text.validSample', {
          species: 'Stratum Tectonicas',
          progress: '2/3',
        }),
        icon: 'check',
        tone: 'green',
      };
    case 'combat':
      return {
        title: text('demoHud.text.underAttack'),
        detail: text('demoHud.text.incomingDamage'),
        icon: 'alert',
        tone: 'red',
      };
    default:
      return undefined;
  }
}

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
  const text = (key: HudCopyKey, arguments_: Record<string, string | number> = {}) =>
    tCopy(key, arguments_, locale);
  const language = displayLanguage(locale);
  const english = englishCopy(language);
  const format = formatters(language);
  // English keeps the exact figures it has always shown; other languages use their own separators.
  const fixed = (value: number, digits: number) =>
    english ? value.toFixed(digits) : format.fixed(value, digits);
  const credit = (value: number) =>
    (english ? value.toLocaleString('en-US') : format.integer(value)) + ' CR';
  const mineral = (id: string, name: string) => miningGameLabel(language, id, name);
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
      panel('bottom', text('demoHud.text.informationStrip'), { kind: 'footer', segments });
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
        const highYield = state.prospect >= config.mineThreshold;
        banner(
          'pick',
          labelText('miningMode'),
          text(highYield ? 'demoHud.text.highYieldDetected' : 'demoHud.text.prospectorAnalysis'),
        );
        standard('left', text('demoHud.text.prospectorAnalysis'), 'aim', [
          label(text('demoHud.text.asteroidType'), text('demoHud.text.metallic')),
          label(labelText('materialContent'), text('demoHud.text.high'), undefined, 'green'),
          label(text('demoHud.text.motherlodeMineral'), mineral('platinum', 'Platinum')),
          label(labelText('remaining'), fixed(57.2, 1) + '%'),
          label(text('demoHud.text.topMinerals'), '', undefined, 'amber'),
          label(mineral('platinum', 'Platinum'), fixed(state.prospect, 1) + '%', 'platinum'),
          label(mineral('painite', 'Painite'), fixed(12.7, 1) + '%', 'painite'),
          label(mineral('osmium', 'Osmium'), fixed(8.9, 1) + '%', 'osmium'),
        ]);
        standard('right', labelText('miningSession'), 'graph', [
          label(
            text('demoHud.text.cargoUsed'),
            (reference ? 84 : state.cargo) + ' / 192 t',
            'crate',
          ),
          label(text('demoHud.text.limpetsRemaining'), String(state.limpets), 'limpet'),
          label(text('demoHud.text.refinedSession'), refined + ' t', 'refinery'),
          label(
            text('demoHud.text.sessionValue'),
            '≈ ' + credit(reference ? 97280000 : state.refined * 1518),
            'credits',
            'amber',
            { large: true },
          ),
        ]);
        footer([
          { icon: 'refinery', label: text('demoHud.text.refinedThisSession'), value: '' },
          { icon: 'platinum', value: mineral('platinum', 'Platinum') + '  ' + platinum + ' t' },
          { icon: 'painite', value: mineral('painite', 'Painite') + '  ' + painite + ' t' },
          { icon: 'osmium', value: mineral('osmium', 'Osmium') + '  ' + osmium + ' t' },
          {
            icon: 'limpet',
            label: labelText('limpets'),
            value: String(state.limpets),
            tone: 'green',
          },
        ]);
        panel('prospect-cue', labelText('prospectorAdvisory'), {
          kind: 'prospect-cue',
          advice: text(highYield ? 'demoHud.text.mine' : 'demoHud.text.skip'),
          positive: highYield,
        });

        break;
      }
      case 'exobiology': {
        const progress = reference ? 2 : state.samples;
        banner('leaf', labelText('exobiologyMode'), text('demoHud.text.organicSignalConfirmed'));
        panel('left', labelText('sampleTracking'), {
          kind: 'samples',
          progress,
          body: 'HIP 118213 3 b',
        });
        standard('right', text('demoHud.text.surveySession'), 'flower', [
          label(labelText('latitude'), '+' + fixed(state.latitude, 4) + '°', 'aim'),
          label(labelText('longitude'), fixed(state.longitude, 4) + '°', 'aim'),
          label(labelText('heading'), state.heading + '°', 'heading'),
          label(labelText('altitude'), '37 m', 'altitude'),
          label(text('demoHud.text.gravity'), fixed(0.37, 2) + ' g', 'gravity'),
          label(labelText('atmosphere'), fixed(0.02, 2) + ' atm (CO₂)', 'cloud'),
          label(text('demoHud.text.surfaceTemperature'), '−27 °C', 'temperature'),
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
          { icon: 'field', label: text('demoHud.text.sampleChainHint'), value: '', progress },
          {
            label: text('demoHud.text.nextSample'),
            value: text('demoHud.text.nextSampleHeading', {
              distance: '300 m',
              heading: state.heading,
            }),
            tone: 'green',
          },
          { value: text('demoHud.text.calculatedGuidance'), tone: 'muted' },
          {
            icon: 'credits',
            label: text('demoHud.text.vistaEstimate'),
            value: '≈ ' + credit(12750000),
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
          text(
            state.shields && !reference
              ? 'demoHud.text.scanSnapshot'
              : 'demoHud.text.threatPriorityHigh',
          ),
          state.shields && !reference ? undefined : 'red',
        );
        panel('left', labelText('targetIntelligence'), {
          kind: 'target',
          scan: state.hasScan,
          name,
          age: state.scanAt
            ? text('demoHud.text.secondsAgo', {
                value: Math.max(0, Math.floor((now - state.scanAt) / 1000)),
              })
            : '',
        });
        panel('right', text('demoHud.text.combatSession'), {
          kind: 'session',
          shields: state.shields && !reference,
          hull: state.hull,
          bounties: credit(reference ? 2460000 : state.bounties),
          kills: state.kills,
        });
        footer([
          { icon: 'aim', label: text('demoHud.text.target'), value: name },
          {
            icon: 'mission',
            label: text('demoHud.text.mission'),
            value: text('demoHud.text.massacreProgress'),
          },
          {
            icon: 'faction',
            label: text('demoHud.text.faction'),
            value: text('demoHud.text.hostilePirates'),
            tone: 'red',
          },
          {
            icon: 'alert',
            label: text('demoHud.text.defensiveAdvisory'),
            value: text('demoHud.text.boostAdvice'),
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
            label(text('demoHud.text.shipStatus'), text('demoHud.text.inFlight')),
            label(text('demoHud.text.task'), text('demoHud.text.deliverComponents')),
            label(text('demoHud.text.cargo'), '18 / 64 t (28%)'),
            label(text('demoHud.text.fuel'), fixed(32.8, 1) + ' t'),
          ],
          'ship',
        );
        standard(
          'right',
          text('demoHud.text.routeSummary'),
          undefined,
          [
            label(text('demoHud.text.route'), 'Sol → HIP 12099', 'route'),
            label(
              text('demoHud.text.distance'),
              text('demoHud.text.jumps', { distance: fixed(76.4, 1) + ' ly', count: 7 }),
            ),
            label(text('demoHud.text.eta'), '14:28'),
            label(text('demoHud.text.session'), '1 h 12 m'),
          ],
          'route',
        );
        footer([
          { icon: 'aim', value: text('demoHud.text.tacticalMinimal') },
          { label: text('demoHud.text.threat'), value: text('demoHud.text.none'), tone: 'green' },
          { label: text('demoHud.text.contacts'), value: '—' },
          { label: text('demoHud.text.signatures'), value: '—' },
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

  add('demo', labelText('demoData'), { kind: 'chrome', role: 'demo' }, pixels(1515, 54, 126, 25));
  const notices = activeNotices(state, config, now);
  const reference = mode !== 'minimal' && showReference && !state.hasScenario && !notices.length;
  const left = config.notificationAnchor.endsWith('left');
  const bottom = config.notificationAnchor.startsWith('bottom');
  if (mode === 'notifications') {
    const entries = reference
      ? notificationExamples(locale)
      : notices.map((notice) => {
          const [priority] = alerts[notice.id];
          const age = Math.max(0, Math.floor((now - notice.at) / 1000));
          return {
            title: alertTitle(notice.id, locale),
            detail: alertDetail(notice, locale),
            icon: noticeIcons[notice.id],
            tone: noticeTones[priority],
            age: text('demoHud.text.secondsAgo', { value: age }),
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
    const banner = reference ? referenceAlert(mode, locale) : undefined;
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
      const [priority] = alerts[notice.id];
      add(
        notice.id,
        alertTitle(notice.id, locale),
        {
          kind: 'notice',
          icon: noticeIcons[notice.id],
          detail: alertDetail(notice, locale),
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
      return tCopy('demoHud.describe.samples', {
        species: 'Stratum Tectonicas',
        progress: graphic.progress,
        body: graphic.body,
      });
    case 'target':
      return graphic.scan
        ? tCopy('demoHud.describe.targetScanned', { name: graphic.name, age: graphic.age })
        : tCopy('demoHud.describe.targetAwaiting', { name: graphic.name });
    case 'session':
      return tCopy(
        graphic.shields ? 'demoHud.describe.sessionOnline' : 'demoHud.describe.sessionOffline',
        { hull: graphic.hull, bounties: graphic.bounties, kills: graphic.kills },
      );
    case 'banner':
      return graphic.detail;
    case 'footer':
      return graphic.segments
        .map((part) =>
          [
            part.label,
            part.value,
            part.progress === undefined
              ? ''
              : tCopy('demoHud.describe.progressOf', { value: part.progress }),
          ]
            .filter(Boolean)
            .join(' '),
        )
        .join('. ');
    case 'notice':
      return graphic.detail;
    case 'notice-row':
      return graphic.item.detail + '. ' + graphic.item.age;
    case 'prospect-cue':
      return tCopy('demoHud.describe.advisory', {
        subject: graphic.subject ?? tCopy('demoHud.text.metallicAsteroid'),
        advice: graphic.advice,
      });
    default:
      return '';
  }
}
