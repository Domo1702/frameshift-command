import { expect, it } from 'vitest';
import { CommandError, commandError } from './command-error';

it('turns the backend error shape into a CommandError', () => {
  const e = commandError({ code: 'consent_required', message: 'Enable Spansh in Settings' });
  expect(e).toBeInstanceOf(CommandError);
  expect((e as CommandError).code).toBe('consent_required');
  expect((e as CommandError).message).toBe('Enable Spansh in Settings');
});

it('treats an unknown code as internal and leaves other rejections alone', () => {
  expect((commandError({ code: 'brand_new', message: 'x' }) as CommandError).code).toBe('internal');
  expect(commandError('plain text')).toBe('plain text');
  const other = new Error('network');
  expect(commandError(other)).toBe(other);
});

it('keeps the backend English as its message and a valid presentation for the screen', () => {
  const e = commandError({
    code: 'consent_required',
    message: 'Enable EDSM system lookups in Settings',
    presentation: { messageKey: 'errors:edsm.consent' },
  }) as CommandError;
  expect(e.message).toBe('Enable EDSM system lookups in Settings');
  expect(e.presentation).toEqual({ messageKey: 'errors:edsm.consent' });
});

it('drops a presentation that is unknown or malformed', () => {
  const unknown = commandError({
    code: 'internal',
    message: 'Database lock failed',
    presentation: { messageKey: 'errors:brand.new' },
  }) as CommandError;
  expect(unknown.presentation).toBeUndefined();
  const malformed = commandError({
    code: 'internal',
    message: 'OpenAI returned HTTP 500. Check model access, API key and account balance.',
    presentation: { messageKey: 'errors:ai.http', arguments: { status: '500' } },
  }) as CommandError;
  expect(malformed.presentation).toBeUndefined();
  expect(malformed.message).toBe(
    'OpenAI returned HTTP 500. Check model access, API key and account balance.',
  );
});
