import { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { command, desktop } from './bridge';
import { useApp } from './store';
import {
  carrierDefaults,
  normalizeCarrierSettings,
  ownedCarrier,
  type CarrierSettings,
  type CarrierView,
} from './carrier';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';
const changed = () => window.dispatchEvent(new Event('carrier-preferences'));
async function read(): Promise<CarrierView> {
  if (desktop) return command<CarrierView>('get_carrier_state');
  const { snapshot, selected } = useApp.getState();
  const id =
    selected && snapshot?.state.commanders[selected] ? selected : (snapshot?.state.active ?? '');
  return {
    carrier: ownedCarrier(snapshot?.state.commanders[id]?.carrier),
    commanderId: id,
    demo: snapshot?.demo ?? true,
    supported: false,
    settings: normalizeCarrierSettings(
      await command<CarrierSettings | null>('get_preference', { key: 'carrier_overlay_v1' }),
    ),
  };
}
export async function saveCarrierSettings(settings: CarrierSettings): Promise<CarrierView> {
  const value = normalizeCarrierSettings(settings);
  if (desktop) return command<CarrierView>('configure_carrier_overlay', { value });
  await command('set_preference', { key: 'carrier_overlay_v1', value });
  changed();
  return read();
}
export async function carrierAction(
  action: 'settings' | 'drag' | 'recover' | 'top-right' | 'bottom-right',
) {
  if (desktop) return command('carrier_overlay_action', { action });
  if (action === 'recover') {
    const view = await read();
    await saveCarrierSettings({
      ...view.settings,
      visible: true,
      locked: false,
      clickThrough: false,
    });
  }
}
export function useCarrierView() {
  const [view, setView] = useState<CarrierView>({
    carrier: null,
    commanderId: '',
    demo: false,
    supported: desktop,
    settings: carrierDefaults,
  });
  const [error, setError] = useState('');
  useEffect(() => {
    let disposed = false,
      revision = 0,
      off: (() => void) | undefined;
    const accept = (v: CarrierView) => {
      setView({ ...v, settings: normalizeCarrierSettings(v.settings) });
      setError('');
    };
    const refresh = () => {
      const ticket = ++revision;
      void read()
        .then((v) => {
          if (!disposed && ticket === revision) accept(v);
        })
        .catch((e) => {
          if (!disposed) setError(localizedErrorText(translator.engine, e));
        });
    };
    refresh();
    if (desktop)
      void listen<CarrierView>('carrier-state', (e) => {
        ++revision;
        if (!disposed) accept(e.payload);
      })
        .then((stop) => {
          if (disposed) stop();
          else {
            off = stop;
            refresh();
          }
        })
        .catch((e) => {
          if (!disposed) setError(localizedErrorText(translator.engine, e));
        });
    const stopStore = useApp.subscribe((s, old) => {
      if (!desktop && (s.snapshot !== old.snapshot || s.selected !== old.selected)) refresh();
    });
    window.addEventListener('carrier-preferences', refresh);
    return () => {
      disposed = true;
      ++revision;
      off?.();
      stopStore();
      window.removeEventListener('carrier-preferences', refresh);
    };
  }, []);
  async function configure(settings: CarrierSettings) {
    try {
      const value = await saveCarrierSettings(settings);
      setView(value);
      setError('');
    } catch (e) {
      setError(localizedErrorText(translator.engine, e));
    }
  }
  return { ...view, error, configure };
}
