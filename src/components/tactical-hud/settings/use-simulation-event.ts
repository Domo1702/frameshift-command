import { event } from '../../../lib/tactical-hud/simulation';
import { useHud } from '../../../lib/tactical-hud/store';

/** Sends one demonstration event, timed now, to the preview simulation. */
export function useSimulationEvent() {
  const simulation = useHud((state) => state.simulation);
  const simulate = useHud((state) => state.simulate);
  return (type: Parameters<typeof event>[1], value?: unknown) =>
    simulate(event(simulation, type, Date.now(), value));
}
