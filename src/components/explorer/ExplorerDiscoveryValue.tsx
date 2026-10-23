import './explorer-overlay.css';
export type DiscoveryValue = { credits: number; basis: 'organic' | 'cartographic' };

export function ExplorerDiscoveryValue({ value }: { value?: DiscoveryValue }) {
  return (
    <strong
      className="ex-discovery-value"
      title={
        value
          ? 'Estimated base payout; discovery bonuses excluded. Credits are earned only after selling the data.'
          : 'Insufficient identified discovery data for a supported value estimate.'
      }
    >
      {value ? `Est. base: ${value.credits.toLocaleString()} Cr` : 'Estimated value: Unknown'}
    </strong>
  );
}
