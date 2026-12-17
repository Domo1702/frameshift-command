import { useTranslation } from 'react-i18next';
import './explorer-overlay.css';
import { useDisplayFormat } from '../../localization/use-display-format';
export type DiscoveryValue = { credits: number; basis: 'organic' | 'cartographic' };

export function ExplorerDiscoveryValue({ value }: { value?: DiscoveryValue }) {
  const { t: l10n } = useTranslation('exploration');
  const { integer } = useDisplayFormat();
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
            value: integer(value.credits),
          })
        : l10n('explorerDiscoveryValue.text.estimatedValueUnknown')}
    </strong>
  );
}
