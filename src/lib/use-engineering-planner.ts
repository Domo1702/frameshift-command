import { useEffect, useRef, useState } from 'react';
import { command } from './bridge';
import { emptyPlanner, validatePlanner, type PlannerRecord } from './engineer-planner';
import { errorText } from './utils';

export function useEngineeringPlanner(preference: string) {
  const [value, setValue] = useState(emptyPlanner),
    [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const generation = useRef(0),
    writing = useRef(false),
    current = useRef(value);
  useEffect(() => {
    const ticket = ++generation.current;
    writing.current = false;
    setValue(emptyPlanner());
    setReady(false);
    setSaving(false);
    setError('');
    void command<unknown>('get_preference', { key: preference })
      .then((raw) => {
        if (ticket !== generation.current) return;
        const parsed = validatePlanner(raw);
        current.current = parsed;
        setValue(parsed);
        setReady(true);
      })
      .catch((e) => {
        if (ticket === generation.current) setError(errorText(e));
      });
    return () => {
      generation.current++;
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
      if (ticket === generation.current) setError(errorText(e));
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
