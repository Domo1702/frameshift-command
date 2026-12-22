import { describe, expect, it } from 'vitest';
import { defaults, readConfig } from './model';
import type { Notice } from './production';
import {
  canSaveLayoutProfile,
  importedSettings,
  matchingNotices,
  resetHudPosition,
  withPanelChange,
} from './settings';

describe('HUD settings edits', () => {
  it('resets positions and monitor while preserving panel appearance and pinning', () => {
    const config = defaults();
    const moved = withPanelChange(config, 'mining', 'left', { y: 0.6, scale: 0.8, opacity: 0.4 });
    const reset = resetHudPosition({
      ...moved,
      monitor: 31,
      visibility: { ...moved.visibility, inactive: false },
      profiles: { Mining: moved.layouts },
    });
    expect(reset.monitor).toBe(-1);
    expect(reset.visibility.inactive).toBe(false);
    expect(reset.layouts.mining.left).toEqual({
      ...config.layouts.mining.left,
      scale: 0.8,
      opacity: 0.4,
    });
    expect(reset.profiles.Mining?.mining.left).toEqual(reset.layouts.mining.left);
    expect(moved.layouts.mining.left.y).toBe(0.6);
  });
  it('loads older settings, preserves their pin preference and avoids shortcut conflicts', () => {
    expect(readConfig({ version: 1 }).configurationHotkey).toBe('Ctrl+Shift+F12');
    expect(readConfig({ version: 1, visibility: { inactive: false } }).visibility.inactive).toBe(
      false,
    );
    expect(readConfig({ version: 1, hotkey: 'Ctrl+Shift+F12' }).configurationHotkey).toBe('');
  });
  it('changes one panel of one activity and leaves a panel the layout lacks alone', () => {
    const config = defaults();
    const moved = withPanelChange(config, 'combat', 'left', { x: 0.2, enabled: false });
    expect(moved.layouts.combat.left).toEqual({
      ...config.layouts.combat.left,
      x: 0.2,
      enabled: false,
    });
    expect(moved.layouts.mining).toBe(config.layouts.mining);
    expect(withPanelChange(config, 'combat', 'prospect-cue', { x: 0.2 })).toBe(config);
  });
  it('saves a layout profile under a valid name, up to six profiles', () => {
    const config = defaults();
    expect(canSaveLayoutProfile(config, 'Ultrawide')).toBe(true);
    expect(canSaveLayoutProfile(config, '1st')).toBe(false);
    const full = {
      ...config,
      profiles: Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((n) => [n, config.layouts])),
    };
    expect(canSaveLayoutProfile(full, 'g')).toBe(false);
    expect(canSaveLayoutProfile(full, 'a')).toBe(true);
  });
  it('imports version 1 settings only', () => {
    expect(importedSettings({ version: 1, enabled: true, opacity: 0.5 })?.opacity).toBe(0.5);
    expect(importedSettings({ version: 2 })).toBeNull();
    expect(importedSettings('settings')).toBeNull();
    expect(importedSettings(null)).toBeNull();
  });
});

describe('notification history filters', () => {
  const notice = (id: string, fields: Partial<Notice>) => ({ id, ...fields }) as Notice;
  const history = [
    notice('a', { category: 'mining', priority: 'success', session: 's1', title: 'Cargo full' }),
    notice('b', { category: 'safety', priority: 'critical', session: 's2', title: 'Heat' }),
  ];
  const all = { category: '', priority: '', session: '', search: '' };
  const words = (item: Notice) => [item.title, null, undefined];
  it('matches everything with no filter and narrows by each filter', () => {
    expect(matchingNotices(history, all, words)).toEqual(history);
    expect(matchingNotices(history, { ...all, category: 'safety' }, words)).toEqual([history[1]]);
    expect(matchingNotices(history, { ...all, priority: 'success' }, words)).toEqual([history[0]]);
    expect(matchingNotices(history, { ...all, session: 's2' }, words)).toEqual([history[1]]);
  });
  it('searches the given words without regard to case or surrounding spaces', () => {
    expect(matchingNotices(history, { ...all, search: '  CARGO ' }, words)).toEqual([history[0]]);
    expect(matchingNotices(history, { ...all, search: 'nothing' }, words)).toEqual([]);
  });
});
