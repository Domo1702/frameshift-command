import type { BioChain, ExobiologyView } from '../../../lib/tactical-hud/exobiology';
import { sampleLabels, separationLabels } from '../../../lib/tactical-hud/exobiology';
import { Readout } from '../HudControls';
import { useExobiologyReadout } from './use-exobiology-readout';

/** The current sample chain: species, variant, progress and when it was last observed. */
export function SampleReadout({ chain }: { chain: BioChain }) {
  const { l10n, moment, term, unreported } = useExobiologyReadout();
  return (
    <Readout
      values={[
        [
          l10n('exobiologyIntelligence.reading.species'),
          term('species', chain.species, chain.speciesName),
        ],
        [
          l10n('exobiologyIntelligence.reading.variant'),
          chain.variantName === null
            ? unreported
            : term('variant', chain.variant ?? chain.variantName, chain.variantName),
        ],
        [
          l10n('exobiologyIntelligence.reading.progress'),
          chain.progress === null ? l10n(sampleLabels[chain.status]) : chain.progress + ' / 3',
        ],
        [l10n('exobiologyIntelligence.reading.state'), l10n(sampleLabels[chain.status])],
        [l10n('exobiologyIntelligence.reading.lastObservation'), moment(chain.updatedAt)],
        [
          l10n('exobiologyIntelligence.reading.wasLogged'),
          chain.wasLogged === null
            ? unreported
            : chain.wasLogged
              ? l10n('exobiologyIntelligence.text.yes')
              : l10n('exobiologyIntelligence.text.no'),
        ],
      ]}
    />
  );
}

/** The biological compass: bearings to the samples, the suggested heading and waypoints, and the separation readout. */
export function Compass(view: ExobiologyView) {
  const { l10n } = useExobiologyReadout();
  const { guidance, position } = view;
  if (!guidance || !position) return <p>{l10n('compass.text.waitingForFresh')}</p>;
  return (
    <>
      <CompassDial view={view} guidance={guidance} />
      <GuidanceReadout guidance={guidance} distanceUnit={view.distanceUnit} />
      <p>{l10n('compass.text.distancesFollowSpherical')}</p>
    </>
  );
}

type Guidance = NonNullable<ExobiologyView['guidance']>;

function CompassDial({ view, guidance }: { view: ExobiologyView; guidance: Guidance }) {
  const { northUp, position, waypoints } = view;
  const offset = northUp ? 0 : (position?.heading ?? 0);
  const suggestion = guidance.heading;
  return (
    <div className="bio-compass" aria-hidden="true">
      <span className="bio-compass-marker" style={{ transform: 'rotate(' + -offset + 'deg)' }}>
        <b style={{ transform: 'rotate(' + offset + 'deg)' }}>N</b>
      </span>
      {guidance.distancePerSample.map((sample) =>
        sample.bearingTo === null ? null : (
          <span
            key={sample.index}
            className="bio-compass-marker bio-compass-sample"
            style={{ transform: 'rotate(' + (sample.bearingTo - offset) + 'deg)' }}
          >
            <b style={{ transform: 'rotate(' + (offset - sample.bearingTo) + 'deg)' }}>
              {sample.index}
            </b>
          </span>
        ),
      )}
      {suggestion && (
        <span
          className="bio-compass-marker bio-compass-suggested"
          style={{ transform: 'rotate(' + (suggestion.degrees - offset) + 'deg)' }}
        >
          <b>↑</b>
        </span>
      )}
      <WaypointMarkers waypoints={waypoints} offset={offset} />
    </div>
  );
}

function WaypointMarkers({
  waypoints,
  offset,
}: {
  waypoints: ExobiologyView['waypoints'];
  offset: number;
}) {
  const { l10n } = useExobiologyReadout();
  return waypoints
    ?.flatMap((point) => (point.bearing !== null ? [{ ...point, bearing: point.bearing }] : []))
    .map((point, index) => (
      <span
        key={point.id}
        className="bio-compass-marker bio-compass-sample"
        style={{ transform: 'rotate(' + (point.bearing - offset) + 'deg)' }}
      >
        <b style={{ transform: 'rotate(' + (offset - point.bearing) + 'deg)' }}>
          {l10n('compass.marker.waypoint', { index: index + 1 })}
        </b>
      </span>
    ));
}

function GuidanceReadout({
  guidance,
  distanceUnit,
}: {
  guidance: Guidance;
  distanceUnit: ExobiologyView['distanceUnit'];
}) {
  const { l10n, degrees, distance, unavailable } = useExobiologyReadout();
  const suggestion = guidance.heading;
  const at = (metres: number | null) => distance(metres, distanceUnit);
  return (
    <Readout
      values={[
        [
          l10n('exobiologyIntelligence.reading.separation'),
          l10n(separationLabels[guidance.status]),
        ],
        [l10n('exobiologyIntelligence.reading.referenceSpacing'), at(guidance.referenceM)],
        [l10n('exobiologyIntelligence.reading.nearestSample'), at(guidance.nearestM)],
        [l10n('exobiologyIntelligence.reading.remainingRadial'), at(guidance.remainingRadialM)],
        [l10n('exobiologyIntelligence.reading.guidanceMargin'), at(guidance.precisionM)],
        [
          l10n('exobiologyIntelligence.reading.headingEstimate'),
          suggestion
            ? l10n('exobiologyIntelligence.text.headingOver', {
                heading: degrees(suggestion.degrees),
                distance: at(suggestion.projectionM),
              })
            : unavailable,
        ],
        ...guidance.distancePerSample.map((sample): [string, string] => [
          l10n('exobiologyIntelligence.reading.sample', { index: sample.index }),
          l10n('exobiologyIntelligence.text.sampleBearing', {
            distance: at(sample.distanceM),
            bearing: degrees(sample.bearingTo),
          }),
        ]),
      ]}
    />
  );
}
