import type { BundleReview } from './generated/BundleReview';
import type { BundleRange } from './generated/BundleRange';
import type { SaveOutcome } from './generated/SaveOutcome';
import type { Symptom } from './generated/Symptom';
import { command } from './bridge';

export function reviewBundle(range: BundleRange, symptom: Symptom | null) {
  return command<BundleReview | null>('review_bundle', { range, symptom });
}

export function saveBundle(token: string) {
  return command<SaveOutcome>('save_bundle', { token });
}
