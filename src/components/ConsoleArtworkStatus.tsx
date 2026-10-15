import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { command } from '../lib/bridge';
import { useApp } from '../lib/store';
import type { Snapshot } from '../lib/types';

export function ConsoleArtworkStatus({ kind }: { kind: 'system' | 'station' }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const snapshot = await command<Snapshot>('get_snapshot');
      useApp.setState({ snapshot });
    } catch {
      setError('Snapshot refresh unavailable');
    } finally {
      setBusy(false);
    }
  }
  return (
    <span
      className="reference-artwork-status"
      title={
        error ||
        'Thematic illustration, not an exact depiction of this location. Artwork remains stable until the location changes.'
      }
    >
      <span>
        {error ||
          `One of 10 AI-generated ${kind} artworks${kind === 'system' ? ' (rotates on system arrival)' : ' (rotates)'}`}
      </span>
      <button
        aria-label={`Refresh ${kind} journal snapshot`}
        disabled={busy}
        onClick={() => void refresh()}
      >
        <RefreshCw size={16} aria-hidden="true" />
      </button>
    </span>
  );
}
