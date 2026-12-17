import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Flag } from 'lucide-react';
import { powerPortrait } from '../../lib/powerplay-portraits';

export function PowerPortrait({ power }: { power?: string | null }) {
  const { t: l10n } = useTranslation('powerplay');
  const portrait = powerPortrait(power);
  const [failed, setFailed] = useState<string>();
  const available = portrait && failed !== portrait.local;
  return (
    <div
      className={`pp-power-emblem${available ? ' pp-power-portrait' : ''}`}
      role={available ? undefined : 'img'}
      aria-label={available ? undefined : l10n('powerPortrait.accessible.powerPortraitUnavailable')}
    >
      {available ? (
        <img
          src={portrait.local}
          alt={l10n('powerPortrait.alt.portrait', { name: String(portrait.name) })}
          width={105}
          height={140}
          decoding="async"
          onError={() => setFailed(portrait.local)}
        />
      ) : (
        <Flag size={66} aria-hidden="true" />
      )}
    </div>
  );
}
