import type { i18n } from 'i18next';
import type { LocalizedMessage } from '../lib/generated/LocalizedMessage';
import { record } from '../lib/source-row';
import { displayFormat } from './formatters';
import type { LocaleId } from './locale-registry';

/** A Rust command error the commander can act on; its words live in the `errors` catalogue. */
export type ErrorMessage = Extract<LocalizedMessage, { messageKey: `errors:${string}` }>;
type ErrorKey = ErrorMessage['messageKey'];
/**
 * How an argument is shown: `count` as a number in the display language, `time` (an RFC 3339 instant) as a date and
 * time in the display language, `code` (an HTTP status) and `text` as sent.
 */
type ArgumentKind = 'count' | 'code' | 'time' | 'text';
type ArgumentKinds<M> = M extends { arguments: infer A }
  ? { readonly [K in keyof A]-?: A[K] extends number ? 'count' | 'code' : 'time' | 'text' }
  : Record<string, never>;

/**
 * Every `errors:` message Rust sends and the kind of each of its arguments. Fails to compile when a Rust variant is
 * missing here, or when its arguments differ.
 */
export const errorArguments: { readonly [M in ErrorMessage as M['messageKey']]: ArgumentKinds<M> } =
  {
    'errors:language.unavailable': {},
    'errors:language.mainWindow': {},
    'errors:language.unsupported': {},
    'errors:commander.selectRecorded': {},
    'errors:commander.selectImported': {},
    'errors:commander.notFound': {},
    'errors:commander.chooseLive': {},
    'errors:commander.chooseLiveMining': {},
    'errors:commander.changedReloadCombat': {},
    'errors:commander.changedRefreshMining': {},
    'errors:commander.changedRefreshInspector': {},
    'errors:profile.changedRetry': {},
    'errors:profile.changedRetrySelected': {},
    'errors:profile.changedSavePlan': {},
    'errors:profile.changedSaveAgain': {},
    'errors:profile.changedSelectSpecies': {},
    'errors:profile.changedSelectLocation': {},
    'errors:journal.chooseDirectory': {},
    'errors:journal.directoryMissing': {},
    'errors:backup.sqliteFile': {},
    'errors:backup.fileName': {},
    'errors:backup.folder': {},
    'errors:backup.folderMissing': {},
    'errors:backup.journalFolder': {},
    'errors:canonn.replay': {},
    'errors:canonn.consent': {},
    'errors:canonn.systemChanged': {},
    'errors:canonn.communityDisabled': {},
    'errors:canonn.noCache': {},
    'errors:canonn.throttled': {},
    'errors:edsm.consent': {},
    'errors:edsm.consentSystemName': {},
    'errors:edsm.routeReplay': {},
    'errors:edsm.routeNoCache': {},
    'errors:edsm.routeThrottled': {},
    'errors:edsm.routeUnreachable': {},
    'errors:edsm.routeUnavailable': {},
    'errors:edsm.galaxyReplay': {},
    'errors:edsm.throttled': {},
    'errors:edsm.stateChanged': {},
    'errors:edsm.radius': {},
    'errors:edsm.systemName': {},
    'errors:markets.replay': {},
    'errors:markets.consent': {},
    'errors:markets.throttled': {},
    'errors:markets.stateChangedFallback': {},
    'errors:markets.stateChanged': {},
    'errors:markets.chooseCommodity': {},
    'errors:search.replay': {},
    'errors:search.consent': {},
    'errors:search.stateChanged': {},
    'errors:search.radius': {},
    'errors:search.preEngineered': {},
    'errors:search.noOutfittingIdentity': {},
    'errors:search.noRingHotspot': {},
    'errors:search.noPlanetaryComposition': {},
    'errors:search.chooseRawMaterial': {},
    'errors:search.securitySystemsOnly': {},
    'errors:search.permitSystemsOnly': {},
    'errors:search.factionStateSystemsOnly': {},
    'errors:search.traderSubtypeStations': {},
    'errors:search.hgeState': {},
    'errors:provider.http': { provider: 'text', status: 'code' },
    'errors:navigation.networkReplay': {},
    'errors:navigation.networkConsent': {},
    'errors:navigation.lookupBusy': {},
    'errors:navigation.routeSize': {},
    'errors:navigation.carrierJumps': {},
    'errors:navigation.carrierRange': {},
    'errors:navigation.routeLimit': {},
    'errors:navigation.waypointLimit': {},
    'errors:navigation.pauseBeforeReplace': {},
    'errors:navigation.routeNotFound': {},
    'errors:navigation.legExceedsRange': {},
    'errors:navigation.reviewImported': {},
    'errors:navigation.otherCarrier': {},
    'errors:navigation.otherShip': {},
    'errors:navigation.routeName': {},
    'errors:navigation.cancelOrPause': {},
    'errors:navigation.sparseReverse': {},
    'errors:navigation.shortcutFormat': {},
    'errors:navigation.shortcutDistinct': {},
    'errors:navigation.unlockHud': {},
    'errors:carrier.unlockOverlay': {},
    'errors:combat.profileName': {},
    'errors:combat.profileLimit': {},
    'errors:combat.missionCount': {},
    'errors:mining.profileSize': {},
    'errors:mining.profileVersion': {},
    'errors:mining.profileInvalid': {},
    'errors:mining.profileSettings': {},
    'errors:mining.thresholds': {},
    'errors:mining.profileExists': {},
    'errors:mining.profileLimit': {},
    'errors:mining.profileUnknown': {},
    'errors:mining.builtInProfile': {},
    'errors:mining.controlUnavailable': {},
    'errors:expedition.name': {},
    'errors:expedition.waypointLimit': {},
    'errors:expedition.bodyRequired': {},
    'errors:expedition.actionUnavailable': {},
    'errors:surface.selectOrganism': {},
    'errors:hud.enableFirst': {},
    'errors:hud.temporaryLayout': {},
    'errors:elitehub.keyInvalid': {},
    'errors:elitehub.keyRemove': {},
    'errors:elitehub.keyStore': {},
    'errors:elitehub.keyRead': {},
    'errors:elitehub.replay': {},
    'errors:elitehub.consent': {},
    'errors:elitehub.commanderChanged': {},
    'errors:elitehub.systemChanged': {},
    'errors:elitehub.legacy': {},
    'errors:elitehub.searchInProgress': {},
    'errors:elitehub.cacheCleared': {},
    'errors:elitehub.offline': {},
    'errors:elitehub.noExactMatch': {},
    'errors:elitehub.keyRejected': {},
    'errors:elitehub.usageLimit': {},
    'errors:elitehub.rejected': {},
    'errors:ai.consent': {},
    'errors:ai.questionLength': {},
    'errors:ai.configureKey': {},
    'errors:ai.connection': {},
    'errors:ai.http': { status: 'code' },
    'errors:ai.noAnswer': {},
    'errors:ai.toolLimit': {},
    'errors:credentials.unavailable': {},
    'errors:credentials.store': {},
    'errors:credentials.remove': {},
    'errors:voice.sampleText': {},
    'errors:voice.sampleVoice': {},
    'errors:voice.languageUnavailable': {},
    'errors:voice.installSupertonic': {},
    'errors:voice.packBusy': {},
    'errors:voice.operationRunning': {},
    'errors:voice.assignBeforeRemove': {},
    'errors:voice.storageAbsolute': {},
    'errors:voice.storageJunctions': {},
    'errors:voice.storageSymlinks': {},
    'errors:voice.storageLocal': {},
    'errors:voice.storageNotOwned': {},
    'errors:voice.userFiles': {},
    'errors:elitehub.noCache': {},
    'errors:canonn.offline': {},
    'errors:canonn.rateLimit': { seconds: 'count' },
    'errors:canonn.unavailable': { status: 'code' },
    'errors:canonn.noBodies': {},
    'errors:elitehub.unavailable': {},
    'errors:elitehub.paused': { until: 'time' },
    'errors:spansh.unreachable': {},
    'errors:spansh.unavailable': { status: 'code' },
    'errors:spansh.paused': { seconds: 'count' },
    'errors:edsm.unreachable': {},
    'errors:edsm.unavailable': { status: 'code' },
    'errors:combat.profileNotFound': {},
    'errors:combat.missionNotFound': {},
    'errors:mining.noOpenTrip': {},
    'errors:expedition.coordinates': {},
    'errors:expedition.startFirst': {},
    'errors:expedition.noOpenTrip': {},
    'errors:expedition.recordResolved': {},
  };

const argumentKinds = (key: ErrorKey): Readonly<Record<string, ArgumentKind>> =>
  errorArguments[key];

export function isErrorMessage(message: LocalizedMessage): message is ErrorMessage {
  return Object.hasOwn(errorArguments, message.messageKey);
}

function errorText(engine: i18n, locale: LocaleId, message: ErrorMessage): string {
  const values: Readonly<Record<string, unknown>> = 'arguments' in message ? message.arguments : {};
  const shown = Object.fromEntries(
    Object.entries(argumentKinds(message.messageKey)).map(([name, kind]) => {
      const value = values[name];
      return [
        name,
        kind === 'count' && typeof value === 'number'
          ? displayFormat(locale).decimal(value)
          : kind === 'time' && typeof value === 'string'
            ? displayFormat(locale).timestamp(value)
            : String(value),
      ];
    }),
  );
  // WHY: the key is one of many `errors:` templates chosen at run time; i18next's key typing needs a literal.
  const translate = engine.t.bind(engine) as unknown as (
    key: string,
    values: Readonly<Record<string, string>>,
  ) => string;
  return translate(message.messageKey, shown);
}

/** Keep presentation arguments separate from the event's identity, severity and delivery. */
export function messageText(engine: i18n, locale: LocaleId, message: LocalizedMessage): string {
  if (isErrorMessage(message)) return errorText(engine, locale, message);
  const t = engine.getFixedT(null, ['notifications', 'speech']);
  switch (message.messageKey) {
    case 'notifications:hull.title':
      return t('hull.title');
    case 'notifications:hull.message':
      return t('hull.message', {
        percent: displayFormat(locale).percentage(message.arguments.percent),
      });
    case 'notifications:operations.hullAt':
      return t('operations.hullAt', {
        percent: displayFormat(locale).percentage(message.arguments.percent),
      });
    case 'speech:hull':
      return t('speech:hull');
  }
}

function readErrorMessage(messageKey: ErrorKey, values: unknown): ErrorMessage | undefined {
  const kinds = Object.entries(argumentKinds(messageKey));
  if (!kinds.length) return { messageKey } as ErrorMessage;
  const given = record(values);
  const read: Record<string, string | number> = {};
  for (const [name, kind] of kinds) {
    const value = given?.[name];
    const valid =
      kind === 'text'
        ? typeof value === 'string'
        : kind === 'time'
          ? typeof value === 'string' && Number.isFinite(Date.parse(value))
          : Number.isFinite(value);
    if (!valid) return undefined;
    read[name] = value as string | number;
  }
  return { messageKey, arguments: read } as unknown as ErrorMessage;
}

/** Treat IPC and restored history as untrusted even when their TypeScript binding is typed. */
export function readLocalizedMessage(value: unknown): LocalizedMessage | undefined {
  const entry = record(value);
  const messageKey = entry?.messageKey;
  if (typeof messageKey === 'string' && Object.hasOwn(errorArguments, messageKey)) {
    return readErrorMessage(messageKey as ErrorKey, entry?.arguments);
  }
  switch (messageKey) {
    case 'notifications:hull.title':
    case 'speech:hull':
      return { messageKey };
    case 'notifications:hull.message':
    case 'notifications:operations.hullAt': {
      const percent = record(entry?.arguments)?.percent;
      if (typeof percent === 'number' && Number.isFinite(percent)) {
        return { messageKey, arguments: { percent } };
      }
    }
  }
}
