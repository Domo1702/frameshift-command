import { useTranslation } from 'react-i18next';
import { engineerPortrait, engineerReference, engineerReferenceSource } from '../lib/engineers';
import { conditionCopy, referenceCopy } from '../lib/engineer-planner';
import { useEngineeringCopy } from '../lib/use-engineering-copy';

export function EngineerRequirements({
  name,
  compact = false,
}: {
  name: string;
  compact?: boolean;
}) {
  const { t: l10n } = useTranslation('engineering');
  const reference = engineerReference(name);
  const copy = useEngineeringCopy();
  const source = engineerPortrait(name)?.profile ?? engineerReferenceSource;
  return (
    <section
      className={`engineer-unlock${compact ? ' engineer-unlock-compact' : ''}`}
      aria-label={l10n('engineerRequirements.accessible.unlockRequirementsFor', { name })}
    >
      <h4>{l10n('engineerRequirements.heading.unlock')}</h4>
      {reference ? (
        <>
          <p className="engineer-unlock-action">
            {reference.kind === 'ship' ? l10n('engineerRequirements.text.provide') : ''}
            {copy.text(conditionCopy(reference.unlock))}
          </p>
          <p>
            {l10n('engineerRequirements.text.visit')}
            <strong>{reference.base}</strong> · <strong>{reference.system}</strong>
          </p>
          <details>
            <summary>
              {l10n('engineerRequirements.text.invitationConditions')}
              {reference.referral ? l10n('engineerRequirements.text.referral') : ''}
            </summary>
            <p>{copy.text(referenceCopy(reference.meeting))}</p>
            {reference.referral && (
              <p>
                {l10n('engineerRequirements.message.referralAnotherEngineer', {
                  referral: copy.text(conditionCopy(reference.referral)),
                })}
              </p>
            )}
            {compact && (
              <p className="subtle">{l10n('engineerRequirements.text.partialDeliveriesTask')}</p>
            )}
            {compact && (
              <a href={source} target="_blank" rel="noreferrer">
                {l10n('engineerRequirements.text.viewRequirementsInara')}
              </a>
            )}
          </details>
          {!compact && (
            <p className="subtle">{l10n('engineerRequirements.text.invitationRecordedPartial')}</p>
          )}
        </>
      ) : (
        <p className="muted">{l10n('engineerRequirements.text.unlockRequirementsNot')}</p>
      )}
      {!compact && (
        <a href={source} target="_blank" rel="noreferrer">
          {l10n('engineerRequirements.text.viewRequirementsInara')}
        </a>
      )}
    </section>
  );
}
