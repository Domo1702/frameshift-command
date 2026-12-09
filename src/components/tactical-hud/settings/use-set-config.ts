import type { Config } from '../../../lib/tactical-hud/model';
import { useHud } from '../../../lib/tactical-hud/store';

/** Sets one top-level HUD setting. */
export function useSetConfig() {
  const update = useHud((state) => state.update);
  return <K extends keyof Config>(key: K, value: Config[K]) =>
    update((current) => ({ ...current, [key]: value }));
}
