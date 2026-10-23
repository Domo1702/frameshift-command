import type { ReactNode } from 'react';
import { Orbit, Info, Copy } from 'lucide-react';
import { useState } from 'react';
import { LocationArtwork } from '../LocationArtwork';
import { systemArtwork } from '../../lib/system-intelligence';
import { known, text } from '../../lib/explorer';
import type { JournalRecord } from '../../lib/types';
export function ExplorerPanel({
  title,
  children,
  actions,
  className = '',
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`ex-panel ${className}`}>
      <header>
        <h2>
          <Orbit size={18} />
          {title}
        </h2>
        {actions}
      </header>
      <div className="ex-panel-content">{children}</div>
    </section>
  );
}
export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="ex-fact">
      <span>{label}</span>
      <strong>{value ?? 'Unknown'}</strong>
    </div>
  );
}
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="ex-note">
      <Info size={14} />
      <span>{children}</span>
    </p>
  );
}
export function BodyArt({ body }: { body?: JournalRecord }) {
  const kind = text(body?.PlanetClass).toLowerCase();
  const src = body?.StarType
    ? `/art/console/system-${['M', 'K', 'L', 'T', 'Y'].includes(body.StarType) ? 'orange-dwarf' : 'blue-white'}.webp`
    : kind
      ? `/art/console/system-${kind.includes('gas giant') ? 'ringed-giant' : kind.includes('ice') || kind.includes('icy') ? 'ice-nebula' : kind.includes('water') || kind.includes('earth') ? 'dark-atmosphere' : 'rocky-worlds'}.webp`
      : systemArtwork(text(body?.body || body?.name) || 'Unknown');
  return <LocationArtwork src={src} />;
}
export function Status({ children, kind = 'info' }: { children: ReactNode; kind?: string }) {
  return <span className={`ex-badge ex-${kind}`}>{children}</span>;
}
export function CopyText({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [state, setState] = useState('');
  return (
    <>
      <button
        disabled={!value}
        aria-label={`${label} ${value}`}
        onClick={() =>
          void navigator.clipboard
            .writeText(value)
            .then(() => setState('Copied'))
            .catch(() => setState('Copy unavailable — select text and use Ctrl+C'))
        }
      >
        <Copy size={14} />
        {state === 'Copied' ? 'Copied' : label}
      </button>
      {state && (
        <span role="status" className={state === 'Copied' ? 'sr-only' : 'ex-error'}>
          {state}
        </span>
      )}
    </>
  );
}
export function MiniProgress({ value, max }: { value: number; max: number }) {
  return (
    <progress
      value={value}
      max={Math.max(1, max)}
      aria-label={`${known(value)} of ${known(max)}`}
    />
  );
}
