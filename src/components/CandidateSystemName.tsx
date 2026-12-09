import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { Button } from './ui/button';

/** A system's name with a button that copies it to the clipboard. */
export function CandidateSystemName({
  name,
  compact = false,
  showName = true,
  heading = false,
  label,
}: {
  name: string;
  compact?: boolean;
  showName?: boolean;
  heading?: boolean;
  label?: string;
}) {
  const { t: l10n } = useTranslation('exploration');
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');
  async function copy() {
    setStatus('copying');
    try {
      await navigator.clipboard.writeText(name);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }
  return (
    <>
      <div className="hge-system-name">
        {showName && (heading ? <h3>{name}</h3> : <span>{name}</span>)}
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={l10n('candidateSystemName.accessible.copySystem', { name })}
          title={l10n('candidateSystemName.title.copySystemName')}
          disabled={!name.trim() || status === 'copying'}
          onClick={() => void copy()}
        >
          {status === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {status === 'copied'
            ? l10n('candidateSystemName.action.copied')
            : (label ?? l10n('copyText.action.copy'))}
        </Button>
      </div>
      {status === 'copied' && (
        <small role="status" className={compact ? 'sr-only' : undefined}>
          {l10n('candidateSystemName.text.systemNameCopied')}
        </small>
      )}
      {status === 'failed' && (
        <small role="alert" className="error-line">
          {l10n('candidateSystemName.text.clipboardUnavailableSelect')}
        </small>
      )}
    </>
  );
}
