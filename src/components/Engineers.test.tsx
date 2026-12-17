import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render as renderView,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { type ReactElement } from 'react';
import { QueryWrapper } from '../test/query-wrapper';
import { Engineers } from './Inventory';
import { EngineersSummary } from './Dashboard';
import { command } from '../lib/bridge';
import { engineerPortrait, engineerReference, engineerReferences } from '../lib/engineers';
import type { Commander } from '../lib/types';

const render = (ui: ReactElement) => renderView(ui, { wrapper: QueryWrapper });

vi.mock('../lib/bridge', async (original) => ({
  ...(await original<typeof import('../lib/bridge')>()),
  command: vi.fn(),
}));
const commander = (name: string, progress = 'Invited') =>
  ({
    id: 'TEST',
    engineers: { '1': { Engineer: name, EngineerID: 1, Progress: progress, Rank: 0 } },
  }) as unknown as Commander;
beforeEach(() => {
  vi.mocked(command).mockReset();
  vi.mocked(command).mockResolvedValue(null);
});
afterEach(cleanup);

describe('Engineer portraits and invited unlock requirements', () => {
  it('groups both widget and tab by distance and resorts after a live position change', () => {
    const c = {
      ...commander('Felicity Farseer', 'Unlocked'),
      system: { StarSystem: 'Sol', StarPos: [0, 0, 0] },
      engineers: Object.fromEntries(
        ['Felicity Farseer', 'Elvira Martuuk', 'The Dweller', 'Colonel Bris Dekker'].map(
          (name, index) => [
            index,
            { Engineer: name, EngineerID: index, Progress: 'Unlocked' as const },
          ],
        ),
      ),
    };
    const view = render(<EngineersSummary c={c} />);
    expect(screen.getAllByRole('article')[0]).toHaveAccessibleName(
      'Dashboard engineer Colonel Bris Dekker',
    );
    expect(
      screen.getByRole('article', { name: 'Dashboard engineer Colonel Bris Dekker' }),
    ).toHaveTextContent('0 LY · Sol');
    expect(screen.getByRole('heading', { name: 'In this system' })).toBeVisible();
    view.rerender(<EngineersSummary c={{ ...c, system: { StarSystem: 'Khun' } }} />);
    expect(screen.getAllByRole('article')[0]).toHaveAccessibleName(
      'Dashboard engineer Elvira Martuuk',
    );
    cleanup();
    render(<Engineers c={c} demo={false} />);
    expect(screen.getAllByRole('article', { name: /^Progress for/ })[0]).toHaveAccessibleName(
      'Progress for Colonel Bris Dekker',
    );
    expect(screen.getAllByRole('article', { name: /^Reference for/ })[0]).toHaveAccessibleName(
      'Reference for Colonel Bris Dekker',
    );
    expect(screen.getByRole('region', { name: 'Progress In this system' })).toBeVisible();
  });
  it('shows the same portrait and unlock requirement in the dashboard widget, updating with access', () => {
    const view = render(<EngineersSummary c={commander('Elvira Martuuk')} />);
    const card = screen.getByRole('article', { name: 'Dashboard engineer Elvira Martuuk' });
    expect(within(card).getByRole('img', { name: 'Elvira Martuuk portrait' })).toHaveAttribute(
      'src',
      '/engineers/2.jpg',
    );
    expect(card).toHaveTextContent('Provide 3 Soontill Relics');
    expect(card).toHaveTextContent('Long Sight Base');
    expect(card).toHaveTextContent('Khun');
    view.rerender(<EngineersSummary c={commander('Elvira Martuuk', 'Unlocked')} />);
    expect(card).toHaveTextContent('Unlocked');
    expect(
      within(card).queryByRole('region', { name: 'Unlock requirements for Elvira Martuuk' }),
    ).toBeNull();
    expect(within(card).getByRole('img', { name: 'Elvira Martuuk portrait' })).toBeVisible();
  });
  it('maps all references and journal aliases to the corresponding local portrait', () => {
    expect(engineerReferences).toHaveLength(38);
    for (const engineer of engineerReferences) {
      expect(engineerPortrait(engineer.name)?.local).toMatch(/^\/engineers\/\d+\.jpg$/);
      expect(engineerPortrait(engineer.name)?.name).toBe(engineer.name);
    }
    expect(engineerPortrait("Tod 'The Blaster' McQuinn")?.inaraId).toBe(6);
    expect(engineerPortrait('Felicty Farseer')?.inaraId).toBe(1);
    expect(engineerPortrait('Unknown engineer')).toBeUndefined();
    expect(engineerReference('Elvira Martuuk')?.unlock).toBe('3 Soontill Relics');
  });
  it('shows donation and location on invited progress cards and clears them on Unlocked', async () => {
    const view = render(<Engineers c={commander('Elvira Martuuk')} demo={false} />);
    const card = screen.getByRole('article', { name: 'Progress for Elvira Martuuk' });
    const requirement = within(card).getByRole('region', {
      name: 'Unlock requirements for Elvira Martuuk',
    });
    expect(requirement).toHaveTextContent('Provide 3 Soontill Relics');
    expect(requirement).toHaveTextContent('Long Sight Base');
    expect(requirement).toHaveTextContent('Khun');
    const photo = within(card).getByRole('img', { name: 'Elvira Martuuk portrait' });
    expect(photo).toHaveAttribute('src', '/engineers/2.jpg');
    fireEvent.error(photo);
    expect(
      within(card).getByRole('img', { name: 'Portrait unavailable for Elvira Martuuk' }),
    ).toBeVisible();
    await screen.findByLabelText('Reference Pinned blueprint for Felicity Farseer');
    view.rerender(<Engineers c={commander('Elvira Martuuk', 'Unlocked')} demo={false} />);
    expect(
      within(card).queryByRole('region', { name: 'Unlock requirements for Elvira Martuuk' }),
    ).toBeNull();
  });
  it('separates personal-equipment unlock tasks from onward referral donations', () => {
    render(<Engineers c={commander('Domino Green')} demo={false} />);
    const region = screen.getByRole('region', { name: 'Unlock requirements for Domino Green' });
    expect(region.querySelector('.engineer-unlock-action')).toHaveTextContent(
      '100 LY in Apex shuttles',
    );
    expect(region.querySelector('.engineer-unlock-action')).not.toHaveTextContent('Push');
    expect(region).toHaveTextContent('Referral to another engineer: 5 Push');
    expect(region).toHaveTextContent('Partial deliveries and task completion are not confirmed');
  });
  it('keeps unsupported engineer requirements and portraits explicitly unknown', () => {
    render(<Engineers c={commander('New unknown engineer')} demo={false} />);
    const card = screen.getByRole('article', { name: 'Progress for New unknown engineer' });
    expect(card).toHaveTextContent('Unlock requirements are not in the bundled reference');
    expect(
      within(card).getByRole('img', { name: 'Portrait unavailable for New unknown engineer' }),
    ).toBeVisible();
  });

  it('shows full engineering types and saves one manual blueprint per engineer in both card lists', async () => {
    vi.mocked(command).mockImplementation((name) =>
      Promise.resolve(
        name === 'get_preference'
          ? { felicityfarseer: 'FSD_LongRange', thedweller: 'manual:Beam Laser / Efficient' }
          : undefined,
      ),
    );
    render(<Engineers c={commander('Felicty Farseer', 'Unlocked')} demo={false} />);
    const card = screen.getByRole('article', { name: 'Progress for Felicty Farseer' });
    expect(
      within(card).getByRole('region', { name: 'Engineering types for Felicty Farseer' }),
    ).toHaveTextContent('Frame Shift DriveG5');
    expect(card).toHaveTextContent('Thrusters');
    const pin = within(card).getByRole('combobox', {
      name: 'Pinned blueprint for Felicty Farseer',
    });
    await waitFor(() => expect(pin).toBeEnabled());
    expect(pin).toHaveValue('FSD_LongRange');
    fireEvent.change(pin, { target: { value: 'frameshiftdrive:FSD_LongRange' } });
    await waitFor(() => expect(pin).toHaveValue('frameshiftdrive:FSD_LongRange'));
    expect(command).toHaveBeenCalledWith('set_preference', {
      key: 'engineer_plan:local:TEST',
      value: {
        felicityfarseer: 'frameshiftdrive:FSD_LongRange',
        thedweller: 'manual:Beam Laser / Efficient',
      },
    });
    expect(screen.getByLabelText('Reference Pinned blueprint for Felicity Farseer')).toHaveValue(
      'frameshiftdrive:FSD_LongRange',
    );
    fireEvent.change(pin, { target: { value: '' } });
    await waitFor(() => expect(pin).toHaveValue(''));
    expect(command).toHaveBeenLastCalledWith('set_preference', {
      key: 'engineer_plan:local:TEST',
      value: {
        thedweller: 'manual:Beam Laser / Efficient',
      },
    });
  });

  it('retains the current selection and manual draft when saving fails', async () => {
    vi.mocked(command).mockImplementation((name) =>
      name === 'get_preference'
        ? Promise.resolve({ felicityfarseer: 'FSD_LongRange' })
        : Promise.reject(new Error('Write failed')),
    );
    render(<Engineers c={commander('Felicity Farseer', 'Unlocked')} demo={false} />);
    const pin = screen.getByLabelText('Pinned blueprint for Felicity Farseer');
    await waitFor(() => expect(pin).toBeEnabled());
    fireEvent.change(pin, { target: { value: '__manual' } });
    fireEvent.change(screen.getByLabelText('Manual blueprint for Felicity Farseer'), {
      target: { value: 'FSD / Shielded' },
    });
    fireEvent.click(
      within(screen.getByRole('article', { name: 'Progress for Felicity Farseer' })).getByRole(
        'button',
        { name: 'Save' },
      ),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Write failed');
    expect(screen.getByLabelText('Manual blueprint for Felicity Farseer')).toHaveValue(
      'FSD / Shielded',
    );
    expect(screen.getByLabelText('Reference Pinned blueprint for Felicity Farseer')).toHaveValue(
      'FSD_LongRange',
    );
  });

  it('does not leak delayed pin reads into a different commander or replay profile', async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(command).mockImplementation((name, args) => {
      if (name !== 'get_preference') return Promise.resolve(undefined);
      if (args?.key === 'engineer_plan:local:TEST')
        return new Promise((resolve) => {
          finish = resolve;
        });
      return Promise.resolve({ felicityfarseer: 'manual:Other commander pin' });
    });
    const view = render(<Engineers c={commander('Felicity Farseer')} demo={false} />);
    const pin = () => screen.getByLabelText('Pinned blueprint for Felicity Farseer');
    expect(pin()).toBeDisabled();
    view.rerender(<Engineers c={{ ...commander('Felicity Farseer'), id: 'OTHER' }} demo={false} />);
    await waitFor(() => expect(pin()).toHaveValue('manual:Other commander pin'));
    // Resolving the stale read inside an asynchronous act lets the component see it before the check below.
    await act(() => {
      finish({ felicityfarseer: 'manual:Old profile' });
      return Promise.resolve();
    });
    expect(pin()).toHaveValue('manual:Other commander pin');
    view.rerender(<Engineers c={commander('Felicity Farseer')} demo />);
    await waitFor(() =>
      expect(command).toHaveBeenCalledWith('get_preference', {
        key: 'engineer_plan:simulated:TEST',
      }),
    );
  });
});
