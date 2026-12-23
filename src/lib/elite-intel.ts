import type { Page } from './types';
import { intelEvent } from './flight-recorder';
import type { IntelTool } from './generated/IntelTool';
import {
  isClientLanguage,
  voiceGameNames,
  type ClientLanguage,
  type VoiceGameNames,
} from './voice-game-names';
import { coveringRadius, hgeVoiceMaterials, type HgeVoiceOutcome } from './hge-voice-search';
import type { SearchRadius } from './search-preferences';
import type { ShipBuildVoice } from './ship-build-voice';
import type { RouteVoice } from './route-voice';
import type { EliteIntelLineOutcome } from './generated/EliteIntelLineOutcome';
import type { EliteIntelSpeechRequest } from './generated/EliteIntelSpeechRequest';
import type { HudModeVoice, HudVoice, HudVoiceAction } from './hud-voice';
import type { MirrorVoice, MirrorVoiceAction } from './mirror-voice';
import type { ScrollVoice, ScrollVoiceDirection } from './scroll-voice';
import type { SeatVoice } from './seat-voice';
import { modes as hudModes } from './tactical-hud/model';
import type { EngineeringVoice } from './engineering-voice';
import type { PowerplayVoice } from './powerplay-voice';
import { isOneOf } from './closed-sets';
import type { AlertDestination } from './alert-destination';
import type { Refusal } from './build-parts';

/** Runs a search on the HGE Finder page as the commander would; `radius` is one the page offers. */
type HgeSearch = (
  material: string,
  radius: SearchRadius | undefined,
  signal: AbortSignal,
) => Promise<HgeVoiceOutcome>;

export const eliteIntelPreference = 'elite_intel_integration_v1';
export const eliteIntelDefaultAddress = 'ws://127.0.0.1:7497';
/**
 * A tab Elite Intel may open: `id` is what the page's `useRoutedTab` receives, `label` its English label, and
 * `labelKey` the translation of the name its button shows, as for a page.
 */
export type EliteIntelTab = { id: string; label: string; labelKey?: string };
export type EliteIntelPage = {
  id: string;
  /** The English label, and the one sent when the page's name has no translation. */
  label: string;
  /**
   * The translation of the name FrameShift shows for the page, so Elite Intel names it as the commander sees it.
   */
  labelKey?: string;
  page: Page;
  tabs?: readonly EliteIntelTab[];
};
export const eliteIntelPages: readonly EliteIntelPage[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    labelKey: 'navigation:pages.dashboard',
    page: 'Dashboard',
  },
  {
    id: 'system-search',
    label: 'System Search',
    labelKey: 'navigation:pages.systemSearch',
    page: 'Live Galaxy',
  },
  {
    id: 'hge-finder',
    label: 'HGE Finder',
    labelKey: 'navigation:pages.hgeFinder',
    page: 'HGE Finder',
  },
  { id: 'missions', label: 'Missions', labelKey: 'navigation:pages.missions', page: 'Missions' },
  {
    id: 'materials',
    label: 'Materials',
    labelKey: 'navigation:pages.materials',
    page: 'Materials',
    tabs: [
      { id: 'raw', label: 'Raw', labelKey: 'engineering:materials.tab.raw' },
      {
        id: 'manufactured',
        label: 'Manufactured',
        labelKey: 'engineering:materials.tab.manufactured',
      },
      { id: 'encoded', label: 'Encoded', labelKey: 'engineering:materials.tab.encoded' },
      {
        id: 'trade-planner',
        label: 'Trade planner',
        labelKey: 'engineering:materials.action.tradePlanner',
      },
    ],
  },
  {
    id: 'commodities',
    label: 'Commodities',
    labelKey: 'navigation:pages.commodities',
    page: 'Commodities',
    tabs: [
      { id: 'buy', label: 'Buy', labelKey: 'trade:commodities.tab.buy' },
      { id: 'sell', label: 'Sell', labelKey: 'trade:commodities.tab.sell' },
      { id: 'trade-routes', label: 'Trade Routes', labelKey: 'trade:commodities.tab.tradeRoutes' },
      { id: 'my-cargo', label: 'My Cargo', labelKey: 'trade:commodities.tab.myCargo' },
    ],
  },
  {
    id: 'engineering',
    label: 'Engineering',
    labelKey: 'navigation:pages.engineering',
    page: 'Engineers',
    tabs: [
      {
        id: 'overview',
        label: 'Overview',
        labelKey: 'engineering:engineeringWorkbench.tab.overview',
      },
      {
        id: 'engineering-planner',
        label: 'Engineering Planner',
        labelKey: 'engineering:engineeringWorkbench.tab.engineeringPlanner',
      },
      {
        id: 'unlock-tree',
        label: 'Unlock Tree',
        labelKey: 'engineering:engineeringWorkbench.tab.unlockTree',
      },
      {
        id: 'pinned-blueprints',
        label: 'Pinned Blueprints',
        labelKey: 'engineering:engineeringWorkbench.tab.pinnedBlueprints',
      },
    ],
  },
  {
    id: 'ships-builds',
    label: 'Ships & Builds',
    labelKey: 'navigation:pages.shipsBuilds',
    page: 'Ships & Builds',
    tabs: [
      { id: 'my-fleet', label: 'My Fleet', labelKey: 'commander:shipStudio.tab.myFleet' },
      {
        id: 'stored-modules',
        label: 'Stored Modules',
        labelKey: 'commander:shipStudio.tab.storedModules',
      },
      {
        id: 'build-planner',
        label: 'Build Planner',
        labelKey: 'commander:shipStudio.tab.buildPlanner',
      },
      {
        id: 'saved-builds',
        label: 'Saved Builds',
        labelKey: 'commander:shipStudio.tab.savedBuilds',
      },
    ],
  },
  { id: 'mining', label: 'Mining', labelKey: 'navigation:pages.mining', page: 'Mining' },
  {
    id: 'combat-operations',
    label: 'Combat Operations',
    labelKey: 'navigation:pages.combatOperations',
    page: 'Combat Operations',
  },
  {
    id: 'navigation',
    label: 'Route Planner',
    labelKey: 'navigation:navigationWorkspace.heading.routePlanner',
    page: 'Navigation',
  },
  {
    id: 'explorer',
    label: 'Explorer',
    labelKey: 'navigation:pages.explorer',
    page: 'Explorer',
    tabs: [
      {
        id: 'overview',
        label: 'Overview',
        labelKey: 'exploration:explorerOperations.tab.overview',
      },
      {
        id: 'active-route',
        label: 'Active Route',
        labelKey: 'exploration:explorerOperations.tab.activeRoute',
      },
      {
        id: 'system-bodies',
        label: 'System & Bodies',
        labelKey: 'exploration:explorerOperations.tab.systemBodies',
      },
      {
        id: 'exobiology',
        label: 'Exobiology',
        labelKey: 'exploration:explorerOperations.tab.exobiology',
      },
    ],
  },
  {
    id: 'powerplay',
    label: 'Powerplay',
    labelKey: 'navigation:pages.powerplay',
    page: 'Powerplay',
  },
  {
    id: 'fleet-carrier',
    label: 'Fleet Carrier',
    labelKey: 'navigation:pages.fleetCarrier',
    page: 'Fleet Carrier',
    tabs: [
      { id: 'overview', label: 'Overview', labelKey: 'trade:fleetCarrier.tab.overview' },
      { id: 'services', label: 'Services', labelKey: 'trade:fleetCarrier.tab.services' },
      { id: 'jump-history', label: 'Jump history', labelKey: 'trade:fleetCarrier.tab.jumpHistory' },
    ],
  },
  { id: 'ai-search', label: 'AI Search', labelKey: 'navigation:pages.aiSearch', page: 'AI Search' },
  {
    id: 'market-alerts',
    label: 'Market Alerts',
    labelKey: 'navigation:pages.marketAlerts',
    page: 'Market Alerts',
  },
  {
    id: 'galaxy-map',
    label: 'Galaxy Map',
    labelKey: 'navigation:pages.galaxyMap',
    page: 'Galaxy Map',
  },
  {
    id: 'settings',
    label: 'Settings',
    labelKey: 'navigation:settings',
    page: 'Settings',
    tabs: [
      {
        id: 'tactical-hud',
        label: 'Tactical HUD',
        labelKey: 'overlay:tacticalHudSettings.heading.tacticalHud',
      },
    ],
  },
];
/** The search Elite Intel may run on the HGE Finder page; declared at registration with its materials. */
export const eliteIntelHgeTool = 'frameshift_find_hge';
/** Elite Intel waits 30 seconds for a search; this answers first, so it hears why. */
export const eliteIntelHgeTimeoutMs = 25000;
/** The saved ship builds Elite Intel may list, and the parts one of them still needs; declared at registration. */
export const eliteIntelListBuildsTool = 'frameshift_list_builds';
export const eliteIntelBuildPartsTool = 'frameshift_build_parts';
/** What a saved build still needs engineered, and who can do it; declared at registration. */
export const eliteIntelBuildEngineeringTool = 'frameshift_build_engineering';
export const eliteIntelFindEngineerTool = 'frameshift_find_engineer';
export const eliteIntelPowerTargetsTool = 'frameshift_list_power_targets';
/** The saved routes Elite Intel may list, read and ask FrameShift to track; declared at registration. */
export const eliteIntelListRoutesTool = 'frameshift_list_routes';
export const eliteIntelRouteWaypointsTool = 'frameshift_route_waypoints';
export const eliteIntelTrackRouteTool = 'frameshift_track_route';
/** Turns the whole Tactical HUD on or off through its Enable Tactical HUD setting; declared at registration. */
export const eliteIntelTacticalHudTool = 'frameshift_tactical_hud';
export const eliteIntelHudModeTool = 'frameshift_set_hud_mode';
/** Shows and hides the VR cockpit mirror; declared only while the commander has it enabled. */
export const eliteIntelMirrorTool = 'frameshift_mirror';
/** Captures the seated reference; declared only while the Tactical HUD is set to show in a headset. */
export const eliteIntelSeatTool = 'frameshift_capture_seat_position';
/** Scrolls the page FrameShift has open; declared at registration. */
export const eliteIntelScrollTool = 'frameshift_scroll';
const diagnosticTools = new Map<string, IntelTool>([
  ['frameshift_open_page', 'Page'],
  [eliteIntelHgeTool, 'Hge'],
  [eliteIntelListBuildsTool, 'ListBuilds'],
  [eliteIntelBuildPartsTool, 'BuildParts'],
  [eliteIntelBuildEngineeringTool, 'BuildEngineering'],
  [eliteIntelFindEngineerTool, 'FindEngineer'],
  [eliteIntelPowerTargetsTool, 'PowerTargets'],
  [eliteIntelListRoutesTool, 'ListRoutes'],
  [eliteIntelRouteWaypointsTool, 'RouteWaypoints'],
  [eliteIntelTrackRouteTool, 'TrackRoute'],
  [eliteIntelTacticalHudTool, 'TacticalHud'],
  [eliteIntelHudModeTool, 'HudMode'],
  [eliteIntelMirrorTool, 'Mirror'],
  [eliteIntelSeatTool, 'SeatPosition'],
  [eliteIntelScrollTool, 'Scroll'],
]);
const hudActions = ['hide', 'show'] as const satisfies readonly HudVoiceAction[];
const mirrorActions = [
  'show',
  'hide',
  'toggle',
  'status',
] as const satisfies readonly MirrorVoiceAction[];
const scrollDirections = [
  'up',
  'down',
  'top',
  'bottom',
] as const satisfies readonly ScrollVoiceDirection[];
/** One Spansh page of results, which is all the HGE Finder shows. */
const maxHgeSystems = 50;
export type EliteIntelConfig = {
  enabled: boolean;
  address: string;
  autoReconnect: boolean;
  /**
   * The "Speak through Elite Intel" switch, on unless the commander turned it off: with both apps running, the
   * other choice is two voices talking over each other. A saved setting without it (older builds, where off was
   * the default) counts as on. The stored name predates speech beyond Tactical HUD alerts.
   */
  hudSpeech: boolean;
};
/** A line FrameShift's speech worker hands Elite Intel (`docs/ELITE-INTEL.md`, "Speech"). */
export type EliteIntelAnnouncement = Extract<EliteIntelSpeechRequest, { kind: 'announce' }>;
export type EliteIntelPhase =
  | 'disabled'
  | 'loading'
  | 'disconnected'
  | 'connecting'
  | 'registering'
  | 'connected'
  | 'reconnecting'
  | 'error';
export type EliteIntelState = {
  config: EliteIntelConfig;
  phase: EliteIntelPhase;
  detail: string;
  loaded: boolean;
  lastOpened: string | null;
  /** Elite Intel acknowledged registration with `speechLifecycle`, so it can speak FrameShift's lines. */
  speechLifecycle: boolean;
  speechTestStatus: 'untested' | 'waiting' | 'accepted' | 'refused' | 'unavailable';
};
/**
 * The `lang` Elite Intel reads a line in, for a FrameShift locale (docs/ELITE-INTEL.md, "Language"): the language
 * part, except Brazilian Portuguese, which Elite Intel tells apart from European Portuguese. The speech worker's
 * twin is `elite_intel_language` in `speech_elite_intel.rs`.
 */
export const eliteIntelLanguage = (locale: string) =>
  locale === 'pt-BR' ? 'pt-BR' : locale.split('-')[0];
/** Whether FrameShift's speech should go to Elite Intel now. */
export const eliteIntelSpeechReady = (state: EliteIntelState) =>
  state.phase === 'connected' && state.speechLifecycle && state.config.hudSpeech;
type Socket = Pick<
  WebSocket,
  'readyState' | 'onopen' | 'onmessage' | 'onerror' | 'onclose' | 'send' | 'close'
>;
type HgeData = {
  material: string;
  reference: string;
  radius: SearchRadius;
  systems: { name: string; distance: number }[];
};
type Result = {
  version: 1;
  type: 'tool_result';
  id: string;
  source: 'frameshift-command';
  ok: boolean;
  data?: { page: string; label: string; tab?: string; tabLabel?: string } | HgeData | object;
  error?: { code: string; message: string };
};
type CacheEntry = { fingerprint: string; result?: Result };
type Pending = {
  id: string;
  destination: EliteIntelPage;
  tab: EliteIntelTab | undefined;
  timer: ReturnType<typeof setTimeout>;
};
type HgePending = {
  id: string;
  timer: ReturnType<typeof setTimeout>;
  abort: AbortController;
};
/** Refuses the tool call being handled. */
type Fail = (code: string, message: string) => void;
/** Runs one declared tool for call `id`, refusing it through `fail`. */
type ToolHandler = (id: string, args: unknown, fail: Fail) => void;
/** What a voice tool answers: its data, marked `ok`, or a refusal FrameShift passes on as it is. */
type VoiceOutcome = { ok: true } | Refusal;
/** The error a tool answers with when its lookup itself fails; it never carries the failure's own text. */
type LookupFailure = { code: string; message: string };
/** The page, and the tab of it, a tool shows while it answers. */
type Showing = { page: Page; tab?: string };
type BuildArguments = { buildId: string; shipId?: number; language?: ClientLanguage };

const savedBuildsFailure: LookupFailure = {
  code: 'lookup_failed',
  message: 'FrameShift could not read its saved builds.',
};
const routesFailure: LookupFailure = {
  code: 'lookup_failed',
  message: 'FrameShift could not read or track its saved routes.',
};
const savedBuildsPage: Showing = { page: 'Ships & Builds', tab: 'saved-builds' };
const buildArgumentsHelp =
  'Supply a build id from the list, and optionally the ShipID to compare with and a client language.';
export function validateEliteIntelAddress(value: string): string {
  if (typeof value !== 'string' || value.length > 256)
    throw Error('Enter a valid local WebSocket address.');
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw Error('Enter a valid local WebSocket address.');
  }
  if (
    !['ws:', 'wss:'].includes(url.protocol) ||
    !['127.0.0.1', 'localhost'].includes(url.hostname.toLowerCase()) ||
    url.port === '0' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw Error(
      'Use ws:// or wss:// with 127.0.0.1 or localhost, without credentials, query strings or fragments.',
    );
  }
  return url.pathname === '/' ? `${url.protocol}//${url.host}` : url.href;
}
const defaultConfig = (): EliteIntelConfig => ({
  enabled: false,
  address: eliteIntelDefaultAddress,
  autoReconnect: true,
  hudSpeech: true,
});
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
/** `{}`, the arguments of a tool that takes none. */
const noArguments = (args: unknown) => object(args) && Object.keys(args).length === 0;
/**
 * The `{buildId, shipId?, language?}` the build-parts and build-engineering tools take, or undefined when they are
 * malformed: a build id of 1 to 128 characters, a whole-number ShipID of 0 or more, a client language, nothing else.
 */
function buildArguments(args: unknown): BuildArguments | undefined {
  if (
    !object(args) ||
    Object.keys(args).some((k) => !['buildId', 'shipId', 'language'].includes(k))
  )
    return undefined;
  const { buildId, shipId, language } = args;
  if (typeof buildId !== 'string' || !buildId.length || buildId.length > 128) return undefined;
  if ('shipId' in args && (typeof shipId !== 'number' || !Number.isInteger(shipId) || shipId < 0))
    return undefined;
  if ('language' in args && !isClientLanguage(language)) return undefined;
  return {
    buildId,
    ...(typeof shipId === 'number' ? { shipId } : {}),
    ...(isClientLanguage(language) ? { language } : {}),
  };
}
/** The route id the waypoint and tracking tools take (`{id}`, 1 to 128 characters), or undefined when malformed. */
function routeArgument(args: unknown): string | undefined {
  if (!object(args) || Object.keys(args).some((k) => k !== 'id')) return undefined;
  return typeof args.id === 'string' && args.id.length > 0 && args.id.length <= 128
    ? args.id
    : undefined;
}
/**
 * The page, and tab of it, a `frameshift_open_page` call asks for: one advertised `page` and, optionally, one `tab`
 * advertised for it, nothing else. The refusal to answer with when it is not.
 */
function pageRequest(
  args: unknown,
): { destination: EliteIntelPage; tab: EliteIntelTab | undefined } | Refusal {
  if (
    !object(args) ||
    typeof args.page !== 'string' ||
    ('tab' in args && typeof args.tab !== 'string') ||
    Object.keys(args).some((k) => k !== 'page' && k !== 'tab')
  )
    return {
      ok: false,
      code: 'invalid_arguments',
      message:
        'Supply only a page ID, and optionally a tab ID of that page, from the registration list.',
    };
  const destination = eliteIntelPages.find((p) => p.id === args.page);
  if (!destination)
    return { ok: false, code: 'unsupported_page', message: 'The requested page is unavailable.' };
  if (typeof args.tab !== 'string') return { destination, tab: undefined };
  const tab = destination.tabs?.find((t) => t.id === args.tab);
  if (!tab)
    return {
      ok: false,
      code: 'unsupported_tab',
      message: 'The requested tab is unavailable on that page.',
    };
  return { destination, tab };
}
/** Checks a speech request from the speech worker (the `elite-intel-speech` event) before it is trusted. */
export function isEliteIntelSpeechRequest(value: unknown): value is EliteIntelSpeechRequest {
  if (!object(value) || typeof value.id !== 'string') return false;
  if (value.kind === 'cancel') return true;
  return (
    value.kind === 'announce' &&
    typeof value.text === 'string' &&
    typeof value.lang === 'string' &&
    typeof value.critical === 'boolean' &&
    typeof value.category === 'string'
  );
}

export class EliteIntelClient {
  private state: EliteIntelState = {
    config: defaultConfig(),
    phase: 'disabled',
    detail: 'Connection is off.',
    loaded: false,
    lastOpened: null,
    speechLifecycle: false,
    speechTestStatus: 'untested',
  };
  private listeners = new Set<() => void>();
  private running = false;
  /** Stops listening for a change of FrameShift's display language. */
  private unlabel?: () => void;
  /** Stops watching the tools that come and go with a setting. */
  private unwatch: (() => void)[] = [];
  private lifecycle = 0;
  private epoch = 0;
  private socket: Socket | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  private paused = false;
  private visiblePage: Page | null = null;
  private visibleTab: string | undefined;
  private pending: Pending | undefined;
  private hgePending: HgePending | undefined;
  private cache = new Map<string, CacheEntry>();
  private speechTests = 0;
  private speechTestPending = new Map<string, ReturnType<typeof setTimeout>>();
  /** Lines handed to Elite Intel that it has not yet reported finished. */
  private unfinished = new Set<string>();
  constructor(
    private deps: {
      load: () => Promise<unknown>;
      save: (config: EliteIntelConfig) => Promise<unknown>;
      /** Opens the page, and the tab when one is given (a tab id of that page). */
      navigate: (page: Page, tab?: string) => void;
      /**
       * Runs a search on the HGE Finder page as if the commander had entered it. Without it, the search is not
       * declared to Elite Intel. `radius` is one the page offers; absent, the page keeps its own.
       */
      findHge?: HgeSearch;
      /**
       * Answers the ship-build tools from the saved builds. Without it, they are not declared to Elite Intel.
       */
      shipBuilds?: ShipBuildVoice;
      /** Answers the build-engineering tool. Without it, the tool is not declared to Elite Intel. */
      engineering?: EngineeringVoice;
      /** Answers the route tools from the saved routes. Without it, they are not declared to Elite Intel. */
      routes?: RouteVoice;
      /** Answers the Powerplay targets tool. Without it, the tool is not declared to Elite Intel. */
      powerplay?: PowerplayVoice;
      /** Tells the speech worker how a line it handed over ended. */
      speechFinished?: (id: string, outcome: EliteIntelLineOutcome) => void;
      /** Turns the Tactical HUD on or off. Without it, the HUD tool is not declared to Elite Intel. */
      hud?: HudVoice;
      /** Selects a Tactical HUD layout through the desktop settings and resolver. */
      hudMode?: HudModeVoice;
      /**
       * Shows and hides the VR cockpit mirror. The tool is declared only while `available`, and FrameShift registers
       * again when that changes.
       */
      mirror?: {
        control: MirrorVoice;
        available: () => boolean;
        onChange: (listener: () => void) => () => void;
      };
      /** Captures the seated reference of the VR panels, declared as the mirror is. */
      seat?: {
        capture: SeatVoice;
        available: () => boolean;
        onChange: (listener: () => void) => () => void;
      };
      /** Scrolls the open page. Without it, the tool is not declared to Elite Intel. */
      scroll?: ScrollVoice;
      /**
       * Page names in FrameShift's display language, and word of a change to it, so Elite Intel names a page as
       * the commander sees it. `translate` answers nothing for a key it cannot translate. Without it, the English
       * labels are registered.
       */
      labels?: {
        translate: (key: string) => string | undefined;
        onChange: (listener: () => void) => () => void;
      };
      createSocket?: (address: string) => Socket;
    },
  ) {}
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<EliteIntelState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  async start() {
    if (this.running) return;
    this.running = true;
    this.unlabel = this.deps.labels?.onChange(() => this.registerAgain());
    for (const tool of [this.deps.mirror, this.deps.seat])
      if (tool) this.unwatch.push(tool.onChange(() => this.registerAgain()));
    const lifecycle = ++this.lifecycle;
    this.update({ phase: 'loading', loaded: false, detail: 'Loading connection settings…' });
    try {
      const raw = await this.deps.load();
      if (!this.running || lifecycle !== this.lifecycle) return;
      const config = defaultConfig();
      if (object(raw)) {
        config.address = validateEliteIntelAddress(
          typeof raw.address === 'string' ? raw.address : config.address,
        );
        config.enabled = raw.enabled === true;
        config.autoReconnect = raw.autoReconnect !== false;
        config.hudSpeech = raw.hudSpeech !== false;
      }
      this.paused = false;
      this.update({
        config,
        loaded: true,
        phase: config.enabled ? 'disconnected' : 'disabled',
        detail: config.enabled ? 'Ready to connect.' : 'Connection is off.',
      });
      if (config.enabled) this.connect();
    } catch {
      if (this.running && lifecycle === this.lifecycle)
        this.update({
          config: defaultConfig(),
          loaded: true,
          phase: 'error',
          detail: 'Could not load valid connection settings. Connection remains off.',
        });
    }
  }
  stop() {
    this.unlabel?.();
    this.unlabel = undefined;
    this.unwatch.forEach((stop) => stop());
    this.unwatch = [];
    this.running = false;
    this.lifecycle++;
    this.teardown();
  }
  private teardown() {
    if (this.pending) intelEvent('Aborted', this.epoch, this.pending.id);
    if (this.hgePending) intelEvent('Aborted', this.epoch, this.hgePending.id);
    for (const id of this.unfinished) intelEvent('SpeechDisconnected', this.epoch, id);
    if (this.socket) intelEvent('Disconnect', this.epoch);
    this.epoch++;
    clearTimeout(this.retry);
    this.retry = undefined;
    clearTimeout(this.watchdog);
    this.watchdog = undefined;
    if (this.pending) clearTimeout(this.pending.timer);
    this.pending = undefined;
    if (this.hgePending) {
      clearTimeout(this.hgePending.timer);
      this.hgePending.abort.abort();
    }
    this.hgePending = undefined;
    this.cache.clear();
    this.clearSpeechTests();
    this.settleUnfinished();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      try {
        socket.close();
      } catch {
        // WHY: the socket is already closed, which is the state this wants.
      }
    }
  }
  async configure(input: EliteIntelConfig) {
    if (!this.state.loaded) throw Error('Connection settings are still loading.');
    const config = {
      enabled: input.enabled === true,
      address: validateEliteIntelAddress(input.address),
      autoReconnect: input.autoReconnect === true,
      hudSpeech: input.hudSpeech !== false,
    };
    const previous = this.state.config;
    const lifecycle = this.lifecycle;
    if (!config.enabled) this.disconnect();
    try {
      await this.deps.save(config);
    } catch {
      throw Error('Could not save connection settings. Please try again.');
    }
    if (!this.running || lifecycle !== this.lifecycle) return;
    if (previous.hudSpeech !== config.hudSpeech) this.clearSpeechTests();
    this.update({
      config,
      ...(previous.hudSpeech !== config.hudSpeech ? { speechTestStatus: 'untested' as const } : {}),
    });
    if (!config.enabled) {
      this.teardown();
      this.update({ phase: 'disabled', detail: 'Connection is off.' });
    } else if (!previous.enabled || config.address !== previous.address) {
      this.connect();
    } else if (!config.autoReconnect && this.retry) {
      clearTimeout(this.retry);
      this.retry = undefined;
      this.update({
        phase: 'disconnected',
        detail: 'Disconnected. Automatic reconnection is off.',
      });
    }
  }
  connect() {
    if (!this.running || !this.state.loaded || !this.state.config.enabled) return;
    this.paused = false;
    this.attempts = 0;
    this.open();
  }
  disconnect() {
    this.paused = true;
    this.teardown();
    this.update({
      phase: this.state.config.enabled ? 'disconnected' : 'disabled',
      detail: 'Disconnected. Select Connect to resume.',
    });
  }
  private open() {
    this.teardown();
    if (!this.running || this.paused || !this.state.config.enabled) return;
    const epoch = this.epoch;
    intelEvent('Connecting', epoch);
    this.update({
      phase: 'connecting',
      detail: 'Connecting to Elite Intel…',
      speechLifecycle: false,
      speechTestStatus: 'untested',
    });
    let socket: Socket;
    try {
      socket =
        this.deps.createSocket?.(this.state.config.address) ??
        new WebSocket(this.state.config.address);
    } catch {
      this.failed('Could not open the Elite Intel connection.');
      return;
    }
    this.socket = socket;
    const current = () =>
      this.running &&
      epoch === this.epoch &&
      socket === this.socket &&
      this.state.config.enabled &&
      !this.paused;
    this.watchdog = setTimeout(() => {
      if (current()) intelEvent('ConnectionTimeout', epoch);
      if (current()) this.failed('Elite Intel did not accept the connection.');
    }, 5000);
    socket.onopen = () => {
      if (!current()) return;
      clearTimeout(this.watchdog);
      this.update({
        phase: 'registering',
        detail: 'Connected to the socket. Waiting for Elite Intel registration…',
      });
      if (!this.send(this.registration())) return;
      intelEvent('Registering', epoch);
      this.watchdog = setTimeout(() => {
        if (!current()) return;
        intelEvent('RegistrationTimeout', epoch);
        this.paused = true;
        this.teardown();
        this.update({
          phase: 'error',
          detail:
            'Elite Intel did not acknowledge registration. It needs the page-control socket extension. Select Connect after updating it.',
        });
      }, 5000);
    };
    socket.onmessage = (event) => {
      if (current() && typeof event.data === 'string') this.receive(event.data);
    };
    socket.onerror = () => {
      if (current()) this.update({ detail: 'Elite Intel connection error.' });
    };
    socket.onclose = () => {
      if (current()) this.failed('Elite Intel disconnected.');
    };
  }
  private failed(message: string) {
    intelEvent('SocketError', this.epoch);
    this.teardown();
    if (!this.running || this.paused || !this.state.config.enabled) return;
    if (!this.state.config.autoReconnect) {
      this.update({ phase: 'disconnected', detail: message });
      return;
    }
    const delay = Math.min(30000, 1000 * 2 ** Math.min(this.attempts++, 5));
    this.update({
      phase: 'reconnecting',
      detail: `${message} Retrying in ${delay / 1000} seconds…`,
    });
    this.retry = setTimeout(() => {
      this.retry = undefined;
      this.open();
    }, delay);
  }
  /** The registration, with each page named in FrameShift's display language when it has a translation. */
  private registration() {
    return {
      version: 1,
      type: 'integration.register',
      client: 'frameshift-command',
      pages: eliteIntelPages.map((page) => {
        const label = this.pageLabel(page);
        return page.tabs
          ? {
              id: page.id,
              label,
              tabs: page.tabs.map((t) => ({ id: t.id, label: this.pageLabel(t) })),
            }
          : { id: page.id, label };
      }),
      ...(this.tools().length ? { tools: this.tools() } : {}),
    };
  }
  private pageLabel(page: EliteIntelPage | EliteIntelTab) {
    const translated = page.labelKey
      ? this.deps.labels?.translate(page.labelKey)?.trim()
      : undefined;
    return translated || page.label;
  }
  /**
   * FrameShift's display language or the tools it offers changed: registers again on the same connection. Elite Intel
   * takes a registration again as a quiet replacement (docs/ELITE-INTEL.md).
   */
  private registerAgain() {
    if (this.state.phase === 'connected' || this.state.phase === 'registering')
      this.send(this.registration());
  }
  private send(value: unknown) {
    if (
      !this.running ||
      this.paused ||
      !this.state.config.enabled ||
      !this.socket ||
      this.socket.readyState !== 1
    )
      return false;
    try {
      this.socket.send(JSON.stringify(value));
      if (object(value) && value.type === 'tool_result' && typeof value.id === 'string') {
        intelEvent(value.ok === true ? 'ToolOk' : 'ToolError', this.epoch, value.id);
      }
      return true;
    } catch {
      intelEvent(
        'SendFailed',
        this.epoch,
        object(value) && value.type === 'tool_result' && typeof value.id === 'string'
          ? value.id
          : undefined,
      );
      this.failed('Could not send to Elite Intel.');
      return false;
    }
  }
  /**
   * Hands one line to Elite Intel. A line that cannot be sent is reported undelivered at once: nothing reached
   * Elite Intel, so the speech worker speaks it locally instead of losing it.
   */
  announce(line: EliteIntelAnnouncement) {
    const epoch = this.epoch;
    const sent =
      eliteIntelSpeechReady(this.state) &&
      this.send({
        version: 1,
        type: 'announce',
        id: line.id,
        source: 'frameshift-command',
        text: line.text,
        lang: line.lang,
        critical: line.critical,
        category: line.category,
      });
    intelEvent(sent ? 'SpeechSent' : 'Undelivered', epoch, line.id);
    if (sent) this.unfinished.add(line.id);
    else this.deps.speechFinished?.(line.id, 'undelivered');
  }
  /**
   * Tells Elite Intel where the alert just shown points, so "take me there" can plot a route to it. Not spoken and
   * not answered; nothing is sent, or kept for later, unless Elite Intel has accepted the registration.
   */
  alertDestination(destination: AlertDestination) {
    if (this.state.phase !== 'connected') return false;
    return this.send({
      version: 1,
      type: 'alert_destination',
      source: 'frameshift-command',
      fid: destination.fid,
      system: destination.system,
      address: destination.address,
    });
  }
  /** Withdraws a line that went stale. Elite Intel still reports it finished. */
  cancelAnnouncement(id: string) {
    if (
      this.unfinished.has(id) &&
      this.send({ version: 1, type: 'announce_cancel', id, source: 'frameshift-command' })
    )
      intelEvent('SpeechCancelled', this.epoch, id);
  }
  /**
   * Asks Elite Intel to speak a fixed line now, so the commander can hear that speech works. `line.lang` is the
   * language `line.text` is written in.
   */
  testSpeech(line: { text: string; lang: string }) {
    if (!eliteIntelSpeechReady(this.state)) return false;
    const id = `test-${this.epoch}-${++this.speechTests}`;
    const sent = this.send({
      version: 1,
      type: 'announce',
      id,
      source: 'frameshift-command',
      text: line.text,
      lang: line.lang,
    });
    if (!sent) return false;
    this.speechTestPending.set(
      id,
      setTimeout(() => {
        this.speechTestPending.delete(id);
        this.update({ speechTestStatus: 'unavailable' });
      }, 5000),
    );
    this.update({ speechTestStatus: 'waiting' });
    return true;
  }
  private clearSpeechTests() {
    for (const timeout of this.speechTestPending.values()) clearTimeout(timeout);
    this.speechTestPending.clear();
  }
  // WHY: Elite Intel will never report a line unfinished when the connection drops, so the speech worker hears
  // it now and moves on; the next line goes local.
  private settleUnfinished() {
    for (const id of this.unfinished) this.deps.speechFinished?.(id, 'disconnected');
    this.unfinished.clear();
  }
  private receiveSpeech(value: Record<string, unknown>) {
    if (value.version !== 1 || typeof value.id !== 'string' || typeof value.ok !== 'boolean')
      return;
    const test = this.speechTestPending.get(value.id);
    if (test !== undefined && value.type === 'announce_result') {
      clearTimeout(test);
      this.speechTestPending.delete(value.id);
      this.update({ speechTestStatus: value.ok ? 'accepted' : 'refused' });
      return;
    }
    if (this.unfinished.has(value.id)) {
      intelEvent(
        !value.ok
          ? 'SpeechFailed'
          : value.type === 'announce_result'
            ? 'SpeechAccepted'
            : 'SpeechFinished',
        this.epoch,
        value.id,
      );
    } else {
      // No matching in-flight announcement. Never attach a stale completion to a reused ID.
      intelEvent('SpeechUnmatched', this.epoch);
    }
    // An accepted line stays unfinished until announce_finished; a refused one is over now.
    if (value.type === 'announce_result' && value.ok) return;
    if (!this.unfinished.delete(value.id)) return;
    this.deps.speechFinished?.(value.id, value.ok ? 'finished' : 'failed');
  }
  private result(id: string, code: string, message: string): Result {
    return {
      version: 1,
      type: 'tool_result',
      id,
      source: 'frameshift-command',
      ok: false,
      error: { code, message },
    };
  }
  private receive(text: string) {
    // The existing service also emits LLM chatter. Never display/log/execute it.
    if (text.length > 65536) return;
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      // WHY: non-JSON messages are the chatter described above and are ignored.
      return;
    }
    if (!object(value)) return;
    if (value.type === 'announce_result' || value.type === 'announce_finished') {
      this.receiveSpeech(value);
      return;
    }
    if (
      value.type === 'integration.registered' &&
      value.client === 'frameshift-command' &&
      this.state.phase === 'registering'
    ) {
      this.registered(value);
      return;
    }
    if (value.type === 'tool_call' && value.target === 'frameshift-command') this.call(value);
  }
  /** Runs a tool call addressed to FrameShift, or refuses it; a call without a usable id is ignored. */
  private call(value: Record<string, unknown>) {
    const id = value.id;
    if (typeof id !== 'string' || !id.length || id.length > 128 || /[\x00-\x1f]/.test(id)) return;
    intelEvent(
      'ToolCall',
      this.epoch,
      id,
      typeof value.tool === 'string'
        ? (diagnosticTools.get(value.tool) ?? 'Unsupported')
        : 'Unsupported',
    );
    const fail: Fail = (code, message) => this.send(this.result(id, code, message));
    if (this.state.phase !== 'connected') {
      fail('not_ready', 'FrameShift registration is not complete.');
      return;
    }
    if (value.version !== 1) {
      fail('unsupported_version', 'FrameShift supports integration protocol version 1.');
      return;
    }
    const handle: ToolHandler | undefined =
      value.tool === 'frameshift_open_page'
        ? (...call) => this.openPage(...call)
        : typeof value.tool === 'string'
          ? this.toolHandlers().get(value.tool)
          : undefined;
    if (!handle) {
      fail('unknown_tool', 'Only the tools FrameShift registered are supported.');
      return;
    }
    handle(id, value.arguments, fail);
  }
  /** Elite Intel answered the registration: connected, or stopped for good when it refused it. */
  private registered(value: Record<string, unknown>) {
    if (value.version !== 1 || value.ok !== true) {
      intelEvent('Refused', this.epoch);
      this.paused = true;
      this.teardown();
      this.update({
        phase: 'error',
        detail:
          'Elite Intel rejected protocol version 1 registration. Check that its integration extension is enabled.',
      });
      return;
    }
    clearTimeout(this.watchdog);
    this.watchdog = undefined;
    this.attempts = 0;
    intelEvent('Registered', this.epoch);
    this.update({
      phase: 'connected',
      detail: 'Connected. Elite Intel can open the advertised FrameShift pages.',
      speechLifecycle: value.speechLifecycle === true,
    });
  }
  /**
   * Opens an advertised page, and a tab of it when one is asked, then answers once it is on screen. One opening at a
   * time; a repeated id answers as the first did.
   */
  private openPage(id: string, args: unknown, fail: Fail) {
    // WHY: longer than most: the cache entry, the pending opening and its timer are one request's state, set up
    // and settled together; split, each part would hand them back and forth.
    const request = pageRequest(args);
    if ('ok' in request) {
      fail(request.code, request.message);
      return;
    }
    const { destination, tab } = request;
    const fingerprint = tab ? `${destination.id}/${tab.id}` : destination.id;
    const cached = this.cache.get(id);
    if (cached) {
      intelEvent('Duplicate', this.epoch, id);
      if (cached.fingerprint !== fingerprint)
        fail('duplicate_request_id', 'This request ID was already used for a different page.');
      else if (cached.result) this.send(cached.result);
      return;
    }
    if (this.pending) {
      fail('busy', 'Another page-opening request is still completing. Please retry.');
      return;
    }
    const oldest = this.cache.keys().next();
    if (this.cache.size >= 128 && !oldest.done) this.cache.delete(oldest.value);
    const entry: CacheEntry = { fingerprint };
    this.cache.set(id, entry);
    if (this.shows(destination, tab)) {
      this.finish(id, destination, tab);
      return;
    }
    const timer = setTimeout(() => {
      if (this.pending?.id !== id) return;
      intelEvent('Timeout', this.epoch, id);
      this.pending = undefined;
      const result = this.result(
        id,
        'navigation_timeout',
        'The requested page did not finish opening in time.',
      );
      entry.result = result;
      this.send(result);
    }, 2000);
    this.pending = { id, destination, tab, timer };
    try {
      if (tab) this.deps.navigate(destination.page, tab.id);
      else this.deps.navigate(destination.page);
    } catch {
      clearTimeout(timer);
      this.pending = undefined;
      const result = this.result(
        id,
        'navigation_failed',
        'FrameShift could not open the requested page.',
      );
      entry.result = result;
      this.send(result);
    }
  }
  /**
   * Opens the HGE Finder and runs the search there, then answers with the systems it shows, in its order. One
   * search at a time; a repeated id while it runs is ignored.
   */
  private findHge(id: string, args: unknown, fail: Fail, search: HgeSearch) {
    if (
      !object(args) ||
      typeof args.material !== 'string' ||
      ('radius' in args &&
        (typeof args.radius !== 'number' || !Number.isFinite(args.radius) || args.radius <= 0)) ||
      ('language' in args && !isClientLanguage(args.language)) ||
      Object.keys(args).some((k) => k !== 'material' && k !== 'radius' && k !== 'language')
    ) {
      fail(
        'invalid_arguments',
        'Supply a registered material, and optionally a radius in light years and a client language.',
      );
      return;
    }
    const wanted = args.material.toLowerCase();
    const material = hgeVoiceMaterials.find((m) => m.toLowerCase() === wanted);
    if (!material) {
      fail('unsupported_material', 'The requested material has no HGE rule.');
      return;
    }
    if (this.hgePending?.id === id) {
      intelEvent('Duplicate', this.epoch, id);
      return;
    }
    if (this.hgePending) {
      fail('busy', 'Another HGE search is still running. Please retry.');
      return;
    }
    const epoch = this.epoch;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      if (this.hgePending?.id !== id) return;
      this.hgePending = undefined;
      abort.abort();
      intelEvent('Timeout', epoch, id);
      fail('search_timeout', 'The HGE search did not finish in time.');
    }, eliteIntelHgeTimeoutMs);
    this.hgePending = { id, timer, abort };
    const radius = typeof args.radius === 'number' ? coveringRadius(args.radius) : undefined;
    const naming = voiceGameNames(isClientLanguage(args.language) ? args.language : undefined);
    const settle = (outcome: HgeVoiceOutcome, names?: VoiceGameNames) => {
      // IDs can repeat after reconnect. Only this invocation owns its timer and response.
      if (this.hgePending?.abort !== abort) {
        intelEvent('Late', epoch, id);
        return;
      }
      clearTimeout(timer);
      this.hgePending = undefined;
      if (!outcome.ok) {
        fail(outcome.code, outcome.message);
        return;
      }
      this.send({
        version: 1,
        type: 'tool_result',
        id,
        source: 'frameshift-command',
        ok: true,
        data: {
          material: outcome.material,
          materialName: names?.('material', outcome.material, outcome.material) ?? outcome.material,
          reference: outcome.reference,
          radius: outcome.radius,
          systems: outcome.systems.slice(0, maxHgeSystems),
        },
      } satisfies Result);
    };
    try {
      this.deps.navigate('HGE Finder');
      search(material, radius, abort.signal).then(
        (outcome) => naming.then((names) => settle(outcome, names)),
        () => settle({ ok: false, code: 'search_failed', message: 'The HGE search failed.' }),
      );
    } catch {
      settle({
        ok: false,
        code: 'navigation_failed',
        message: 'FrameShift could not open the HGE Finder.',
      });
    }
  }
  /** The tools beyond page opening that this FrameShift can run, as declared at registration. */
  private tools() {
    return [...this.toolHandlers().keys()].map((name) =>
      name === eliteIntelHgeTool ? { name, materials: [...hgeVoiceMaterials] } : { name },
    );
  }
  /**
   * The handler of each tool beyond page opening, by name, in the order they are declared. A tool is there only when
   * FrameShift was given what answers it.
   */
  private toolHandlers(): ReadonlyMap<string, ToolHandler> {
    const {
      findHge,
      shipBuilds,
      engineering,
      routes,
      powerplay,
      hud,
      hudMode,
      mirror,
      seat,
      scroll,
    } = this.deps;
    const handlers = new Map<string, ToolHandler>();
    if (findHge)
      handlers.set(eliteIntelHgeTool, (id, args, fail) => this.findHge(id, args, fail, findHge));
    if (shipBuilds) {
      handlers.set(eliteIntelListBuildsTool, (id, args, fail) =>
        this.listBuilds(id, args, fail, shipBuilds),
      );
      handlers.set(eliteIntelBuildPartsTool, (id, args, fail) =>
        this.buildParts(id, args, fail, shipBuilds),
      );
    }
    if (engineering) {
      handlers.set(eliteIntelBuildEngineeringTool, (id, args, fail) =>
        this.buildEngineering(id, args, fail, engineering),
      );
      handlers.set(eliteIntelFindEngineerTool, (id, args, fail) =>
        this.findEngineer(id, args, fail, engineering),
      );
    }
    if (routes) {
      handlers.set(eliteIntelListRoutesTool, (id, args, fail) =>
        this.listRoutes(id, args, fail, routes),
      );
      handlers.set(eliteIntelRouteWaypointsTool, (id, args, fail) =>
        this.routeById(id, args, fail, (routeId) => routes.waypoints(routeId)),
      );
      handlers.set(eliteIntelTrackRouteTool, (id, args, fail) =>
        this.routeById(id, args, fail, (routeId) => routes.track(routeId)),
      );
    }
    if (powerplay)
      handlers.set(eliteIntelPowerTargetsTool, (id, args, fail) =>
        this.powerTargets(id, args, fail, powerplay),
      );
    if (hud)
      handlers.set(eliteIntelTacticalHudTool, (id, args, fail) =>
        this.tacticalHud(id, args, fail, hud),
      );
    if (hudMode)
      handlers.set(eliteIntelHudModeTool, (id, args, fail) =>
        this.setHudMode(id, args, fail, hudMode),
      );
    if (mirror?.available())
      handlers.set(eliteIntelMirrorTool, (id, args, fail) =>
        this.controlMirror(id, args, fail, mirror.control),
      );
    if (seat?.available())
      handlers.set(eliteIntelSeatTool, (id, args, fail) =>
        this.captureSeat(id, args, fail, seat.capture),
      );
    if (scroll)
      handlers.set(eliteIntelScrollTool, (id, args, fail) =>
        this.scrollPage(id, args, fail, scroll),
      );
    return handlers;
  }
  /**
   * Answers call `id` with what `outcome` settles to: its data, or its refusal as it is. A lookup that fails answers
   * `failure`, never the error's own text. `showing`, when given, is opened while the answer is worked out. An answer
   * that settles after the connection changed is dropped: the call came over a connection that is gone, and the new
   * one never asked.
   */
  private answer(
    id: string,
    outcome: Promise<VoiceOutcome>,
    failure: LookupFailure,
    showing?: Showing,
  ) {
    const epoch = this.epoch;
    if (showing) {
      try {
        if (showing.tab) this.deps.navigate(showing.page, showing.tab);
        else this.deps.navigate(showing.page);
      } catch {
        // WHY: The answer does not depend on the page.
      }
    }
    const reply = (result: Result) => {
      if (epoch === this.epoch) this.send(result);
      else intelEvent('Late', epoch, id);
    };
    outcome.then(
      (answered) => {
        if (!answered.ok) {
          reply(this.result(id, answered.code, answered.message));
          return;
        }
        const { ok, ...data } = answered;
        reply({ version: 1, type: 'tool_result', id, source: 'frameshift-command', ok, data });
      },
      () => reply(this.result(id, failure.code, failure.message)),
    );
  }
  /**
   * Turns the whole Tactical HUD on or off, as the Enable Tactical HUD switch does. No page opens: the commander is
   * in the game, and the HUD is what they look at.
   */
  private tacticalHud(id: string, args: unknown, fail: Fail, voice: HudVoice) {
    if (
      !object(args) ||
      Object.keys(args).some((k) => k !== 'action') ||
      !isOneOf(hudActions, args.action)
    ) {
      fail('invalid_arguments', 'Supply an action of hide or show.');
      return;
    }
    this.answer(id, voice(args.action), {
      code: 'hud_failed',
      message: 'FrameShift could not change the Tactical HUD.',
    });
  }
  private setHudMode(id: string, args: unknown, fail: Fail, voice: HudModeVoice) {
    if (
      !object(args) ||
      Object.keys(args).some((k) => k !== 'mode' && k !== 'temporary') ||
      !isOneOf(hudModes, args.mode) ||
      args.mode === 'disabled' ||
      (Object.hasOwn(args, 'temporary') && typeof args.temporary !== 'boolean')
    ) {
      fail('invalid_arguments', 'Supply a HUD mode and an optional temporary boolean.');
      return;
    }
    const { mode, temporary } = args;
    let outcome;
    if (temporary !== true) outcome = voice({ mode, temporary: false });
    else if (mode !== 'automatic') outcome = voice({ mode, temporary: true });
    else {
      fail('invalid_arguments', 'Select a specific layout for a temporary override.');
      return;
    }
    this.answer(id, outcome, {
      code: 'hud_failed',
      message: 'FrameShift could not select the Tactical HUD layout.',
    });
  }
  /** Shows, hides or reports the VR cockpit mirror. No page opens: the mirror shows whichever one is open. */
  private controlMirror(id: string, args: unknown, fail: Fail, voice: MirrorVoice) {
    if (
      !object(args) ||
      Object.keys(args).some((k) => k !== 'action') ||
      !isOneOf(mirrorActions, args.action)
    ) {
      fail('invalid_arguments', 'Supply an action of show, hide, toggle or status.');
      return;
    }
    this.answer(id, voice(args.action), {
      code: 'mirror_failed',
      message: 'FrameShift could not control the cockpit mirror.',
    });
  }
  /** Captures the commander's seat position, which the VR panels are placed from. No page opens. */
  private captureSeat(id: string, args: unknown, fail: Fail, voice: SeatVoice) {
    if (!noArguments(args)) {
      fail('invalid_arguments', 'Supply no arguments.');
      return;
    }
    this.answer(id, voice(), {
      code: 'capture_failed',
      message: 'FrameShift could not capture the seat position.',
    });
  }
  /** Scrolls the page that is open, saying whether anything moved. No page opens. */
  private scrollPage(id: string, args: unknown, fail: Fail, voice: ScrollVoice) {
    if (
      !object(args) ||
      Object.keys(args).some((k) => k !== 'direction') ||
      !isOneOf(scrollDirections, args.direction)
    ) {
      fail('invalid_arguments', 'Supply a direction of up, down, top or bottom.');
      return;
    }
    this.answer(id, voice(args.direction), {
      code: 'scroll_failed',
      message: 'FrameShift could not scroll its page.',
    });
  }
  /** Lists the saved routes, showing the Route Planner meanwhile. Elite Intel never sends a route here. */
  private listRoutes(id: string, args: unknown, fail: Fail, voice: RouteVoice) {
    if (!noArguments(args)) {
      fail('invalid_arguments', 'Supply no arguments.');
      return;
    }
    this.answer(id, voice.list(), routesFailure, { page: 'Navigation' });
  }
  /**
   * Reads one saved route, or tracks it as the Track or Restart button does (`run`), showing the Route Planner
   * meanwhile.
   */
  private routeById(
    id: string,
    args: unknown,
    fail: Fail,
    run: (routeId: string) => Promise<VoiceOutcome>,
  ) {
    const routeId = routeArgument(args);
    if (routeId === undefined) {
      fail('invalid_arguments', 'Supply a route id from the list.');
      return;
    }
    this.answer(id, run(routeId), routesFailure, { page: 'Navigation' });
  }
  /**
   * Lists the saved builds, showing Saved Builds meanwhile. No build is loaded into the planner: that would replace a
   * draft the commander may not have saved.
   */
  private listBuilds(id: string, args: unknown, fail: Fail, voice: ShipBuildVoice) {
    if (
      !object(args) ||
      Object.keys(args).some((k) => k !== 'hull') ||
      ('hull' in args && (typeof args.hull !== 'string' || args.hull.length > 64))
    ) {
      fail('invalid_arguments', 'Supply only an optional hull.');
      return;
    }
    const hull = typeof args.hull === 'string' ? args.hull : undefined;
    this.answer(id, voice.list(hull), savedBuildsFailure, savedBuildsPage);
  }
  /** What a saved build still needs, showing Saved Builds meanwhile, as {@link listBuilds} does. */
  private buildParts(id: string, args: unknown, fail: Fail, voice: ShipBuildVoice) {
    const build = buildArguments(args);
    if (!build) {
      fail('invalid_arguments', buildArgumentsHelp);
      return;
    }
    const parts = voice.parts(build.buildId, build.shipId, build.language);
    this.answer(id, parts, savedBuildsFailure, savedBuildsPage);
  }
  /**
   * What a saved build still needs engineered, shown on the Engineering Planner while answering. Nothing is created
   * or pinned there: the commander did not ask FrameShift to plan, only Elite Intel to fly.
   */
  private buildEngineering(id: string, args: unknown, fail: Fail, voice: EngineeringVoice) {
    const build = buildArguments(args);
    if (!build) {
      fail('invalid_arguments', buildArgumentsHelp);
      return;
    }
    const engineering = voice.engineering(build.buildId, build.shipId, build.language);
    this.answer(id, engineering, savedBuildsFailure, {
      page: 'Engineers',
      tab: 'engineering-planner',
    });
  }
  /**
   * Who can engineer a module the commander has fitted, shown on Engineering's Overview while answering. Elite Intel
   * names the module by its journal symbol.
   */
  private findEngineer(id: string, args: unknown, fail: Fail, voice: EngineeringVoice) {
    if (
      !object(args) ||
      Object.keys(args).some((k) => !['symbol', 'grade', 'language'].includes(k)) ||
      typeof args.symbol !== 'string' ||
      !/^[A-Za-z0-9_]{1,128}$/.test(args.symbol) ||
      ('grade' in args &&
        (!Number.isInteger(args.grade) || Number(args.grade) < 1 || Number(args.grade) > 5)) ||
      ('language' in args && !isClientLanguage(args.language))
    ) {
      fail(
        'invalid_arguments',
        'Supply a module journal symbol, and optionally a grade from 1 to 5 and a client language.',
      );
      return;
    }
    const found = voice.findEngineer(
      args.symbol,
      typeof args.grade === 'number' ? args.grade : undefined,
      isClientLanguage(args.language) ? args.language : undefined,
    );
    this.answer(
      id,
      found,
      { code: 'lookup_failed', message: 'FrameShift could not read its engineers.' },
      { page: 'Engineers', tab: 'overview' },
    );
  }
  /** Lists the saved Powerplay targets. Takes `{}`; opens the Powerplay page and changes nothing. */
  private powerTargets(id: string, args: unknown, fail: Fail, voice: PowerplayVoice) {
    if (!noArguments(args)) {
      fail('invalid_arguments', 'The Powerplay targets tool takes no arguments.');
      return;
    }
    this.answer(
      id,
      voice.targets(),
      { code: 'lookup_failed', message: 'FrameShift could not read its targets.' },
      { page: 'Powerplay' },
    );
  }
  private shows(destination: EliteIntelPage, tab: EliteIntelTab | undefined) {
    return this.visiblePage === destination.page && (!tab || this.visibleTab === tab.id);
  }
  private finish(id: string, destination: EliteIntelPage, tab: EliteIntelTab | undefined) {
    if (this.pending?.id === id) {
      clearTimeout(this.pending.timer);
      this.pending = undefined;
    }
    const label = this.pageLabel(destination);
    const tabLabel = tab && this.pageLabel(tab);
    const result: Result = {
      version: 1,
      type: 'tool_result',
      id,
      source: 'frameshift-command',
      ok: true,
      data: tab
        ? { page: destination.id, label, tab: tab.id, tabLabel }
        : { page: destination.id, label },
    };
    const cached = this.cache.get(id);
    if (cached) cached.result = result;
    this.update({ lastOpened: tabLabel ? `${label} · ${tabLabel}` : label });
    this.send(result);
  }
  /** The page now on screen, and the tab id it shows when it reports one (see `useRoutedTab`). */
  pageCommitted(page: Page, tab?: string) {
    this.visiblePage = page;
    this.visibleTab = tab;
    const pending = this.pending;
    if (pending && this.shows(pending.destination, pending.tab) && this.state.phase === 'connected')
      this.finish(pending.id, pending.destination, pending.tab);
  }
}
