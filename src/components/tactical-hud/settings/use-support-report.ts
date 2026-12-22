import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { hudCapabilities, hudExport } from '../../../lib/tactical-hud/client';
import type { Capability } from '../../../lib/tactical-hud/production';

/**
 * The Diagnostics support report and capability list. It lives with the settings page, not the Diagnostics tab, so
 * an open report stays open across a visit to another tab.
 */
export function useSupportReport() {
  const { t: l10n } = useTranslation('overlay');
  const [capabilities, setCapabilities] = useState<Capability[]>([]);
  const [message, setMessage] = useState('');
  const [report, setReport] = useState<{ data: unknown } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  async function review() {
    if (refreshing) return;
    setRefreshing(true);
    setMessage('');
    try {
      setReport({ data: await hudExport() });
    } catch {
      setMessage(l10n('tacticalHudSettings.message.diagnosticsFailed'));
    } finally {
      setRefreshing(false);
    }
  }
  function toggleReport() {
    if (report) setReport(null);
    else void review();
  }
  function toggleCapabilities() {
    if (capabilities.length) {
      setCapabilities([]);
      return;
    }
    void hudCapabilities().then(setCapabilities, () =>
      setMessage(l10n('tacticalHudSettings.message.capabilitiesFailed')),
    );
  }
  return {
    capabilities,
    message,
    report,
    toggleReport,
    toggleCapabilities,
    refresh: review,
    refreshing,
  };
}

export type SupportReport = ReturnType<typeof useSupportReport>;
