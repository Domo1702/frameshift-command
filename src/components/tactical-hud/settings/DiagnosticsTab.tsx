import { useTranslation } from 'react-i18next';
import { desktop } from '../../../lib/bridge';
import { capabilityClassText, capabilityFieldText } from '../../../lib/tactical-hud/copy';
import type { AlertId } from '../../../lib/tactical-hud/simulation';
import { download } from '../../../lib/utils';
import { Button } from '../../ui/button';
import { ProductionReadout, RendererReadout } from './DiagnosticsReadouts';
import { JournalReplay } from './JournalReplay';
import { SimulationControls } from './SimulationControls';
import type { SupportReport } from './use-support-report';

/** Troubleshooting, live telemetry and renderer diagnostics, the support report and the demonstration controls. */
export function DiagnosticsTab({
  report,
  alert,
  setAlert,
}: {
  report: SupportReport;
  alert: AlertId;
  setAlert: (alert: AlertId) => void;
}) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <>
      <TroubleshootingGuide />
      <h3>{l10n('tacticalHudSettings.heading.productionTelemetry')}</h3>
      <ProductionReadout />
      <SupportReportControls report={report} />
      {desktop && <JournalReplay />}
      <h3>{l10n('tacticalHudSettings.heading.rendererDiagnostics')}</h3>
      <RendererReadout />
      <SimulationControls alert={alert} setAlert={setAlert} />
    </>
  );
}

function TroubleshootingGuide() {
  const { t: l10n } = useTranslation('overlay');
  return (
    <details className="tactical-hud-setup">
      <summary>{l10n('tacticalHudSettings.text.compatibilityTroubleshooting')}</summary>
      <ul>
        <li>{l10n('tacticalHudSettings.text.forMissingInactive')}</li>
        <li>{l10n('tacticalHudSettings.text.forDisconnectedTelemetry')}</li>
        <li>{l10n('tacticalHudSettings.text.linuxUseX11')}</li>
        <li>{l10n('tacticalHudSettings.text.forSteamvrStatus')}</li>
        <li>{l10n('tacticalHudSettings.text.emergencyHideActive')}</li>
      </ul>
    </details>
  );
}

function SupportReportControls({ report }: { report: SupportReport }) {
  const { t: l10n } = useTranslation('overlay');
  const { capabilities, message, toggleReport, toggleCapabilities } = report;
  return (
    <>
      <div className="tactical-hud-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!desktop || report.refreshing}
          onClick={toggleReport}
        >
          {report.report
            ? l10n('tacticalHudSettings.action.closeSupportReport')
            : l10n('tacticalHudSettings.action.reviewSupportReport')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!desktop || report.refreshing}
          onClick={() => void report.refresh()}
        >
          {l10n('tacticalHudSettings.action.refreshDiagnostics')}
        </Button>
        <Button size="sm" variant="outline" disabled={!desktop} onClick={toggleCapabilities}>
          {capabilities.length
            ? l10n('tacticalHudSettings.action.hideCapabilities')
            : l10n('tacticalHudSettings.action.showCapabilities')}
        </Button>
      </div>
      {report.report && <ReportJson data={report.report.data} />}
      {message && (
        <p className="tactical-hud-error" role="alert">
          {message}
        </p>
      )}
      {!!capabilities.length && (
        <ul className="tactical-hud-history">
          {capabilities.map((item) => (
            // The source column names journal events and files; it stays in the support report.
            <li key={item.field}>
              {capabilityFieldText(item.field)}{' '}
              <span>
                {capabilityClassText(item.classification)} · {item.freshness}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ReportJson({ data }: { data: unknown }) {
  const { t: l10n } = useTranslation('overlay');
  return (
    <div className="tactical-hud-support">
      <label htmlFor="tactical-hud-support-json">
        {l10n('tacticalHudSettings.text.redactedDiagnosticJson')}
      </label>
      <textarea
        id="tactical-hud-support-json"
        rows={9}
        readOnly
        value={JSON.stringify(data, null, 2)}
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => download('tactical-hud-diagnostics.json', data)}
      >
        {l10n('tacticalHudSettings.action.downloadSupportReport')}
      </Button>
    </div>
  );
}
