/** A delivery for one immutable presentation. A newer presentation may supersede it while artwork loads. */
type Request = { key: string };

export class HudSyncFailure extends Error {
  constructor(
    readonly subsystem:
      'artwork' | 'presentationGeneration' | 'presentationValidation' | 'transport',
    readonly code: 'artworkUnavailable' | 'invalidPresentation' | 'deliveryFailed',
  ) {
    super(code);
  }
}

/**
 * One delivery at a time, retaining the newest requested state even after a rejection.
 * A refused presentation is never retried automatically. Transient failures get two retries
 * for that presentation, then wait for a changed request or an explicit retry.
 */
export function createHudSynchronisation<T extends Request>(
  read: () => T | null,
  deliver: (request: T, superseded: () => boolean) => Promise<boolean>,
  delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
) {
  let accepted: string | undefined;
  let failed: { key: string; error: Error } | undefined;
  let pending: Promise<void> | undefined;
  let dirty = false;
  let stopped = false;

  async function drain() {
    try {
      let failure: Error | undefined;
      while (dirty && !stopped) {
        dirty = false;
        const request = read();
        if (!request || (request.key === accepted && !failed)) {
          failure = undefined;
          continue;
        }
        if (request.key === failed?.key) {
          failure = failed.error;
          continue;
        }
        const superseded = () => stopped || read()?.key !== request.key;
        for (let attempt = 0; attempt < 3; attempt++) {
          if (superseded()) {
            dirty = !stopped;
            break;
          }
          try {
            if (!(await deliver(request, superseded))) {
              // WHY: diagnostics for the abandoned attempt must be refreshed even if the
              // newest settings return to the previously accepted presentation.
              accepted = undefined;
              dirty = !stopped;
              break;
            }
            accepted = request.key;
            failed = undefined;
            failure = undefined;
            break;
          } catch (error) {
            failure =
              error instanceof Error ? error : new Error('HUD presentation delivery failed');
            accepted = undefined;
            if (superseded()) {
              dirty = !stopped;
              break;
            }
            if (
              attempt === 2 ||
              (error instanceof HudSyncFailure && error.subsystem === 'presentationValidation')
            ) {
              failed = { key: request.key, error: failure };
              break;
            }
            await delay(250 * (attempt + 1));
          }
        }
      }
      if (!stopped && failure !== undefined) throw failure;
    } finally {
      // WHY: clear the owner in the same continuation as the last dirty check. A later
      // request cannot join a finished drain and leave its work stranded.
      pending = undefined;
    }
  }

  return {
    request: (retry = false) => {
      if (stopped) return Promise.resolve();
      if (retry) failed = undefined;
      dirty = true;
      pending ??= Promise.resolve().then(drain);
      return pending;
    },
    stop() {
      stopped = true;
    },
  };
}
