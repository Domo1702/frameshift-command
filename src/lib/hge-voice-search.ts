import { create } from 'zustand';
import hgeRules from '../../data/hge-rules.json';
import { searchRadii, type SearchRadius } from './search-preferences';

/** The materials Elite Intel may ask the HGE Finder to search for: every material it has a rule for. */
export const hgeVoiceMaterials: readonly string[] = hgeRules.map((r) => r.material);

/** The smallest radius the HGE Finder offers that covers `range` light years, or its largest when none does. */
export function coveringRadius(range: number): SearchRadius {
  return searchRadii.find((r) => r >= range) ?? searchRadii[searchRadii.length - 1];
}

export type HgeVoiceSystem = { name: string; distance: number };
export type HgeVoiceOutcome =
  | {
      ok: true;
      material: string;
      reference: string;
      radius: SearchRadius;
      /** In the order the HGE Finder shows them. */
      systems: HgeVoiceSystem[];
    }
  | { ok: false; code: string; message: string };

/** A search asked for by voice, waiting for the HGE Finder page to pick it up. */
export type HgeVoiceRequest = {
  serial: number;
  material: string;
  radius?: SearchRadius;
  at: number;
};

/** A request this old is ignored: Elite Intel has already given up on it. */
export const hgeVoiceLifetimeMs = 25000;

/**
 * Not persisted: a request lives until the HGE Finder page takes it. The page then arms it while its form takes the
 * request's filters, and starts the search once they show.
 */
export const useHgeVoiceSearch = create<{
  request: HgeVoiceRequest | null;
  armed: HgeVoiceRequest | null;
}>(() => ({
  request: null,
  armed: null,
}));

/** The page took the request and is applying its filters; `null` once the search starts or the page closes. */
export function armHgeSearch(request: HgeVoiceRequest | null) {
  useHgeVoiceSearch.setState({ armed: request });
}

const waiting = new Map<number, (outcome: HgeVoiceOutcome) => void>();
let serial = 0;

/**
 * Asks the HGE Finder page to run a search as if the commander had filled in the form, and resolves with what it
 * found. The page must be on screen, or about to be: the request waits for it to mount. Aborting forgets it.
 */
export function requestHgeSearch(
  material: string,
  radius: SearchRadius | undefined,
  signal: AbortSignal,
): Promise<HgeVoiceOutcome> {
  const id = ++serial;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    signal.addEventListener(
      'abort',
      () => {
        waiting.delete(id);
        takeHgeSearch(id);
      },
      { once: true },
    );
    useHgeVoiceSearch.setState({ request: { serial: id, material, radius, at: Date.now() } });
  });
}

/** The page has taken the request, so no later mount picks it up again. */
export function takeHgeSearch(id: number) {
  if (useHgeVoiceSearch.getState().request?.serial === id)
    useHgeVoiceSearch.setState({ request: null });
}

/** The page's answer to a request; ignored once the request was aborted. */
export function settleHgeSearch(id: number, outcome: HgeVoiceOutcome) {
  const resolve = waiting.get(id);
  waiting.delete(id);
  resolve?.(outcome);
}
