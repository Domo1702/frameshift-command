import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import { localization } from './localization/session';
import { translator } from './localization/i18n';
import { App } from './App';
import { loadSettings, useSettingsStorage } from './lib/settings-storage';
import { failureText } from './lib/localized-text';
import { useApp } from './lib/store';
import { useExplorerWorkspace } from './lib/explorer-workspace';
import { useHgeWorkspace } from './lib/hge-workspace';
import { useMiningWorkspace } from './lib/mining-console';
import { useShipsStudio } from './lib/ships-studio';
import { useSystemWorkspace } from './lib/system-workspace';
import { SurfaceTracker } from './components/SurfaceTracker';
import { ExobiologyTracker } from './components/explorer/ExobiologyTracker';
import { NotificationGameOverlay } from './components/Notifications';
import { CarrierOverlay } from './components/FleetCarrier';
import { NavigationOverlay } from './components/NavigationOverlay';
import './styles.css';
import './command.css';
import './dashboard.css';
import './console.css';
import './reference-console.css';
import './arrival-history.css';
import './engineering.css';
import './materials.css';
import './commodities.css';
import './navigation.css';
import './navigation-workspace.css';
import './polish.css';
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 6 * 60 * 60 * 1000, refetchOnWindowFocus: false },
  },
});
const view = new URLSearchParams(window.location.search).get('view');
const trackerView = view === 'surface-tracker' || view === 'exobiology-tracker';
const overlayView =
  trackerView ||
  view === 'navigation-overlay' ||
  view === 'carrier-overlay' ||
  view === 'notification-overlay';
document.documentElement.classList.toggle('carrier-overlay-window', view === 'carrier-overlay');
document.documentElement.classList.toggle(
  'navigation-overlay-window',
  view === 'navigation-overlay',
);
document.documentElement.classList.toggle('surface-tracker-window', trackerView);
document.documentElement.classList.toggle(
  'explorer-overlay-window',
  view === 'notification-overlay',
);
const pseudo =
  import.meta.env.DEV && new URLSearchParams(location.search).get('pseudoLocale') === '1';
const settings = loadSettings()
  .then(() =>
    Promise.all(
      [
        useApp,
        useExplorerWorkspace,
        useHgeWorkspace,
        useMiningWorkspace,
        useShipsStudio,
        useSystemWorkspace,
      ].map((store) => Promise.resolve(store.persist.rehydrate())),
    ),
  )
  .catch((e) =>
    useSettingsStorage.setState({
      error: failureText(translator.engine, 'errors:storage.settingsLoad', e),
    }),
  )
  .finally(() => useSettingsStorage.setState({ hydrated: true }));
const language = localization.start(pseudo).catch(() => {
  console.warn('Could not initialize localization');
});
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) localization.stop();
});

// The main shell needs only its bundled translations. Overlays can wait for their saved settings.
void (overlayView ? Promise.all([settings, language]) : localization.prepare(pseudo)).then(() => {
  const root = document.getElementById('root');
  if (!root) throw new Error('index.html has no #root element');
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <I18nextProvider i18n={translator.engine}>
        <QueryClientProvider client={queryClient}>
          {view === 'navigation-overlay' ? (
            <NavigationOverlay />
          ) : view === 'carrier-overlay' ? (
            <CarrierOverlay />
          ) : view === 'notification-overlay' ? (
            <NotificationGameOverlay />
          ) : view === 'exobiology-tracker' ? (
            <ExobiologyTracker />
          ) : trackerView ? (
            <SurfaceTracker />
          ) : (
            <App />
          )}
        </QueryClientProvider>
      </I18nextProvider>
    </React.StrictMode>,
  );
});
