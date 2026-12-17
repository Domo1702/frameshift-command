import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { EngineerPinnedBlueprint } from './EngineerServices';
import { engineerBlueprints, engineerServices } from '../lib/engineer-services';
import { engineerKey, engineerReferences } from '../lib/engineers';
import type { EngineerPins } from '../lib/use-engineer-pins';
import { translator } from '../localization/i18n';
import { QueryWrapper } from '../test/query-wrapper';

afterEach(cleanup);
/** Saved pins holding `pin` for `name`. */
const records = (name: string, pin: string): EngineerPins => ({
  pins: { [engineerKey(name)]: pin },
  ready: true,
  saving: false,
  error: '',
  pin: vi.fn(() => Promise.resolve(true)),
  reload: vi.fn(),
});
/** The pin as the engineer's card names it. */
const pinned = (name: string, pin: string) =>
  render(<EngineerPinnedBlueprint name={name} records={records(name, pin)} />, {
    wrapper: QueryWrapper,
  }).container.querySelector('.engineer-pin-current');

it('names a pin by its module type and blueprint, its own words, or the blueprint alone for older pins', () => {
  const farseer = 'Felicity Farseer';
  const blueprint = engineerBlueprints(farseer).find((b) => b.blueprint === 'FSD_LongRange')!;
  expect(pinned(farseer, blueprint.id)).toHaveTextContent(
    'Pinned: Frame Shift Drive — Increased range',
  );
  expect(pinned(farseer, 'manual:Thermal resistant shields')).toHaveTextContent(
    'Pinned: Thermal resistant shields',
  );
  expect(pinned(farseer, 'FSD_LongRange')).toHaveTextContent(
    'Pinned: Increased range · module not recorded',
  );
  const personal = engineerReferences.find((r) => r.kind === 'personal')!.name;
  const service = engineerServices(personal)[0].name;
  expect(pinned(personal, `personal:${service}`)).toHaveTextContent(`Saved upgrade: ${service}`);
});

it('names a pinned blueprint in the display language', async () => {
  await act(() => translator.change('de-DE'));
  try {
    expect(pinned('Felicity Farseer', 'FSD_LongRange')).toHaveTextContent('Erhöhte FSA-Reichweite');
  } finally {
    await act(() => translator.change('en-GB'));
  }
});
