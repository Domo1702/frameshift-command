import { catalog, normalize } from './catalog';
import { isOneOf } from './closed-sets';
import type { Commander } from './types';
import media from '../../data/engineer-media.json';
export const engineerReferenceSource = 'https://inara.cz/elite/engineers/';
export const engineerReferenceVersion = '2026-10-12.1';
// Curated gameplay facts; source prose is not embedded. Unknown conditions stay explicit.
const rows = [
  [
    'Felicity Farseer',
    'Deciat',
    'Farseer Inc',
    'Public; exploration Scout',
    '1 Meta Alloy',
    'Exploration',
    2,
  ],
  [
    'Elvira Martuuk',
    'Khun',
    'Long Sight Base',
    'Public; 300 LY from starting system',
    '3 Soontill Relics',
  ],
  [
    'Tod "The Blaster" McQuinn',
    'Wolf 397',
    'Trophy Camp',
    'Public; more than 15 bounty vouchers',
    '100,000 Cr bounty vouchers',
  ],
  ['The Dweller', 'Wyrd', 'Black Hide', 'Public; trade at 5 black markets', '500,000 Cr'],
  [
    'Liz Ryder',
    'Eurybia',
    'Demolition Unlimited',
    'Public; Eurybia Blue Mafia cordial/friendly',
    '200 Landmines',
  ],
  [
    'Juri Ishmaak',
    'Giryak',
    "Pater's Memorial",
    'Farseer referral; more than 50 federal combat bonds',
    'Federal combat bonds: 100,000 or 1,000,000 Cr; source conditions unresolved',
  ],
  [
    'Colonel Bris Dekker',
    'Sol',
    "Dekker's Yard",
    'Juri referral; Federation friendly; Sol permit',
    'Federal combat bonds: 1,000,000 or 10,000,000 Cr; source conditions unresolved',
  ],
  [
    'The Sarge',
    'Beta-3 Tucani',
    'The Beach',
    'Juri referral; Federal Navy Midshipman',
    '50 Aberrant Shield Pattern Analysis',
    'Federation',
    3,
  ],
  [
    'Marco Qwent',
    'Sirius',
    'Qwent Research Base',
    'Martuuk referral; Sirius Corporation invitation and permit',
    '25 Modular Terminals',
  ],
  [
    'Chloe Sedesi',
    'Shenve',
    'Cinder Dock',
    'Qwent referral; 5,000 LY from starting system',
    '25 Sensor Fragments',
  ],
  [
    'Professor Palin',
    'Arque',
    'Abel Laboratory',
    'Qwent referral; 5,000 LY from starting system',
    '25 Sensor Fragments',
  ],
  [
    'Lori Jameson',
    'Shinrarta Dezhra',
    'Jameson Base',
    'Qwent referral; combat Dangerous; Shinrarta permit',
    '25 Kongga Ale',
    'Combat',
    6,
  ],
  [
    'Lei Cheung',
    'Laksak',
    "Trader's Rest",
    'Dweller referral; trade at more than 50 markets',
    '200 Gold',
  ],
  [
    'Ram Tah',
    'Meene',
    'Phoenix Base',
    'Lei referral; exploration Surveyor',
    '50 Classified Scan Databanks',
    'Exploration',
    3,
  ],
  [
    'Selene Jean',
    'Kuk',
    "Prospector's Rest",
    'McQuinn referral; mine 500 t ore',
    '10 mined Painite',
  ],
  [
    'Bill Turner',
    'Alioth',
    'Turner Metallics Inc',
    'Selene referral; Alliance friendly, Alioth Independents allied; permit',
    '50 Bromellite',
  ],
  [
    'Didi Vatermann',
    'Leesti',
    'Vatermann LLC',
    'Selene referral; trade Merchant',
    '50 Lavian Brandy',
    'Trade',
    4,
  ],
  [
    'Hera Tani',
    'Kuwemaki',
    "The Jet's Hole",
    'Ryder referral; Imperial Navy Outsider',
    '50 Kamitra Cigars',
    'Empire',
    1,
  ],
  [
    'Broo Tarquin',
    'Muang',
    "Broo's Legacy",
    'Hera referral; combat Competent',
    '50 Fujin Tea',
    'Combat',
    3,
  ],
  [
    'Tiana Fortune',
    'Achenar',
    "Fortune's Loss",
    'Hera referral; Empire friendly; Achenar permit',
    '50 Decoded Emission Data',
  ],
  [
    'Zacariah Nemo',
    'Yoru',
    'Nemo Cyber Party Base',
    'Martuuk referral; Party of Yoru invitation',
    '25 Xihe Companions',
  ],
  [
    'Mel Brandon',
    'Luchtaine',
    'The Brig',
    'Martuuk referral; Colonia Council invitation',
    '100,000 Cr bounty vouchers',
  ],
  [
    'Marsha Hicks',
    'Tir',
    'The Watchtower',
    'Dweller referral; exploration Surveyor',
    '10 mined Osmium',
    'Exploration',
    3,
  ],
  [
    'Petra Olmanova',
    'Asura',
    'Sanctuary',
    'McQuinn referral; combat Expert',
    '200 Progenitor Cells',
    'Combat',
    4,
  ],
  [
    'Etienne Dorn',
    'Los',
    "Kraken's Retreat",
    'Ryder referral; trade Dealer',
    '25 Occupied Escape Pods',
    'Trade',
    3,
  ],
  ['Domino Green', 'Orishis', 'The Jackrabbit', '100 LY shuttle travel', 'Referral: 5 Push'],
  [
    'Hero Ferrari',
    'Siris',
    'Nevermore Terrace',
    '10 surface conflict zones',
    'Referral: 5 Settlement Defence Plans',
  ],
  [
    'Jude Navarro',
    'Aurai',
    "Marshall's Drift",
    '10 Restore/Reactivation missions',
    'Referral: 5 Genetic Repair Meds',
  ],
  [
    'Kit Fowler',
    'Capoya',
    'The Last Call',
    'Domino referral; sell 5 Opinion Polls',
    'Referral: 5 Surveillance Equipment',
  ],
  [
    'Yarden Bond',
    'Bayan',
    'Salamander Bank',
    'Kit referral; sell 5 Smear Campaign Plans',
    'No further referral requirement listed',
  ],
  [
    'Terra Velasquez',
    'Shou Xing',
    "Rascal's Choice",
    'Jude referral; 6 covert theft/heist missions',
    'Referral: 15 Financial Projections',
  ],
  [
    'Oden Geiger',
    'Candiaei',
    "Ankh's Promise",
    'Terra referral; sell 20 total Biological Sample/Employee Genetic Data/Genetic Research',
    'No further referral requirement listed',
  ],
  [
    'Wellington Beck',
    'Jolapa',
    'Beck Facility',
    'Ferrari referral; sell 15 total Multimedia/Classic Entertainment/Cat Media',
    'Referral: 5 Insight Entertainment Suites',
  ],
  [
    'Uma Laszlo',
    'Xuane',
    "Laszlo's Resolve",
    'Beck referral; Sirius Corporation unfriendly or lower',
    'No further referral requirement listed',
  ],
  [
    'Eleanor Bresa',
    'Desy',
    'Bresa Modifications',
    'Visit 5 Colonia settlements',
    'Referral: 10 Digital Designs',
  ],
  [
    'Rosa Dayette',
    'Kojeara',
    "Rosa's Shop",
    'Sell 10 Culinary/Cocktail Recipes in Colonia',
    'Referral: 10 Manufacturing Instructions',
  ],
  [
    'Baltanos',
    'Deriso',
    'The Divine Apparatus',
    'Colonia Council friendly',
    'Referral: 10 Faction Associates',
  ],
  [
    'Yi Shen',
    'Einheriar',
    'Eidolon Hold',
    'Complete Baltanos/Bresa/Dayette referrals',
    'Referral tasks establish invitation',
  ],
] as const;
// Odyssey unlock actions are separate from the donations that refer another
// engineer. Invitation alone does not prove either action has been completed.
const personalUnlocks: Record<string, string> = {
  'Domino Green': 'Travel at least 100 LY in Apex shuttles',
  'Hero Ferrari': 'Complete 10 surface conflict zones',
  'Jude Navarro': 'Complete 10 Restore or Reactivation missions',
  'Kit Fowler': 'Sell 5 Opinion Polls to bartenders',
  'Yarden Bond': 'Sell 5 Smear Campaign Plans to bartenders',
  'Terra Velasquez': 'Complete 6 Covert Theft or Covert Heist missions',
  'Oden Geiger':
    'Sell 20 total Biological Samples, Employee Genetic Data or Genetic Research to bartenders',
  'Wellington Beck':
    'Sell 15 total Multimedia Entertainment, Classic Entertainment or Cat Media to bartenders',
  'Uma Laszlo': 'Reach Unfriendly reputation or lower with Sirius Corporation',
  'Eleanor Bresa': 'Visit 5 settlements in the Colonia system',
  'Rosa Dayette': 'Sell 10 total Culinary Recipes or Cocktail Recipes to stations in Colonia',
  Baltanos: 'Reach Friendly reputation with Colonia Council',
  'Yi Shen': 'Complete the referral tasks for Baltanos, Eleanor Bresa and Rosa Dayette',
};
export const engineerReferences = rows.map((r) => ({
  name: r[0],
  system: r[1],
  base: r[2],
  meeting: r[3],
  unlock: personalUnlocks[r[0]] ?? r[4],
  kind: personalUnlocks[r[0]] ? ('personal' as const) : ('ship' as const),
  referral:
    personalUnlocks[r[0]] && r[4].startsWith('Referral:')
      ? r[4].replace(/^Referral:\s*/, '')
      : undefined,
  rank: r.length > 5 ? String(r[5]) : undefined,
  minimumRank: r.length > 6 ? Number(r[6]) : undefined,
}));
export const engineerKey = (name: string) => normalize(name.replace('Felicty', 'Felicity'));
const portraits = new Map(media.portraits.map((p) => [p.key, p]));
const references = new Map(engineerReferences.map((r) => [engineerKey(r.name), r]));
export const engineerPortrait = (name: string) => portraits.get(engineerKey(name));
export const engineerReference = (name: string) => references.get(engineerKey(name));
/** The engineering groups an engineer's specialties come from, in the order they are listed. */
const specialtyGroups = [
  'fsd',
  's',
  'sg',
  't',
  'pp',
  'pd',
  'sb',
  'mc',
  'rg',
  'c',
  'mr',
  'bh',
  'hr',
  'fs',
  'ss',
  'ls',
] as const;
const specialties = new Map<string, Set<string>>();
for (const [group, data] of Object.entries(catalog.engineeringModules)) {
  if (!isOneOf(specialtyGroups, group)) continue;
  for (const blueprint of Object.values(data.blueprints)) {
    for (const grade of Object.values(blueprint.grades))
      for (const name of grade.engineers) {
        const key = engineerKey(name),
          found = specialties.get(key) ?? new Set<string>();
        found.add(group);
        specialties.set(key, found);
      }
  }
}
export type EngineerSpecialty = (typeof specialtyGroups)[number] | 'personal';
/**
 * An engineer's first three specialties as codes (`fsd`, `s`), or `personal` for an Odyssey engineer; a screen names
 * them with `engineering:engineerReference.specialty.<code>`.
 */
export function engineerSpecialtyCodes(name: string): EngineerSpecialty[] {
  const found = specialties.get(engineerKey(name));
  if (found) return specialtyGroups.filter((group) => found.has(group)).slice(0, 3);
  return engineerReference(name)?.kind === 'personal' ? ['personal'] : [];
}
export function engineerRankCheck(
  c: Commander | undefined,
  reference: (typeof engineerReferences)[number],
) {
  if (!reference.rank || reference.minimumRank == null) return null;
  const rank = commanderRank(c, reference.rank);
  return rank != null ? rank >= reference.minimumRank : null;
}
const rankFields = [
  'Combat',
  'Trade',
  'Explore',
  'Soldier',
  'Exobiologist',
  'Empire',
  'Federation',
  'CQC',
] as const;
/**
 * The commander's rank in the category an engineer reference names ("Exploration" is the journal's Explore): the
 * last promotion when there is one, otherwise the Rank table.
 */
export function commanderRank(c: Commander | undefined, rank: string): number | undefined {
  const category = rank === 'Exploration' ? 'Explore' : rank;
  const field = rankFields.find((f) => f === category);
  return field ? (c?.ranks?.Promotion?.[field] ?? c?.ranks?.Rank?.[field]) : undefined;
}
