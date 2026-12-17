// What the Playwright fixtures install on `window` inside the page, as the specs read it.
import type { Snapshot } from '../src/lib/types';
import type { NearbySearch } from '../src/lib/generated/NearbySearch';
import type { VaultSearch } from '../src/lib/powerplay-intelligence';
import type { StartupPhase } from '../src/lib/generated/StartupPhase';

/** A backend command a fake backend recorded. */
type RecordedCall = { name: string; args?: Record<string, unknown> };
/** A provider fixture's switches and the calls it answered. */
type ProviderFixture = { mode: string; calls: RecordedCall[] };

declare global {
  interface Window {
    /** EDSM route lookups (explorer-route-knowledge.spec.ts). */
    __routeQa: {
      fail: boolean;
      delayed: boolean;
      calls: Record<string, unknown>[];
      release: ((value?: unknown) => void) | null;
    };
    /** System search lookups (system-fixture.mjs). */
    __systemFixture: {
      /** The searches it answered. */
      calls: { name: string; args: { search: NearbySearch; refresh?: boolean } }[];
      fail: boolean;
      delay: number;
      spansh: boolean;
      external: boolean;
    };
    /** EliteHub Vault reports (powerplay-intelligence-fixture.mjs). */
    __vaultFixture: {
      mode: string;
      /** The report requests it answered. */
      calls: { name: string; args?: { search: VaultSearch; refresh?: boolean } }[];
      delay: number;
      key: boolean;
    };
    /** Canonn exobiology reports (exobiology-fixture.mjs). */
    __biologyFixture: ProviderFixture;
    /** The voice engine (voice-fixture.mjs). */
    __voiceFixture: {
      calls: RecordedCall[];
      voices: { id: string; name: string; gender: string; language: string }[];
      [key: string]: unknown;
    };
    // Flags and hooks single specs set inside the page.
    __layoutConcurrent?: boolean;
    __copied?: string;
    __miningFinished?: boolean;
    __finishMining?: () => Promise<void>;
    __releaseSave?: () => void;
    __routeActions?: string[];
    releaseImport?: () => Promise<void>;
    /** Tauri's bridge inside the page; the fixtures replace `invoke` with a fake backend. */
    __TAURI_INTERNALS__: {
      // A function property (not a method): specs save the original and call it from their replacement.
      invoke: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
      [key: string]: unknown;
    };
    /** The fake backend installed by `installFixtureBridge` (dashboard-fixture.mjs). */
    __dashboardFixture: {
      /** Every backend command the app sent, in order. */
      calls: { name: string; args: Record<string, unknown> }[];
      /** Replaces the state and streams it to the app (`frame` defaults to the whole state). */
      update(value: Snapshot, frame?: unknown): void;
      startup(phase: StartupPhase): void;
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
