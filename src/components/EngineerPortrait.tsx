import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Shield } from 'lucide-react';
import { engineerPortrait } from '../lib/engineers';

export function EngineerPortrait({ name }: { name: string }) {
  const { t: l10n } = useTranslation('engineering');
  const portrait = engineerPortrait(name);
  const [failed, setFailed] = useState<string | null>(null);
  if (!portrait || failed === portrait.local)
    return (
      <span
        className="engineer-portrait engineer-portrait-fallback"
        role="img"
        aria-label={l10n('engineerPortrait.accessible.portraitUnavailableFor', { name })}
      >
        <Shield size={28} aria-hidden="true" />
      </span>
    );
  return (
    <img
      className="engineer-portrait"
      src={portrait.local}
      alt={l10n('engineerPortrait.alt.portrait', { name })}
      width={64}
      height={76}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(portrait.local)}
    />
  );
}
