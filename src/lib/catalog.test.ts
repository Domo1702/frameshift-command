import { describe, expect, it } from 'vitest';
import raw from '../../data/catalog.json';
import { record, rows } from './source-row';

// The stats `Module` in catalog.ts declares, by type. catalog.ts reads the bundled file as that type, so the file must
// keep to it.
const numberStats = [
  'class',
  'mass',
  'cost',
  'power',
  'pgen',
  'cargo',
  'fuel',
  'activepower',
  'ammo',
  'ammocost',
  'angle',
  'bays',
  'bins',
  'boot',
  'boottime',
  'breachdmg',
  'breachmax',
  'breachmin',
  'brokenregen',
  'burst',
  'burstrof',
  'causres',
  'charge',
  'chargetime',
  'chargeup',
  'clip',
  'cooldown',
  'damage',
  'distdraw',
  'drain',
  'duration',
  'eddbID',
  'eff',
  'engcap',
  'engrate',
  'eps',
  'explres',
  'facinglimit',
  'falloff',
  'fightercost',
  'fireint',
  'fuelmul',
  'fuelpower',
  'hacktime',
  'hps',
  'hullreinforcement',
  'integrity',
  'jitter',
  'jumpboost',
  'kinres',
  'maxangle',
  'maxfuel',
  'maximum',
  'maxmass',
  'maxmul',
  'maxmulacceleration',
  'maxmulrotation',
  'maxmulspeed',
  'minmass',
  'minmul',
  'minmulacceleration',
  'minmulrotation',
  'minmulspeed',
  'optmass',
  'optmul',
  'optmulacceleration',
  'optmulrotation',
  'optmulspeed',
  'passengers',
  'passive',
  'piercing',
  'proberadius',
  'protection',
  'range',
  'ranget',
  'rate',
  'rebuildsperbay',
  'regen',
  'reload',
  'repair',
  'roundspershot',
  'scanrange',
  'scantime',
  'shieldaddition',
  'shieldboost',
  'shieldreinforcement',
  'shotspeed',
  'spinup',
  'syscap',
  'sysrate',
  'thermload',
  'thermres',
  'time',
  'wepcap',
  'weprate',
];
const textStats = [
  'id',
  'symbol',
  'name',
  'group',
  'rating',
  'grp',
  'info',
  'missile',
  'powerplay',
  'pp',
  'rechargerating',
  'restrictedToSlot',
  'restriction',
  'ship',
  'special',
  'type',
  'ukDiscript',
  'ukName',
  'upstreamId',
  'mount',
];

describe('bundled catalogue', () => {
  it('has modules in the shape catalog.ts reads them', () => {
    const problems: string[] = [];
    for (const m of rows(raw.modules)) {
      const at = String(m.symbol);
      for (const key of ['id', 'symbol', 'name', 'group', 'rating'])
        if (typeof m[key] !== 'string') problems.push(`${at}: ${key}`);
      if (!['standard', 'internal', 'hardpoints'].includes(String(m.category)))
        problems.push(`${at}: category`);
      if (typeof m.class !== 'number') problems.push(`${at}: class`);
      for (const key of numberStats)
        if (key in m && typeof m[key] !== 'number') problems.push(`${at}: ${key}`);
      for (const key of textStats)
        if (key in m && typeof m[key] !== 'string') problems.push(`${at}: ${key}`);
      if (
        'damagedist' in m &&
        !Object.values(record(m.damagedist) ?? { bad: null }).every((n) => typeof n === 'number')
      )
        problems.push(`${at}: damagedist`);
    }
    expect(problems).toEqual([]);
    expect(raw.modules.length).toBeGreaterThan(100);
  });

  it('gives every engineering blueprint its grades and their engineers', () => {
    const problems: string[] = [];
    for (const [group, data] of Object.entries(raw.engineeringModules)) {
      const blueprints = record(record(data)?.blueprints);
      if (!blueprints) problems.push(`${group}: blueprints`);
      for (const [name, blueprint] of Object.entries(blueprints ?? {})) {
        const grades = record(record(blueprint)?.grades);
        if (!grades) problems.push(`${group} ${name}: grades`);
        for (const [level, grade] of Object.entries(grades ?? {})) {
          const engineers = record(grade)?.engineers;
          if (!Array.isArray(engineers) || !engineers.every((e) => typeof e === 'string'))
            problems.push(`${group} ${name} G${level}: engineers`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
