import { beforeAll, describe, expect, it } from 'vitest';
import { CommandError } from './command-error';
import { englishText, LocalizedError, localizedErrorText, localizedText } from './localized-text';
import { createTranslator } from '../localization/i18n';

const german = createTranslator(() => undefined);
const french = createTranslator(() => undefined);
beforeAll(async () => {
  await german.initialize('de-DE');
  await french.initialize('fr-FR');
});

describe('catalogue text', () => {
  const problems = {
    key: 'commander:buildFile.error.failedChecks',
    values: {
      problems: [
        { key: 'commander:buildCheck.error.invalidLoad' },
        {
          key: 'commander:buildCheck.error.invalidPriority',
          values: { slot: { key: 'commander:shipSlot.core.powerPlant' } },
        },
      ],
    },
  } as const;

  it('puts nested catalogue text and lists in words, in English and in the display language', () => {
    expect(englishText(problems)).toBe(
      'Build does not pass its checks: Cargo and fuel must be finite and nonnegative, ' +
        'Invalid power priority in Power plant',
    );
    expect(localizedText(german.engine, problems)).toBe(
      'Die Konfiguration besteht die Prüfungen nicht: Fracht und Treibstoff müssen endlich und ' +
        'nicht negativ sein, Ungültige Energiepriorität in Kraftwerk',
    );
  });

  it("shows numbers in the language's digits", () => {
    const range = {
      key: 'navigation:routePlan.error.systemCount',
      values: { min: 2, max: 2000 },
    } as const;
    expect(englishText(range)).toBe('Include 2–2,000 systems, starting with the origin');
    expect(localizedText(german.engine, range)).toBe(
      'Geben Sie 2–2.000 Systeme an, beginnend mit dem Startsystem',
    );
  });
});

describe('localizedErrorText', () => {
  it('translates a LocalizedError when shown, and keeps English in its message', () => {
    const e = new LocalizedError('engineering:materialTrade.error.wantedRange', {
      min: 1,
      max: 1000,
    });
    expect(e.message).toBe('Choose 1–1,000 materials to receive');
    expect(localizedErrorText(german.engine, e)).toBe(
      'Wähle 1–1.000 Materialien, die du erhalten möchtest',
    );
  });

  it("shows a CommandError's presentation in the display language, and its English otherwise", () => {
    const consent = new CommandError('consent_required', 'Enable EDSM system lookups in Settings', {
      messageKey: 'errors:edsm.consent',
    });
    expect(localizedErrorText(german.engine, consent)).toBe(
      'Aktivieren Sie die EDSM-Systemabfragen in den Einstellungen',
    );
    expect(consent.message).toBe('Enable EDSM system lookups in Settings');
    const paused = new CommandError(
      'unavailable',
      'Spansh asked FrameShift Command to slow down; requests resume in about 1200 s',
      { messageKey: 'errors:spansh.paused', arguments: { seconds: 1200 } },
    );
    // French sets its spaces as no-break spaces.
    expect(localizedErrorText(french.engine, paused).replace(/\s/g, ' ')).toBe(
      'Spansh a demandé à FrameShift Command de ralentir ; les requêtes reprendront dans environ 1 200 s',
    );
    const plain = new CommandError('internal', 'Database lock failed');
    expect(localizedErrorText(german.engine, plain)).toBe('Database lock failed');
  });

  it('keeps the English of a CommandError until a translator has started', () => {
    const idle = createTranslator(() => undefined);
    const consent = new CommandError('consent_required', 'Enable EDSM system lookups in Settings', {
      messageKey: 'errors:edsm.consent',
    });
    expect(localizedErrorText(idle.engine, consent)).toBe('Enable EDSM system lookups in Settings');
  });

  it('shows any other error by its message and anything else as text, without an "Error:" prefix', () => {
    expect(localizedErrorText(german.engine, new TypeError('IPC unavailable'))).toBe(
      'IPC unavailable',
    );
    expect(localizedErrorText(german.engine, 'plain text')).toBe('plain text');
    expect(localizedErrorText(german.engine, 42)).toBe('42');
    expect(localizedErrorText(german.engine, undefined)).toBe('undefined');
  });
});
