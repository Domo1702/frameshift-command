import React from 'react';
import { createRoot } from 'react-dom/client';
import { NotificationCard } from '../src/components/Notifications';

export function renderSample(width: number) {
  document.body.innerHTML = `<div id="card" class="notification-game-surface ${width === 360 ? 'compact' : width === 520 ? 'large' : 'normal'}"></div>`;
  createRoot(document.getElementById('card')!).render(
    <NotificationCard
      overlay
      event={{
        id: 'test',
        scope: 'synthetic',
        category: 'exobiology',
        severity: 'info',
        title: 'Genetic sample recorded',
        description: 'Synthetic test',
        source: 'Synthetic journal',
        sourceId: 'test',
        timestamp: new Date().toISOString(),
        verification: 'test',
        dedupKey: 'test',
        test: true,
        sampleCollection: {
          name: 'Stratum Tectonicas — Emerald',
          progress: 2,
          complete: false,
          separationMetres: 500,
        },
        estimatedValue: { credits: 19010800, basis: 'organic' },
        body: 'Synthetic Alpha 1',
      }}
    />,
  );
}
