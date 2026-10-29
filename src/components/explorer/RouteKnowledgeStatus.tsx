import { CircleHelp, Eye, Sparkles } from 'lucide-react';
import type { RouteKnowledge } from '../../lib/route-knowledge';

export function RouteKnowledgeStatus({ status }: { status: RouteKnowledge }) {
  const Icon =
    status.state === 'known' ? Eye : status.state === 'unreported' ? Sparkles : CircleHelp;
  return (
    <span className={`ex-route-knowledge ex-route-${status.state}`} title={status.description}>
      <Icon size={12} aria-hidden="true" />
      {status.label}
    </span>
  );
}
