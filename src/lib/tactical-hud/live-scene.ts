import {
  panelBounds,
  referenceSize,
  hasPanelAngles,
  type Activity,
  type Config,
  type Panel,
} from './model';
import { severity, type Production } from './production';
import { tripLabels } from './mining';
import { expeditionLabels, sampleLabels, separationLabels, surfaceDistance } from './exobiology';
import { type Card, type Icon } from './skin';
import sprites from './sprites.json';
import { record } from '../source-row';

const isIcon = (name: string): name is Icon => Object.hasOwn(sprites, name);

export function productionScene(
  mode: Activity | 'minimal' | 'disabled',
  config: Config,
  data: Production | null,
  now: number,
): Card[] {
  if (!data?.sessionMs || mode === 'disabled') return [];
  const result: Card[] = [];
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
      ? value.toFixed(decimals) + unit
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
  const ship = field('session.ship');
  const context = field('player.context');
  if (mode !== 'minimal') {
    const layouts = {
      mining: ['MINING MODE', 'pick'],
      exobiology: ['EXOBIOLOGY MODE', 'leaf'],
      combat: ['COMBAT MODE', 'aim'],
      notifications: ['FRAMESHIFT COMMAND', 'bell'],
    } as const;
    const [label, icon] = layouts[mode];
    panel('top', label, { kind: 'banner', icon, label, detail: 'LIVE TELEMETRY' });
    const reading = [
      ['SYSTEM', system],
      ['BODY', body],
      ['STATION', field('nav.station')],
      ['CONTEXT', context],
    ] satisfies [string, string | undefined][];
    const shields = fact('ship.shields');
    const shipRows: [string, string | undefined][] = [
      ['SHIP', ship],
      ['SHIELDS', typeof shields === 'boolean' ? (shields ? 'Online' : 'Offline') : undefined],
      ['HULL AT REPORT', formatted(fact('ship.hull'), '%')],
      ['FUEL', formatted(fact('ship.fuel'), ' t', 1)],
      ['CARGO', formatted(fact('ship.cargo'), ' t', 1)],
      ['FUEL WARNING', fact('ship.lowFuel') === true ? 'Low fuel' : undefined],
    ];
    if (mode === 'mining') {
      const mining = data.mining;
      const scan = mining?.scan;
      const trip = mining?.trip;
      const age = scan ? Math.floor(Math.max(0, now - scan.at) / 60_000) : 0;
      if (scan && age < 20) {
        rows('left', 'LAST PROSPECTOR SCAN', 'aim', [
          ['OBSERVED', age === 0 ? '<1 min ago' : age + ' min ago'],
          ['MATERIAL CONTENT', scan.content ?? undefined],
          ['MOTHERLODE', scan.motherlodeName ?? undefined],
          ['REMAINING', formatted(scan.remaining, '%', 1)],
          ...scan.minerals
            .slice(0, 3)
            .map((item): [string, string | undefined] => [
              item.name,
              formatted(item.percent, '%', 1),
            ]),
        ]);
        const advice = mining?.advice;
        if (advice)
          panel('prospect-cue', 'Prospector advisory', {
            kind: 'prospect-cue',
            subject:
              scan.motherlodeName ??
              (scan.minerals[0]
                ? scan.minerals[0].name + ' ' + scan.minerals[0].percent.toFixed(1) + '%'
                : 'Last scan'),
            advice: advice.label,
            positive: advice.tier === 'excellent' || advice.tier === 'recommended',
          });
      }
      if (mining) {
        const cargo =
          mining.used === null
            ? undefined
            : mining.used + (mining.capacity === null ? ' t' : ' / ' + mining.capacity + ' t');
        const value = mining.valuation?.production;
        rows('right', 'MINING SESSION', 'graph', [
          ['CARGO AT REPORT', cargo],
          ['LIMPETS AT REPORT', formatted(mining.limpets, '')],
          ['REFINED THIS TRIP', formatted(trip?.totalRefined, ' t')],
          [
            'CORES CRACKED',
            trip && mining.method === 'core' ? formatted(trip.cracked, '') : undefined,
          ],
          ['MINING RATE', formatted(trip?.tonnesPerHour, ' t/h', 1)],
          [
            value?.partial ? 'PARTIAL VALUE EST.' : 'PRODUCTION VALUE EST.',
            value?.estimatedCr == null
              ? undefined
              : '≈ ' + value.estimatedCr.toLocaleString() + ' Cr',
          ],
        ]);
        if (trip)
          panel('bottom', 'Mining trip', {
            kind: 'footer',
            segments: [
              { icon: 'refinery', label: 'MINING TRIP', value: tripLabels[trip.status] },
              { label: 'SCANS', value: String(trip.scans) },
              { label: 'REFINED', value: trip.totalRefined + ' t' },
              ...(mining.limpets === null
                ? []
                : [{ icon: 'limpet' as const, label: 'LIMPETS', value: String(mining.limpets) }]),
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
          ? surfaceDistance(guidance.referenceM, exo.distanceUnit)
          : undefined;
      rows('left', 'SAMPLE TRACKING', 'dna', [
        ['SPECIES', chain?.speciesName],
        ['VARIANT', chain?.variantName ?? undefined],
        [
          'PROGRESS',
          chain
            ? chain.progress === null
              ? sampleLabels[chain.status]
              : chain.progress + ' / 3'
            : undefined,
        ],
        ['STATE', chain && chain.progress !== null ? sampleLabels[chain.status] : undefined],
        ['BIOLOGICAL SIGNALS', formatted(survey?.signals, '')],
        ['CURRENT BODY', survey?.body || body],
        ['REFERENCE SPACING', separation],
      ]);
      rows('right', 'SURFACE SURVEY', 'flower', [
        ['LATITUDE', formatted(position?.point.latitude, '°', 4)],
        ['LONGITUDE', formatted(position?.point.longitude, '°', 4)],
        ['HEADING', formatted(position?.heading, '°')],
        ['ALTITUDE', formatted(position?.altitudeM, ' m')],
        [
          'GRAVITY AT SURVEY',
          exo?.showEnvironment ? formatted(survey?.gravityG, ' g', 2) : undefined,
        ],
        ['ATMOSPHERE', exo?.showEnvironment ? (survey?.atmosphere ?? undefined) : undefined],
        [
          'SURFACE TEMP. AT SCAN',
          exo?.showEnvironment ? formatted(survey?.surfaceTemperatureK, ' K') : undefined,
        ],
        ['HEALTH', formatted(position?.health == null ? undefined : position.health * 100, '%')],
        ['OXYGEN', formatted(position?.oxygen == null ? undefined : position.oxygen * 100, '%')],
      ]);
      if (exo && (chain || exo.trip || exo.inventory?.unsold)) {
        const segments: Extract<Card['graphic'], { kind: 'footer' }>['segments'] = [];
        if (chain)
          segments.push({
            icon: 'dna',
            label: 'SAMPLE CHAIN',
            value: chain.progress === null ? 'Unconfirmed' : chain.progress + ' / 3',
            ...(chain.progress === null ? {} : { progress: chain.progress }),
          });
        if (guidance?.nearestM != null)
          segments.push({
            label: 'NEAREST SAMPLE',
            value: surfaceDistance(guidance.nearestM, exo.distanceUnit),
          });
        if (degrees !== undefined)
          segments.push({
            label: 'EST. HEADING',
            value: (Math.round(degrees) % 360) + '°',
            tone: 'cyan',
          });
        else if (guidance)
          segments.push({
            value: separationLabels[guidance.status],
            tone: guidance.status === 'outsideRecorded' ? 'green' : 'amber',
          });
        if (exo.trip)
          segments.push({ label: 'EXPEDITION', value: expeditionLabels[exo.trip.status] });
        if (exo.inventory?.baseEstimate != null)
          segments.push({
            icon: 'credits',
            label: 'UNSOLD BASE EST.',
            value: exo.inventory.baseEstimate.toLocaleString() + ' Cr',
          });
        panel('bottom', 'Exobiology expedition', { kind: 'footer', segments });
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
      const subsystem = text(target?.subsystem);
      const stage = target?.stage;
      if (visibleScan && prefs?.profile !== 'defensive') {
        rows('left', 'TARGET INTELLIGENCE', 'aim', [
          ['SHIP AT SCAN', text(target.ship) ?? 'Unreported'],
          [
            'LEGAL STATUS',
            legalStatus ?? (typeof stage === 'number' && stage < 3 ? 'Scanning' : 'Unreported'),
            legalStatus?.toLowerCase() === 'wanted'
              ? 'red'
              : legalStatus?.toLowerCase() === 'clean'
                ? 'green'
                : 'muted',
          ],
          [stale ? 'STALE SNAPSHOT' : 'SCAN AGE', Math.floor(age / 5000) * 5 + ' s'],
          ['RANK', text(target.rank)],
          [
            'BOUNTY AT SCAN',
            prefs?.showReportedBounty !== false && typeof target.bounty === 'number'
              ? target.bounty.toLocaleString() + ' Cr'
              : undefined,
          ],
          [
            'HULL AT SCAN',
            prefs?.showTargetCondition !== false ? formatted(target.hullPercent, '%') : undefined,
            undefined,
            'hull',
          ],
          [
            'SHIELDS AT SCAN',
            prefs?.showTargetCondition !== false ? formatted(target.shieldPercent, '%') : undefined,
            'cyan',
            'shieldBlue',
          ],
          [
            'SUBSYSTEM AT SCAN',
            prefs?.showTargetCondition !== false && subsystem
              ? [subsystem, formatted(target.subsystemPercent, '%')].filter(Boolean).join(' · ')
              : undefined,
          ],
        ]);
      }
      const pips = fact('ship.pips');
      rows('right', 'DEFENSIVE STATUS', 'graph', [
        ['CONTROLLED VEHICLE', context],
        [
          'SHIELDS',
          context === 'Cockpit' && typeof shields === 'boolean'
            ? shields
              ? 'Online'
              : 'Offline'
            : undefined,
          shields === false ? 'red' : 'cyan',
          'shieldBlue',
        ],
        [
          'LAST REPORTED HULL',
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
            ? 'Charging'
            : fact('ship.fsdCooldown') === true
              ? 'Cooldown'
              : undefined,
        ],
        ['HARDPOINTS', fact('ship.hardpoints') === true ? 'Deployed' : undefined],
        ['ADVISORY', field('combat.advisory'), 'amber', 'alert'],
        [
          'WING',
          prefs?.showWing !== false && fact('ship.inWing') === true
            ? combat?.wingSize
              ? String(combat.wingSize) + ' reported wingmates'
              : 'In wing'
            : undefined,
        ],
        ['FUEL', formatted(fact('ship.fuel'), ' t', 1)],
        ['CARGO', formatted(fact('ship.cargo'), ' t', 1)],
      ]);
      const mission = combat?.mission;
      const session = combat?.session;
      if (combat?.preferences.showMissionStrip && (mission || session?.started)) {
        const segments: Extract<Card['graphic'], { kind: 'footer' }>['segments'] = [];
        if (mission) {
          segments.push({ icon: 'mission', label: 'MISSION', value: mission.name });
          if (mission.adjustment)
            segments.push({
              label: 'CHECKED COUNT',
              value: String(mission.adjustment.reportedProgress),
            });
          else if (mission.estimate != null && mission.objective != null)
            segments.push({
              label: 'EST. PROGRESS',
              value: mission.estimate + ' / ' + mission.objective,
            });
        }
        if (session?.started) {
          const counts = session.counts;
          const bonds = combat.preferences.profile === 'conflictZone';
          segments.push({
            icon: 'credits',
            label: bonds ? 'BONDS EARNED' : 'BOUNTIES EARNED',
            value:
              (counts[bonds ? 'bond_credits' : 'bounty_credits'] ?? 0).toLocaleString() + ' Cr',
          });
          segments.push({
            label: 'AWARDS',
            value: String((counts.bounty_awards ?? 0) + (counts.bond_awards ?? 0)),
          });
        }
        panel('bottom', 'Combat mission and session', { kind: 'footer', segments });
      }
    } else {
      rows('left', 'SHIP READOUT', 'cobra', shipRows);
      rows('right', 'NAVIGATION', 'route', [
        ['DESTINATION', field('nav.destination')],
        ...reading.slice(1),
      ]);
    }
    if (system && !result.some((card) => card.id === 'bottom'))
      panel('bottom', 'Location', {
        kind: 'footer',
        segments: [
          { icon: 'route', label: 'SYSTEM', value: system },
          ...(body ? [{ label: 'BODY', value: body }] : []),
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
      'DEFENSIVE ASSISTANCE',
      {
        kind: 'panel',
        icon: 'alert',
        rows: [
          { label: 'ATTACK REPORTED', value: 'Recent journal event', tone: 'amber' },
          ...(typeof shields === 'boolean'
            ? [
                {
                  label: 'SHIELDS',
                  value: shields ? 'Online' : 'Offline',
                  icon: 'shieldBlue' as const,
                },
              ]
            : []),
          ...(hull && context === 'Cockpit' ? [{ label: 'HULL AT REPORT', value: hull }] : []),
          ...(advisory ? [{ label: 'ADVISORY', value: advisory }] : []),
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
      title: notice.title,
      expiresAt: notice.expiresAt,
      opacity: base.opacity * prefs.opacity,
      graphic: {
        kind: 'notice',
        icon,
        tone: tone[notice.priority],
        detail: prefs.compact
          ? ''
          : prefs.streamer && ['communications', 'wing'].includes(notice.category)
            ? 'Details hidden'
            : notice.message,
      },
    });
  });
  return result;
}
