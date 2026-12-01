import type { Commander, ProviderResult } from '../lib/types';
import { formatTime } from '../lib/utils';
import { MiningWorkspace } from './OperationsCockpit';
import { HgeOperations } from './HgeOperations';
import { systemScope } from '../lib/system-workspace';
export function Source({ result }: { result: ProviderResult }) {
  return (
    <div className="provider-source">
      <span className="evidence">
        {result.classification === 'CACHED' ? 'Cached community data' : 'Community reported'}
      </span>
      <span>
        {result.provider} · Retrieved {formatTime(result.retrieved_at)}
      </span>
      <span>Cache expiry {formatTime(result.expires_at)}</span>
      {result.warning && <p>{result.warning}</p>}
    </div>
  );
}
export function Hge({
  c,
  demo,
  spanshEnabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
  spanshEnabled: boolean;
}) {
  return <HgeOperations key={systemScope(c, demo)} c={c} demo={demo} enabled={spanshEnabled} />;
}
export function Mining({
  c,
  demo,
  spanshEnabled,
}: {
  c?: Commander;
  demo: boolean;
  spanshEnabled: boolean;
}) {
  return (
    <MiningWorkspace key={`${c?.id ?? 'none'}:${demo}`} c={c} demo={demo} enabled={spanshEnabled} />
  );
}
