import React from 'react';
import { createRoot } from 'react-dom/client';
import { NotificationCard } from '../src/components/Notifications';

export const species = [
  'Aleoida Arcus',
  'Bacterium Aurasus',
  'Concha Labiata',
  'Osseus Cornibus',
  'Stratum Paleas',
  'Tussock Albata',
  'Aleoida Coronamus',
  'Bacterium Acies',
  'Concha Aureolas',
  'Osseus Pumice',
  'Stratum Tectonicas',
  'Tussock Capillum',
  'Fungoida Bullarum',
  'Frutexa Acus',
  'Cactoida Vermis',
  'Tubus Cavas',
];
export function renderScan(width: number, count = 6, identified = false) {
  document.body.innerHTML = `<div id="scan-card" class="notification-game-surface ${width === 360 ? 'compact' : width === 520 ? 'large' : 'normal'}"></div>`;
  createRoot(document.getElementById('scan-card')!).render(
    <NotificationCard
      overlay
      event={{
        id: 'scan-test',
        scope: 'synthetic',
        category: 'exobiology',
        severity: 'potential',
        title: 'EXOBIOLOGY · Valuable candidate',
        description: 'FSS/DSS technical details',
        source: 'Live journal',
        sourceId: 'technical-id',
        timestamp: new Date().toISOString(),
        verification: 'predicted',
        dedupKey: 'test',
        system: 'Synthetic Alpha',
        body: 'Synthetic Alpha AB 1 e',
        estimatedValue: { credits: 12860000, basis: 'organic' },
        scanSpecies: {
          body: 'AB 1 e',
          species: species.slice(0, count),
          ...(identified ? { identified: species.slice(0, count) } : {}),
        },
      }}
    />,
  );
}
