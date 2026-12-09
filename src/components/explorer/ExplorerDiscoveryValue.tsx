import { useTranslation } from 'react-i18next';
import './explorer-overlay.css';
import { displayLocale } from '../../lib/utils';
export type DiscoveryValue = { credits: number; basis: 'organic' | 'cartographic' };

export function ExplorerDiscoveryValue({ value }: { value?: DiscoveryValue }) {
  const { t: l10n } = useTranslation('exploration');
  return (
    <strong
      className="ex-discovery-value"
      title={
        value
          ? l10n('explorerDiscoveryValue.title.estimatedBasePayout')
          : l10n('explorerDiscoveryValue.title.insufficientIdentifiedDiscovery')
      }
    >
      {value
        ? l10n('explorerDiscoveryValue.text.estBaseCr', {
            value: value.credits.toLocaleString(displayLocale()),
          })
        : l10n('explorerDiscoveryValue.text.estimatedValueUnknown')}
    </strong>
  );
}
