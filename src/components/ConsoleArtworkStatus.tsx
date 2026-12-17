import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { refreshSnapshot } from '../lib/bridge';
import { useApp } from '../lib/store';

export function ConsoleArtworkStatus({ kind }: { kind: 'system' | 'station' }) {
  const { t: l10n } = useTranslation('dashboard');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const snapshot = await refreshSnapshot();
      useApp.setState({ snapshot });
    } catch {
      setError(l10n('consoleArtworkStatus.text.refreshUnavailable'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <span
      className="reference-artwork-status"
      title={error || l10n('consoleArtworkStatus.title.thematicIllustrationNot')}
    >
      <span>
        {error ||
          (kind === 'system'
            ? l10n('consoleArtworkStatus.text.systemArtwork')
            : l10n('consoleArtworkStatus.text.stationArtwork'))}
      </span>
      <button
        aria-label={
          kind === 'system'
            ? l10n('consoleArtworkStatus.accessible.refreshSystemSnapshot')
            : l10n('consoleArtworkStatus.accessible.refreshStationSnapshot')
        }
        disabled={busy}
        onClick={() => void refresh()}
      >
        <RefreshCw size={16} aria-hidden="true" />
      </button>
    </span>
  );
}
