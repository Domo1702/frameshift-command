import { isOneOf } from './closed-sets';
import { record } from './source-row';
import type { ErrorCode } from './generated/ErrorCode';
import type { LocalizedMessage } from './generated/LocalizedMessage';
import { translator } from '../localization/i18n';
import { englishLocale, isLocale } from '../localization/locale-registry';
import { messageText, readLocalizedMessage } from '../localization/messages';

const errorCodes = [
  'invalid_input',
  'not_found',
  'consent_required',
  'replay_active',
  'state_changed',
  'throttled',
  'unavailable',
  'refused',
  'storage',
  'internal',
] as const satisfies readonly ErrorCode[];
// Fails to compile when the backend adds a code this list does not know.
const everyCode: Exclude<ErrorCode, (typeof errorCodes)[number]> extends never ? true : never =
  true;
void everyCode;

/**
 * A command the backend could not carry out: what kind of failure (`code`) and what to show (`message`). With a
 * `presentation`, `message` is that text in the display language at the time of the failure; otherwise it is the
 * backend's English.
 */
export class CommandError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly presentation?: LocalizedMessage,
    /** The backend's English text, for logs, bug reports and partners that read English. */
    readonly english: string = message,
  ) {
    super(message);
    this.name = 'CommandError';
  }
  // WHY: screens show errors with String(e) or `${e}`; the message alone keeps their wording as before.
  override toString() {
    return this.message;
  }
}

/** The presentation in the display language; the backend's English when there is none or no translator runs yet. */
function displayText(english: string, presentation: LocalizedMessage | undefined): string {
  const { engine } = translator;
  if (!presentation || !engine.isInitialized || !engine.exists(presentation.messageKey)) {
    return english;
  }
  const locale = isLocale(engine.language) ? engine.language : englishLocale;
  return messageText(engine, locale, presentation);
}

/** Turns the backend's `{ code, message }` rejection into a `CommandError`; anything else passes through. */
export function commandError(e: unknown): unknown {
  const { code, message, presentation } = record(e) ?? {};
  if (typeof code !== 'string' || typeof message !== 'string') return e;
  const localized = readLocalizedMessage(presentation);
  return new CommandError(
    isOneOf(errorCodes, code) ? code : 'internal',
    displayText(message, localized),
    localized,
    message,
  );
}
