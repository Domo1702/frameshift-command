import { describe, expect, it } from 'vitest';
import { command, subscribe } from './bridge';
import type { Snapshot } from './types';
describe('simulated browser bridge', () => {
  it('emits changed telemetry only on replay events and labels it simulated', async () => {
    let emissions = 0;
    const off = await subscribe(() => emissions++);
    await command('start_demo');
    const first = await command<Snapshot>('get_snapshot');
    expect(first.demo).toBe(true);
    const count = first.state.commanders['DEMO:Live'].materials.iron.count;
    await command('advance_demo');
    const next = await command<Snapshot>('get_snapshot');
    expect(next.state.commanders['DEMO:Live'].materials.iron.count).toBe(count + 3);
    expect(next.state.commanders['DEMO:Live'].system?.StarSystem).not.toBe(
      first.state.commanders['DEMO:Live'].system?.StarSystem,
    );
    expect(emissions).toBe(2);
    off();
  });
  it('never stores API keys in browser preview', async () => {
    await expect(command('set_api_key', { key: 'test-secret' })).rejects.toThrow('Windows desktop');
    expect(localStorage.getItem('test-secret')).toBeNull();
  });
  it('external queries are unavailable offline in preview', async () => {
    await expect(command('query_galaxy', { kind: 'system', system: 'Sol' })).rejects.toThrow(
      'simulated',
    );
  });
});
