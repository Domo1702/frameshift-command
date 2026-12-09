import { expect, it, vi } from 'vitest';
import { command } from './bridge';
import { isClientLanguage, learnedNames, voiceGameNames } from './voice-game-names';

vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));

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

it('keeps only well-formed learned names, and rejects an answer that is not a bounded list', async () => {
  const fsd = { category: 'module', id: 'int_hyperdrive_size5_class5', label: 'Réacteur FSD' };
  vi.mocked(command).mockResolvedValueOnce([
    fsd,
    { category: 'module', id: 'x', label: '' },
    { category: 1, id: 'x', label: 'Name' },
    { id: 'x', label: 'Name' },
    'module',
  ]);
  await expect(learnedNames('fr-FR')).resolves.toEqual([fsd]);
  expect(command).toHaveBeenLastCalledWith('journal_learned_names', { locale: 'fr-FR' });
  for (const answer of [null, { names: [] }, Array.from({ length: 4001 }, () => fsd)]) {
    vi.mocked(command).mockResolvedValueOnce(answer);
    await expect(learnedNames('fr-FR')).rejects.toThrow();
  }
  vi.mocked(command).mockRejectedValueOnce(Error('database busy'));
  await expect(learnedNames('fr-FR')).rejects.toThrow('database busy');
});

it('still names game things when the learned names cannot be read', async () => {
  const names = await voiceGameNames('fr', vi.fn().mockRejectedValue(Error('database busy')));
  expect(names('module', 'Int_Hyperdrive_Size5_Class5', 'x')).toBe('Réacteur FSD');
});
