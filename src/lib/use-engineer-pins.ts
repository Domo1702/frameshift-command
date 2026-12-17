import { useEffect, useRef, useState } from 'react';
import { command } from './bridge';
import { engineerKey } from './engineers';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';

export function engineerPinPreference(commanderId: string | undefined, demo: boolean) {
  return `engineer_plan:${demo ? 'simulated' : 'local'}:${commanderId ?? 'local'}`;
}

export function useEngineerPins(preference: string) {
  const [pins, setPins] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false);
  const [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const generation = useRef(0),
    writing = useRef(false);
  // A new preference key (or a retry) starts from nothing while it loads.
  const load = `${preference}:${retry}`;
  const [loading, setLoading] = useState(load);
  if (loading !== load) {
    setLoading(load);
    setPins({});
    setReady(false);
    setError('');
    setSaving(false);
  }
  useEffect(() => {
    const tickets = generation;
    const ticket = ++tickets.current;
    writing.current = false;
    void command<unknown>('get_preference', { key: preference })
      .then((value) => {
        if (generation.current !== ticket) return;
        const clean: Record<string, string> = {};
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          for (const [name, pin] of Object.entries(value)) {
            if (typeof pin === 'string' && pin.length <= 240) clean[engineerKey(name)] = pin;
          }
        }
        setPins(clean);
        setReady(true);
      })
      .catch((e) => {
        if (generation.current === ticket) setError(localizedErrorText(translator.engine, e));
      });
    return () => {
      generation.current += 1;
    };
  }, [preference, retry]);

  async function pin(name: string, blueprint: string) {
    if (!ready || writing.current || blueprint.length > 240) return false;
    const ticket = generation.current;
    writing.current = true;
    setSaving(true);
    setError('');
    const next = { ...pins };
    if (blueprint) next[engineerKey(name)] = blueprint;
    else delete next[engineerKey(name)];
    try {
      await command('set_preference', { key: preference, value: next });
      if (generation.current === ticket) {
        setPins(next);
        return true;
      }
      return false;
    } catch (e) {
      if (generation.current === ticket) setError(localizedErrorText(translator.engine, e));
      return false;
    } finally {
      if (generation.current === ticket) {
        writing.current = false;
        setSaving(false);
      }
    }
  }
  return { pins, ready, saving, error, pin, reload: () => setRetry((n) => n + 1) };
}
export type EngineerPins = ReturnType<typeof useEngineerPins>;
