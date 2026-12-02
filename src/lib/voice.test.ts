import { beforeEach, describe, expect, it, vi } from 'vitest';
import { command } from './bridge';
import {
  configureVoice,
  loadVoiceStatus,
  useVoice,
  voiceAction,
  type VoiceSettings,
  type VoiceStatus,
} from './voice';

const bridge = vi.hoisted(() => ({ desktop: true }));
vi.mock('./bridge', () => ({
  command: vi.fn(),
  get desktop() {
    return bridge.desktop;
  },
}));
const mocked = vi.mocked(command);
const settings = (volume: number) => ({ enabled: true, volume }) as VoiceSettings;
const status = (volume: number) => ({ supported: true, settings: settings(volume) }) as VoiceStatus;
const shownVolume = () => useVoice.getState().status?.settings.volume;
beforeEach(() => {
  mocked.mockReset();
  bridge.desktop = true;
  useVoice.setState({ status: null, error: '', pending: false });
});

describe('voice status', () => {
  it('is read only by the desktop app', async () => {
    bridge.desktop = false;
    await loadVoiceStatus();
    expect(mocked).not.toHaveBeenCalled();
  });
  it('keeps the last status when the backend sends none, and reports a failed read', async () => {
    mocked.mockResolvedValueOnce(status(50));
    await loadVoiceStatus();
    expect(shownVolume()).toBe(50);
    mocked.mockResolvedValueOnce(null);
    await loadVoiceStatus();
    expect(shownVolume()).toBe(50);
    mocked.mockRejectedValueOnce('engine stopped');
    await loadVoiceStatus();
    expect(useVoice.getState().error).toBe('engine stopped');
  });
});

describe('voice settings', () => {
  async function ready() {
    mocked.mockResolvedValueOnce(status(50));
    await loadVoiceStatus();
    mocked.mockReset();
  }
  it('ignores a change before the status is known', () => {
    configureVoice(settings(10));
    expect(mocked).not.toHaveBeenCalled();
    expect(useVoice.getState().status).toBeNull();
  });
  it('shows a change at once, saves it, then rereads the status', async () => {
    await ready();
    mocked.mockResolvedValueOnce(undefined).mockResolvedValueOnce(status(80));
    configureVoice(settings(80));
    expect(shownVolume()).toBe(80);
    expect(useVoice.getState().pending).toBe(true);
    await vi.waitFor(() => expect(useVoice.getState().pending).toBe(false));
    await vi.waitFor(() => expect(mocked).toHaveBeenCalledTimes(2));
    expect(mocked.mock.calls.map(([name]) => name)).toEqual(['voice_configure', 'voice_status']);
  });
  it('keeps the chosen settings when a status read lands while a save is still running', async () => {
    await ready();
    let finish!: () => void;
    mocked.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    configureVoice(settings(80));
    await vi.waitFor(() => expect(mocked).toHaveBeenCalledTimes(1));
    // Released even when the check fails, so the module's save queue does not stay blocked for later tests.
    try {
      mocked.mockResolvedValueOnce(status(50));
      await loadVoiceStatus();
      expect(shownVolume()).toBe(80);
    } finally {
      mocked.mockResolvedValueOnce(status(80));
      finish();
      await vi.waitFor(() => expect(useVoice.getState().pending).toBe(false));
    }
  });
  it('reports a failed save', async () => {
    await ready();
    mocked.mockRejectedValueOnce('device lost').mockResolvedValueOnce(status(50));
    configureVoice(settings(80));
    await vi.waitFor(() =>
      expect(useVoice.getState().error).toBe('Could not save voice preferences: device lost'),
    );
  });
});

describe('voice actions', () => {
  it('waits for a settings save, so a test uses the settings just chosen', async () => {
    mocked.mockResolvedValueOnce(status(50));
    await loadVoiceStatus();
    mocked.mockReset();
    let finish!: () => void;
    mocked
      .mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)))
      .mockResolvedValue(status(80));
    configureVoice(settings(80));
    const test = voiceAction('voice_test', 'mining');
    await vi.waitFor(() => expect(mocked).toHaveBeenCalledTimes(1));
    expect(mocked.mock.calls.map(([name]) => name)).toEqual(['voice_configure']);
    finish();
    await test;
    expect(mocked).toHaveBeenCalledWith('voice_test', { category: 'mining' });
    expect(mocked.mock.calls.findIndex(([name]) => name === 'voice_test')).toBeGreaterThan(0);
  });
  it('reports a failed action', async () => {
    mocked.mockRejectedValueOnce('no voice installed');
    await voiceAction('voice_refresh');
    expect(useVoice.getState().error).toBe('no voice installed');
  });
});
