import type { ExobiologyDetail } from '../../../lib/tactical-hud/exobiology';
import { Button } from '../../ui/button';
import { Field, Readout } from '../HudControls';
import { Compass } from './ExobiologyReadouts';
import type { ExobiologyLive } from './use-exobiology-detail';
import { useExobiologyReadout } from './use-exobiology-readout';

/** The waypoint being entered, which the screen keeps while another view is open. */
export type WaypointDraft = { name: string; latitude: string; longitude: string };

type Props = {
  data: ExobiologyDetail;
  busy: boolean;
  control: ExobiologyLive['control'];
  waypoint: WaypointDraft;
  setWaypoint: (waypoint: WaypointDraft) => void;
};

/** The surface position, the biological compass, the sample coordinates and the commander's surface waypoints. */
export function ExobiologyNavigation({ data, busy, control, waypoint, setWaypoint }: Props) {
  const { l10n, coordinates } = useExobiologyReadout();
  return (
    <>
      <h4>{l10n('exobiologyIntelligence.heading.biologicalCompass')}</h4>
      <PositionReadout data={data} />
      <Compass {...data} />
      {data.chain?.positions.map((point, index) => (
        <p key={index}>
          {l10n('exobiologyIntelligence.text.sampleCoordinate', {
            index: index + 1,
            coordinate: point
              ? coordinates(point)
              : l10n('exobiologyIntelligence.text.coordinateUnavailable'),
          })}
        </p>
      ))}
      <h4>{l10n('exobiologyIntelligence.heading.surfaceWaypoints')}</h4>
      <Waypoints data={data} busy={busy} control={control} />
      <WaypointForm
        data={data}
        busy={busy}
        control={control}
        waypoint={waypoint}
        setWaypoint={setWaypoint}
      />
    </>
  );
}

function PositionReadout({ data }: Pick<Props, 'data'>) {
  const { l10n, coordinates, distance, degrees, moment, unavailable } = useExobiologyReadout();
  return (
    <Readout
      values={[
        [
          l10n('exobiologyIntelligence.reading.position'),
          data.position ? coordinates(data.position.point) : unavailable,
        ],
        [
          l10n('exobiologyIntelligence.reading.planetaryRadius'),
          distance(data.survey?.radiusM, 'kilometres'),
        ],
        [l10n('exobiologyIntelligence.reading.trueHeading'), degrees(data.position?.heading)],
        [l10n('exobiologyIntelligence.reading.positionObserved'), moment(data.position?.point.at)],
      ]}
    />
  );
}

function Waypoints({ data, busy, control }: Pick<Props, 'data' | 'busy' | 'control'>) {
  const { l10n, distance, degrees } = useExobiologyReadout();
  return data.waypoints?.map((point) => (
    <div key={point.id} className="tactical-hud-actions">
      <span>
        {l10n('exobiologyIntelligence.text.waypointDistance', {
          name: point.name,
          distance: distance(point.distanceM, data.distanceUnit),
          bearing: degrees(point.bearing),
        })}
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => void control('removeWaypoint', point.id)}
      >
        {l10n('common:actions.remove')}
      </Button>
    </div>
  ));
}

function WaypointForm({ data, busy, control, waypoint, setWaypoint }: Props) {
  const { l10n } = useExobiologyReadout();
  return (
    <>
      <Field label={l10n('exobiologyIntelligence.label.waypointName')}>
        <input
          maxLength={80}
          value={waypoint.name}
          onChange={(event) => setWaypoint({ ...waypoint, name: event.target.value })}
        />
      </Field>
      <Field label={l10n('exobiologyIntelligence.label.waypointLatitude')}>
        <input
          type="number"
          step="any"
          min={-90}
          max={90}
          value={waypoint.latitude}
          onChange={(event) => setWaypoint({ ...waypoint, latitude: event.target.value })}
        />
      </Field>
      <Field label={l10n('exobiologyIntelligence.label.waypointLongitude')}>
        <input
          type="number"
          step="any"
          min={-180}
          max={180}
          value={waypoint.longitude}
          onChange={(event) => setWaypoint({ ...waypoint, longitude: event.target.value })}
        />
      </Field>
      <WaypointActions
        data={data}
        busy={busy}
        control={control}
        waypoint={waypoint}
        setWaypoint={setWaypoint}
      />
    </>
  );
}

function WaypointActions({ data, busy, control, waypoint, setWaypoint }: Props) {
  const { l10n } = useExobiologyReadout();
  const incomplete = !waypoint.name.trim() || !waypoint.latitude || !waypoint.longitude;
  return (
    <div className="tactical-hud-actions">
      <Button
        variant="outline"
        disabled={!data.position}
        onClick={() => {
          if (data.position)
            setWaypoint({
              ...waypoint,
              latitude: String(data.position.point.latitude),
              longitude: String(data.position.point.longitude),
            });
        }}
      >
        {l10n('exobiologyIntelligence.action.useCurrentPosition')}
      </Button>
      <Button
        disabled={busy || !data.survey || incomplete}
        onClick={() =>
          void control('addWaypoint', {
            name: waypoint.name,
            latitude: Number(waypoint.latitude),
            longitude: Number(waypoint.longitude),
          })
        }
      >
        {l10n('exobiologyIntelligence.action.saveWaypoint')}
      </Button>
    </div>
  );
}
