import { isOneOf, keysOf } from '../closed-sets';
import type { AdaptiveHudSettings } from '../generated/AdaptiveHudSettings';
import type { HudActivity } from '../generated/HudActivity';
import type { HudMode } from '../generated/HudMode';
import type { HudInterruptionPolicy } from '../generated/HudInterruptionPolicy';
import { record } from '../source-row';

export const activityNames: Record<HudActivity, string> = {
  unknown: 'Unknown',
  idle: 'Idle',
  travel: 'Travel',
  exploration: 'Exploration',
  mining: 'Mining',
  exobiology: 'Exobiology',
  combat: 'Combat',
  trading: 'Trading',
  stationActivity: 'Station activity',
};
export const interruptionNames: Record<HudInterruptionPolicy, string> = {
  disabled: 'Disabled',
  notifications: 'Notifications only',
  hybrid: 'Hybrid defensive assistance',
  combat: 'Full Combat interruption',
};
const layouts: readonly HudMode[] = ['mining', 'exobiology', 'combat', 'notifications', 'minimal'];
export const adaptiveLayouts = layouts;
export const adaptiveActivities = keysOf(activityNames);

export function defaultAdaptive(): AdaptiveHudSettings {
  return {
    fallback: 'notifications',
    mining: true,
    exobiology: true,
    combat: true,
    travel: true,
    confirmationSeconds: 2,
    minimumSeconds: 10,
    cooldownSeconds: 5,
    miningSeconds: 180,
    exobiologySeconds: 300,
    combatSeconds: 30,
    interruption: 'hybrid',
    interruptionSeconds: 12,
    restorationSeconds: 10,
    restorePrevious: true,
    manualDefence: false,
    contextualNotices: false,
    transitionNotices: false,
    mappings: {},
    layoutProfiles: {},
  };
}
export const timingFields = [
  ['confirmationSeconds', 'Candidate confirmation', 0, 30],
  ['minimumSeconds', 'Minimum ordinary layout duration', 0, 120],
  ['cooldownSeconds', 'Switching cooldown', 0, 60],
  ['miningSeconds', 'Mining evidence lifetime', 15, 600],
  ['exobiologySeconds', 'Exobiology evidence lifetime', 15, 900],
  ['combatSeconds', 'Combat evidence lifetime', 5, 180],
  ['interruptionSeconds', 'Defensive assistance duration', 3, 60],
  ['restorationSeconds', 'Additional restoration stability', 0, 60],
] as const;
export const adaptiveToggles = [
  ['mining', 'Detect Mining'],
  ['exobiology', 'Detect Exobiology'],
  ['combat', 'Detect Combat'],
  ['travel', 'Classify travel'],
  ['restorePrevious', 'Restore the previous activity'],
  ['manualDefence', 'Allow defensive assistance during a manual lock'],
  ['contextualNotices', 'Filter routine visual notices by activity'],
  ['transitionNotices', 'Announce activity changes in the System diagnostics category'],
] as const;

export function readAdaptive(raw: unknown): AdaptiveHudSettings {
  const parsed = record(raw) ?? {};
  const next = defaultAdaptive();
  for (const [key] of adaptiveToggles) {
    const value = parsed[key];
    if (typeof value === 'boolean') next[key] = value;
  }
  for (const [key, , min, max] of timingFields) {
    const value = parsed[key];
    if (typeof value === 'number' && Number.isFinite(value))
      next[key] = Math.round(Math.max(min, Math.min(max, value)));
  }
  if (parsed.fallback === 'minimal' || parsed.fallback === 'notifications')
    next.fallback = parsed.fallback;
  if (isOneOf(keysOf(interruptionNames), parsed.interruption))
    next.interruption = parsed.interruption;
  const mappings = record(parsed.mappings);
  const profiles = record(parsed.layoutProfiles);
  for (const activity of adaptiveActivities) {
    const mode = mappings?.[activity];
    const profile = profiles?.[activity];
    if (isOneOf(layouts, mode)) next.mappings[activity] = mode;
    if (typeof profile === 'string' && /^[a-z][a-z0-9 _-]{0,23}$/i.test(profile))
      next.layoutProfiles[activity] = profile;
  }
  return next;
}
