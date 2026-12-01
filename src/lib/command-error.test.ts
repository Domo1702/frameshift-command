import { expect, it } from 'vitest';
import { CommandError, commandError } from './command-error';

it('turns the backend error shape into a CommandError that reads as its message', () => {
  const e = commandError({ code: 'consent_required', message: 'Enable Spansh in Settings' });
  expect(e).toBeInstanceOf(CommandError);
  expect((e as CommandError).code).toBe('consent_required');
  expect(String(e)).toBe('Enable Spansh in Settings');
  expect(`${e as CommandError}`).toBe('Enable Spansh in Settings');
});

it('treats an unknown code as internal and leaves other rejections alone', () => {
  expect((commandError({ code: 'brand_new', message: 'x' }) as CommandError).code).toBe('internal');
  expect(commandError('plain text')).toBe('plain text');
  const other = new Error('network');
  expect(commandError(other)).toBe(other);
});
