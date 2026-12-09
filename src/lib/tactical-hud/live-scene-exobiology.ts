import { gameLabel } from '../../localization/terminology/presentation';
import { tHud } from './copy';
import type { SceneContext, Segments } from './live-scene-context';
import type { Production } from './production';

type Exobiology = NonNullable<Production['exobiology']>;
type Guidance = Exobiology['guidance'];
type Position = Exobiology['position'];

/** The exobiology cards: sample tracking, the surface survey and the expedition footer. */
export function exobiologyPanels(scene: SceneContext) {
  const exo = scene.data.exobiology;
  const position =
    exo?.position && scene.now - exo.position.point.at <= exo.freshnessSeconds * 1000
      ? exo.position
      : null;
  const guidance = position ? exo?.guidance : null;
  sampleTracking(scene, exo, guidance);
  surfaceSurvey(scene, exo, position);
  if (exo && (exo.chain || exo.trip || exo.inventory?.unsold))
    scene.panel('bottom', tHud('exobiologyExpedition'), {
      kind: 'footer',
      segments: expeditionSegments(scene, exo, guidance),
    });
}

function sampleTracking(
  { rows, formatted, locale, distance, field }: SceneContext,
  exo: Exobiology | null | undefined,
  guidance: Guidance | null | undefined,
) {
  const chain = exo?.chain;
  const survey = exo?.survey;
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
      chain ? (chain.progress === null ? tHud(chain.status) : chain.progress + ' / 3') : undefined,
    ],
    [tHud('state'), chain && chain.progress !== null ? tHud(chain.status) : undefined],
    [tHud('biologicalSignals'), formatted(survey?.signals, '')],
    [tHud('currentBody'), survey?.body || field('nav.body')],
    [tHud('referenceSpacing'), separation],
  ]);
}

function surfaceSurvey(
  { rows, formatted }: SceneContext,
  exo: Exobiology | null | undefined,
  position: Position | null,
) {
  const survey = exo?.survey;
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
    [tHud('health'), formatted(position?.health == null ? undefined : position.health * 100, '%')],
    [tHud('oxygen'), formatted(position?.oxygen == null ? undefined : position.oxygen * 100, '%')],
  ]);
}

function expeditionSegments(
  { distance, locale }: SceneContext,
  exo: Exobiology,
  guidance: Guidance | null | undefined,
): Segments {
  const chain = exo.chain;
  const degrees = guidance?.heading?.degrees;
  const segments: Segments = [];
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
  return segments;
}
