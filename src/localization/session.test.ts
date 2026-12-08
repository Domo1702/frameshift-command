import { describe, expect, it, vi } from 'vitest';
import { englishSnapshot, isSnapshot } from './contract';
import { localeInfo, type LocaleId } from './locale-registry';
import { createLocaleSession } from './session';
import type { LanguagePreferences } from '../lib/generated/LanguagePreferences';

const snapshot = (revision: number, locale: LocaleId = 'en-GB') => ({
  ...englishSnapshot,
  revision,
  applicationLocale: locale,
  preferredLocale: locale,
  preferences: { ...englishSnapshot.preferences, applicationLocale: locale },
});

describe('locale synchronization', () => {
  it('applies the newest revision during bootstrap and releases its listener', async () => {
    const apply = vi.fn();
    const unsubscribe = vi.fn();
    let publish: (value: unknown) => void = () => undefined;
    const session = createLocaleSession(
      {
        read: () => Promise.resolve(snapshot(1)),
        write: () => Promise.resolve(snapshot(2)),
        subscribe: (callback) => {
          publish = callback;
          callback(snapshot(3, 'de-DE'));
          return Promise.resolve(unsubscribe);
        },
      },
      {
        initialize: vi.fn().mockResolvedValue(undefined),
        change: apply.mockResolvedValue(undefined),
      },
      () => undefined,
    );
    await session.start();
    expect(session.get().applicationLocale).toBe('de-DE');
    publish(snapshot(1));
    expect(session.get().revision).toBe(3);
    session.stop();
    expect(unsubscribe).toHaveBeenCalledOnce();
    publish(snapshot(4, 'ru-RU'));
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('uses the latest valid revision when saves arrive quickly and persists independent speech', async () => {
    let count = 1;
    const first = snapshot(1);
    const writes = vi.fn((value: LanguagePreferences) => {
      count += 1;
      const map = value.speechLocale === 'en-GB' ? localeInfo('en-GB') : localeInfo('pt-BR');
      const next = {
        ...snapshot(count, value.applicationLocale === 'fr-FR' ? 'fr-FR' : 'en-GB'),
        preferences: value,
        speechLocale: value.speechLocale,
        supertonicCode: map.supertonicCode,
        speechImplemented: map.speechImplemented,
      };
      return Promise.resolve(next);
    });
    const translation = {
      initialize: vi.fn().mockResolvedValue(undefined),
      change: vi.fn().mockResolvedValue(undefined),
    };
    const session = createLocaleSession(
      {
        read: () => Promise.resolve(first),
        write: writes,
        subscribe: () => Promise.resolve(() => undefined),
      },
      translation,
      vi.fn(),
    );
    await session.start();
    await Promise.all([
      session.save({ applicationLocale: 'fr-FR' }),
      session.save({ speechMode: 'manual', speechLocale: 'pt-BR' }),
    ]);
    expect(writes).toHaveBeenCalledTimes(2);
    expect(session.get().applicationLocale).toBe('fr-FR');
    expect(session.get().speechLocale).toBe('pt-BR');
    expect(session.get().speechImplemented).toBe(true);
    expect(isSnapshot({ ...session.get(), supertonicCode: 'en' })).toBe(false);
  });

  it('uses English when settings are unavailable', async () => {
    const session = createLocaleSession(
      {
        read: () => Promise.reject(new Error('unavailable')),
        write: () => Promise.resolve(null),
        subscribe: () => Promise.resolve(() => undefined),
      },
      { initialize: vi.fn().mockResolvedValue(undefined), change: vi.fn() },
      vi.fn(),
      vi.fn(),
    );
    await session.start();
    expect(session.get()).toEqual(englishSnapshot);
  });
});
