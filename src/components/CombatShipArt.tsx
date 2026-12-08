import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Ship } from 'lucide-react';
import artwork from '../../data/combat-ship-art.json';
import { shipJournalSymbol, shipName } from '../lib/catalog';
const hulls = new Map(artwork.map((a) => [a.symbol, a]));
export function CombatShipArt({
  symbol,
  schematic = false,
}: {
  symbol: string;
  schematic?: boolean;
}) {
  const hull = shipJournalSymbol(symbol);
  return <HullImage key={`${hull}:${schematic}`} hull={hull} schematic={schematic} />;
}
function HullImage({ hull, schematic }: { hull: string; schematic: boolean }) {
  const { t: l10n } = useTranslation('combat');
  const [failed, setFailed] = useState(0);
  const asset = hulls.get(hull),
    choices = [
      ...new Set(
        schematic
          ? [asset?.schematic, asset?.fallback_schematic]
          : [asset?.cutout, asset?.fallback_cutout],
      ),
    ].filter(Boolean),
    src = choices[failed];
  return (
    <div className={`ops-ship-visual ${schematic ? 'is-schematic' : 'is-cutout'}`}>
      {src ? (
        <img
          src={src}
          alt={`${shipName(hull)} ${schematic ? 'hull schematic' : 'hull illustration'}`}
          decoding="async"
          onError={() => setFailed((v) => v + 1)}
        />
      ) : (
        <div className="ops-ship-unavailable">
          <Ship size={52} aria-hidden />
          <small>{l10n('hullImage.text.hullIllustrationUnavailable')}</small>
        </div>
      )}
    </div>
  );
}
