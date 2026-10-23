import { expect, it } from 'vitest';
import { normalizeOverlaySettings, defaultOverlaySettings } from './explorer-overlay';
it('preserves game notification placement and safely upgrades absent settings', () => {
  expect(normalizeOverlaySettings()).toEqual(defaultOverlaySettings);
  expect(
    normalizeOverlaySettings({
      position: 'bottom-left',
      size: 'large',
      xOffset: 10,
      yOffset: 50,
      mode: 'both',
      enabled: false,
    }),
  ).toMatchObject({
    position: 'bottom-left',
    size: 'large',
    xOffset: 10,
    yOffset: 50,
    mode: 'both',
    enabled: false,
  });
  expect(normalizeOverlaySettings({ xOffset: NaN, yOffset: -100, display: '' })).toMatchObject({
    xOffset: 40,
    yOffset: 20,
    display: 'game',
  });
});
