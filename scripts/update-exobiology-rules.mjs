// Validate the audited factual table. Runtime matching never loads OD Explorer.
import { readFileSync, writeFileSync } from 'node:fs';
const table = JSON.parse(readFileSync('data/exobiology-rules.json', 'utf8'));
const reference = JSON.parse(readFileSync('data/exobiology-reference.json', 'utf8'));
const ids = new Set();
for (const rule of table.rules) {
  if (ids.has(rule.species) || !reference.species.some((s) => s.id === rule.species))
    throw Error('Duplicate or unknown species: ' + rule.species);
  ids.add(rule.species);
  if (!Array.isArray(rule.branches) || !Array.isArray(rule.atmospheres))
    throw Error('Invalid condition table: ' + rule.species);
}
const comparison = JSON.parse(readFileSync('fixtures/exobiology-od-comparison.json', 'utf8'));
const audited = new Set(comparison.cases.map((c) => c.species));
if (ids.size !== audited.size || [...audited].some((id) => !ids.has(id)))
  throw Error('Every audited Odyssey species needs a rule or an explicit limitation');
writeFileSync('data/exobiology-rules.json', JSON.stringify(table, null, 2) + '\n');
console.log(
  JSON.stringify({
    version: table.version,
    species: ids.size,
    predictable: table.rules.filter((r) => !r.disabled).length,
  }),
);
