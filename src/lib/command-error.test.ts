import { expect, it } from 'vitest';
import { CommandError, commandError } from './command-error';
import { translator } from '../localization/i18n';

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

const consent = {
  code: 'consent_required',
  message: 'Enable EDSM system lookups in Settings',
  presentation: { messageKey: 'errors:edsm.consent' },
};

it('keeps the English message until the translator has started', () => {
  const e = commandError(consent) as CommandError;
  expect(String(e)).toBe('Enable EDSM system lookups in Settings');
  expect(e.presentation).toEqual({ messageKey: 'errors:edsm.consent' });
});

it('shows a presented error in the display language, so String(e) needs no change on screens', async () => {
  await translator.initialize('de-DE');
  const e = commandError(consent) as CommandError;
  expect(e.code).toBe('consent_required');
  expect(e.presentation).toEqual({ messageKey: 'errors:edsm.consent' });
  expect(String(e)).toBe('Aktivieren Sie die EDSM-Systemabfragen in den Einstellungen');
  expect(`${e}`).toBe(String(e));
  expect(e.english).toBe('Enable EDSM system lookups in Settings');

  const http = commandError({
    code: 'internal',
    message: 'OpenAI returned HTTP 429. Check model access, API key and account balance.',
    presentation: { messageKey: 'errors:ai.http', arguments: { status: 429 } },
  });
  expect(String(http)).toBe(
    'OpenAI hat HTTP 429 zurückgegeben. Prüfen Sie Modellzugriff, API-Schlüssel und Kontoguthaben.',
  );

  await translator.change('fr-FR');
  const paused = commandError({
    code: 'unavailable',
    message: 'Spansh asked FrameShift Command to slow down; requests resume in about 1200 s',
    presentation: { messageKey: 'errors:spansh.paused', arguments: { seconds: 1200 } },
  });
  expect(String(paused)).toBe(
    'Spansh a demandé à FrameShift Command de ralentir ; les requêtes reprendront dans environ 1 200 s',
  );
});

it('falls back to the English message when the presentation is unknown or malformed', () => {
  const unknown = commandError({
    code: 'internal',
    message: 'Database lock failed',
    presentation: { messageKey: 'errors:brand.new' },
  }) as CommandError;
  expect(String(unknown)).toBe('Database lock failed');
  expect(unknown.presentation).toBeUndefined();
  const malformed = commandError({
    code: 'internal',
    message: 'OpenAI returned HTTP 500. Check model access, API key and account balance.',
    presentation: { messageKey: 'errors:ai.http', arguments: { status: '500' } },
  }) as CommandError;
  expect(String(malformed)).toBe(
    'OpenAI returned HTTP 500. Check model access, API key and account balance.',
  );
});
