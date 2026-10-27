import { useState } from 'react';
import { Flag } from 'lucide-react';
import { powerPortrait } from '../../lib/powerplay-portraits';

export function PowerPortrait({ power }: { power?: string | null }) {
  const portrait = powerPortrait(power);
  const [failed, setFailed] = useState<string>();
  const available = portrait && failed !== portrait.local;
  return (
    <div
      className={`pp-power-emblem${available ? ' pp-power-portrait' : ''}`}
      role={available ? undefined : 'img'}
      aria-label={available ? undefined : 'Power portrait unavailable'}
    >
      {available ? (
        <img
          src={portrait.local}
          alt={`${portrait.name} portrait`}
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
