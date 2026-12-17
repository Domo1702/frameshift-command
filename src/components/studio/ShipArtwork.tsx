import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Ship } from 'lucide-react';
import { shipArtwork } from '../../lib/ship-artwork';
import { shipPhoto } from '../../lib/ship-photos';
import { shipName, shipJournalSymbol } from '../../lib/catalog';

const illustrations = new Set(
  Object.keys(import.meta.glob('/public/ships/*.svg')).map((p) =>
    p.slice(p.lastIndexOf('/') + 1).replace('.svg', ''),
  ),
);
export function ShipArtwork({ symbol, className = '' }: { symbol: string; className?: string }) {
  return <Artwork key={symbol} symbol={shipJournalSymbol(symbol)} className={className} />;
}
function Artwork({ symbol, className }: { symbol: string; className: string }) {
  const { t: l10n } = useTranslation('commander');
  const [failed, setFailed] = useState(0);
  const choices = [
    shipArtwork(symbol)?.local,
    shipPhoto(symbol)?.local,
    illustrations.has(symbol) ? `/ships/${symbol}.svg` : undefined,
  ].filter((s): s is string => !!s);
  const src = choices[failed];
  return src ? (
    <img
      className={`studio-ship-art ${className}`}
      src={src}
      alt={l10n('artwork.alt.artwork', { symbol: String(shipName(symbol)) })}
      onError={() => setFailed((n) => n + 1)}
    />
  ) : (
    <div
      className={`studio-art-missing ${className}`}
      aria-label={l10n('artwork.accessible.neutralShipSilhouette')}
    >
      <Ship size={64} aria-hidden="true" />
      <small>{l10n('artwork.text.shipArtworkUnavailable')}</small>
    </div>
  );
}
