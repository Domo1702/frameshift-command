import { useTranslation } from 'react-i18next';
import { CircleHelp, Eye, Sparkles } from 'lucide-react';
import { localizedText } from '../../lib/localized-text';
import type { RouteKnowledge } from '../../lib/route-knowledge';

export function RouteKnowledgeStatus({ status }: { status: RouteKnowledge }) {
  const { i18n } = useTranslation();
  const Icon =
    status.state === 'known' ? Eye : status.state === 'unreported' ? Sparkles : CircleHelp;
  return (
    <span
      className={`ex-route-knowledge ex-route-${status.state}`}
      title={localizedText(i18n, status.descriptionText)}
    >
      <Icon size={12} aria-hidden="true" />
      {localizedText(i18n, status.labelText)}
    </span>
  );
}
