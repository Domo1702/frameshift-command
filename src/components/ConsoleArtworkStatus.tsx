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
      setError('Snapshot refresh unavailable');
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
          l10n('consoleArtworkStatus.text.oneAiGenerated', {
            kind,
            value: kind === 'system' ? ' (rotates on system arrival)' : ' (rotates)',
          })}
      </span>
      <button
        aria-label={l10n('consoleArtworkStatus.accessible.refreshJournalSnapshot', { kind })}
        disabled={busy}
        onClick={() => void refresh()}
      >
        <RefreshCw size={16} aria-hidden="true" />
      </button>
    </span>
  );
}
