import { referenceSize, type Activity, type Config } from './model';
import { severity, type Production } from './production';
import { type Card, type Icon } from './skin';
import sprites from './sprites.json';
import { hudNoticeCopy, playerContextText, tHud } from './copy';
import { shipName } from '../catalog';
import { gameLabel } from '../../localization/terminology/presentation';
import {
  sceneContext,
  type Readout,
  type SceneContext,
  type SceneMode,
} from './live-scene-context';
import { miningPanels } from './live-scene-mining';
import { exobiologyPanels } from './live-scene-exobiology';
import { combatPanels } from './live-scene-combat';

const isIcon = (name: string): name is Icon => Object.hasOwn(sprites, name);

export function productionScene(
  mode: SceneMode,
  config: Config,
  data: Production | null,
  now: number,
): Card[] {
  if (!data?.sessionMs || mode === 'disabled') return [];
  const scene = sceneContext(mode, config, data, now);
  if (mode !== 'minimal') activityPanels(scene, mode);
  if (data.adaptive?.hybrid && mode !== 'combat') hybridDefence(scene);
  if (config.notifications.visual) noticeCards(scene);
  return scene.result;
}

/** The banner, the activity's own cards and, when the activity placed no footer, the location footer. */
function activityPanels(scene: SceneContext, mode: Activity) {
  const layouts = {
    mining: [tHud('miningMode'), 'pick'],
    exobiology: [tHud('exobiologyMode'), 'leaf'],
    combat: [tHud('combatMode'), 'aim'],
    notifications: ['FRAMESHIFT COMMAND', 'bell'],
  } as const;
  const [label, icon] = layouts[mode];
  scene.panel('top', label, { kind: 'banner', icon, label, detail: tHud('liveTelemetry') });
  if (mode === 'mining') miningPanels(scene);
  else if (mode === 'exobiology') exobiologyPanels(scene);
  else if (mode === 'combat') combatPanels(scene);
  else shipAndNavigation(scene);
  const system = scene.field('nav.system');
  const body = scene.field('nav.body');
  if (system && !scene.result.some((card) => card.id === 'bottom'))
    scene.panel('bottom', tHud('location'), {
      kind: 'footer',
      segments: [
        { icon: 'route', label: tHud('system'), value: system },
        ...(body ? [{ label: tHud('body'), value: body }] : []),
      ],
    });
}

/** Outside the activities: the ship's readings and where it is. */
function shipAndNavigation({ rows, fact, field, formatted, locale }: SceneContext) {
  const shipId = field('session.ship');
  // `Loadout` names the hull by its symbol (`cobramkiii`) only; the game term names it in words, and FrameShift's own
  // ship names cover SRVs, fighters and hulls the terms do not list yet.
  const ship =
    field('session.shipName') ?? (shipId && gameLabel(locale, 'ship', shipId, shipName(shipId)));
  const shields = fact('ship.shields');
  const shipRows: Readout[] = [
    [tHud('ship'), ship],
    [
      tHud('shields'),
      typeof shields === 'boolean' ? (shields ? tHud('online') : tHud('offline')) : undefined,
    ],
    [tHud('hullAtReport'), formatted(fact('ship.hull'), '%')],
    [tHud('fuel'), formatted(fact('ship.fuel'), ' t', 1)],
    [tHud('cargo'), formatted(fact('ship.cargo'), ' t', 1)],
    [tHud('fuelWarning'), fact('ship.lowFuel') === true ? tHud('lowFuel') : undefined],
  ];
  rows('left', tHud('shipReadout'), 'cobra', shipRows);
  rows('right', tHud('navigation'), 'route', [
    [tHud('destination'), field('nav.destination')],
    [tHud('body'), field('nav.body')],
    [tHud('station'), field('nav.station')],
    [tHud('context'), playerContextText(field('player.context'))],
  ]);
}

/** When the adaptive HUD reports an attack outside combat: a defensive panel in place of the right-hand one. */
function hybridDefence({ result, fact, field, formatted, panel, mode }: SceneContext) {
  const existing = result.findIndex((card) => card.id === 'right');
  if (existing >= 0) result.splice(existing, 1);
  const shields = fact('ship.shields');
  const hull = formatted(fact('ship.hull'), '%');
  const advisory = field('combat.advisory');
  panel(
    'right',
    tHud('defensiveAssistance'),
    {
      kind: 'panel',
      icon: 'alert',
      rows: [
        { label: tHud('attackReported'), value: tHud('recentJournalEvent'), tone: 'amber' },
        ...(typeof shields === 'boolean'
          ? [
              {
                label: tHud('shields'),
                value: shields ? tHud('online') : tHud('offline'),
                icon: 'shieldBlue' as const,
              },
            ]
          : []),
        ...(hull && field('player.context') === 'Cockpit'
          ? [{ label: tHud('hullAtReport'), value: hull }]
          : []),
        ...(advisory ? [{ label: tHud('advisory'), value: advisory }] : []),
      ],
    },
    mode === 'minimal' ? 'combat' : mode,
  );
}

/** The notices to show now: live, enabled and important enough, most severe and newest first, up to the limit. */
function visibleNotices({ data, now, config }: SceneContext) {
  const prefs = config.notifications;
  return data.active
    .filter(
      (n) =>
        n.expiresAt > now &&
        config.priorities[n.priority] &&
        prefs.categories[n.category]?.enabled &&
        prefs.categories[n.category].visual &&
        severity[n.priority] >= severity[prefs.categories[n.category].minimum],
    )
    .sort((a, b) => severity[b.priority] - severity[a.priority] || b.createdAt - a.createdAt)
    .slice(0, prefs.maxVisible);
}

/** Stacks the visible notices at the notification anchor, clear of the side panel on that side. */
function noticeCards(scene: SceneContext) {
  const { config, result } = scene;
  const prefs = config.notifications;
  const active = visibleNotices(scene);
  const left = config.notificationAnchor.endsWith('left');
  const bottom = config.notificationAnchor.startsWith('bottom');
  const w = Math.min(0.251, (408 * prefs.scale) / referenceSize[0]);
  const h = Math.min(0.065, ((prefs.compact ? 47 : 59) * prefs.scale) / referenceSize[1]);
  const gap = 0.006;
  const stack = Math.max(0, active.length * (h + gap) - gap);
  const side = result.find((card) => card.id === (left ? 'left' : 'right'));
  let top = bottom ? 0.851 - stack : 0.087;
  if (side && top < side.y + side.height && top + stack > side.y) {
    top = bottom
      ? Math.max(0.087, side.y - stack - gap)
      : Math.min(0.851 - stack, side.y + side.height + gap);
  }
  active.forEach((notice, index) => {
    const bounds = { x: left ? 0.009 : 0.991 - w, y: top + index * (h + gap), width: w, height: h };
    result.push(noticeCard(scene, notice, bounds));
  });
}

const tone = {
  critical: 'red',
  warning: 'amber',
  success: 'green',
  information: 'cyan',
} as const;

function noticeCard(
  { base, config }: SceneContext,
  notice: Production['active'][number],
  bounds: Card['design'],
): Card {
  const prefs = config.notifications;
  const copy = hudNoticeCopy(notice);
  const design = {
    ...bounds,
    width: 408 / referenceSize[0],
    height: (prefs.compact ? 47 : 59) / referenceSize[1],
  };
  return {
    ...base,
    ...bounds,
    id: notice.id,
    design,
    title: copy.title,
    expiresAt: notice.expiresAt,
    opacity: base.opacity * prefs.opacity,
    graphic: {
      kind: 'notice',
      icon: isIcon(notice.icon) ? notice.icon : 'bell',
      tone: tone[notice.priority],
      detail: prefs.compact
        ? ''
        : prefs.streamer && ['communications', 'wing'].includes(notice.category)
          ? tHud('detailsHidden')
          : copy.detail,
    },
  };
}
