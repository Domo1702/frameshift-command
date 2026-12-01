import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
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
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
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
  </React.StrictMode>,
);
