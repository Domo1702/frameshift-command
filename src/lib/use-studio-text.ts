import { useTranslation } from 'react-i18next';
import {
  catalog,
  componentName,
  componentTypeText,
  engineeringName,
  journalSlotText,
  shipJournalSymbol,
  type Module,
} from './catalog';
import type { BuildMessage, Slot } from './builder';
import { localizedText, type CatalogueText } from './localized-text';
import { unrecognisedModuleText } from './ships-studio';
import { useModuleNames } from './use-module-names';
import { spelledOut } from '../localization/game-text';

/** The suffix of each hull's bulkheads' journal symbol, in the catalogue's order. */
const bulkheadSuffixes = ['grade1', 'grade2', 'grade3', 'mirrored', 'reactive'];

/**
 * Words the Ships & Builds screens show in the display language: slots, builder findings, blueprints, experimental
 * effects, module names and types, and bulkheads. English keeps the words the libraries give.
 */
export function useStudioText() {
  const { i18n } = useTranslation();
  const moduleNames = useModuleNames();
  const text = (t: CatalogueText) => localizedText(i18n, t);
  return {
    text,
    moduleNames,
    /** A builder finding. */
    message: (m: BuildMessage) => text(m),
    /** A planner slot's name. */
    slot: (slot: Slot) => text(slot.text),
    /** A journal slot's name (`Slot03_Size6`). */
    journalSlot: (value: unknown) => text(journalSlotText(value)),
    /** An engineering blueprint, by its id or the journal's blueprint name. */
    blueprint: (id: string | undefined) => moduleNames.blueprint(id, engineeringName(id)),
    /** An experimental effect, by its catalogue id; no source translates them yet. */
    experimental: (id: string) => catalog.specials[id]?.name ?? spelledOut(id),
    /** A catalogue module's bare name, the catalogue's placeholders included. */
    moduleName: (module: Module) => {
      const placeholder = unrecognisedModuleText(module);
      return placeholder ? text(placeholder) : moduleNames.name(module);
    },
    /** A module type from `componentType`, with the symbol of a module of that type. */
    moduleType: (type: string, symbol: string) => {
      const own = componentTypeText(type);
      return own ? text(own) : moduleNames.name({ symbol, name: type });
    },
    /** A hull's bulkhead option, by its index in the catalogue. */
    bulkhead: (ship: string, index: number) => {
      const bulkhead = catalog.ships[ship]?.bulkheads[index];
      if (!bulkhead) return '';
      const symbol =
        bulkhead.symbol ?? `${shipJournalSymbol(ship)}_armour_${bulkheadSuffixes[index] ?? ''}`;
      const label = moduleNames.label(symbol);
      // The armour's own name unless the display language has a translation of it.
      return label === componentName(symbol) ? bulkhead.name : label;
    },
  };
}
