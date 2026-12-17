import { useTranslation } from 'react-i18next';
import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
  type KeyboardEvent,
} from 'react';
import { GripHorizontal, RotateCcw } from 'lucide-react';
import { normalizeDiscoveriesHeight, useApp } from '../lib/store';

export function DiscoveryWindow({ children }: { children: ReactNode }) {
  const { t: l10n } = useTranslation('common');
  const root = useRef<HTMLElement>(null);
  const stored = useApp((s) => normalizeDiscoveriesHeight(s.discoveriesHeight));
  const save = useApp((s) => s.setDiscoveriesHeight);
  const [draft, setDraft] = useState<number | null>(null),
    [stacked, setStacked] = useState(false),
    [measuredHeight, setMeasuredHeight] = useState(0);
  const drag = useRef<{ y: number; height: number; current: number } | null>(null);
  const minimum = stacked ? 800 : 300,
    maximum = 2800;
  const bounded = (height: number) => Math.round(Math.max(minimum, Math.min(maximum, height)));
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    if (typeof ResizeObserver === 'undefined') {
      const measure = () => {
        setStacked(element.clientWidth <= 834);
        setMeasuredHeight(Math.round(element.getBoundingClientRect().height));
      };
      measure();
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver((entries) => {
      setStacked(entries[0].contentRect.width <= 810);
      setMeasuredHeight(Math.round(element.getBoundingClientRect().height));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !root.current) return;
    event.preventDefault();
    const height = root.current.getBoundingClientRect().height;
    drag.current = { y: event.clientY, height, current: height };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const height = bounded(drag.current.height + event.clientY - drag.current.y);
    drag.current.current = height;
    setDraft(height);
  }
  function end(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    save(bounded(drag.current.current));
    drag.current = null;
    setDraft(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function cancel() {
    drag.current = null;
    setDraft(null);
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const current = root.current?.getBoundingClientRect().height ?? minimum;
    const step = event.shiftKey ? 100 : 25;
    const height =
      event.key === 'ArrowUp'
        ? current - step
        : event.key === 'ArrowDown'
          ? current + step
          : event.key === 'Home'
            ? minimum
            : event.key === 'End'
              ? maximum
              : null;
    if (height != null) {
      event.preventDefault();
      save(bounded(height));
    }
    if (event.key === 'Escape') cancel();
  }
  const height = draft ?? stored;
  return (
    <section
      ref={root}
      className="recent-discoveries dashboard-discoveries"
      aria-label={l10n('discoveryWindow.accessible.currentSystemDiscoveries')}
      data-resized={height != null ? 'true' : undefined}
      style={height == null ? undefined : { height: bounded(height) }}
    >
      {children}
      <div className="discovery-resize-controls">
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={l10n('discoveryWindow.accessible.resizeCurrentSystem')}
          aria-valuemin={minimum}
          aria-valuemax={maximum}
          aria-valuenow={height == null ? measuredHeight || minimum : bounded(height)}
          tabIndex={0}
          title={l10n('discoveryWindow.title.dragUpDown')}
          className="discovery-resize-handle"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={keyboard}
        >
          <GripHorizontal size={20} aria-hidden="true" />
          <span>{l10n('discoveryWindow.text.dragResize')}</span>
        </div>
        <button
          type="button"
          disabled={stored == null && draft == null}
          onClick={() => {
            cancel();
            save(null);
          }}
          aria-label={l10n('discoveryWindow.accessible.resetDiscoveriesHeight')}
          title={l10n('discoveryWindow.title.resetAutomaticHeight')}
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </section>
  );
}
