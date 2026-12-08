import { createRoot, type Root } from 'react-dom/client';
import { NotificationCard } from '../src/components/Notifications';
import type { NotificationEvent } from '../src/lib/notification-core';

let root: Root;
export function renderCard(size: string, mining: boolean, localized = false) {
  if (!root) {
    const mount = document.createElement('div');
    mount.id = 'compact-overlay-test';
    Object.assign(mount.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2000',
      background: '#050e16',
    });
    document.body.append(mount);
    root = createRoot(mount);
  }
  const event: NotificationEvent = {
    id: 'compact',
    scope: 'live:QA:Live',
    category: mining ? 'mining' : 'exobiology',
    severity: 'potential',
    title: mining ? 'Pristine mining hotspots confirmed' : 'EXOBIOLOGY · Valuable candidate',
    system: 'Synthetic Alpha',
    body: 'Synthetic Alpha 1',
    description: mining
      ? 'Pristine mining hotspots reported in this system. Check the dashboard for all resources.'
      : 'Stratum Tectonicas · Predicted · verify on surface',
    source: 'Live journal',
    sourceId: 'compact',
    verification: 'journal',
    timestamp: new Date().toISOString(),
    dedupKey: 'compact',
    ...(localized && {
      localizedCopy: {
        title: 'events.miningDetected' as const,
        detail: { key: 'events.miningSummary' as const, values: { hotspots: 3, rings: 2 } },
      },
    }),
    ...(mining
      ? {
          miningFindings: [
            {
              material: 'Platinum',
              count: 2,
              ring: 'Synthetic Alpha 1 A Ring',
              pristine: true,
              source: 'journal',
            },
            {
              material: 'Painite',
              count: 1,
              ring: 'Synthetic Alpha 1 B Ring',
              pristine: true,
              source: 'journal',
            },
          ],
        }
      : { estimatedValue: { credits: 19010800, basis: 'organic' } }),
  };
  root.render(
    <div className={`notification-game-surface ${size}`}>
      <NotificationCard event={event} overlay />
    </div>,
  );
}
