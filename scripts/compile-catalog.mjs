import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { applyShipCatalogUpdates } from './apply-ship-catalog-updates.mjs';
const root = '.tools/coriolis-data';
const read = (p) => JSON.parse(readFileSync(`${root}/${p}`, 'utf8'));
const ships = {};
for (const f of readdirSync(`${root}/ships`).filter((f) => f.endsWith('.json')))
  Object.assign(ships, read(`ships/${f}`));
const modules = [];
for (const category of ['standard', 'internal', 'hardpoints']) {
  for (const f of readdirSync(`${root}/modules/${category}`).filter((f) => f.endsWith('.json'))) {
    const source = read(`modules/${category}/${f}`);
    for (const [group, rows] of Object.entries(source))
      for (const row of rows) {
        if (!row.symbol || row.ukName?.includes('Missing')) continue;
        modules.push({
          ...row,
          upstreamId: row.id,
          id: `${category}:${group}:${row.id}:${row.symbol.toLowerCase()}`,
          category,
          group,
          name: row.ukName || f.replace('.json', '').replaceAll('_', ' '),
        });
      }
  }
}
const parseCsv = (line) =>
  [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((x) =>
    x[1].replace(/^"|"$/g, '').replaceAll('""', '"'),
  );
const materials = readFileSync('data/material.csv', 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const [id, symbol, rarity, type, category, name] = parseCsv(line);
    return {
      id,
      symbol: symbol.toLowerCase(),
      grade: Number(rarity),
      category: type,
      family: category,
      name,
      capacity: [0, 300, 250, 200, 150, 100][Number(rarity)] ?? null,
    };
  });
const catalog = {
  version: execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  retrieved: '2026-10-11',
  source: 'https://github.com/EDCD/coriolis-data',
  ships,
  modules,
  materials,
  blueprints: read('modifications/blueprints.json'),
  engineeringModules: read('modifications/modules.json'),
  specials: read('modifications/specials.json'),
  modifications: read('modifications/modifications.json'),
};
applyShipCatalogUpdates(catalog);
writeFileSync('data/catalog.json', JSON.stringify(catalog));
writeFileSync('data/CORIOLIS-LICENSE.md', readFileSync(`${root}/LICENSE.md`));
console.log(
  `${Object.keys(ships).length} ships; ${modules.length} modules; ${materials.length} materials`,
);
