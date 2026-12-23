import { useTranslation } from 'react-i18next';
import type { Commander } from '../../lib/types';
import { useMiningView } from '../../lib/use-mining-view';
import { MiningOperations } from '../MiningOperations';
import { OperationsCockpit } from '../OperationsCockpit';

type WorkspaceProps = { c?: Commander | undefined; demo: boolean; enabled: boolean };

/** The Mining page: the live mining cockpit, or mining locations and searches, as the commander last chose. */
export function MiningWorkspace({ c, demo, enabled }: WorkspaceProps) {
  const { t: l10n } = useTranslation('combat');
  const scope = `${demo ? 'replay' : 'live'}:${c?.id ?? 'none'}`;
  const { view, choose, error } = useMiningView(
    scope,
    c?.operations?.prospector ? 'Live Mining' : 'Locations',
  );
  return (
    <>
      <nav
        className="ops-tabs ops-workspace-tabs"
        aria-label={l10n('miningWorkspace.accessible.miningWorkspace')}
      >
        <button aria-pressed={view === 'Live Mining'} onClick={() => choose('Live Mining')}>
          {l10n('miningWorkspace.action.liveMining')}
        </button>
        <button aria-pressed={view === 'Locations'} onClick={() => choose('Locations')}>
          {l10n('miningWorkspace.action.locationsSearches')}
        </button>
      </nav>
      {error && (
        <p role="alert">
          {error === 'load'
            ? l10n('miningWorkspace.message.viewLoadFailed')
            : l10n('miningWorkspace.message.viewSaveFailed')}
        </p>
      )}
      {view === 'Live Mining' ? (
        <OperationsCockpit c={c} demo={demo} kind="mining" />
      ) : (
        <MiningOperations c={c} demo={demo} enabled={enabled} />
      )}
    </>
  );
}
