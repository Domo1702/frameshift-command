import { expect, it, vi } from 'vitest';
import { isClientLanguage, voiceGameNames } from './voice-game-names';

it('names a game thing from the journal first, then EDDI, then the game English name, then the fallback', async () => {
  const learn = vi.fn().mockResolvedValue([
    { category: 'material', id: 'pharmaceuticalisolators', label: 'Isolants (journal)' },
    { category: 'ship', id: 'python', label: 'ignored' },
  ]);
  const names = await voiceGameNames('fr', learn);
  expect(learn).toHaveBeenCalledWith('fr-FR');
  expect(names('material', 'Pharmaceutical Isolators', 'x')).toBe('Isolants (journal)');
  expect(names('module', 'Int_Hyperdrive_Size5_Class5', 'x')).toBe('Réacteur FSD');
  expect(names('module', 'no_such_module', 'Fallback')).toBe('Fallback');
});

it('answers English without a language', async () => {
  const learn = vi.fn().mockResolvedValue([]);
  const names = await voiceGameNames(undefined, learn);
  expect(learn).toHaveBeenCalledWith('en-GB');
  expect(names('module', 'int_hyperdrive_size5_class5', 'FSD')).toBe('Frame Shift Drive');
});

it('accepts only the client languages Elite Intel sends', () => {
  expect(['en', 'fr', 'de', 'es', 'ru', 'pt-BR'].every(isClientLanguage)).toBe(true);
  expect(['it', 'uk', 'pt', 'de-DE', '', 1, null].some(isClientLanguage)).toBe(false);
});
