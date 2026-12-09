import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { Activity, TriangleAlert, type Ship } from 'lucide-react';
import { localizedText } from '../../lib/localized-text';
import type { CockpitWarning, OperationSession } from '../../lib/operations';
import { useCockpitFormat } from '../../lib/use-cockpit-text';
import { formatNumber as number } from '../../lib/utils';
import { CombatPanelTools } from '../CombatPanelLayout';

/** A cockpit panel: a titled region with the panel tools in its header. */
export function Card({
  title,
  icon: Icon = Activity,
  children,
  className = '',
  detail,
}: {
  title: string;
  icon?: typeof Ship;
  children: ReactNode;
  className?: string;
  detail?: ReactNode;
}) {
  return (
    <section className={`ops-card ${className}`} aria-label={title}>
      <header>
        <h2>
          <Icon size={19} aria-hidden="true" />
          {title}
        </h2>
        {detail}
        <CombatPanelTools />
      </header>
      {children}
    </section>
  );
}
export function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="ops-metric">
      <small>{label}</small>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
export function Meter({
  label,
  value,
  max = 100,
  unit = '%',
  tone = 'cyan',
}: {
  label: string;
  value: number | null;
  max?: number;
  unit?: string;
  tone?: string;
}) {
  const { t: l10n } = useTranslation('combat');
  return (
    <div className={`ops-meter ${tone}`}>
      <div>
        <span>{label}</span>
        <strong>
          {value === null ? l10n('meter.text.unavailable') : `${number(value)}${unit}`}
        </strong>
      </div>
      {value !== null && max > 0 && (
        <progress aria-label={label} value={Math.min(value, max)} max={max} />
      )}
    </div>
  );
}
/** How long a session has run, as `hh:mm:ss`. */
export function Duration({ session, now }: { session: OperationSession; now: number }) {
  const { t: l10n } = useTranslation('combat');
  if (!session.started) return <>{l10n('duration.text.inactive')}</>;
  const sec = Math.max(
    0,
    Math.floor(
      ((session.ended ? Date.parse(session.ended) : now) - Date.parse(session.started)) / 1000,
    ),
  );
  return (
    <>
      {[Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
        .map((n) => String(n).padStart(2, '0'))
        .join(':')}
    </>
  );
}
/** The cockpit's banner for a live or recently recorded warning. */
export function WarningBanner({ warning }: { warning: CockpitWarning }) {
  const { i18n } = useTranslation('combat');
  const { observed } = useCockpitFormat();
  return (
    <div className={`ops-warning ${warning.critical ? 'critical' : ''}`} role="status">
      <TriangleAlert />
      <strong>{localizedText(i18n, { key: warning.titleKey })}</strong>
      <span>
        {localizedText(i18n, {
          key: warning.detailKey,
          values: warning.at ? { time: observed(warning.at) } : {},
        })}
      </span>
    </div>
  );
}
