import { isOneOf } from './closed-sets';
import { record } from './source-row';
import type { ErrorCode } from './generated/ErrorCode';
import type { LocalizedMessage } from './generated/LocalizedMessage';
import { readLocalizedMessage } from '../localization/messages';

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

/** A command the backend could not carry out: what kind of failure (`code`) and what to show (`message`). */
export class CommandError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly presentation?: LocalizedMessage,
  ) {
    super(message);
    this.name = 'CommandError';
  }
  // WHY: screens show errors with String(e) or `${e}`; the message alone keeps their wording as before.
  override toString() {
    return this.message;
  }
}

/** Turns the backend's `{ code, message }` rejection into a `CommandError`; anything else passes through. */
export function commandError(e: unknown): unknown {
  const { code, message, presentation } = record(e) ?? {};
  if (typeof code !== 'string' || typeof message !== 'string') return e;
  return new CommandError(
    isOneOf(errorCodes, code) ? code : 'internal',
    message,
    readLocalizedMessage(presentation),
  );
}
