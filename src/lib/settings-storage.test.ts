import { beforeEach, expect, it, vi } from 'vitest';
vi.mock('./bridge', () => ({ command: vi.fn(), desktop: true }));
import { command } from './bridge';

const database = new Map<string, unknown>();
let failWrites = false;
beforeEach(() => {
  vi.resetModules();
  database.clear();
  localStorage.clear();
  failWrites = false;
  vi.mocked(command).mockReset();
  vi.mocked(command).mockImplementation((name: string, args: Record<string, unknown> = {}) => {
    const key = args.key as string;
    if (name === 'get_preference') return Promise.resolve((database.get(key) ?? null) as never);
    if (name === 'set_preference') {
      if (failWrites) return Promise.reject(new Error('Database lock failed'));
      database.set(key, args.value);
      return Promise.resolve(undefined as never);
    }
    return Promise.reject(new Error(`unexpected ${name}`));
  });
});
const load = () => import('./settings-storage');
const page = (raw: string | null | Promise<string | null>) =>
  (JSON.parse(raw as string) as { state: { page: string } }).state.page;

it('moves a setting found only in WebView storage into the database once', async () => {
  localStorage.setItem(
    'frameshift-ui-v1',
    JSON.stringify({ state: { page: 'Explorer' }, version: 5 }),
  );
  const { loadSettings, settingsStorage } = await load();
  await loadSettings();
  expect(database.get('ui:frameshift-ui-v1')).toEqual({ state: { page: 'Explorer' }, version: 5 });
  expect(localStorage.getItem('frameshift-ui-v1')).toBeNull();
  expect(page(settingsStorage.getItem('frameshift-ui-v1'))).toBe('Explorer');
});

it('keeps the database value when both exist, and drops the stale WebView copy', async () => {
  database.set('ui:frameshift-ui-v1', { state: { page: 'Mining' }, version: 5 });
  localStorage.setItem(
    'frameshift-ui-v1',
    JSON.stringify({ state: { page: 'Explorer' }, version: 5 }),
  );
  const { loadSettings, settingsStorage } = await load();
  await loadSettings();
  expect(page(settingsStorage.getItem('frameshift-ui-v1'))).toBe('Mining');
  expect(localStorage.getItem('frameshift-ui-v1')).toBeNull();
});

it('keeps the WebView copy when the move fails, and reports it', async () => {
  failWrites = true;
  localStorage.setItem('frameshift-explorer-v1', JSON.stringify({ state: {}, version: 1 }));
  const { loadSettings, settingsStorage, useSettingsStorage } = await load();
  await loadSettings();
  expect(localStorage.getItem('frameshift-explorer-v1')).not.toBeNull();
  expect(settingsStorage.getItem('frameshift-explorer-v1')).not.toBeNull();
  expect(useSettingsStorage.getState().error).toContain('moved to the database');
});

it('writes changes through to the database', async () => {
  const { loadSettings, settingsStorage } = await load();
  await loadSettings();
  settingsStorage.setItem(
    'frameshift-ui-v1',
    JSON.stringify({ state: { page: 'Fleet' }, version: 5 }),
  );
  await vi.waitFor(() =>
    expect(database.get('ui:frameshift-ui-v1')).toEqual({ state: { page: 'Fleet' }, version: 5 }),
  );
  expect(localStorage.getItem('frameshift-ui-v1')).toBeNull();
});

it('keeps the saved layout when the shell navigates before settings hydration', async () => {
  const saved = { state: { compact: true }, version: 5 };
  database.set('ui:frameshift-ui-v1', saved);
  const { loadSettings, settingsStorage } = await load();
  settingsStorage.setItem(
    'frameshift-ui-v1',
    JSON.stringify({ state: { compact: false }, version: 5 }),
  );
  await loadSettings();
  expect(database.get('ui:frameshift-ui-v1')).toEqual(saved);
  expect(settingsStorage.getItem('frameshift-ui-v1')).toBe(JSON.stringify(saved));
});
