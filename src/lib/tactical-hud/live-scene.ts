import {
  panelBounds,
  referenceSize,
  hasPanelAngles,
  type Activity,
  type Config,
  type Panel,
} from './model';
import { severity, type Production } from './production';
import { type Card, type Icon } from './skin';
import sprites from './sprites.json';
import { record } from '../source-row';
import {
  contentText,
  hudNoticeCopy,
  legalStatusText,
  playerContextText,
  subsystemText,
  tHud,
} from './copy';
import { formatters } from '../../localization/formatters';
import { translator } from '../../localization/i18n';
import { englishLocale, isLocale } from '../../localization/locale-registry';
import { gameLabel, miningGameLabel } from '../../localization/terminology/presentation';

const isIcon = (name: string): name is Icon => Object.hasOwn(sprites, name);

export function productionScene(
  mode: Activity | 'minimal' | 'disabled',
  config: Config,
  data: Production | null,
  now: number,
): Card[] {
  if (!data?.sessionMs || mode === 'disabled') return [];
  const result: Card[] = [];
  const locale = isLocale(translator.engine.language) ? translator.engine.language : englishLocale;
  const format = formatters(locale);
  const distance = (metres: number, unit: 'metric' | 'kilometres') =>
    unit === 'kilometres' || metres >= 1000
      ? format.fixed(metres / 1000, 2) + ' km'
      : format.fixed(metres, 0) + ' m';
  const base = {
    accent: config.accent,
    opacity: config.opacity,
    background: config.background,
    fontSize: config.fontSize,
    border: config.border,
    glow: config.glow,
  };
  const fact = (name: string) => {
    const item = data.facts[name];
    return item && (item.expiresAt === null || item.expiresAt > now - (data.clockCorrectionMs ?? 0))
      ? item.value
      : undefined;
  };
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  const formatted = (value: unknown, unit: string, decimals = 0) =>
    typeof value === 'number' && Number.isFinite(value)
      ? format.fixed(value, decimals) + unit
      : undefined;
  const field = (name: string) => text(fact(name));
  type Reading = Extract<Card['graphic'], { kind: 'panel' }>['rows'][number];
  const rows = (
    id: Panel,
    title: string,
    icon: Icon,
    readouts: [string, string | undefined, Reading['tone']?, Icon?][],
  ) => {
    const readings = readouts.flatMap(([label, value, tone, icon]) =>
      value ? [{ label, value, tone, icon }] : [],
    );
    if (readings.length) panel(id, title, { kind: 'panel', rows: readings, icon });
  };
  function panel(id: Panel, title: string, graphic: Card['graphic'], layout = mode) {
    if (layout === 'minimal' || layout === 'disabled') return;
    const slot = config.layouts[layout][id];
    if (!slot?.enabled) return;
    const bounds = panelBounds(id, slot, layout);
    const design = panelBounds(id, { ...slot, scale: 1 }, layout);
    const angles = hasPanelAngles(id) ? { twist: slot.twist, tilt: slot.tilt } : undefined;
    result.push({
      ...base,
      ...bounds,
      opacity: base.opacity * slot.opacity,
      id,
      title,
      graphic,
      design,
      angles,
      expiresAt: 0,
    });
  }
  const system = field('nav.system');
  const body = field('nav.body');
  const shipId = field('session.ship');
  // `Loadout` names the hull by its symbol (`cobramkiii`) only; the game term names it in words.
  const ship = shipId && gameLabel(locale, 'ship', shipId, shipId);
  const context = field('player.context');
  if (mode !== 'minimal') {
    const layouts = {
      mining: [tHud('miningMode'), 'pick'],
      exobiology: [tHud('exobiologyMode'), 'leaf'],
      combat: [tHud('combatMode'), 'aim'],
      notifications: ['FRAMESHIFT COMMAND', 'bell'],
    } as const;
    const [label, icon] = layouts[mode];
    panel('top', label, { kind: 'banner', icon, label, detail: tHud('liveTelemetry') });
    const reading = [
      [tHud('system'), system],
      [tHud('body'), body],
      [tHud('station'), field('nav.station')],
      [tHud('context'), playerContextText(context)],
    ] satisfies [string, string | undefined][];
    const shields = fact('ship.shields');
    const shipRows: [string, string | undefined][] = [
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
    if (mode === 'mining') {
      const mining = data.mining;
      const scan = mining?.scan;
      const trip = mining?.trip;
      const age = scan ? Math.floor(Math.max(0, now - scan.at) / 60_000) : 0;
      if (scan && age < 20) {
        rows('left', tHud('lastProspectorScan'), 'aim', [
          [
            tHud('observed'),
            age === 0 ? tHud('underMinute') : tHud('minutesAgo', { value: format.integer(age) }),
          ],
          [tHud('materialContent'), scan.content ? contentText(scan.content, locale) : undefined],
          [
            tHud('motherlode'),
            scan.motherlode
              ? miningGameLabel(locale, scan.motherlode, scan.motherlodeName ?? undefined)
              : (scan.motherlodeName ?? undefined),
          ],
          [tHud('remaining'), formatted(scan.remaining, '%', 1)],
          ...scan.minerals
            .slice(0, 3)
            .map((item): [string, string | undefined] => [
              miningGameLabel(locale, item.id, item.name),
              formatted(item.percent, '%', 1),
            ]),
        ]);
        const advice = mining?.advice;
        if (advice)
          panel('prospect-cue', tHud('prospectorAdvisory'), {
            kind: 'prospect-cue',
            subject:
              scan.motherlodeName ??
              (scan.minerals[0]
                ? miningGameLabel(locale, scan.minerals[0].id, scan.minerals[0].name) +
                  ' ' +
                  format.fixed(scan.minerals[0].percent, 1) +
                  '%'
                : tHud('lastScan')),
            advice:
              locale === englishLocale
                ? advice.label
                : translator.engine.t(`mining:miningIntelligence.option.${advice.tier}`),
            positive: advice.tier === 'excellent' || advice.tier === 'recommended',
          });
      }
      if (mining) {
        const cargo =
          mining.used === null
            ? undefined
            : mining.used + (mining.capacity === null ? ' t' : ' / ' + mining.capacity + ' t');
        const value = mining.valuation?.production;
        rows('right', tHud('miningSession'), 'graph', [
          [tHud('cargoAtReport'), cargo],
          [tHud('limpetsAtReport'), formatted(mining.limpets, '')],
          [tHud('refinedThisTrip'), formatted(trip?.totalRefined, ' t')],
          [
            tHud('coresCracked'),
            trip && mining.method === 'core' ? formatted(trip.cracked, '') : undefined,
          ],
          [tHud('miningRate'), formatted(trip?.tonnesPerHour, ' t/h', 1)],
          [
            value?.partial ? tHud('partialValue') : tHud('productionValue'),
            value?.estimatedCr == null
              ? undefined
              : '≈ ' + value.estimatedCr.toLocaleString(locale) + ' Cr',
          ],
        ]);
        if (trip)
          panel('bottom', tHud('miningTrip'), {
            kind: 'footer',
            segments: [
              { icon: 'refinery', label: tHud('miningTripLabel'), value: tHud(trip.status) },
              { label: tHud('scans'), value: String(trip.scans) },
              { label: tHud('refined'), value: trip.totalRefined + ' t' },
              ...(mining.limpets === null
                ? []
                : [
                    {
                      icon: 'limpet' as const,
                      label: tHud('limpets'),
                      value: String(mining.limpets),
                    },
                  ]),
            ],
          });
      }
    } else if (mode === 'exobiology') {
      const exo = data.exobiology;
      const chain = exo?.chain;
      const survey = exo?.survey;
      const position =
        exo?.position && now - exo.position.point.at <= exo.freshnessSeconds * 1000
          ? exo.position
          : null;
      const guidance = position ? exo?.guidance : null;
      const degrees = guidance?.heading?.degrees;
      const separation =
        guidance && exo && guidance.referenceM !== null
          ? distance(guidance.referenceM, exo.distanceUnit)
          : undefined;
      rows('left', tHud('sampleTracking'), 'dna', [
        [
          tHud('species'),
          chain ? gameLabel(locale, 'species', chain.species, chain.speciesName) : undefined,
        ],
        [
          tHud('variant'),
          chain?.variant
            ? gameLabel(locale, 'variant', chain.variant, chain.variantName ?? undefined)
            : (chain?.variantName ?? undefined),
        ],
        [
          tHud('progress'),
          chain
            ? chain.progress === null
              ? tHud(chain.status)
              : chain.progress + ' / 3'
            : undefined,
        ],
        [tHud('state'), chain && chain.progress !== null ? tHud(chain.status) : undefined],
        [tHud('biologicalSignals'), formatted(survey?.signals, '')],
        [tHud('currentBody'), survey?.body || body],
        [tHud('referenceSpacing'), separation],
      ]);
      rows('right', tHud('surfaceSurvey'), 'flower', [
        [tHud('latitude'), formatted(position?.point.latitude, '°', 4)],
        [tHud('longitude'), formatted(position?.point.longitude, '°', 4)],
        [tHud('heading'), formatted(position?.heading, '°')],
        [tHud('altitude'), formatted(position?.altitudeM, ' m')],
        [
          tHud('gravityAtSurvey'),
          exo?.showEnvironment ? formatted(survey?.gravityG, ' g', 2) : undefined,
        ],
        [tHud('atmosphere'), exo?.showEnvironment ? (survey?.atmosphere ?? undefined) : undefined],
        [
          tHud('surfaceTemperature'),
          exo?.showEnvironment ? formatted(survey?.surfaceTemperatureK, ' K') : undefined,
        ],
        [
          tHud('health'),
          formatted(position?.health == null ? undefined : position.health * 100, '%'),
        ],
        [
          tHud('oxygen'),
          formatted(position?.oxygen == null ? undefined : position.oxygen * 100, '%'),
        ],
      ]);
      if (exo && (chain || exo.trip || exo.inventory?.unsold)) {
        const segments: Extract<Card['graphic'], { kind: 'footer' }>['segments'] = [];
        if (chain)
          segments.push({
            icon: 'dna',
            label: tHud('sampleChain'),
            value: chain.progress === null ? tHud('unconfirmed') : chain.progress + ' / 3',
            ...(chain.progress === null ? {} : { progress: chain.progress }),
          });
        if (guidance?.nearestM != null)
          segments.push({
            label: tHud('nearestSample'),
            value: distance(guidance.nearestM, exo.distanceUnit),
          });
        if (degrees !== undefined)
          segments.push({
            label: tHud('estimatedHeading'),
            value: (Math.round(degrees) % 360) + '°',
            tone: 'cyan',
          });
        else if (guidance)
          segments.push({
            value: tHud(guidance.status),
            tone: guidance.status === 'outsideRecorded' ? 'green' : 'amber',
          });
        if (exo.trip) segments.push({ label: tHud('expedition'), value: tHud(exo.trip.status) });
        if (exo.inventory?.baseEstimate != null)
          segments.push({
            icon: 'credits',
            label: tHud('unsoldBase'),
            value: exo.inventory.baseEstimate.toLocaleString(locale) + ' Cr',
          });
        panel('bottom', tHud('exobiologyExpedition'), { kind: 'footer', segments });
      }
    } else if (mode === 'combat') {
      const target = record(fact('combat.target'));
      const combat = data.combat;
      const prefs = combat?.preferences;
      const scanAt = data.facts['combat.target']?.at;
      const age =
        scanAt === undefined ? 0 : Math.max(0, now - (data.clockCorrectionMs ?? 0) - scanAt);
      const stale = age >= (prefs?.scanFreshSeconds ?? 20) * 1000;
      const visibleScan = target && (!stale || prefs?.showStaleScan);
      const legalStatus = text(target?.legalStatus);
      const subsystemId = text(target?.subsystem);
      const subsystem = subsystemId && subsystemText(subsystemId, locale);
      const targetShip = text(target?.ship);
      const rank = text(target?.rank);
      const stage = target?.stage;
      if (visibleScan && prefs?.profile !== 'defensive') {
        rows('left', tHud('targetIntelligence'), 'aim', [
          [
            tHud('shipAtScan'),
            targetShip ? gameLabel(locale, 'ship', targetShip, targetShip) : tHud('unreported'),
          ],
          [
            tHud('legalStatus'),
            (legalStatus && legalStatusText(legalStatus, locale)) ??
              (typeof stage === 'number' && stage < 3 ? tHud('scanning') : tHud('unreported')),
            legalStatus?.toLowerCase() === 'wanted'
              ? 'red'
              : legalStatus?.toLowerCase() === 'clean'
                ? 'green'
                : 'muted',
          ],
          [stale ? tHud('staleSnapshot') : tHud('scanAge'), Math.floor(age / 5000) * 5 + ' s'],
          [tHud('rank'), rank && gameLabel(locale, 'combatRank', rank, rank)],
          [
            tHud('bountyAtScan'),
            prefs?.showReportedBounty !== false && typeof target.bounty === 'number'
              ? target.bounty.toLocaleString(locale) + ' Cr'
              : undefined,
          ],
          [
            tHud('hullAtScan'),
            prefs?.showTargetCondition !== false ? formatted(target.hullPercent, '%') : undefined,
            undefined,
            'hull',
          ],
          [
            tHud('shieldsAtScan'),
            prefs?.showTargetCondition !== false ? formatted(target.shieldPercent, '%') : undefined,
            'cyan',
            'shieldBlue',
          ],
          [
            tHud('subsystemAtScan'),
            prefs?.showTargetCondition !== false && subsystem
              ? [subsystem, formatted(target.subsystemPercent, '%')].filter(Boolean).join(' · ')
              : undefined,
          ],
        ]);
      }
      const pips = fact('ship.pips');
      rows('right', tHud('defensiveStatus'), 'graph', [
        [tHud('controlledVehicle'), playerContextText(context)],
        [
          tHud('shields'),
          context === 'Cockpit' && typeof shields === 'boolean'
            ? shields
              ? tHud('online')
              : tHud('offline')
            : undefined,
          shields === false ? 'red' : 'cyan',
          'shieldBlue',
        ],
        [
          tHud('lastReportedHull'),
          context === 'Cockpit' ? formatted(fact('ship.hull'), '%') : undefined,
          undefined,
          'hull',
        ],
        [
          'SYS / ENG / WEP',
          prefs?.showPips !== false && Array.isArray(pips) ? pips.join(' / ') : undefined,
          'amber',
          'pips',
        ],
        [
          'FSD',
          fact('ship.fsdCharging') === true
            ? tHud('charging')
            : fact('ship.fsdCooldown') === true
              ? tHud('cooldown')
              : undefined,
        ],
        [tHud('hardpoints'), fact('ship.hardpoints') === true ? tHud('deployed') : undefined],
        [tHud('advisory'), field('combat.advisory'), 'amber', 'alert'],
        [
          tHud('wing'),
          prefs?.showWing !== false && fact('ship.inWing') === true
            ? combat?.wingSize
              ? tHud('reportedWingmates', { value: format.integer(combat.wingSize) })
              : tHud('inWing')
            : undefined,
        ],
        [tHud('fuel'), formatted(fact('ship.fuel'), ' t', 1)],
        [tHud('cargo'), formatted(fact('ship.cargo'), ' t', 1)],
      ]);
      const mission = combat?.mission;
      const session = combat?.session;
      if (combat?.preferences.showMissionStrip && (mission || session?.started)) {
        const segments: Extract<Card['graphic'], { kind: 'footer' }>['segments'] = [];
        if (mission) {
          segments.push({ icon: 'mission', label: tHud('mission'), value: mission.name });
          if (mission.adjustment)
            segments.push({
              label: tHud('checkedCount'),
              value: String(mission.adjustment.reportedProgress),
            });
          else if (mission.estimate != null && mission.objective != null)
            segments.push({
              label: tHud('estimatedProgress'),
              value: mission.estimate + ' / ' + mission.objective,
            });
        }
        if (session?.started) {
          const counts = session.counts;
          const bonds = combat.preferences.profile === 'conflictZone';
          segments.push({
            icon: 'credits',
            label: bonds ? tHud('bondsEarned') : tHud('bountiesEarned'),
            value:
              (counts[bonds ? 'bond_credits' : 'bounty_credits'] ?? 0).toLocaleString(locale) +
              ' Cr',
          });
          segments.push({
            label: tHud('awards'),
            value: String((counts.bounty_awards ?? 0) + (counts.bond_awards ?? 0)),
          });
        }
        panel('bottom', tHud('combatMissionSession'), { kind: 'footer', segments });
      }
    } else {
      rows('left', tHud('shipReadout'), 'cobra', shipRows);
      rows('right', tHud('navigation'), 'route', [
        [tHud('destination'), field('nav.destination')],
        ...reading.slice(1),
      ]);
    }
    if (system && !result.some((card) => card.id === 'bottom'))
      panel('bottom', tHud('location'), {
        kind: 'footer',
        segments: [
          { icon: 'route', label: tHud('system'), value: system },
          ...(body ? [{ label: tHud('body'), value: body }] : []),
        ],
      });
  }

  if (data.adaptive?.hybrid && mode !== 'combat') {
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
          ...(hull && context === 'Cockpit' ? [{ label: tHud('hullAtReport'), value: hull }] : []),
          ...(advisory ? [{ label: tHud('advisory'), value: advisory }] : []),
        ],
      },
      mode === 'minimal' ? 'combat' : mode,
    );
  }
  const prefs = config.notifications;
  if (!prefs.visual) return result;
  const active = data.active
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
    const copy = hudNoticeCopy(notice);
    const tone = {
      critical: 'red',
      warning: 'amber',
      success: 'green',
      information: 'cyan',
    } as const;
    const icon = isIcon(notice.icon) ? notice.icon : 'bell';
    const bounds = { x: left ? 0.009 : 0.991 - w, y: top + index * (h + gap), width: w, height: h };
    const design = {
      ...bounds,
      width: 408 / referenceSize[0],
      height: (prefs.compact ? 47 : 59) / referenceSize[1],
    };
    result.push({
      ...base,
      ...bounds,
      id: notice.id,
      design,
      title: copy.title,
      expiresAt: notice.expiresAt,
      opacity: base.opacity * prefs.opacity,
      graphic: {
        kind: 'notice',
        icon,
        tone: tone[notice.priority],
        detail: prefs.compact
          ? ''
          : prefs.streamer && ['communications', 'wing'].includes(notice.category)
            ? tHud('detailsHidden')
            : copy.detail,
      },
    });
  });
  return result;
}
