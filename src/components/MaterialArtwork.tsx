import { useState } from 'react';
import { Boxes, Database, Gem, Wrench } from 'lucide-react';
import { materialArtwork } from '../lib/material-artwork';

/** Decorative: the adjacent material name remains the accessible label. */
export function MaterialArtwork({
  symbol,
  category,
  className = '',
  eager = false,
}: {
  symbol: string;
  category?: string;
  className?: string;
  eager?: boolean;
}) {
  const src = materialArtwork(symbol);
  const [failed, setFailed] = useState<string>();
  const Fallback =
    category === 'Raw'
      ? Gem
      : category === 'Manufactured'
        ? Wrench
        : category === 'Encoded'
          ? Database
          : Boxes;
  return (
    <span className={`material-artwork ${className}`} aria-hidden="true" data-material={symbol}>
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          width={256}
          height={256}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onError={() => setFailed(src)}
        />
      ) : (
        <Fallback />
      )}
    </span>
  );
}
