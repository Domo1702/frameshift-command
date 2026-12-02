import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { listen } from '@tauri-apps/api/event';
import { readPreference, savePreference } from '../lib/preferences';
import { Plug, RefreshCw, Wifi } from 'lucide-react';
import { useApp } from '../lib/store';
import { requestTab, useRoutedTabs } from '../lib/routed-tab';
import { requestHgeSearch } from '../lib/hge-voice-search';
import { shipBuildVoice } from '../lib/ship-build-voice';
import { routeVoice } from '../lib/route-voice';
import type { Page } from '../lib/types';
import { desktop } from '../lib/bridge';
import { applicationVersion } from '../lib/build-info';
import {
  EliteIntelClient,
  eliteIntelDefaultAddress,
  eliteIntelPages,
  eliteIntelPreference,
  type EliteIntelConfig,
  type HudSpeech,
} from '../lib/elite-intel';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { IntelligenceConsole } from './tactical-hud/IntelligenceConsole';
import './elite-intel.css';

export const eliteIntel = new EliteIntelClient({
  load: () => readPreference(eliteIntelPreference),
  save: (value) => savePreference(eliteIntelPreference, value),
  navigate: (page, tab) => {
    if (tab) requestTab(page, tab);
    useApp.getState().setPage(page);
  },
  findHge: requestHgeSearch,
  shipBuilds: shipBuildVoice,
  routes: routeVoice,
});

// Mount only in App, never in overlay windows or just while Settings is open.
export function EliteIntelRuntime({ page }: { page: Page }) {
  const tab = useRoutedTabs((s) => s.visible[page]);
  useLayoutEffect(() => eliteIntel.pageCommitted(page, tab), [page, tab]);
  useEffect(() => {
    void eliteIntel.start();
    return () => eliteIntel.stop();
  }, []);
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    const unsubscribe = listen<HudSpeech[]>('tactical-hud-speech', ({ payload }) => {
      if (!active) return;
      for (const notice of payload.sort((a, b) => a.priority - b.priority)) {
        eliteIntel.announceHud(notice);
      }
    });
    void unsubscribe.catch(() => useApp.getState().setError('Elite Intel speech is unavailable.'));
    return () => {
      active = false;
      void unsubscribe.then(
        (stop) => stop(),
        () => undefined,
      );
    };
  }, []);
  return null;
}

const phaseLabels = {
  disabled: 'Off',
  loading: 'Loading',
  disconnected: 'Disconnected',
  connecting: 'Connecting',
  registering: 'Waiting for registration',
  connected: 'Connected',
  reconnecting: 'Reconnecting',
  error: 'Connection needs attention',
};
const speechLabels = {
  untested: 'Speech support has not been verified on this connection.',
  waiting: 'Waiting for Elite Intel to accept the announcement.',
  accepted: 'Elite Intel accepted the announcement for speech.',
  refused: 'Elite Intel refused the announcement.',
  unavailable: 'This connection did not acknowledge the announcement.',
};
export function EliteIntelSettings({ client = eliteIntel }: { client?: EliteIntelClient }) {
  const state = useSyncExternalStore(client.subscribe, client.getSnapshot);
  const [address, setAddress] = useState(state.config.address);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A saved address from elsewhere replaces the one being edited.
  const [addressFor, setAddressFor] = useState(state.config.address);
  if (addressFor !== state.config.address) {
    setAddressFor(state.config.address);
    setAddress(state.config.address);
  }
  async function save(value: EliteIntelConfig) {
    setBusy(true);
    setError('');
    try {
      await client.configure(value);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save connection settings.');
    } finally {
      setBusy(false);
    }
  }
  const disabled = busy || !state.loaded;
  return (
    <Panel title="Elite Intel" icon={Plug} className="elite-intel-settings">
      <p>
        Let Elite Intel open FrameShift pages, including Tactical HUD settings, through your local
        connection.
      </p>
      <label className="elite-intel-enable">
        <input
          type="checkbox"
          checked={state.config.enabled}
          disabled={disabled}
          onChange={(e) => void save({ ...state.config, enabled: e.target.checked })}
        />
        Enable Elite Intel connection
      </label>
      <div className="elite-intel-status" data-phase={state.phase} role="status" aria-live="polite">
        <strong>
          <Wifi size={15} aria-hidden /> {phaseLabels[state.phase]}
        </strong>
        <span>{state.detail}</span>
      </div>
      <div className="button-row">
        <Button
          disabled={
            disabled ||
            !state.config.enabled ||
            ['connecting', 'registering', 'connected'].includes(state.phase)
          }
          onClick={() => client.connect()}
        >
          <Plug size={15} /> Connect
        </Button>
        <Button
          variant="outline"
          disabled={
            disabled || !state.config.enabled || ['disabled', 'disconnected'].includes(state.phase)
          }
          onClick={() => client.disconnect()}
        >
          Disconnect
        </Button>
      </div>
      <label className="elite-intel-reconnect">
        <input
          type="checkbox"
          checked={state.config.autoReconnect}
          disabled={disabled}
          onChange={(e) => void save({ ...state.config, autoReconnect: e.target.checked })}
        />
        Reconnect automatically while enabled
      </label>
      <p className="subtle">
        Page commands keep your selected Commander and live/replay mode. Spoken HUD alerts send a
        short alert title when you enable them here and in Tactical HUD notifications.
      </p>
      <label className="elite-intel-enable">
        <input
          type="checkbox"
          checked={state.config.hudSpeech === true}
          disabled={disabled || !state.config.enabled}
          onChange={(event) =>
            void save({ ...state.config, hudSpeech: event.target.checked ? true : undefined })
          }
        />
        Speak Tactical HUD alerts through Elite Intel
      </label>
      {state.config.hudSpeech && (
        <div>
          <p className="subtle" role="status">
            {speechLabels[state.hudSpeechStatus]}
          </p>
          <Button
            variant="outline"
            disabled={
              disabled || state.phase !== 'connected' || state.hudSpeechStatus === 'waiting'
            }
            onClick={() => {
              if (!client.testHudSpeech())
                setError('Speech test is unavailable. Try again shortly.');
              else setError('');
            }}
          >
            Test Elite Intel speech
          </Button>
          <p className="subtle">
            Enable HUD notification history to review alerts when speech is unavailable.
          </p>
        </div>
      )}
      {state.lastOpened && (
        <p className="subtle">
          Last page opened: <b>{state.lastOpened}</b>
        </p>
      )}
      <details>
        <summary>Advanced connection settings</summary>
        <p className="subtle">
          FrameShift {applicationVersion} · Integration protocol 1. This protocol does not report
          the Elite Intel version.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save({ ...state.config, address });
          }}
        >
          <label className="field">
            Elite Intel socket address
            <input
              aria-label="Elite Intel socket address"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setError('');
              }}
              disabled={disabled}
              spellCheck={false}
              maxLength={256}
              placeholder={eliteIntelDefaultAddress}
            />
          </label>
          <p className="subtle">
            Elite Intel must run on this computer. The default address is {eliteIntelDefaultAddress}
            .
          </p>
          <div className="button-row">
            <Button
              type="submit"
              variant="outline"
              disabled={disabled || address === state.config.address}
            >
              Apply address
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={disabled}
              onClick={() => setAddress(eliteIntelDefaultAddress)}
            >
              <RefreshCw size={14} /> Use default
            </Button>
          </div>
        </form>
      </details>
      <details>
        <summary>Available pages ({eliteIntelPages.length})</summary>
        <div className="elite-intel-pages">
          {eliteIntelPages.map((p) => (
            <span key={p.id}>{p.label}</span>
          ))}
        </div>
      </details>
      <IntelligenceConsole />
      {error && (
        <p role="alert" className="error-line">
          {error}
        </p>
      )}
      <p className="subtle">
        Requires Elite Intel’s page-control socket extension. The existing chatter monitor alone
        cannot acknowledge this connection.
      </p>
    </Panel>
  );
}
