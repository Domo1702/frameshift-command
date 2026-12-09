import { useEffect, useState } from 'react';
import { readPreference, savePreference } from './preferences';

export const miningViews = ['Locations', 'Live Mining'] as const;
export type MiningView = (typeof miningViews)[number];

/**
 * The Mining page's view for `scope` (`live:<commander>` or `replay:<commander>`): `initial` until the commander's
 * saved choice is read, then the saved one. `choose` shows a view and saves it; a failed read or save is kept in
 * `error` for the screen, and the view still changes.
 */
export function useMiningView(scope: string, initial: MiningView) {
  const [error, setError] = useState<'' | 'load' | 'save'>('');
  const [view, setView] = useState<MiningView>(initial);
  const preference = `operations_mining_view:${scope}`;
  useEffect(() => {
    let dead = false;
    void readPreference(preference)
      .then((value) => {
        const stored = miningViews.find((v) => v === value);
        if (!dead && stored) setView(stored);
      })
      .catch(() => {
        if (!dead) setError('load');
      });
    return () => {
      dead = true;
    };
  }, [preference]);
  const choose = (next: MiningView) => {
    setView(next);
    void savePreference(preference, next).catch(() => setError('save'));
  };
  return { view, choose, error };
}
