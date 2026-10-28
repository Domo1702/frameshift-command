// Independently transcribed factual occurrence conditions, not OD Explorer code.
// Temperature endpoints stay open where the published table is ambiguous.
import { readFileSync, writeFileSync } from 'node:fs';
const reference = JSON.parse(readFileSync('data/exobiology-reference.json', 'utf8'));
const rules = [];
const CO2 = ['CarbonDioxide', 'CarbonDioxideRich'],
  NH3 = ['Ammonia'];
const HMC = ['High metal content body'],
  ROCK = ['Rocky body'];
const BOTH = [...ROCK, ...HMC],
  ICE = ['Icy body', 'Rocky ice body'];
const WATER = ['Water', 'WaterRich'],
  SO2 = ['SulphurDioxide', 'SulfurDioxide'];
function add(names, atmospheres, conditions = {}) {
  for (const name of names.split('|')) {
    const entry = reference.species.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (!entry) throw Error(`Unknown reference species: ${name}`);
    rules.push({ species: entry.id, atmospheres, ...conditions });
  }
}
const low = { gravityLt: 0.27 },
  tiny = { gravityLt: 0.15 };
const warm = (a, b) => ({ temperatureGt: a, ...(b == null ? {} : { temperatureLt: b }) });
add('Bacterium Aurasus', CO2);
add('Bacterium Bullaris', ['Methane', 'MethaneRich']);
add('Bacterium Alcyoneum', NH3);
add('Bacterium Nebulus', ['Helium']);
add('Bacterium Vesicula', ['Argon', 'ArgonRich']);
add('Bacterium Volu', ['Oxygen']);
add('Bacterium Informem', ['Nitrogen']);
add('Bacterium Acies', ['Neon', 'NeonRich']);
add('Bacterium Cerbrus', [...WATER, ...SO2]);
add('Bacterium Tela', ['*'], { volcanismAny: ['helium', 'iron', 'silicate', 'ammonia'] });
add('Bacterium Verrata', ['Neon', 'NeonRich'], { volcanismAny: ['water'] });
add('Bacterium Omentum', ['Neon', 'NeonRich'], { volcanismAny: ['nitrogen', 'ammonia'] });
add('Bacterium Scopulum', ['Neon', 'NeonRich'], { volcanismAny: ['carbon', 'methane'] });
for (const [name, volcanic] of [
  ['Aquatis', ['water']],
  ['Carbosis', ['carbon', 'methane']],
  ['Extremus', ['silicate', 'iron', 'rocky']],
  ['Nitris', ['nitrogen', 'ammonia']],
])
  add(`Fumerola ${name}`, ['*'], { ...low, volcanismAny: volcanic });
for (const [name, atmosphere] of [
  ['Campestris', ['Argon']],
  ['Upupam', ['ArgonRich']],
  ['Digitos', ['Methane', 'MethaneRich']],
  ['Lapida', ['Nitrogen']],
  ['Fluctus', ['Oxygen']],
  ['Segmentatus', ['Neon', 'NeonRich']],
])
  add(`Fonticulua ${name}`, atmosphere, { ...low, bodies: ICE });
// These species use their precise 0.2755 G context limit, not the rounded 0.27 G group limit.
add('Fungoida Bullarum|Osseus Pumice', ['Argon', 'ArgonRich']);
add('Fungoida Setisis', ['Methane', 'MethaneRich'], low);
add('Osseus Pumice', ['Methane', 'MethaneRich']);
add('Tussock Capillum', ['Argon', 'ArgonRich', 'Methane', 'MethaneRich'], {
  bodies: [...ROCK, 'Rocky ice body'],
});
add('Concha Biconcavis', ['Nitrogen'], low);
add('Stratum Tectonicas', ['Oxygen', ...NH3, ...CO2, ...WATER, ...SO2], {
  bodies: HMC,
  ...warm(165),
});
add('Stratum Paleas', [...NH3, ...CO2, ...WATER], { bodies: ROCK, ...warm(165) });
add('Stratum Laminamus', NH3, { bodies: ROCK, ...warm(165) });
add(
  'Aleoida Laminiae|Aleoida Spica|Cactoida Lapis|Cactoida Peperatis|Concha Aureolas|Fungoida Setisis|Osseus Spiralis',
  NH3,
  { ...low, bodies: BOTH },
);
add('Frutexa Flabellum|Frutexa Flammasis|Tussock Catena|Tussock Cultro|Tussock Divisa', NH3, {
  ...low,
  bodies: ROCK,
});
add('Frutexa Metallicum', NH3, { ...low, bodies: HMC });
add('Tubus Rosarium', NH3, { ...tiny, bodies: ROCK });
add('Tubus Sororibus', NH3, { ...tiny, bodies: HMC });
add('Concha Labiata|Frutexa Acus|Frutexa Fera|Tussock Propagito|Tussock Pennatis', CO2, {
  ...low,
  bodies: ROCK,
});
add('Concha Labiata', CO2, { ...low, bodies: HMC, temperatureLt: 190 });
add('Frutexa Metallicum', CO2, { ...low, bodies: HMC });
for (const [names, a, b, bodies] of [
  ['Tussock Pennata', 145, 155, ROCK],
  ['Tussock Ventusa', 155, 160, ROCK],
  ['Tussock Ignis', 160, 170, ROCK],
  ['Tussock Serrati', 170, 175, ROCK],
  ['Tussock Albata', 175, 180, ROCK],
  ['Tussock Caputus', 180, 190, ROCK],
  ['Tussock Triticum', 190, 195, ROCK],
  ['Aleoida Arcus', 175, 180, BOTH],
  ['Aleoida Coronamus', 180, 190, BOTH],
  ['Aleoida Gravis', 190, 195, BOTH],
  [
    'Cactoida Cortexum|Cactoida Pullulanta|Concha Renibus|Fungoida Gelata|Fungoida Stabitis|Osseus Cornibus',
    180,
    195,
    BOTH,
  ],
  ['Osseus Fractus', 180, 190, BOTH],
  ['Osseus Pellebantus', 190, 195, BOTH],
])
  add(names, CO2, { ...low, bodies, ...warm(a, b) });
add('Tubus Cavas|Tubus Compagibus|Tubus Conifer', CO2, {
  ...tiny,
  bodies: ROCK,
  ...warm(160, 190),
});
add('Tubus Sororibus', CO2, { ...tiny, bodies: HMC, ...warm(160, 190) });
add('Clypeus Lacrimam|Clypeus Margaritus', CO2, { ...low, bodies: BOTH, ...warm(190) });
add('Clypeus Speculumi', CO2, { ...low, bodies: BOTH, ...warm(190), arrivalGt: 2500 });
add('Stratum Excutitus|Stratum Limaxus', [...CO2, ...SO2], { bodies: ROCK, ...warm(165, 190) });
add('Stratum Frigus|Stratum Cucumisis', [...CO2, ...SO2], { bodies: ROCK, ...warm(190) });
add(
  'Cactoida Vermis|Clypeus Lacrimam|Clypeus Margaritus|Concha Renibus|Fungoida Gelata|Fungoida Stabitis|Osseus Discus',
  WATER,
  { ...low, bodies: BOTH },
);
add('Clypeus Speculumi', WATER, { ...low, bodies: BOTH, arrivalGt: 2500 });
add('Frutexa Sponsae|Tussock Virgam', WATER, { ...low, bodies: ROCK });
add('Recepta Umbrux', SO2, low);
add('Recepta Conditivus', SO2, { ...low, bodies: ICE });
add('Recepta Deltahedronix', SO2, { ...low, bodies: BOTH });
add('Frutexa Collum|Tussock Stigmasis', SO2, { ...low, bodies: ROCK });
add('Stratum Araneamus', SO2, { bodies: ROCK, ...warm(165) });
// V is an explicitly documented subset of the ambiguous "V+" luminosity note.
add('Electricae Pluma', ['Helium', 'Neon', 'NeonRich', 'Argon', 'ArgonRich'], {
  ...low,
  starTypes: ['A'],
  starLuminosities: ['V', 'Va', 'Vb', 'Vab', 'Vz'],
});
const covered = [...new Set(rules.map((r) => r.species))];
writeFileSync(
  'data/exobiology-rules.json',
  JSON.stringify(
    {
      version: 'dsn-expanded-2026-10-28',
      source:
        'https://ed-dsn.net/en/conditions-of-emergence-of-exobiological-species-on-planets-a-atmosphere-fine/',
      accessed: '2026-10-27',
      note: 'Independent factual occurrence rules. Conditions describe possibilities, not presence or probabilities. Explicit landability/thin atmosphere and required numeric facts are mandatory; ambiguous temperature endpoints stay open. No regional exclusions or colour variants are inferred. Electricae Pluma requires an identified governing A/V star; other luminosities and nebula-dependent Radialem remain unsupported without verified context. DSS genus and personal species observations take precedence.',
      coverage: {
        species: covered.length,
        genera: new Set(covered.map((id) => reference.species.find((s) => s.id === id).genus)).size,
      },
      rules,
    },
    null,
    2,
  ) + '\n',
);
console.log(JSON.stringify({ rules: rules.length, species: covered.length }));
