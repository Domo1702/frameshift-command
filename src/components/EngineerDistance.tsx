import { MapPin } from 'lucide-react';
import { formatNumber } from '../lib/utils';
export function EngineerDistance({
  distance,
  system,
}: {
  distance: number | null;
  system?: string;
}) {
  return (
    <span
      className="engineer-distance"
      title="Straight-line system distance from your current journal position; not a jump route or station arrival distance."
    >
      <MapPin size={12} aria-hidden="true" />
      <span>
        {distance == null ? 'Distance unavailable' : `${formatNumber(distance)} LY`}
        {system ? ` · ${system}` : ''}
      </span>
    </span>
  );
}
