import { useTranslation } from 'react-i18next';
import type { Commander, ProviderResult } from '../lib/types';
import { formatTime } from '../lib/utils';
import { MiningWorkspace } from './operations/MiningWorkspace';
import { HgeOperations } from './HgeOperations';
import { systemScope } from '../lib/system-workspace';
export function Source({ result }: { result: ProviderResult }) {
  const { t: l10n } = useTranslation('common');
  return (
    <div className="provider-source">
      <span className="evidence">
        {result.classification === 'CACHED'
          ? l10n('source.text.cachedCommunityData')
          : l10n('source.text.communityReported')}
      </span>
      <span>
        {l10n('source.message.retrieved', {
          provider: result.provider,
          value2: formatTime(result.retrieved_at),
        })}
      </span>
      <span>{l10n('source.message.cacheExpiry', { value: formatTime(result.expires_at) })}</span>
      {result.warning && <p>{result.warning}</p>}
    </div>
  );
}
export function Hge({
  c,
  demo,
  spanshEnabled,
}: {
  c?: Commander | undefined;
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
  c?: Commander | undefined;
  demo: boolean;
  spanshEnabled: boolean;
}) {
  return (
    <MiningWorkspace key={`${c?.id ?? 'none'}:${demo}`} c={c} demo={demo} enabled={spanshEnabled} />
  );
}
