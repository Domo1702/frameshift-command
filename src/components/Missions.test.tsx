import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Missions } from './Inventory';
import type { Commander } from '../lib/types';
import { QueryWrapper } from '../test/query-wrapper';

afterEach(cleanup);

it("names a mission's goods by the game's words, else the commodity's name, never its symbol", () => {
  const mission = { status: 'Active', DestinationSystem: 'Sol' };
  const c = {
    id: 'QA:Live',
    companion: {},
    missions: {
      1: {
        ...mission,
        MissionID: 1,
        Name: 'Mission_Delivery_name',
        Commodity: '$Gold_Name;',
        Count: 4,
      },
      2: {
        ...mission,
        MissionID: 2,
        Name: 'Mission_Collect_name',
        Commodity: '$Silver_Name;',
        Commodity_Localised: 'Argent',
        Count: 9,
      },
      3: {
        ...mission,
        MissionID: 3,
        Name: 'Mission_Delivery_name',
        Commodity: 'FutureGoods',
        Count: 1,
      },
    },
  } as unknown as Commander;
  render(<Missions c={c} demo={false} enabled={false} />, { wrapper: QueryWrapper });
  expect(screen.getByText('4 Gold')).toBeVisible();
  expect(screen.getByText('9 Argent')).toBeVisible();
  // The journal's symbols are case-free, so an unknown one reads as one word.
  expect(screen.getByText('1 Futuregoods')).toBeVisible();
  expect(screen.queryByText(/\$|_Name/)).toBeNull();
});
