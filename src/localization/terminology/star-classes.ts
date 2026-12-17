import type { LocaleId } from '../locale-registry';

type Names = Readonly<Record<Exclude<LocaleId, 'en-GB'>, string>>;
/** A journal star type FrameShift names itself: its English name, Spansh's name for it, and its translations. */
export type StarClassName = {
  readonly english: string;
  readonly spansh?: string;
  readonly names: Names;
};

const whiteDwarf = (code: string): StarClassName => ({
  english: `White dwarf (${code})`,
  spansh: `White Dwarf (${code}) Star`,
  names: {
    'de-DE': `Weißer Zwerg (${code})`,
    'fr-FR': `Naine blanche (${code})`,
    'es-ES': `Enana blanca (${code})`,
    'ru-RU': `Белый карлик (${code})`,
    'pt-BR': `Anã branca (${code})`,
  },
});
const wolfRayet = (code: string, spansh: string): StarClassName => ({
  english: code === 'W' ? 'Wolf-Rayet star' : `Wolf-Rayet star (${code})`,
  spansh,
  names: {
    'de-DE': code === 'W' ? 'Wolf-Rayet-Stern' : `Wolf-Rayet-Stern (${code})`,
    'fr-FR': code === 'W' ? 'Étoile Wolf-Rayet' : `Étoile Wolf-Rayet (${code})`,
    'es-ES': code === 'W' ? 'Estrella Wolf-Rayet' : `Estrella Wolf-Rayet (${code})`,
    'ru-RU': code === 'W' ? 'Звезда Вольфа — Райе' : `Звезда Вольфа — Райе (${code})`,
    'pt-BR': code === 'W' ? 'Estrela Wolf-Rayet' : `Estrela Wolf-Rayet (${code})`,
  },
});
const carbonStar = (code: string): StarClassName => ({
  english: `Carbon star (${code})`,
  spansh: `${code} Star`,
  names: {
    'de-DE': `Kohlenstoffstern (${code})`,
    'fr-FR': `Étoile carbonée (${code})`,
    'es-ES': `Estrella de carbono (${code})`,
    'ru-RU': `Углеродная звезда (${code})`,
    'pt-BR': `Estrela de carbono (${code})`,
  },
});
const typed = (code: string): StarClassName => ({
  english: `${code}-type star`,
  spansh: `${code}-type Star`,
  names: {
    'de-DE': `${code}-Stern`,
    'fr-FR': `Étoile de type ${code}`,
    'es-ES': `Estrella de tipo ${code}`,
    'ru-RU': `Звезда типа ${code}`,
    'pt-BR': `Estrela do tipo ${code}`,
  },
});

/**
 * The journal's star types beyond the bare spectral letters (`O` … `Y`, which the game shows as the class itself):
 * giants and supergiants, proto-stars, white dwarfs, Wolf-Rayet and carbon stars, and the remnants. No pinned source
 * translates them, so the words are FrameShift's own.
 */
export const starClassNames: Readonly<Record<string, StarClassName>> = {
  TTS: {
    english: 'T Tauri star',
    spansh: 'T Tauri Star',
    names: {
      'de-DE': 'T-Tauri-Stern',
      'fr-FR': 'Étoile T Tauri',
      'es-ES': 'Estrella T Tauri',
      'ru-RU': 'Звезда типа T Тельца',
      'pt-BR': 'Estrela T Tauri',
    },
  },
  AeBe: {
    english: 'Herbig Ae/Be star',
    spansh: 'Herbig Ae/Be Star',
    names: {
      'de-DE': 'Herbig-Ae/Be-Stern',
      'fr-FR': 'Étoile de Herbig Ae/Be',
      'es-ES': 'Estrella Herbig Ae/Be',
      'ru-RU': 'Звезда Хербига Ae/Be',
      'pt-BR': 'Estrela Herbig Ae/Be',
    },
  },
  K_OrangeGiant: {
    english: 'Orange giant (K)',
    spansh: 'K (Yellow-Orange giant) Star',
    names: {
      'de-DE': 'Orangefarbener Riese (K)',
      'fr-FR': 'Géante orange (K)',
      'es-ES': 'Gigante naranja (K)',
      'ru-RU': 'Оранжевый гигант (K)',
      'pt-BR': 'Gigante laranja (K)',
    },
  },
  M_RedGiant: {
    english: 'Red giant (M)',
    spansh: 'M (Red giant) Star',
    names: {
      'de-DE': 'Roter Riese (M)',
      'fr-FR': 'Géante rouge (M)',
      'es-ES': 'Gigante roja (M)',
      'ru-RU': 'Красный гигант (M)',
      'pt-BR': 'Gigante vermelha (M)',
    },
  },
  M_RedSuperGiant: {
    english: 'Red supergiant (M)',
    spansh: 'M (Red super giant) Star',
    names: {
      'de-DE': 'Roter Überriese (M)',
      'fr-FR': 'Supergéante rouge (M)',
      'es-ES': 'Supergigante roja (M)',
      'ru-RU': 'Красный сверхгигант (M)',
      'pt-BR': 'Supergigante vermelha (M)',
    },
  },
  A_BlueWhiteSuperGiant: {
    english: 'Blue-white supergiant (A)',
    spansh: 'A (Blue-White super giant) Star',
    names: {
      'de-DE': 'Blau-weißer Überriese (A)',
      'fr-FR': 'Supergéante bleu-blanc (A)',
      'es-ES': 'Supergigante azul-blanca (A)',
      'ru-RU': 'Бело-голубой сверхгигант (A)',
      'pt-BR': 'Supergigante azul-branca (A)',
    },
  },
  B_BlueWhiteSuperGiant: {
    english: 'Blue-white supergiant (B)',
    spansh: 'B (Blue-White super giant) Star',
    names: {
      'de-DE': 'Blau-weißer Überriese (B)',
      'fr-FR': 'Supergéante bleu-blanc (B)',
      'es-ES': 'Supergigante azul-blanca (B)',
      'ru-RU': 'Бело-голубой сверхгигант (B)',
      'pt-BR': 'Supergigante azul-branca (B)',
    },
  },
  F_WhiteSuperGiant: {
    english: 'White supergiant (F)',
    spansh: 'F (White super giant) Star',
    names: {
      'de-DE': 'Weißer Überriese (F)',
      'fr-FR': 'Supergéante blanche (F)',
      'es-ES': 'Supergigante blanca (F)',
      'ru-RU': 'Белый сверхгигант (F)',
      'pt-BR': 'Supergigante branca (F)',
    },
  },
  G_WhiteSuperGiant: {
    english: 'Yellow-white supergiant (G)',
    spansh: 'G (White-Yellow super giant) Star',
    names: {
      'de-DE': 'Gelb-weißer Überriese (G)',
      'fr-FR': 'Supergéante jaune-blanc (G)',
      'es-ES': 'Supergigante blanca-amarilla (G)',
      'ru-RU': 'Жёлто-белый сверхгигант (G)',
      'pt-BR': 'Supergigante branco-amarela (G)',
    },
  },
  ...Object.fromEntries(
    [
      'D',
      'DA',
      'DAB',
      'DAO',
      'DAZ',
      'DAV',
      'DB',
      'DBZ',
      'DBV',
      'DO',
      'DOV',
      'DQ',
      'DC',
      'DCV',
      'DX',
    ].map((code) => [code, whiteDwarf(code)]),
  ),
  W: wolfRayet('W', 'Wolf-Rayet Star'),
  WN: wolfRayet('WN', 'Wolf-Rayet N Star'),
  WNC: wolfRayet('WNC', 'Wolf-Rayet NC Star'),
  WC: wolfRayet('WC', 'Wolf-Rayet C Star'),
  WO: wolfRayet('WO', 'Wolf-Rayet O Star'),
  ...Object.fromEntries(
    ['CS', 'C', 'CN', 'CJ', 'CH', 'CHd'].map((code) => [code, carbonStar(code)]),
  ),
  MS: typed('MS'),
  S: typed('S'),
  N: {
    english: 'Neutron star',
    spansh: 'Neutron Star',
    names: {
      'de-DE': 'Neutronenstern',
      'fr-FR': 'Étoile à neutrons',
      'es-ES': 'Estrella de neutrones',
      'ru-RU': 'Нейтронная звезда',
      'pt-BR': 'Estrela de nêutrons',
    },
  },
  H: {
    english: 'Black hole',
    spansh: 'Black Hole',
    names: {
      'de-DE': 'Schwarzes Loch',
      'fr-FR': 'Trou noir',
      'es-ES': 'Agujero negro',
      'ru-RU': 'Чёрная дыра',
      'pt-BR': 'Buraco negro',
    },
  },
  SupermassiveBlackHole: {
    english: 'Supermassive black hole',
    spansh: 'Supermassive Black Hole',
    names: {
      'de-DE': 'Supermassereiches Schwarzes Loch',
      'fr-FR': 'Trou noir supermassif',
      'es-ES': 'Agujero negro supermasivo',
      'ru-RU': 'Сверхмассивная чёрная дыра',
      'pt-BR': 'Buraco negro supermassivo',
    },
  },
  X: {
    english: 'Exotic star',
    spansh: 'Exotic',
    names: {
      'de-DE': 'Exotischer Stern',
      'fr-FR': 'Étoile exotique',
      'es-ES': 'Estrella exótica',
      'ru-RU': 'Экзотическая звезда',
      'pt-BR': 'Estrela exótica',
    },
  },
};
