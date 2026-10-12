import { engineerPortrait, engineerReference, engineerReferenceSource } from '../lib/engineers';

export function EngineerRequirements({
  name,
  compact = false,
}: {
  name: string;
  compact?: boolean;
}) {
  const reference = engineerReference(name);
  const source = engineerPortrait(name)?.profile ?? engineerReferenceSource;
  return (
    <section
      className={`engineer-unlock${compact ? ' engineer-unlock-compact' : ''}`}
      aria-label={`Unlock requirements for ${name}`}
    >
      <h4>To unlock</h4>
      {reference ? (
        <>
          <p className="engineer-unlock-action">
            {reference.kind === 'ship' ? 'Provide ' : ''}
            {reference.unlock}
          </p>
          <p>
            Visit <strong>{reference.base}</strong> · <strong>{reference.system}</strong>
          </p>
          <details>
            <summary>Invitation conditions{reference.referral ? ' and referral' : ''}</summary>
            <p>{reference.meeting}</p>
            {reference.referral && <p>Referral to another engineer: {reference.referral}</p>}
            {compact && (
              <p className="subtle">
                Partial deliveries and task completion are not confirmed by these records.
              </p>
            )}
            {compact && (
              <a href={source} target="_blank" rel="noreferrer">
                View requirements on Inara
              </a>
            )}
          </details>
          {!compact && (
            <p className="subtle">
              Invitation recorded. Partial deliveries and task completion are not confirmed by these
              records; access updates when the journal reports Unlocked.
            </p>
          )}
        </>
      ) : (
        <p className="muted">
          Unlock requirements are not in the bundled reference. Check this engineer in game or on
          Inara.
        </p>
      )}
      {!compact && (
        <a href={source} target="_blank" rel="noreferrer">
          View requirements on Inara
        </a>
      )}
    </section>
  );
}
