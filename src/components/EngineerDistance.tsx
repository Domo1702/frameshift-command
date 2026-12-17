import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import { formatNumber } from '../lib/utils';
export function EngineerDistance({
  distance,
  system,
}: {
  distance: number | null;
  system?: string;
}) {
  const { t: l10n } = useTranslation('engineering');
  return (
    <span className="engineer-distance" title={l10n('engineerDistance.title.straightLineSystem')}>
      <MapPin size={12} aria-hidden="true" />
      <span>
        {distance == null
          ? l10n('engineerDistance.text.distanceUnavailable')
          : l10n('engineerDistance.text.ly', { distance: formatNumber(distance) })}
        {system ? ` · ${system}` : ''}
      </span>
    </span>
  );
}
