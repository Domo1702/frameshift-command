import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { SurfaceTracker } from './components/SurfaceTracker';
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
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 6 * 60 * 60 * 1000, refetchOnWindowFocus: false },
  },
});
const trackerView = new URLSearchParams(window.location.search).get('view') === 'surface-tracker';
document.documentElement.classList.toggle('surface-tracker-window', trackerView);
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {trackerView ? <SurfaceTracker /> : <App />}
    </QueryClientProvider>
  </React.StrictMode>,
);
