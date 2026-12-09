import { describe, expect, it, vi } from 'vitest';
import { alertDestination, onAlertDestination, sendAlertDestination } from './alert-destination';
import type { Commander } from './types';

const commander = (system: { StarSystem?: string; SystemAddress?: number } | null) =>
  ({ id: 'F1234567:Jameson', system }) as unknown as Commander;
const inSol = commander({ StarSystem: 'Sol', SystemAddress: 10477373803 });

describe('alertDestination', () => {
  it('points at another system by its name and address, for the commander playing', () => {
    expect(
      alertDestination(inSol, { system: ' Diaguandri ', systemAddress: '670417429889' }),
    ).toEqual({
      fid: 'F1234567',
      system: 'Diaguandri',
      address: '670417429889',
    });
    expect(
      alertDestination(commander(null), { system: 'Sol', systemAddress: '10477373803' }),
    ).not.toBeNull();
  });

  it('is nothing for the system the commander is in, by address or by name', () => {
    expect(alertDestination(inSol, { system: 'Sol', systemAddress: '10477373803' })).toBeNull();
    expect(alertDestination(inSol, { system: 'sol', systemAddress: '99' })).toBeNull();
    expect(
      alertDestination(commander({ StarSystem: 'Somewhere', SystemAddress: 670417429889 }), {
        system: 'Diaguandri',
        systemAddress: '670417429889',
      }),
    ).toBeNull();
  });

  it('is nothing without a usable name or address', () => {
    expect(alertDestination(inSol, { system: 'Diaguandri' })).toBeNull();
    expect(alertDestination(inSol, { system: 'Diaguandri', systemAddress: null })).toBeNull();
    expect(alertDestination(inSol, { system: 'Diaguandri', systemAddress: '12a' })).toBeNull();
    expect(alertDestination(inSol, { system: '  ', systemAddress: '670417429889' })).toBeNull();
    expect(alertDestination(inSol, { system: 'x'.repeat(65), systemAddress: '1' })).toBeNull();
  });
});

it('hands each destination to the listeners until they stop listening', () => {
  const listener = vi.fn();
  const stop = onAlertDestination(listener);
  const destination = { fid: 'F1', system: 'Diaguandri', address: '670417429889' };
  sendAlertDestination(destination);
  stop();
  sendAlertDestination(destination);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener).toHaveBeenCalledWith(destination);
});
