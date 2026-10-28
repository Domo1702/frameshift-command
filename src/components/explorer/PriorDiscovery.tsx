import { CircleHelp, Eye, Sparkles } from 'lucide-react';
import type { JournalRecord } from '../../lib/types';

export function priorDiscovery(body?: JournalRecord) {
  return body?.WasDiscovered === true
    ? 'Previously discovered'
    : body?.WasDiscovered === false
      ? 'Not previously discovered'
      : 'Prior discovery unknown';
}

/** Prior discovery by anyone, distinct from this Commander's scan/mapping progress. */
export function PriorDiscovery({
  body,
  label = false,
  context,
}: {
  body?: JournalRecord;
  label?: boolean | 'compact';
  context?: string;
}) {
  const text = priorDiscovery(body);
  const visibleText =
    label === 'compact'
      ? body?.WasDiscovered === true
        ? 'Known'
        : body?.WasDiscovered === false
          ? 'New'
          : 'Unknown'
      : text;
  const description = context ? `${context}: ${text}` : text;
  const Icon =
    body?.WasDiscovered === true ? Eye : body?.WasDiscovered === false ? Sparkles : CircleHelp;
  return (
    <span
      className={`ex-prior-discovery ${body?.WasDiscovered === false ? 'new' : ''}`}
      aria-label={description}
      title={`${description}. ${body?.WasDiscovered === false ? 'Journal reported undiscovered when scanned; first-discovery credit is determined on sale.' : body?.WasDiscovered === true ? 'Already discovered when scanned; the journal does not identify who discovered it.' : 'No journal discovery flag is available. An unvisited waypoint is not proof of an undiscovered planet.'}`}
    >
      <Icon size={14} aria-hidden="true" />
      {label && <span>{visibleText}</span>}
    </span>
  );
}
