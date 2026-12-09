import { displayFormat } from './formatters';
import { useGameTermLocale } from './terminology/presentation';

/**
 * Numbers and dates in the display language (English in its own fixed formats), for components: credits, times,
 * fixed digits, counts and percentages. The component re-renders when the language changes.
 */
export function useDisplayFormat() {
  return displayFormat(useGameTermLocale());
}
