import { englishCopy, hudLocale, tCopy, type HudCopyKey } from './copy';
import { gameLabel } from '../../localization/terminology/presentation';
import type { PanelAngles } from './perspective';
import { type Activity, type Config, type Rect } from './model';
import { activeNotices, alerts, type AlertId, type Notice, type Simulation } from './simulation';
import { demoActivity } from './demo-activities';
import { demoContext, pixels, type DemoContext } from './demo-scene';
import sprites from './sprites.json';

export type Icon = keyof typeof sprites;
export type Tone = 'amber' | 'green' | 'red' | 'cyan' | 'violet' | 'muted';
export type Reading = {
  label: string;
  value?: string;
  icon?: Icon;
  tone?: Tone;
  meter?: number;
  large?: boolean;
};
export type Segment = {
  icon?: Icon;
  label?: string;
  value: string;
  tone?: Tone;
  progress?: number;
};
export type Standard = { kind: 'panel'; icon?: Icon; rows: Reading[]; columns?: 'ship' | 'route' };
export const readoutLayout = { top: 55, bottom: 14, valueSize: 17, iconHeight: 24 } as const;
export type Graphic =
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
    hudLocale(locale),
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
  const scene = demoContext(config, state, now, showReference, locale);
  if (mode !== 'minimal') demoActivity(scene, mode);
  scene.add(
    'demo',
    scene.labelText('demoData'),
    { kind: 'chrome', role: 'demo' },
    pixels(1515, 54, 126, 25),
  );
  const notices = activeNotices(state, config, now);
  if (mode === 'notifications') noticeList(scene, notices);
  else noticeCards(scene, mode, notices);
  return scene.result;
}

/** Notifications mode: the notices, or the reference examples, as rows of one list at the notification anchor. */
function noticeList(scene: DemoContext, notices: Notice[]) {
  const { config, state, now, showReference, locale, add, labelText, text } = scene;
  const reference = showReference && !state.hasScenario && !notices.length;
  const left = config.notificationAnchor.endsWith('left');
  const bottom = config.notificationAnchor.startsWith('bottom');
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
  if (!entries.length) return;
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

/** Other modes: the reference alert when nothing else shows, then each notice as its own card at the anchor. */
function noticeCards(scene: DemoContext, mode: Activity | 'minimal', notices: Notice[]) {
  const { config, state, showReference, locale, add } = scene;
  const reference = mode !== 'minimal' && showReference && !state.hasScenario && !notices.length;
  const left = config.notificationAnchor.endsWith('left');
  const bottom = config.notificationAnchor.startsWith('bottom');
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
