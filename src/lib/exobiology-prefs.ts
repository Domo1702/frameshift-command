export type IntelligencePreferences = {
  enabled: boolean;
  community: boolean;
  predictions: boolean;
  notifications: boolean;
  minimumValue: number;
  autoRefresh: boolean;
};
export const defaultIntelligencePreferences: IntelligencePreferences = {
  enabled: true,
  community: true,
  predictions: true,
  notifications: true,
  minimumValue: 10_000_000,
  autoRefresh: true,
};
export function intelligencePreferences(
  raw?: Partial<IntelligencePreferences>,
): IntelligencePreferences {
  const result = { ...defaultIntelligencePreferences };
  for (const key of [
    'enabled',
    'community',
    'predictions',
    'notifications',
    'autoRefresh',
  ] as const)
    if (typeof raw?.[key] === 'boolean') result[key] = raw[key];
  if (typeof raw?.minimumValue === 'number' && Number.isFinite(raw.minimumValue))
    result.minimumValue = Math.max(0, Math.min(1_000_000_000, Math.round(raw.minimumValue)));
  return result;
}
