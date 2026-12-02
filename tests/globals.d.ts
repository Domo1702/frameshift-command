// What the Playwright fixtures install on `window` inside the page, as the specs read it.
import type { Snapshot } from '../src/lib/types';

declare global {
  interface Window {
    /** Tauri's bridge inside the page; the fixtures replace `invoke` with a fake backend. */
    __TAURI_INTERNALS__: {
      invoke(name: string, args?: Record<string, unknown>): Promise<unknown>;
      [key: string]: unknown;
    };
    /** The fake backend installed by `installFixtureBridge` (dashboard-fixture.mjs). */
    __dashboardFixture: {
      /** Every backend command the app sent, in order. */
      calls: { name: string; args: Record<string, unknown> }[];
      /** Replaces the state and streams it to the app (`frame` defaults to the whole state). */
      update(value: Snapshot, frame?: unknown): void;
      /** The last text the app copied to the clipboard. */
      copied(): string;
      /** A copy of the current state. */
      snapshot(): Snapshot;
      /** Set by a test to make the station report lookup fail. */
      failStationReport?: boolean;
      /** Set by a test to make provider searches fail. */
      failSearch?: boolean;
      /** Set by a test to change what the notification overlay reports. */
      overlayStatus?: unknown;
    };
  }
}
export {};
