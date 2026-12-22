import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { decide } from '../../../lib/tactical-hud/model';
import { buildScene } from '../../../lib/tactical-hud/skin';
import { useHud } from '../../../lib/tactical-hud/store';

/** The demonstration scene of the previewed activity and whether the HUD would show it. */
export function usePreviewScene() {
  const { i18n } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const simulation = useHud((state) => state.simulation);
  const previewMode = useHud((state) => state.previewMode);
  const now = useHud((state) => state.now);
  const emergency = useHud((state) => state.status.emergency);
  const configuring = useHud((state) => state.configuration !== null);
  const decision =
    configuring && !emergency
      ? 'Eligible to render'
      : decide(config, simulation.game, emergency, true);
  const locale = i18n.language;
  const scene = useMemo(
    () => buildScene(previewMode, config, simulation, now, true, locale),
    [previewMode, config, simulation, now, locale],
  );
  return { scene, decision };
}
