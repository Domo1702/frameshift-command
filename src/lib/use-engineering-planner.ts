import { useEffect, useRef, useState } from 'react';
import { command } from './bridge';
import { emptyPlanner, validatePlanner, type PlannerRecord } from './engineer-planner';
import { localizedErrorText } from './localized-text';
import { translator } from '../localization/i18n';

export function useEngineeringPlanner(preference: string) {
  const [value, setValue] = useState(emptyPlanner),
    [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const generation = useRef(0),
    writing = useRef(false),
    current = useRef(value);
  // A new preference key (or a retry) starts from an empty plan while it loads.
  const load = `${preference}:${retry}`;
  const [loading, setLoading] = useState(load);
  if (loading !== load) {
    setLoading(load);
    setValue(emptyPlanner());
    setReady(false);
    setSaving(false);
    setError('');
  }
  useEffect(() => {
    const tickets = generation;
    const ticket = ++tickets.current;
    writing.current = false;
    void command<unknown>('get_preference', { key: preference })
      .then((raw) => {
        if (ticket !== generation.current) return;
        const parsed = validatePlanner(raw);
        current.current = parsed;
        setValue(parsed);
        setReady(true);
      })
      .catch((e) => {
        if (ticket === generation.current) setError(localizedErrorText(translator.engine, e));
      });
    return () => {
      tickets.current++;
    };
  }, [preference, retry]);
  async function update(change: (value: PlannerRecord) => PlannerRecord) {
    if (!ready || writing.current) return false;
    const ticket = generation.current;
    writing.current = true;
    setSaving(true);
    setError('');
    try {
      const next = validatePlanner(change(structuredClone(current.current)));
      await command('set_preference', { key: preference, value: next });
      if (ticket !== generation.current) return false;
      current.current = next;
      setValue(next);
      return true;
    } catch (e) {
      if (ticket === generation.current) setError(localizedErrorText(translator.engine, e));
      return false;
    } finally {
      if (ticket === generation.current) {
        writing.current = false;
        setSaving(false);
      }
    }
  }
  return { value, ready, saving, error, update, reload: () => setRetry((n) => n + 1) };
}
export type EngineeringPlannerRecords = ReturnType<typeof useEngineeringPlanner>;
