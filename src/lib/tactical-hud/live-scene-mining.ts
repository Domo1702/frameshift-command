import { translator } from '../../localization/i18n';
import { englishLocale } from '../../localization/locale-registry';
import { miningGameLabel } from '../../localization/terminology/presentation';
import { contentText, tHud } from './copy';
import type { SceneContext } from './live-scene-context';
import type { Production } from './production';

type Mining = NonNullable<Production['mining']>;
type Scan = NonNullable<Mining['scan']>;

/** The mining cards: a recent prospector scan and its advice, the session's readings and the trip footer. */
export function miningPanels(scene: SceneContext) {
  const mining = scene.data.mining;
  const scan = mining?.scan;
  const age = scan ? Math.floor(Math.max(0, scene.now - scan.at) / 60_000) : 0;
  if (scan && age < 20) {
    prospectorScan(scene, scan, age);
    if (mining?.advice) prospectorAdvice(scene, scan, mining.advice);
  }
  if (mining) {
    miningSession(scene, mining);
    miningTrip(scene, mining);
  }
}

function prospectorScan(
  { rows, format, formatted, locale }: SceneContext,
  scan: Scan,
  age: number,
) {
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
}

function prospectorAdvice(
  { panel, format, locale }: SceneContext,
  scan: Scan,
  advice: NonNullable<Mining['advice']>,
) {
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

function miningSession({ rows, formatted, locale }: SceneContext, mining: Mining) {
  const trip = mining.trip;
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
}

function miningTrip({ panel }: SceneContext, mining: Mining) {
  const trip = mining.trip;
  if (!trip) return;
  panel('bottom', tHud('miningTrip'), {
    kind: 'footer',
    segments: [
      { icon: 'refinery', label: tHud('miningTripLabel'), value: tHud(trip.status) },
      { label: tHud('scans'), value: String(trip.scans) },
      { label: tHud('refined'), value: trip.totalRefined + ' t' },
      ...(mining.limpets === null
        ? []
        : [{ icon: 'limpet' as const, label: tHud('limpets'), value: String(mining.limpets) }]),
    ],
  });
}
