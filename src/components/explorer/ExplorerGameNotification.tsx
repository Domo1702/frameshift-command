import { useLayoutEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { Compass, Leaf, CheckCircle2 } from 'lucide-react';
import { command } from '../../lib/bridge';
import { defaultOverlaySettings, type OverlaySettings } from '../../lib/explorer-overlay';
import './explorer-overlay.css';
import { ExplorerDiscoveryValue, type DiscoveryValue } from './ExplorerDiscoveryValue';
type Payload = {
  notice?: {
    id: string;
    title: string;
    detail: string;
    kind: string;
    test: boolean;
    estimatedValue?: DiscoveryValue;
  } | null;
  settings: OverlaySettings;
  durationSeconds: 3;
  error?: string;
};
export function ExplorerGameNotification() {
  const [payload, setPayload] = useState<Payload>({
    settings: defaultOverlaySettings,
    durationSeconds: 3,
  });
  useLayoutEffect(() => {
    // Register the native handshake at commit time. Hidden WebViews may defer
    // passive effects until a paint, while the native host waits for readiness
    // before showing this window.
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void (async () => {
      const stop = await listen<Payload>('explorer-overlay-notice', (event) => {
        if (!disposed) setPayload(event.payload);
      });
      if (disposed) {
        stop();
        return;
      }
      unlisten = stop;
      const state = await command<Payload>('get_explorer_overlay_state');
      if (!disposed) {
        setPayload(state);
        await command('explorer_overlay_ready', { id: null });
      }
    })().catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
  const notice = payload.notice;
  useLayoutEffect(() => {
    if (!notice) return;
    // Hidden WebViews pause animation frames. A committed DOM is sufficient to
    // acknowledge readiness; the native window then shows without taking focus.
    void command('explorer_overlay_ready', { id: notice.id }).catch(() => {});
  }, [notice?.id]);
  if (!notice) return null;
  const opportunity = notice.kind.startsWith('exobiology-');
  const showValue =
    opportunity || ['biology', 'sampling', 'analysis', 'value'].includes(notice.kind);
  const Icon =
    notice.kind === 'analysis'
      ? CheckCircle2
      : ['biology', 'sampling'].includes(notice.kind)
        ? Leaf
        : Compass;
  return (
    <section
      className={`ex-game-notice ${payload.settings.size} ${notice.test ? 'test' : ''} ${showValue ? 'with-value' : ''} ${opportunity ? notice.kind : ''}`}
      role="status"
      aria-label="Explorer game notification"
    >
      <Icon aria-hidden="true" />
      <div>
        <small>{notice.test ? 'POSITION PREVIEW' : 'FRAMESHIFT · EXPLORER'}</small>
        <h1>{notice.title}</h1>
        <p>{notice.detail}</p>
        {showValue && <ExplorerDiscoveryValue value={notice.estimatedValue} />}
        <footer>
          {notice.test
            ? 'Test notification'
            : notice.estimatedValue
              ? 'Base estimate · bonuses excluded'
              : 'Journal confirmed'}
          {notice.kind === 'exobiology-potential' && ' · Prediction'}
          <span>3 seconds</span>
        </footer>
      </div>
    </section>
  );
}
