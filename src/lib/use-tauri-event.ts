import { useEffect, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';
import { desktop } from './bridge';

/**
 * Calls `handler` with each payload of the backend event `name` while the component is mounted. Does nothing in the
 * browser build. The latest `handler` is used, so callers need not memoise it.
 */
export function useTauriEvent<T>(name: string, handler: (payload: T) => void): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!desktop) return;
    let disposed = false;
    let off: (() => void) | undefined;
    void listen<T>(name, (event) => {
      if (!disposed) latest.current(event.payload);
    }).then((stop) => {
      if (disposed) stop();
      else off = stop;
    });
    return () => {
      disposed = true;
      off?.();
    };
  }, [name]);
}
