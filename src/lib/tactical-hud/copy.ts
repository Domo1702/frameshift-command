import { translator } from '../../localization/i18n';
import { english } from '../../localization/catalogues';
import { renderNotificationCopy } from '../notification-copy';
import { messageText, readLocalizedMessage } from '../../localization/messages';
import { englishLocale, isLocale, type LocaleId } from '../../localization/locale-registry';
import { gameLabel } from '../../localization/terminology/presentation';
import { journalSymbol } from '../catalog';
import { hasKey } from '../closed-sets';
import { displayFormat } from '../../localization/formatters';
import { spelledOut } from '../../localization/game-text';
import type { HudActivityReason } from '../generated/HudActivityReason';
import type { MiningContent } from '../generated/MiningContent';
import type { Category, Notice, Preset } from './production';
import type { anchors, Mode, Panel, Priority } from './model';

export function tHud(
  key: keyof typeof english.overlay.liveHud,
  arguments_: { value?: string } = {},
  locale?: string,
): string {
  const engine = translator.engine;
  return engine.isInitialized
    ? engine.t(`overlay:liveHud.${key}`, { ...arguments_, ...(locale ? { lng: locale } : {}) })
    : english.overlay.liveHud[key].replace('{{value}}', arguments_.value ?? '—');
}

type Leaves<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaves<T[K]>}`;
}[keyof T & string];
/** A key of the HUD's own vocabulary and demonstration content in the overlay catalogue. */
export type HudCopyKey = Leaves<Pick<typeof english.overlay, 'hudTerms' | 'demoHud'>>;

/** Translates `overlay:<key>` outside React; English before the catalogues are loaded. */
export function tCopy(
  key: HudCopyKey,
  arguments_: Record<string, string | number> = {},
  locale?: string,
): string {
  const engine = translator.engine;
  if (engine.isInitialized)
    return engine.t(`overlay:${key}`, { ...arguments_, ...(locale ? { lng: locale } : {}) });
  let value: unknown = english.overlay;
  for (const part of key.split('.'))
    value = value && typeof value === 'object' ? Reflect.get(value, part) : undefined;
  return String(value).replace(/{{(\w+)}}/g, (_, name: string) => String(arguments_[name] ?? '—'));
}

/** Whether HUD copy for `locale` (or the display language) is English, the stored form. */
export function englishCopy(locale?: string) {
  const language = locale ?? translator.engine.language;
  return !isLocale(language) || language === englishLocale;
}

const menuKeys = {
  'No reported focus': 'noFocus',
  'Internal panel': 'internalPanel',
  'External panel': 'externalPanel',
  Communications: 'communications',
  'Role panel': 'rolePanel',
  'Station services': 'stationServices',
  'Galaxy map': 'galaxyMap',
  'System map': 'systemMap',
  Orrery: 'orrery',
  FSS: 'fss',
  DSS: 'dss',
  Codex: 'codex',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.menu>;
/** A game interface name from `menuNames`, in the display language. */
export function menuText(name: string) {
  return hasKey(menuKeys, name) ? tCopy(`hudTerms.menu.${menuKeys[name]}`) : name;
}

// The visibility reasons are stored and exchanged in English (`decide`, the renderer and the Rust runtime).
const reasonKeys = {
  'Emergency hide is active': 'emergencyHide',
  'Feature disabled': 'featureDisabled',
  'Game window unavailable': 'gameUnavailable',
  'Essential game state unknown': 'stateUnknown',
  'Waiting for matching game session': 'waitingForSession',
  'Unsupported player context': 'unsupportedContext',
  'Cockpit panel suppression': 'cockpitPanels',
  'Communications suppression': 'communications',
  'Station services suppression': 'stationServices',
  'Galaxy map suppression': 'galaxyMap',
  'System map suppression': 'systemMap',
  'Orrery or Codex suppression': 'orreryOrCodex',
  'Scanner suppression': 'scanners',
  'Hyperspace suppression': 'hyperspace',
  'Game minimized': 'gameMinimized',
  'Game inactive': 'gameInactive',
  'Display mode disabled': 'displayModeDisabled',
  'Eligible to render': 'eligible',
  'Waiting for production frame': 'waitingForProductionFrame',
  'Runtime stopped': 'runtimeStopped',
  'Starting renderer': 'startingRenderer',
  'Renderer unavailable': 'rendererUnavailable',
  'Desktop runtime unavailable': 'desktopRuntimeUnavailable',
  'No visible cards': 'noVisibleCards',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.reason>;
/** A visibility reason in the display language; one this code does not know is shown as reported. */
export function reasonText(reason: string) {
  if (hasKey(reasonKeys, reason)) return tCopy(`hudTerms.reason.${reasonKeys[reason]}`);
  const menu = reason.endsWith(' suppression') ? reason.slice(0, -' suppression'.length) : '';
  return hasKey(menuKeys, menu)
    ? tCopy('hudTerms.reason.menuSuppression', { value: menuText(menu) })
    : reason;
}

const runtimeKeys = {
  Stopped: 'stopped',
  Starting: 'starting',
  Running: 'running',
  Recovering: 'recovering',
  Failed: 'failed',
  Unavailable: 'unavailable',
  Pending: 'pending',
  Disconnected: 'disconnected',
  Handshaking: 'handshaking',
  Connected: 'connected',
  None: 'none',
  'Status unavailable': 'statusUnavailable',
  'Status.json reconciled': 'statusReconciled',
  'Browser preview': 'browserPreview',
  Browser: 'browser',
  'Desktop required': 'desktopRequired',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.runtime>;
/** A renderer status value (process, connection, telemetry, last IPC result) in the display language. */
export function runtimeText(value: string) {
  if (hasKey(runtimeKeys, value)) return tCopy(`hudTerms.runtime.${runtimeKeys[value]}`);
  const update = /^HUD update (\d+) acknowledged$/.exec(value);
  return update ? tCopy('hudTerms.runtime.updateAcknowledged', { value: update[1] }) : value;
}

const lifecycleKeys = {
  Disconnected: 'disconnected',
  Initialising: 'initialising',
  Replaying: 'replaying',
  Discovering: 'discovering',
  Live: 'live',
  Degraded: 'degraded',
  'Simulated replay': 'simulatedReplay',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.lifecycle>;
/** The journal source lifecycle in the display language. */
export function lifecycleText(value: string) {
  return hasKey(lifecycleKeys, value) ? tCopy(`hudTerms.lifecycle.${lifecycleKeys[value]}`) : value;
}

/** Why the adaptive HUD shows its activity and layout (`hud_adaptive.rs` `HudActivityReason`), in words. */
export function activityReasonText(reason: HudActivityReason, locale?: string) {
  return tCopy(`hudTerms.activityReason.${reason}`, {}, locale);
}

/** A Tactical HUD store error: one of the HUD's own (`hudTerms.error`), or a runtime's message as it reported it. */
export type HudError = { key: keyof typeof english.overlay.hudTerms.error } | { reported: string };
/** A Tactical HUD store error in the display language. */
export function hudErrorText(error: HudError) {
  return 'key' in error ? tCopy(`hudTerms.error.${error.key}`) : error.reported;
}

const contextKeys = {
  Taxi: 'taxi',
  'On foot': 'onFoot',
  SRV: 'srv',
  Fighter: 'fighter',
  Multicrew: 'multicrew',
  Cockpit: 'cockpit',
  Unknown: 'unknown',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.playerContext>;
/** The reported player context (`player.context`) in the display language. */
export function playerContextText(value: string | undefined, locale?: string) {
  return value !== undefined && hasKey(contextKeys, value)
    ? tCopy(`hudTerms.playerContext.${contextKeys[value]}`, {}, locale)
    : value;
}

/** A HUD layout mode (`modeNames`) in the display language. */
export function modeText(mode: Mode) {
  return tCopy(`hudTerms.mode.${mode}`);
}
/** A notification priority in the display language; English keeps its lower-case id. */
export function priorityText(priority: Priority) {
  return tCopy(`hudTerms.priority.${priority}`);
}
const anchorKeys = {
  'top-right': 'topRight',
  'top-left': 'topLeft',
  'bottom-right': 'bottomRight',
  'bottom-left': 'bottomLeft',
} as const satisfies Record<(typeof anchors)[number], keyof typeof english.overlay.hudTerms.anchor>;
/** A notification position in the display language. */
export function anchorText(anchor: (typeof anchors)[number]) {
  return tCopy(`hudTerms.anchor.${anchorKeys[anchor]}`);
}
/** A notification category (`categories`) in the display language. */
export function categoryText(category: Category) {
  return tCopy(`hudTerms.category.${category}`);
}
const presetKeys = {
  Balanced: 'balanced',
  Minimal: 'minimal',
  'Critical only': 'criticalOnly',
  Mining: 'mining',
  Exobiology: 'exobiology',
  Combat: 'combat',
  Exploration: 'exploration',
  Custom: 'custom',
} as const satisfies Record<Preset, keyof typeof english.overlay.hudTerms.preset>;
/** A stored notification preset name in the display language. */
export function presetText(preset: Preset) {
  return tCopy(`hudTerms.preset.${presetKeys[preset]}`);
}
const panelKeys = {
  left: 'left',
  right: 'right',
  top: 'top',
  bottom: 'bottom',
  'prospect-cue': 'prospectCue',
} as const satisfies Record<Panel, keyof typeof english.overlay.hudTerms.panel>;
/** A HUD panel's name in the display language. */
export function panelText(panel: Panel) {
  return tCopy(`hudTerms.panel.${panelKeys[panel]}`);
}
/** The panel's own key, for catalogue groups that list panels. */
export const panelKey = (panel: Panel) => panelKeys[panel];

export function hudNoticeCopy(notice: Notice) {
  const engine = translator.engine;
  const locale = engine.language;
  if (!isLocale(locale) || locale === englishLocale)
    return { title: notice.title, detail: notice.message };
  const visual = renderNotificationCopy({ title: notice.localizedTitle }, engine, locale);
  const detail = readLocalizedMessage(notice.localizedDetail);
  return {
    title: visual.title ?? notice.title,
    detail:
      detail?.messageKey === 'notifications:operations.hullAt'
        ? messageText(engine, locale, detail)
        : notice.message,
  };
}

const replayRecordKeys: Readonly<
  Record<string, keyof typeof english.overlay.hudTerms.journalEvent>
> = {
  'Duplicate source event': 'duplicate',
  'Malformed record rejected': 'malformed',
};
/**
 * A journal event a replay reports (`ShipTargeted`) as words, in the display language: never the event's name. An
 * event without words of its own is spelled out from its name (`CarrierJump` reads "Carrier jump").
 */
export function journalEventText(event: string) {
  const events = english.overlay.hudTerms.journalEvent;
  const key = replayRecordKeys[event] ?? (hasKey(events, event) ? event : undefined);
  if (key) return tCopy(`hudTerms.journalEvent.${key}`);
  return spelledOut(event);
}

const legalStatusKeys = {
  clean: 'clean',
  wanted: 'wanted',
  lawless: 'lawless',
  enemy: 'enemy',
  wantedenemy: 'wantedEnemy',
  hunter: 'hunter',
  allied: 'allied',
  warrant: 'warrant',
  illegalcargo: 'illegalCargo',
  speeding: 'speeding',
  hostile: 'hostile',
  passengerwanted: 'passengerWanted',
  unknown: 'unknown',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.legalStatus>;
/** A ship's legal status as `ShipTargeted` reports it (`WantedEnemy`), in words in the display language. */
export function legalStatusText(status: string, locale?: string) {
  const id = status.toLowerCase().replace(/[^a-z]/g, '');
  if (hasKey(legalStatusKeys, id))
    return tCopy(`hudTerms.legalStatus.${legalStatusKeys[id]}`, {}, locale);
  if (id === 'thargoid') return gameLabel(hudLocale(locale), 'allegiance', 'Thargoid', 'Thargoid');
  return spelledOut(status);
}

/**
 * A pilot's name as `ShipTargeted` reports it. An NPC's name arrives as a game text key when the journal leaves out
 * the readable one (`$npc_name_decorate:#name=Mal Paul;`); the name inside it is used, or words for the kind of pilot.
 */
export function pilotNameText(pilot: string, locale?: string) {
  if (!pilot.startsWith('$')) return pilot;
  const named = /#name=([^;]+);?$/.exec(pilot)?.[1]?.trim();
  if (named) return named;
  const kind = /^\$ShipName_(Police|Military)/i.exec(pilot)?.[1]?.toLowerCase();
  return tCopy(
    kind === 'police'
      ? 'hudTerms.pilot.security'
      : kind === 'military'
        ? 'hudTerms.pilot.military'
        : 'hudTerms.pilot.npc',
    {},
    locale,
  );
}

const subsystemKeys = {
  powerplant: 'powerPlant',
  engine: 'thrusters',
  engines: 'thrusters',
  mainengines: 'thrusters',
  hyperdrive: 'frameShiftDrive',
  frameshiftdrive: 'frameShiftDrive',
  lifesupport: 'lifeSupport',
  powerdistributor: 'powerDistributor',
  sensors: 'sensors',
  fueltank: 'fuelTank',
  shieldgenerator: 'shieldGenerator',
  cargohatch: 'cargoHatch',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.subsystem>;
/**
 * A targeted subsystem. The journal's readable name is shown as it is; a game symbol (`$int_powerplant_name;`, used
 * when the readable name is missing) is named in words: core modules here, weapons and other modules by the catalogue.
 */
export function subsystemText(subsystem: string, locale?: string) {
  if (!subsystem.startsWith('$') && !/^[a-z]+_[a-z0-9_]+$/.test(subsystem)) return subsystem;
  const symbol = journalSymbol(subsystem);
  const core = /^(?:int_|ext_)?([a-z]+?)(?:_size\d+.*)?$/.exec(symbol)?.[1] ?? symbol;
  if (hasKey(subsystemKeys, core))
    return tCopy(`hudTerms.subsystem.${subsystemKeys[core]}`, {}, locale);
  const module = gameLabel(hudLocale(locale), 'module', symbol, '');
  return module && module.toLowerCase() !== symbol.replaceAll('_', ' ')
    ? module
    : spelledOut(subsystem);
}

const attackTargetKeys = {
  Fighter: 'fighter',
  Mothership: 'mothership',
  You: 'you',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.attackTarget>;
/** What `UnderAttack` says was hit (`Fighter`, `Mothership`, `You`), in words; anything else is left out. */
export function attackTargetText(target: unknown, locale?: string) {
  return typeof target === 'string' && hasKey(attackTargetKeys, target)
    ? tCopy(`hudTerms.attackTarget.${attackTargetKeys[target]}`, {}, locale)
    : undefined;
}

/** A prospector's material content (`mining_intel.rs` `Content`) in the display language. */
export function contentText(content: MiningContent, locale?: string) {
  return tCopy(`hudTerms.content.${content}`, {}, locale);
}

const capabilityClasses = {
  DIRECT: 'direct',
  SNAPSHOT: 'snapshot',
  DERIVED: 'derived',
  ESTIMATE: 'estimate',
  ESTIMATED: 'estimate',
  UNAVAILABLE: 'unavailable',
  SIMULATED: 'simulated',
} as const satisfies Record<string, keyof typeof english.overlay.hudTerms.capability.class>;
/** How a HUD telemetry field is known (`DIRECT`, `SNAPSHOT`, ...), in words. */
export function capabilityClassText(classification: string) {
  return hasKey(capabilityClasses, classification)
    ? tCopy(`hudTerms.capability.class.${capabilityClasses[classification]}`)
    : spelledOut(classification);
}
/** A HUD telemetry field (`combat.target.legalStatus`) in words; an unnamed one is spelled out from its last part. */
export function capabilityFieldText(field: string) {
  const fields = english.overlay.hudTerms.capability.field;
  const key = field.replaceAll('.', '_');
  return hasKey(fields, key)
    ? tCopy(`hudTerms.capability.field.${key}`)
    : spelledOut(field.split('.').pop() ?? field);
}

/** The display language the HUD copy is in (`locale` when given), for game terms and number formats. */
export function hudLocale(locale?: string): LocaleId {
  const language = locale ?? translator.engine.language;
  return isLocale(language) ? language : englishLocale;
}

/** Credits on the HUD (`2,460,000 CR`), in the display language's number format. */
export const hudCredits = (value: number, locale?: string) =>
  displayFormat(hudLocale(locale)).integer(value) + ' CR';
