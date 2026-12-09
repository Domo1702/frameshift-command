import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { create } from 'zustand';
import type { StartupPhase } from './generated/StartupPhase';
import { CommandError } from './command-error';

const rank = { opening_storage: 0, loading_cache: 1, ready: 2, error: 3 } satisfies Record<
  StartupPhase,
  number
>;
export const useStartup = create<{ phase: StartupPhase }>(() => ({ phase: 'opening_storage' }));
let starting: Promise<void> | undefined;

function receive(phase: StartupPhase) {
  // The queried value can arrive after a newer notification.
  if (rank[phase] > rank[useStartup.getState().phase]) useStartup.setState({ phase });
}

export async function awaitStartup(preferences: boolean) {
  starting ??= (async () => {
    const stop = await listen<StartupPhase>('startup-phase', (event) => receive(event.payload));
    window.addEventListener('pagehide', (event) => {
      if (!event.persisted) stop();
    });
    receive(await invoke<StartupPhase>('get_startup_phase'));
  })().catch((error: unknown) => {
    console.error('Could not read startup status', error);
    receive('error');
  });
  await starting;
  const wanted = preferences ? rank.loading_cache : rank.ready;
  if (rank[useStartup.getState().phase] < wanted) {
    await new Promise<void>((resolve) => {
      const unsubscribe = useStartup.subscribe(({ phase }) => {
        if (rank[phase] >= wanted) {
          unsubscribe();
          resolve();
        }
      });
    });
  }
  if (useStartup.getState().phase === 'error') {
    throw new CommandError(
      'storage',
      'Local data could not be opened. Check the data folder and restart FrameShift.',
    );
  }
}
