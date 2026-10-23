// Curated additions absent from the pinned Coriolis snapshot. Keep their source
// records and apply by symbol so recompiling cannot silently lose newer hulls.
import updates from '../data/ship-catalog-updates.json' with { type: 'json' };
export function applyShipCatalogUpdates(catalog) {
  Object.assign(catalog.ships, updates.ships);
  for (const module of updates.modules) {
    const index = catalog.modules.findIndex(
      (m) => m.symbol.toLowerCase() === module.symbol.toLowerCase(),
    );
    if (index >= 0) catalog.modules[index] = module;
    else catalog.modules.push(module);
  }
  catalog.supplements = [
    { version: updates.version, retrieved: updates.retrieved, sources: updates.sources },
  ];
  catalog.version = `${catalog.version.split('+')[0]}+${updates.version}`;
  return catalog;
}
