import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { desktop } from '../../../lib/bridge';
import { localizedErrorText } from '../../../lib/localized-text';
import { miningControl, miningDetail } from '../../../lib/tactical-hud/client';
import type { MiningDetail } from '../../../lib/tactical-hud/mining';

/** The live Mining detail, refreshed every 5 seconds while no change is being saved, and its controls. */
export function useMiningDetail() {
  // WHY: polling and saving share `busy` (no refresh while a change is saved), so they stay in one hook.
  const { t: l10n, i18n } = useTranslation(['mining', 'common']);
  const [data, setData] = useState<MiningDetail | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  useEffect(() => {
    if (!desktop || busy) return;
    let live = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const current = await miningDetail();
        if (live) setData(current);
      } catch (error) {
        if (live) setMessage(localizedErrorText(i18n, error));
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [busy, i18n]);
  async function control(action: string, payload: unknown = null) {
    if (!data) return;
    setBusy(true);
    setMessage('');
    try {
      setData(await miningControl(data.scope, action, payload));
      setSaved((n) => n + 1);
      setMessage(l10n('miningIntelligence.message.saved'));
    } catch (error) {
      setMessage(localizedErrorText(i18n, error));
    } finally {
      setBusy(false);
    }
  }
  return { data, message, setMessage, busy, saved, control };
}

export type MiningLive = ReturnType<typeof useMiningDetail>;
