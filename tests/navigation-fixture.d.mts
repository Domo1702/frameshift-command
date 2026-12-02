// Types for the Playwright navigation fixture, so typed tests can import it.
export function applyNavigationAction(
  n: unknown,
  request: unknown,
  at?: string,
  currentShip?: string | null,
): void;
export function navigationSnapshot(): import('../src/lib/types').Snapshot;
export function navigationBridgeScript(): string;
export function installNavigationBridge(apply: unknown): void;
