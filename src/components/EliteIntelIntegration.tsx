import { useTranslation } from 'react-i18next';
import { localizedErrorText } from '../lib/localized-text';
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { listen } from '@tauri-apps/api/event';
import { readPreference, savePreference } from '../lib/preferences';
import { Plug, RefreshCw, Wifi } from 'lucide-react';
import { useApp } from '../lib/store';
import { requestTab, useRoutedTabs } from '../lib/routed-tab';
import { requestHgeSearch } from '../lib/hge-voice-search';
import { shipBuildVoice } from '../lib/ship-build-voice';
import { engineeringVoice } from '../lib/engineering-voice';
import { routeVoice } from '../lib/route-voice';
import { powerplayVoice } from '../lib/powerplay-voice';
import { hudModeVoice, hudVoice } from '../lib/hud-voice';
import { mirrorVoice, mirrorVoiceAvailable, onAvailability } from '../lib/mirror-voice';
import { scrollVoice } from '../lib/scroll-voice';
import { seatVoice, seatVoiceAvailable } from '../lib/seat-voice';
import type { Page } from '../lib/types';
import { command, desktop } from '../lib/bridge';
import { applicationVersion } from '../lib/build-info';
import {
  EliteIntelClient,
  eliteIntelDefaultAddress,
  eliteIntelPages,
  eliteIntelLanguage,
  eliteIntelPreference,
  eliteIntelSpeechReady,
  isEliteIntelSpeechRequest,
  type EliteIntelConfig,
} from '../lib/elite-intel';
import { translator } from '../localization/i18n';
import { useLocalization } from '../localization/session';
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
  engineering: engineeringVoice,
  routes: routeVoice,
  powerplay: powerplayVoice,
  speechFinished: (id, outcome) => {
    if (desktop)
      void command('voice_elite_intel_finished', { id, outcome }).catch(speechUnavailable);
  },
  hud: hudVoice,
  hudMode: hudModeVoice,
  mirror: {
    control: mirrorVoice,
    available: mirrorVoiceAvailable,
    onChange: (listener) => onAvailability(mirrorVoiceAvailable, listener),
  },
  seat: {
    capture: seatVoice,
    available: seatVoiceAvailable,
    onChange: (listener) => onAvailability(seatVoiceAvailable, listener),
  },
  scroll: scrollVoice,
  labels: {
    translate: (key) => {
      const [namespace, path] = key.split(':');
      const text: unknown = translator.engine.getResource(
        translator.engine.language,
        namespace,
        path,
      );
      return typeof text === 'string' ? text : undefined;
    },
    onChange: (listener) => {
      translator.engine.on('languageChanged', listener);
      return () => translator.engine.off('languageChanged', listener);
    },
  },
});
function speechUnavailable() {
  useApp.getState().setError('Elite Intel speech is unavailable.');
}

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
    // The speech worker hands its lines here, because only this window holds the Elite Intel socket.
    const unsubscribe = listen<unknown>('elite-intel-speech', ({ payload }) => {
      if (!active || !isEliteIntelSpeechRequest(payload)) return;
      if (payload.kind === 'announce') eliteIntel.announce(payload);
      else eliteIntel.cancelAnnouncement(payload.id);
    });
    void unsubscribe.catch(speechUnavailable);
    return () => {
      active = false;
      void unsubscribe.then(
        (stop) => stop(),
        // WHY: listening never started, so there is nothing to stop; that failure was reported when it happened.
        () => undefined,
      );
    };
  }, []);
  const speechReady = eliteIntelSpeechReady(
    useSyncExternalStore(eliteIntel.subscribe, eliteIntel.getSnapshot),
  );
  useEffect(() => {
    if (desktop)
      void command('voice_elite_intel_ready', { ready: speechReady }).catch(speechUnavailable);
  }, [speechReady]);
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
const speechTestKeys = {
  untested: 'eliteIntelSettings.speech.test.untested',
  waiting: 'eliteIntelSettings.speech.test.waiting',
  accepted: 'eliteIntelSettings.speech.test.accepted',
  refused: 'eliteIntelSettings.speech.test.refused',
  unavailable: 'eliteIntelSettings.speech.test.unavailable',
} as const;
export function EliteIntelSettings({ client = eliteIntel }: { client?: EliteIntelClient }) {
  const { t: l10n, i18n } = useTranslation('settings');
  const { applicationLocale } = useLocalization();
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
      setError(localizedErrorText(i18n, e));
    } finally {
      setBusy(false);
    }
  }
  const disabled = busy || !state.loaded;
  return (
    <Panel title="Elite Intel" icon={Plug} className="elite-intel-settings">
      <p>{l10n('eliteIntelSettings.text.letEliteIntel')}</p>
      <label className="elite-intel-enable">
        <input
          type="checkbox"
          checked={state.config.enabled}
          disabled={disabled}
          onChange={(e) => void save({ ...state.config, enabled: e.target.checked })}
        />
        {l10n('eliteIntelSettings.text.enableEliteIntel')}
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
          <Plug size={15} />
          {l10n('eliteIntelSettings.action.connect')}
        </Button>
        <Button
          variant="outline"
          disabled={
            disabled || !state.config.enabled || ['disabled', 'disconnected'].includes(state.phase)
          }
          onClick={() => client.disconnect()}
        >
          {l10n('eliteIntelSettings.action.disconnect')}
        </Button>
      </div>
      <label className="elite-intel-reconnect">
        <input
          type="checkbox"
          checked={state.config.autoReconnect}
          disabled={disabled}
          onChange={(e) => void save({ ...state.config, autoReconnect: e.target.checked })}
        />
        {l10n('eliteIntelSettings.text.reconnectAutomaticallyWhile')}
      </label>
      <p className="subtle">
        {l10n('eliteIntelSettings.text.pageCommandsKeep')}{' '}
        {l10n('eliteIntelSettings.speech.explanation')}
      </p>
      <label className="elite-intel-enable">
        <input
          type="checkbox"
          checked={state.config.hudSpeech}
          disabled={disabled || !state.config.enabled}
          onChange={(event) => void save({ ...state.config, hudSpeech: event.target.checked })}
        />
        {l10n('eliteIntelSettings.speech.speakThrough')}
      </label>
      {state.config.hudSpeech && (
        <div>
          <p className="subtle" role="status">
            {state.phase !== 'connected'
              ? l10n('eliteIntelSettings.speech.untilConnected')
              : state.speechLifecycle
                ? l10n(speechTestKeys[state.speechTestStatus])
                : l10n('eliteIntelSettings.speech.notOffered')}
          </p>
          <Button
            variant="outline"
            disabled={
              disabled || !eliteIntelSpeechReady(state) || state.speechTestStatus === 'waiting'
            }
            onClick={() => {
              const line = {
                text: l10n('eliteIntelSettings.speech.testLine'),
                lang: eliteIntelLanguage(applicationLocale),
              };
              if (!client.testSpeech(line))
                setError(l10n('eliteIntelSettings.speech.testUnavailable'));
              else setError('');
            }}
          >
            {l10n('eliteIntelSettings.speech.testAction')}
          </Button>
          <p className="subtle">{l10n('eliteIntelSettings.speech.historyHint')}</p>
        </div>
      )}
      {state.lastOpened && (
        <p className="subtle">
          {l10n('eliteIntelSettings.text.lastPageOpened')}
          <b>{state.lastOpened}</b>
        </p>
      )}
      <details>
        <summary>{l10n('eliteIntelSettings.text.advancedConnectionSettings')}</summary>
        <p className="subtle">
          FrameShift {applicationVersion}
          {l10n('eliteIntelSettings.text.integrationProtocolProtocol')}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save({ ...state.config, address });
          }}
        >
          <label className="field">
            {l10n('eliteIntelSettings.text.eliteIntelSocket')}
            <input
              aria-label={l10n('eliteIntelSettings.accessible.eliteIntelSocket')}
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
            {l10n('eliteIntelSettings.message.eliteIntelMust', { eliteIntelDefaultAddress })}
          </p>
          <div className="button-row">
            <Button
              type="submit"
              variant="outline"
              disabled={disabled || address === state.config.address}
            >
              {l10n('eliteIntelSettings.action.applyAddress')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={disabled}
              onClick={() => setAddress(eliteIntelDefaultAddress)}
            >
              <RefreshCw size={14} />
              {l10n('eliteIntelSettings.action.useDefault')}
            </Button>
          </div>
        </form>
      </details>
      <details>
        <summary>
          {l10n('eliteIntelSettings.message.availablePages', { length: eliteIntelPages.length })}
        </summary>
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
      <p className="subtle">{l10n('eliteIntelSettings.text.requiresEliteIntel')}</p>
    </Panel>
  );
}
