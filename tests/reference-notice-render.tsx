import { createRoot, type Root } from 'react-dom/client';
import { NotificationCard } from '../src/components/Notifications';
import type { NotificationEvent } from '../src/lib/notification-core';
let root: Root;
export function renderExamples() {
  let mount = document.getElementById('reference-notifications');
  if (!mount) {
    mount = document.createElement('div');
    mount.id = 'reference-notifications';
    document.body.append(mount);
    root = createRoot(mount);
  }
  Object.assign(mount.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '3000',
    background: '#0a1012',
    overflow: 'auto',
    padding: '28px',
    boxSizing: 'border-box',
  });
  const base: NotificationEvent = {
    id: 'synthetic',
    scope: 'live:QA',
    category: 'exobiology',
    title: 'Biological signals detected',
    description: '1 biological signal · 2 species possibilities',
    system: 'Synthetic Survey',
    body: 'Synthetic Survey A 2',
    source: 'Synthetic journal',
    sourceId: 'example',
    verification: 'predicted',
    severity: 'potential',
    timestamp: new Date().toISOString(),
    dedupKey: 'example',
  };
  const events: NotificationEvent[] = [
    { ...base, id: 'exo-predicted' },
    {
      ...base,
      id: 'exo-confirmed',
      verification: 'journal',
      sampleCollection: {
        name: 'Stratum Tectonicas — Emerald',
        progress: 1,
        complete: false,
        separationMetres: 500,
      },
      estimatedValue: { basis: 'organic', credits: 19010800 },
    },
    {
      ...base,
      id: 'mining-predicted',
      category: 'mining',
      title: 'Reported mining opportunity',
      description: 'Platinum · Pristine reserves unverified',
      verification: 'community',
    },
    {
      ...base,
      id: 'mining-confirmed',
      category: 'mining',
      title: 'Pristine mining hotspot',
      description: '',
      verification: 'journal',
      miningFindings: [
        {
          ring: 'Synthetic Survey A 2 A Ring',
          material: 'Platinum',
          count: 2,
          pristine: true,
          source: 'journal',
        },
      ],
    },
    {
      ...base,
      id: 'hge-predicted',
      category: 'hge',
      title: 'Potential HGE materials',
      description: 'Imperial Shielding · Matching faction conditions',
    },
    {
      ...base,
      id: 'hge-confirmed',
      category: 'hge',
      title: 'High Grade Emissions',
      body: undefined,
      description: 'Signal confirmed',
      verification: 'journal',
      hgeSignals: { active: 1, expiresAt: Date.now() + 1470000 },
    },
  ];
  root.render(
    <>
      <h1 style={{ color: '#fff', fontSize: '24px', margin: '0 0 8px' }}>
        FrameShift Command · Option 01
      </h1>
      <p style={{ color: '#b5c9c1', margin: '0 0 24px' }}>
        Actual application components · synthetic examples · lighter predicted / darker confirmed
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2,minmax(0,1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {events.map((event) => (
          <NotificationCard key={event.id} event={event} overlay />
        ))}
      </div>
    </>,
  );
}
