import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { desktop } from '../../../lib/bridge';
import { exobiologyControl, exobiologyDetail } from '../../../lib/tactical-hud/client';
import type { ExobiologyDetail } from '../../../lib/tactical-hud/exobiology';
import { localizedErrorText } from '../../../lib/localized-text';

/** The live Exobiology detail, refreshed every 2.5 seconds while no change is being saved, and its controls. */
export function useExobiologyDetail() {
  // WHY: polling and saving share `busy` (no refresh while a change is saved), so they stay in one hook.
  const { t: l10n, i18n } = useTranslation('exobiology');
  const [data, setData] = useState<ExobiologyDetail | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!desktop || busy) return;
    let alive = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const view = await exobiologyDetail();
        if (alive) setData(view);
      } catch (error) {
        if (alive) setNotice(localizedErrorText(i18n, error));
      } finally {
        pending = false;
      }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), 2500);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, [busy, i18n]);
  async function control(action: string, payload: unknown = null) {
    if (!data || busy) return;
    setBusy(true);
    setNotice('');
    try {
      setData(await exobiologyControl(data.scope, action, payload));
      setNotice(l10n('exobiologyIntelligence.message.saved'));
    } catch (error) {
      setNotice(localizedErrorText(i18n, error));
    } finally {
      setBusy(false);
    }
  }
  return { data, notice, setNotice, busy, setBusy, control };
}

export type ExobiologyLive = ReturnType<typeof useExobiologyDetail>;
