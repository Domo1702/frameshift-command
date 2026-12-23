import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { recording } from './flight-recorder';
import type { Boundary } from './generated/Boundary';
import {
  EliteIntelClient,
  eliteIntelDefaultAddress,
  eliteIntelHgeTimeoutMs,
  eliteIntelPages,
  eliteIntelLanguage,
  eliteIntelSpeechReady,
  isEliteIntelSpeechRequest,
  validateEliteIntelAddress,
} from './elite-intel';
import { coveringRadius, hgeVoiceMaterials } from './hge-voice-search';
import { tabId } from './routed-tab';
import { english } from '../localization/catalogues';

/** A field of a message the bridge sent, by path; undefined where the path does not exist. */
function field(message: unknown, ...path: (string | number)[]): unknown {
  return path.reduce<unknown>(
    (value, key) =>
      value != null && typeof value === 'object'
        ? (value as Record<string | number, unknown>)[key]
        : undefined,
    message,
  );
}
/** The names of the tools a hello message offers. */
const toolNames = (message: unknown) =>
  ((field(message, 'tools') as { name: string }[] | undefined) ?? []).map((t) => t.name);

class FakeSocket {
  readyState = 0;
  onopen: WebSocket['onopen'] = null;
  onmessage: WebSocket['onmessage'] = null;
  onerror: WebSocket['onerror'] = null;
  onclose: WebSocket['onclose'] = null;
  sent: unknown[] = [];
  send(text: string) {
    this.sent.push(JSON.parse(text));
  }
  open() {
    this.readyState = 1;
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }
  message(value: unknown) {
    this.onmessage?.call(
      this as unknown as WebSocket,
      new MessageEvent('message', {
        data: typeof value === 'string' ? value : JSON.stringify(value),
      }),
    );
  }
  close() {
    this.readyState = 3;
    this.onclose?.call(this as unknown as WebSocket, new CloseEvent('close'));
  }
  acknowledge(extra: Record<string, unknown> = {}) {
    this.message({
      version: 1,
      type: 'integration.registered',
      client: 'frameshift-command',
      ok: true,
      ...extra,
    });
  }
}
let clients: EliteIntelClient[];
beforeEach(() => {
  vi.useFakeTimers();
  clients = [];
});
afterEach(() => {
  clients.forEach((c) => c.stop());
  vi.useRealTimers();
});
const config = {
  enabled: true,
  address: eliteIntelDefaultAddress,
  autoReconnect: true,
  hudSpeech: true,
};
/** What answers the tools beyond page opening; a tool is declared only when its answerer is given. */
type Tools = Pick<
  ConstructorParameters<typeof EliteIntelClient>[0],
  | 'findHge'
  | 'shipBuilds'
  | 'engineering'
  | 'routes'
  | 'powerplay'
  | 'hud'
  | 'hudMode'
  | 'mirror'
  | 'seat'
  | 'scroll'
>;
function fixture(saved: unknown = config, tools: Tools = {}) {
  const sockets: FakeSocket[] = [],
    navigate = vi.fn(),
    speechFinished = vi.fn(),
    save = vi.fn().mockResolvedValue(undefined);
  const client = new EliteIntelClient({
    load: vi.fn().mockResolvedValue(saved),
    save,
    navigate,
    speechFinished,
    ...tools,
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
  });
  clients.push(client);
  return { client, sockets, navigate, save, speechFinished };
}
const request = (page = 'materials', id: unknown = '123', extra = {}) => ({
  version: 1,
  type: 'tool_call',
  id,
  target: 'frameshift-command',
  tool: 'frameshift_open_page',
  arguments: { page },
  ...extra,
});
/** A client Elite Intel has accepted, answering with `tools`, which the result hands back as given. */
async function ready<T extends Tools>(tools: T) {
  const f = fixture(config, tools);
  await f.client.start();
  const socket = firstSocket(f.sockets);
  socket.open();
  socket.acknowledge();
  return { ...f, ...tools, socket };
}
/** The client's first socket; a test without one fails here rather than on a later `undefined`. */
function firstSocket(sockets: readonly FakeSocket[]) {
  const [socket] = sockets;
  if (!socket) throw Error('The client opened no socket.');
  return socket;
}

const line = (id: string, critical = false) =>
  ({
    kind: 'announce',
    id,
    text: 'Shields down',
    lang: 'en',
    critical,
    category: 'other',
  }) as const;
async function speaking() {
  const f = fixture({ ...config, hudSpeech: true });
  await f.client.start();
  f.sockets[0].open();
  f.sockets[0].acknowledge({ speechLifecycle: true });
  return { ...f, socket: f.sockets[0] };
}

it('hands lines to Elite Intel only when it offers the speech lifecycle and the switch is on', async () => {
  const { client, socket, speechFinished } = await ready({});
  await client.configure({ ...config, hudSpeech: true });
  expect(eliteIntelSpeechReady(client.getSnapshot())).toBe(false);
  client.announce(line('sp-1'));
  expect(speechFinished).toHaveBeenCalledWith('sp-1', 'undelivered');
  expect(socket.sent.some((m) => field(m, 'type') === 'announce')).toBe(false);

  const lifecycle = await speaking();
  expect(eliteIntelSpeechReady(lifecycle.client.getSnapshot())).toBe(true);
  await lifecycle.client.configure({ ...config, hudSpeech: false });
  expect(eliteIntelSpeechReady(lifecycle.client.getSnapshot())).toBe(false);
});

it('speaks through Elite Intel by default, and keeps it off only when the commander turned it off', async () => {
  const { enabled, address, autoReconnect } = config;
  for (const [saved, speech] of [
    [{ enabled, address, autoReconnect }, true],
    [{ enabled, address, autoReconnect, hudSpeech: false }, false],
    [null, true],
  ] as const) {
    const { client, save } = fixture(saved);
    await client.start();
    expect(client.getSnapshot().config.hudSpeech).toBe(speech);
    await client.configure(client.getSnapshot().config);
    expect(save.mock.calls.at(-1)?.[0]).toMatchObject({ hudSpeech: speech });
  }
});

it('reports each line finished once, when Elite Intel finishes or refuses it', async () => {
  const { client, socket, speechFinished } = await speaking();
  client.announce(line('sp-1', true));
  expect(socket.sent.at(-1)).toEqual({
    version: 1,
    type: 'announce',
    id: 'sp-1',
    source: 'frameshift-command',
    text: 'Shields down',
    lang: 'en',
    critical: true,
    category: 'other',
  });
  socket.message({ version: 1, type: 'announce_result', id: 'sp-1', ok: true });
  socket.message({ version: 1, type: 'announce_finished', id: 'unrelated', ok: true });
  expect(speechFinished).not.toHaveBeenCalled();
  socket.message({ version: 1, type: 'announce_finished', id: 'sp-1', ok: true });
  socket.message({ version: 1, type: 'announce_finished', id: 'sp-1', ok: true });
  expect(speechFinished).toHaveBeenCalledTimes(1);
  expect(speechFinished).toHaveBeenLastCalledWith('sp-1', 'finished');

  client.announce(line('sp-2'));
  socket.message({ version: 1, type: 'announce_result', id: 'sp-2', ok: false });
  expect(speechFinished).toHaveBeenLastCalledWith('sp-2', 'failed');
});

it('cancels only unfinished lines, reports them cut off when the connection drops and hands the next line back', async () => {
  const { client, socket, speechFinished } = await speaking();
  client.announce(line('sp-1'));
  client.cancelAnnouncement('sp-1');
  client.cancelAnnouncement('unknown');
  expect(socket.sent.filter((m) => field(m, 'type') === 'announce_cancel')).toEqual([
    { version: 1, type: 'announce_cancel', id: 'sp-1', source: 'frameshift-command' },
  ]);
  socket.close();
  expect(speechFinished).toHaveBeenCalledWith('sp-1', 'disconnected');
  // The speech worker can hand over the next line before it hears that Elite Intel is gone.
  client.announce(line('sp-2'));
  expect(speechFinished).toHaveBeenLastCalledWith('sp-2', 'undelivered');
  expect(socket.sent.some((m) => field(m, 'id') === 'sp-2')).toBe(false);
});

it('accepts only well-formed speech requests from the speech worker', () => {
  const announce = {
    kind: 'announce',
    id: 'sp-1',
    text: 'Shields down',
    lang: 'en',
    critical: false,
    category: 'exobiology',
  };
  expect(isEliteIntelSpeechRequest(announce)).toBe(true);
  expect(isEliteIntelSpeechRequest({ kind: 'cancel', id: 'sp-1' })).toBe(true);
  for (const broken of [
    null,
    'sp-1',
    [announce],
    { ...announce, id: 1 },
    { ...announce, kind: 'speak' },
    { ...announce, text: undefined },
    { ...announce, lang: null },
    { ...announce, critical: 'no' },
    { ...announce, category: undefined },
    { kind: 'cancel' },
  ])
    expect(isEliteIntelSpeechRequest(broken)).toBe(false);
});

it('tests Elite Intel speech on demand and correlates the receipt', async () => {
  const { client, socket, speechFinished } = await speaking();
  const line = { text: 'Test vocal de FrameShift.', lang: 'fr' };
  expect(client.testSpeech(line)).toBe(true);
  const test = socket.sent.at(-1);
  expect(test).toMatchObject({ type: 'announce', ...line });
  expect(client.getSnapshot().speechTestStatus).toBe('waiting');
  socket.message({ version: 1, type: 'announce_result', id: field(test, 'id'), ok: true });
  expect(client.getSnapshot().speechTestStatus).toBe('accepted');
  socket.message({ version: 1, type: 'announce_finished', id: field(test, 'id'), ok: true });
  expect(speechFinished).not.toHaveBeenCalled();
  expect(client.testSpeech(line)).toBe(true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(client.getSnapshot().speechTestStatus).toBe('unavailable');
  client.disconnect();
  expect(client.testSpeech(line)).toBe(false);
});

it('names each FrameShift locale the way Elite Intel reads it', () => {
  expect(['en-GB', 'de-DE', 'fr-FR', 'es-ES', 'ru-RU', 'pt-BR'].map(eliteIntelLanguage)).toEqual([
    'en',
    'de',
    'fr',
    'es',
    'ru',
    'pt-BR',
  ]);
});

it('defaults to disabled and validates local addresses without credentials', async () => {
  const { client, sockets, save } = fixture(null);
  await client.start();
  expect(client.getSnapshot().config).toEqual({ ...config, enabled: false });
  expect(sockets).toHaveLength(0);
  expect(validateEliteIntelAddress(' ws://localhost:7497/ ')).toBe('ws://localhost:7497');
  expect(validateEliteIntelAddress('wss://127.0.0.1:9000/bridge')).toBe(
    'wss://127.0.0.1:9000/bridge',
  );
  for (const address of [
    'https://localhost:7497',
    'ws://other.example:7497',
    'ws://127.0.0.1.example',
    'ws://user:password@localhost:7497',
    'ws://localhost:0',
    'ws://localhost:7497?token=x',
    'ws://localhost:7497#x',
  ]) {
    await expect(client.configure({ ...config, address })).rejects.toThrow();
  }
  expect(save).not.toHaveBeenCalled();
  await client.configure(config);
  expect(save).toHaveBeenCalledWith(config);
  expect(sockets).toHaveLength(1);
});

it('registers labels and IDs only, and requires acknowledgement before execution', async () => {
  const { client, sockets, navigate } = fixture();
  await client.start();
  const socket = sockets[0];
  socket.open();
  expect(socket.sent[0]).toEqual({
    version: 1,
    type: 'integration.register',
    client: 'frameshift-command',
    pages: eliteIntelPages.map(({ id, label, tabs }) =>
      tabs ? { id, label, tabs: tabs.map(({ id, label }) => ({ id, label })) } : { id, label },
    ),
  });
  const pages = field(socket.sent[0], 'pages') as { id: string; tabs: unknown }[];
  expect(pages.find((p) => p.id === 'materials')?.tabs).toEqual([
    { id: 'raw', label: 'Raw' },
    { id: 'manufactured', label: 'Manufactured' },
    { id: 'encoded', label: 'Encoded' },
    { id: 'trade-planner', label: 'Trade planner' },
  ]);
  socket.message(request());
  expect(navigate).not.toHaveBeenCalled();
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('not_ready');
  socket.acknowledge();
  expect(client.getSnapshot().phase).toBe('connected');
  expect(new Set(eliteIntelPages.map((p) => p.id)).size).toBe(eliteIntelPages.length);
  expect(eliteIntelPages.some((p) => ['Data', 'Components', 'Traders'].includes(p.page))).toBe(
    false,
  );
});

it('one handler opens every advertised page and replies only after its UI commit', async () => {
  const { client, socket, navigate } = await ready({});
  for (const [i, destination] of eliteIntelPages.entries()) {
    const before = socket.sent.length;
    socket.message(request(destination.id, String(i)));
    expect(navigate).toHaveBeenLastCalledWith(destination.page);
    expect(socket.sent).toHaveLength(before);
    client.pageCommitted(destination.page);
    expect(socket.sent.at(-1)).toEqual({
      version: 1,
      type: 'tool_result',
      id: String(i),
      source: 'frameshift-command',
      ok: true,
      data: { page: destination.id, label: destination.label },
    });
  }
});

it('every tab id is the one its page derives from the on-screen name', () => {
  for (const page of eliteIntelPages)
    for (const tab of page.tabs ?? []) expect(tab.id).toBe(tabId(tab.label));
});

const tabRequest = (page: string, tab: string, id = 't1') =>
  request(page, id, { arguments: { page, tab } });

it('opens a tab and replies only once that tab, not just the page, is on screen', async () => {
  const { client, socket, navigate } = await ready({});
  socket.message(tabRequest('commodities', 'my-cargo'));
  expect(navigate).toHaveBeenLastCalledWith('Commodities', 'my-cargo');
  const before = socket.sent.length;
  client.pageCommitted('Commodities', 'buy');
  expect(socket.sent).toHaveLength(before);
  client.pageCommitted('Commodities', 'my-cargo');
  expect(socket.sent.at(-1)).toEqual({
    version: 1,
    type: 'tool_result',
    id: 't1',
    source: 'frameshift-command',
    ok: true,
    data: { page: 'commodities', label: 'Commodities', tab: 'my-cargo', tabLabel: 'My Cargo' },
  });
  expect(client.getSnapshot().lastOpened).toBe('Commodities · My Cargo');
});

it('confirms a tab already on screen without navigating, and still navigates to another tab', async () => {
  const { client, socket, navigate } = await ready({});
  client.pageCommitted('Materials', 'raw');
  socket.message(tabRequest('materials', 'raw'));
  expect(navigate).not.toHaveBeenCalled();
  expect(field(socket.sent.at(-1), 'ok')).toBe(true);
  socket.message(tabRequest('materials', 'encoded', 't2'));
  expect(navigate).toHaveBeenLastCalledWith('Materials', 'encoded');
});

it('rejects a tab the page does not have, and a tab that is not a string', async () => {
  const { socket, navigate } = await ready({});
  socket.message(tabRequest('materials', 'my-cargo'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('unsupported_tab');
  socket.message(tabRequest('dashboard', 'raw', 't2'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('unsupported_tab');
  socket.message(request('materials', 't3', { arguments: { page: 'materials', tab: 3 } }));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  expect(navigate).not.toHaveBeenCalled();
});

it('treats the same request ID for another tab as a different request', async () => {
  const { socket } = await ready({});
  socket.message(tabRequest('materials', 'raw', 'same'));
  socket.message(tabRequest('materials', 'encoded', 'same'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('duplicate_request_id');
});

it('names pages in the display language and registers again when it changes', async () => {
  const names: Record<string, string> = {
    'navigation:pages.materials': 'Materialien',
    'engineering:materials.tab.raw': 'Rohstoffe',
  };
  let changed = () => {};
  const unsubscribe = vi.fn();
  const sockets: FakeSocket[] = [];
  const client = new EliteIntelClient({
    load: vi.fn().mockResolvedValue(config),
    save: vi.fn().mockResolvedValue(undefined),
    navigate: vi.fn(),
    labels: {
      translate: (key) => names[key],
      onChange: (listener) => {
        changed = listener;
        return unsubscribe;
      },
    },
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket;
    },
  });
  clients.push(client);
  await client.start();
  const [socket] = sockets;
  socket.open();
  const registered = (message: unknown) =>
    field(message, 'pages') as { id: string; label: string; tabs?: { label: string }[] }[];
  const materials = registered(socket.sent[0]).find((p) => p.id === 'materials');
  expect(materials?.label).toBe('Materialien');
  expect(materials?.tabs?.[0]).toEqual({ id: 'raw', label: 'Rohstoffe' });
  expect(materials?.tabs?.[1]).toEqual({ id: 'manufactured', label: 'Manufactured' });
  expect(registered(socket.sent[0]).find((p) => p.id === 'missions')?.label).toBe('Missions');
  socket.acknowledge();

  client.pageCommitted('Materials');
  socket.message(request());
  expect(field(socket.sent.at(-1), 'data')).toEqual({ page: 'materials', label: 'Materialien' });

  names['navigation:pages.materials'] = 'Matériaux';
  changed();
  expect(field(socket.sent.at(-1), 'type')).toBe('integration.register');
  expect(registered(socket.sent.at(-1)).find((p) => p.id === 'materials')?.label).toBe('Matériaux');
  socket.acknowledge();
  expect(client.getSnapshot().phase).toBe('connected');
  client.stop();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

it('can confirm an already visible page without another navigation', async () => {
  const { client, socket, navigate } = await ready({});
  client.pageCommitted('Materials');
  socket.message(request());
  expect(navigate).not.toHaveBeenCalled();
  expect(field(socket.sent.at(-1), 'ok')).toBe(true);
});

it('ignores chatter and other clients; rejects invalid tools, versions and arguments', async () => {
  const { socket, navigate } = await ready({});
  const before = socket.sent.length;
  for (const value of [
    'not json',
    'x'.repeat(65537),
    [],
    null,
    { message: 'open materials', headers: { Authorization: 'secret' } },
    request('materials', 'x', { target: 'another-client' }),
    request('materials', 23),
  ])
    socket.message(value);
  expect(socket.sent).toHaveLength(before);
  for (const [change, code] of [
    [{ version: 2 }, 'unsupported_version'],
    [{ tool: 'set_api_key' }, 'unknown_tool'],
    [{ arguments: { page: 'materials', commander: 'other' } }, 'invalid_arguments'],
    [{ arguments: { page: 17 } }, 'invalid_arguments'],
    [{ arguments: { page: 'Data' } }, 'unsupported_page'],
  ] as const) {
    socket.message(request('materials', code, change));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe(code);
  }
  expect(navigate).not.toHaveBeenCalled();
});

it('deduplicates pending and completed requests and rejects conflicting IDs and concurrent actions', async () => {
  const { client, socket, navigate } = await ready({});
  socket.message(request());
  socket.message(request());
  expect(navigate).toHaveBeenCalledTimes(1);
  socket.message(request('engineering', '123'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('duplicate_request_id');
  socket.message(request('engineering', 'new'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('busy');
  client.pageCommitted('Materials');
  const result = socket.sent.at(-1);
  socket.message(request());
  expect(socket.sent.at(-1)).toEqual(result);
  expect(navigate).toHaveBeenCalledTimes(1);
});

it('replays a fixed offline tool timeline twice with no live socket or page navigation', async () => {
  const script = [
    { at: 0, action: 'call' },
    { at: 20, action: 'call' },
    { at: 40, action: 'commit' },
    { at: 80, action: 'call' },
  ] as const;
  const replay = async () => {
    const { client, socket, navigate } = await ready({});
    let now = 0;
    for (const step of script) {
      await vi.advanceTimersByTimeAsync(step.at - now);
      now = step.at;
      if (step.action === 'commit') client.pageCommitted('Materials');
      else socket.message(request());
    }
    const result = socket.sent.slice(1).map((item) => field(item, 'ok'));
    expect(navigate).toHaveBeenCalledTimes(1);
    client.stop();
    return result;
  };
  const expected = await replay();
  expect(expected).toEqual([true, true]);
  expect(await replay()).toEqual(expected);
});

it('times out uncommitted navigation without a fabricated late success', async () => {
  const { client, socket } = await ready({});
  socket.message(request());
  vi.advanceTimersByTime(2000);
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('navigation_timeout');
  const count = socket.sent.length;
  client.pageCommitted('Materials');
  expect(socket.sent).toHaveLength(count);
  socket.message(request());
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('navigation_timeout');
});

it('disconnect cancels pending work, retry timers and late messages without replaying on reconnect', async () => {
  const { client, sockets, socket, navigate } = await ready({});
  socket.message(request());
  const stale = socket.onmessage;
  client.disconnect();
  const sent = socket.sent.length;
  client.pageCommitted('Materials');
  stale?.call(
    socket as unknown as WebSocket,
    new MessageEvent('message', { data: JSON.stringify(request('engineering')) }),
  );
  vi.advanceTimersByTime(60000);
  expect(sockets).toHaveLength(1);
  expect(socket.sent).toHaveLength(sent);
  expect(navigate).toHaveBeenCalledTimes(1);
  client.connect();
  sockets[1].open();
  sockets[1].acknowledge();
  expect(navigate).toHaveBeenCalledTimes(1);
});

it('reconnects transport failures with bounded backoff and honors the reconnect preference', async () => {
  const { client, sockets, socket } = await ready({});
  socket.close();
  expect(client.getSnapshot().phase).toBe('reconnecting');
  vi.advanceTimersByTime(999);
  expect(sockets).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(sockets).toHaveLength(2);
  sockets[1].close();
  vi.advanceTimersByTime(1999);
  expect(sockets).toHaveLength(2);
  vi.advanceTimersByTime(1);
  expect(sockets).toHaveLength(3);
  await client.configure({ ...config, autoReconnect: false });
  sockets[2].close();
  vi.advanceTimersByTime(60000);
  expect(sockets).toHaveLength(3);
  expect(client.getSnapshot().phase).toBe('disconnected');
});

it('explains a chatter-only server and rejected registration without endless protocol retries', async () => {
  const { client, sockets } = fixture();
  await client.start();
  sockets[0].open();
  sockets[0].message({ content: 'LLM chatter' });
  vi.advanceTimersByTime(5000);
  expect(client.getSnapshot().phase).toBe('error');
  expect(client.getSnapshot().detail).toContain('extension');
  vi.advanceTimersByTime(60000);
  expect(sockets).toHaveLength(1);
  client.connect();
  sockets[1].open();
  sockets[1].message({
    version: 2,
    type: 'integration.registered',
    client: 'frameshift-command',
    ok: true,
  });
  expect(client.getSnapshot().phase).toBe('error');
});

it('disable closes immediately even while saving, and app stop/start ignores an old load result', async () => {
  const { client, socket, navigate, save } = await ready({});
  let finish!: () => void;
  save.mockReturnValueOnce(new Promise<void>((r) => (finish = r)));
  const saving = client.configure({ ...config, enabled: false });
  socket.message(request());
  expect(navigate).not.toHaveBeenCalled();
  finish();
  await saving;
  expect(client.getSnapshot().phase).toBe('disabled');
  let resolve!: (v: unknown) => void;
  const load = vi
      .fn()
      .mockReturnValueOnce(new Promise((r) => (resolve = r)))
      .mockResolvedValueOnce(null),
    createSocket = vi.fn();
  const other = new EliteIntelClient({ load, save, navigate, createSocket });
  clients.push(other);
  const first = other.start();
  other.stop();
  await other.start();
  resolve(config);
  await first;
  expect(other.getSnapshot().config.enabled).toBe(false);
  expect(createSocket).not.toHaveBeenCalled();
});

it('does not connect when saved settings are invalid or cannot be persisted', async () => {
  const bad = fixture({ ...config, address: 'ws://remote.example:7497' });
  await bad.client.start();
  expect(bad.sockets).toHaveLength(0);
  expect(bad.client.getSnapshot().config.enabled).toBe(false);
  const { client, save, sockets } = fixture(null);
  await client.start();
  save.mockRejectedValueOnce(Error('database busy'));
  await expect(client.configure(config)).rejects.toThrow('Could not save');
  expect(sockets).toHaveLength(0);
});

// --- HGE search ---

const hgeOutcome = {
  ok: true as const,
  material: 'Pharmaceutical Isolators',
  reference: 'Sol',
  radius: 250 as const,
  systems: [
    { name: 'La Rochelle', distance: 16.1 },
    { name: 'FN Virginis', distance: 26.5 },
  ],
};
const hgeRequest = (args: unknown, id = 'h1') =>
  request('hge-finder', id, { tool: 'frameshift_find_hge', arguments: args });
const hgeReady = (findHge = vi.fn().mockResolvedValue(hgeOutcome)) => ready({ findHge });

it('declares the HGE search with its materials only when it can run one', async () => {
  const { socket } = await hgeReady();
  expect(field(socket.sent[0], 'tools')).toEqual([
    { name: 'frameshift_find_hge', materials: [...hgeVoiceMaterials] },
  ]);
  const plain = await ready({});
  expect(field(plain.socket.sent[0], 'tools')).toBeUndefined();
});

it('opens the HGE Finder, searches the radius covering the range asked, and answers in its order', async () => {
  const { socket, navigate, findHge } = await hgeReady();
  socket.message(hgeRequest({ material: 'pharmaceutical isolators', radius: 200 }));
  expect(navigate).toHaveBeenLastCalledWith('HGE Finder');
  expect(findHge).toHaveBeenCalledWith('Pharmaceutical Isolators', 250, expect.any(AbortSignal));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'type')).toBe('tool_result'));
  expect(socket.sent.at(-1)).toEqual({
    version: 1,
    type: 'tool_result',
    id: 'h1',
    source: 'frameshift-command',
    ok: true,
    data: {
      material: 'Pharmaceutical Isolators',
      materialName: 'Pharmaceutical Isolators',
      reference: 'Sol',
      radius: 250,
      systems: hgeOutcome.systems,
    },
  });
});

it('names the material in the client language asked, and refuses a language Elite Intel does not send', async () => {
  const { socket } = await hgeReady();
  socket.message(hgeRequest({ material: 'Pharmaceutical Isolators', language: 'de' }));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'type')).toBe('tool_result'));
  expect(field(socket.sent.at(-1), 'data', 'material')).toBe('Pharmaceutical Isolators');
  expect(field(socket.sent.at(-1), 'data', 'materialName')).toBe('Pharmazeutische Isolatoren');
  for (const language of ['it', 'de-DE', 1])
    socket.message(
      hgeRequest({ material: 'Pharmaceutical Isolators', language }, `l-${String(language)}`),
    );
  expect(socket.sent.slice(-3).map((message) => field(message, 'error', 'code'))).toEqual([
    'invalid_arguments',
    'invalid_arguments',
    'invalid_arguments',
  ]);
});

it('leaves the radius to the page when none is asked, and caps the range at the largest radius', async () => {
  expect(coveringRadius(100)).toBe(100);
  expect(coveringRadius(101)).toBe(250);
  expect(coveringRadius(20000)).toBe(5000);
  const { socket, findHge } = await hgeReady();
  socket.message(hgeRequest({ material: 'Military Grade Alloys' }));
  expect(findHge).toHaveBeenCalledWith('Military Grade Alloys', undefined, expect.any(AbortSignal));
});

it('refuses unknown materials, bad arguments and a second search while one runs', async () => {
  const { socket, findHge } = await hgeReady(vi.fn(() => new Promise<never>(() => {})));
  socket.message(hgeRequest({ material: 'Unobtainium' }, 'a'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('unsupported_material');
  socket.message(hgeRequest({ material: 'Military Grade Alloys', radius: -5 }, 'b'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  socket.message(hgeRequest({ material: 'Military Grade Alloys', extra: 1 }, 'c'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  socket.message(hgeRequest({ material: 'Military Grade Alloys' }, 'd'));
  socket.message(hgeRequest({ material: 'Military Grade Alloys' }, 'e'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('busy');
  expect(findHge).toHaveBeenCalledTimes(1);
});

it('passes the page refusal on, and answers a search that never finishes before Elite Intel gives up', async () => {
  const refused = await hgeReady(
    vi.fn().mockResolvedValue({ ok: false, code: 'searches_disabled', message: 'off' }),
  );
  refused.socket.message(hgeRequest({ material: 'Military Grade Alloys' }));
  await vi.waitFor(() =>
    expect(field(refused.socket.sent.at(-1), 'error', 'code')).toBe('searches_disabled'),
  );

  let signal: AbortSignal | undefined;
  const stuck = await hgeReady(
    vi.fn((_m: string, _r: unknown, s: AbortSignal) => {
      signal = s;
      return new Promise<never>(() => {});
    }),
  );
  stuck.socket.message(hgeRequest({ material: 'Military Grade Alloys' }, 'slow'));
  vi.advanceTimersByTime(eliteIntelHgeTimeoutMs);
  expect(field(stuck.socket.sent.at(-1), 'error', 'code')).toBe('search_timeout');
  expect(signal?.aborted).toBe(true);
});

it('ignores a late HGE rejection when the next connection reuses its ID', async () => {
  const captured: Boundary[] = [];
  recording(1, (_generation, boundary) => {
    captured.push(boundary);
    return Promise.resolve(true);
  });
  try {
    let failOld: (e: Error) => void = () => {};
    const first = new Promise<never>((_, reject) => {
      failOld = reject;
    });
    const find = vi
      .fn()
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(new Promise<never>(() => {}));
    const { socket, sockets } = await hgeReady(find);
    const call = hgeRequest({ material: 'Military Grade Alloys' }, 'private-id-canary');
    socket.message(call);
    socket.message(call);
    socket.close();
    await vi.advanceTimersByTimeAsync(1000);
    const next = sockets[1];
    next.open();
    next.acknowledge();
    next.message(call);
    failOld(new Error('private-error-canary'));
    await vi.advanceTimersByTimeAsync(1);
    expect(next.sent.filter((m) => field(m, 'type') === 'tool_result')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(eliteIntelHgeTimeoutMs);
    expect(field(next.sent.at(-1), 'error', 'code')).toBe('search_timeout');
    const events = captured.flatMap((e) => ('Intel' in e ? [e.Intel] : []));
    const stages = events.map((e) => e.stage);
    expect(stages).toEqual(
      expect.arrayContaining([
        'Duplicate',
        'Disconnect',
        'Aborted',
        'Late',
        'Timeout',
        'ToolError',
      ]),
    );
    const late = events.find((e) => e.stage === 'Late');
    const timeout = events.find((e) => e.stage === 'Timeout');
    expect(late?.epoch).not.toBe(timeout?.epoch);
    expect(late?.request).not.toBe(timeout?.request);
    expect(JSON.stringify(events)).not.toMatch(/canary|Military Grade Alloys/);
  } finally {
    recording(0, () => Promise.resolve(false));
  }
});

it('keeps unmatched v1 announcements unlinked and ignores incompatible replies', async () => {
  const events: Boundary[] = [];
  recording(6, (_g, event) => {
    events.push(event);
    return Promise.resolve(true);
  });
  try {
    const { socket, speechFinished } = await speaking();
    for (const version of [2, 1]) {
      socket.message({ version, type: 'announce_finished', id: 'unmatched-canary', ok: true });
    }
    await vi.advanceTimersByTimeAsync(1);
    const unmatched = events.flatMap((e) =>
      'Intel' in e && e.Intel.stage === 'SpeechUnmatched' ? [e.Intel] : [],
    );
    expect(unmatched).toHaveLength(1);
    expect(unmatched[0].request).toBeNull();
    expect(speechFinished).not.toHaveBeenCalled();
    expect(JSON.stringify(events)).not.toContain('canary');
  } finally {
    recording(0, () => Promise.resolve(false));
  }
});

it('correlates speech without retaining text or the peer identifier', async () => {
  const events: Boundary[] = [];
  recording(2, (_generation, boundary) => {
    events.push(boundary);
    return Promise.resolve(true);
  });
  try {
    const { client, socket } = await speaking();
    const id = 'id-canary';
    client.announce(line(id));
    socket.message({ version: 1, type: 'announce_result', id, ok: true });
    socket.message({ version: 1, type: 'announce_finished', id, ok: true });
    await vi.advanceTimersByTimeAsync(1);
    const speech = events.flatMap((e) =>
      'Intel' in e && e.Intel.stage.startsWith('Speech') ? [e.Intel] : [],
    );
    expect(speech.map((e) => e.stage)).toEqual(['SpeechSent', 'SpeechAccepted', 'SpeechFinished']);
    expect(new Set(speech.map((e) => e.request)).size).toBe(1);
    expect(JSON.stringify(events)).not.toMatch(/Shields down|canary/);
  } finally {
    recording(0, () => Promise.resolve(false));
  }
});

const buildRequest = (tool: string, args: unknown, id = 'b1') =>
  request('ships-builds', id, { tool, arguments: args });
const shipBuildsFake = () => ({
  list: vi.fn().mockResolvedValue({
    ok: true,
    fid: 'F1',
    builds: [{ id: 'x', name: 'Core mining', hull: 'anaconda', shipId: 12 }],
  }),
  parts: vi.fn().mockResolvedValue({
    ok: true,
    fid: 'F1',
    parts: { build: { id: 'x' }, hullOwned: true, toBuy: [], inStorage: [], engineeringOnly: 0 },
  }),
});
const buildsReady = () => ready({ shipBuilds: shipBuildsFake() });

it('declares the two ship-build tools only when it can answer them', async () => {
  const { socket } = await buildsReady();
  expect(field(socket.sent[0], 'tools')).toEqual([
    { name: 'frameshift_list_builds' },
    { name: 'frameshift_build_parts' },
  ]);
});

it('lists builds on Saved Builds and answers with the account they belong to', async () => {
  const { socket, navigate, shipBuilds } = await buildsReady();
  socket.message(buildRequest('frameshift_list_builds', { hull: 'anaconda' }));
  expect(navigate).toHaveBeenLastCalledWith('Ships & Builds', 'saved-builds');
  expect(shipBuilds.list).toHaveBeenCalledWith('anaconda');
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'type')).toBe('tool_result'));
  expect(socket.sent.at(-1)).toEqual({
    version: 1,
    type: 'tool_result',
    id: 'b1',
    source: 'frameshift-command',
    ok: true,
    data: { fid: 'F1', builds: [{ id: 'x', name: 'Core mining', hull: 'anaconda', shipId: 12 }] },
  });
});

it('passes the build and ship on, and the refusal back', async () => {
  const { socket, shipBuilds } = await buildsReady();
  socket.message(buildRequest('frameshift_build_parts', { buildId: 'x', shipId: 12 }));
  expect(shipBuilds.parts).toHaveBeenCalledWith('x', 12, undefined);
  await vi.waitFor(() =>
    expect(field(socket.sent.at(-1), 'data', 'parts', 'hullOwned')).toBe(true),
  );

  socket.message(buildRequest('frameshift_build_parts', { buildId: 'x', language: 'pt-BR' }, 'b1'));
  expect(shipBuilds.parts).toHaveBeenLastCalledWith('x', undefined, 'pt-BR');

  shipBuilds.parts.mockResolvedValueOnce({ ok: false, code: 'hull_mismatch', message: 'no' });
  socket.message(buildRequest('frameshift_build_parts', { buildId: 'x', shipId: 3 }, 'b2'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('hull_mismatch'));

  shipBuilds.list.mockRejectedValueOnce(Error('db'));
  socket.message(buildRequest('frameshift_list_builds', {}, 'b3'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('lookup_failed'));
});

it('refuses bad ship-build arguments before reading anything', async () => {
  const { socket, shipBuilds } = await buildsReady();
  for (const [tool, args] of [
    ['frameshift_build_parts', {}],
    ['frameshift_build_parts', { buildId: 'x', shipId: -1 }],
    ['frameshift_build_parts', { buildId: 'x', shipId: 1.5 }],
    ['frameshift_list_builds', { hull: 5 }],
    ['frameshift_list_builds', { buildId: 'x' }],
    ['frameshift_build_parts', { buildId: 'x', language: 'Deutsch' }],
    ['frameshift_list_builds', { language: 'de' }],
  ] as const) {
    socket.message(buildRequest(tool, args, `${tool}${JSON.stringify(args)}`));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(shipBuilds.list).not.toHaveBeenCalled();
  expect(shipBuilds.parts).not.toHaveBeenCalled();
});

const engineeringReady = () =>
  ready({
    engineering: {
      engineering: vi.fn().mockResolvedValue({
        ok: true,
        fid: 'F1',
        engineering: { build: { id: 'x' }, modules: [], materials: [], trades: [] },
      }),
      findEngineer: vi.fn().mockResolvedValue({
        ok: true,
        fid: 'F1',
        module: { symbol: 'Int_Hyperdrive_Size5_Class5', name: 'Frame Shift Drive' },
        engineers: [],
      }),
    },
  });

it('declares the build-engineering tool only when it can answer it', async () => {
  const { socket } = await engineeringReady();
  expect(field(socket.sent[0], 'tools')).toEqual([
    { name: 'frameshift_build_engineering' },
    { name: 'frameshift_find_engineer' },
  ]);
  const { socket: builds } = await buildsReady();
  expect(field(builds.sent[0], 'tools')).not.toContainEqual({
    name: 'frameshift_build_engineering',
  });
});

it('answers build engineering on the Engineering Planner, and passes refusals back', async () => {
  const { socket, navigate, engineering } = await engineeringReady();
  socket.message(
    buildRequest('frameshift_build_engineering', { buildId: 'x', shipId: 12, language: 'de' }),
  );
  expect(navigate).toHaveBeenLastCalledWith('Engineers', 'engineering-planner');
  expect(engineering.engineering).toHaveBeenCalledWith('x', 12, 'de');
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'type')).toBe('tool_result'));
  expect(field(socket.sent.at(-1), 'data')).toEqual({
    fid: 'F1',
    engineering: { build: { id: 'x' }, modules: [], materials: [], trades: [] },
  });

  engineering.engineering.mockResolvedValueOnce({
    ok: false,
    code: 'unknown_build',
    message: 'no',
  });
  socket.message(buildRequest('frameshift_build_engineering', { buildId: 'y' }, 'e2'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('unknown_build'));

  engineering.engineering.mockRejectedValueOnce(Error('db'));
  socket.message(buildRequest('frameshift_build_engineering', { buildId: 'y' }, 'e3'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('lookup_failed'));
});

it('refuses bad build-engineering arguments before reading anything', async () => {
  const { socket, engineering } = await engineeringReady();
  for (const args of [
    {},
    { buildId: '' },
    { buildId: 'x', shipId: -1 },
    { buildId: 'x', shipId: 1.5 },
    { buildId: 'x', language: 'Deutsch' },
    { buildId: 'x', hull: 'anaconda' },
  ]) {
    socket.message(buildRequest('frameshift_build_engineering', args, `e${JSON.stringify(args)}`));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(engineering.engineering).not.toHaveBeenCalled();
});

it('finds engineers for a module on the Engineering overview, and passes refusals back', async () => {
  const { socket, navigate, engineering } = await engineeringReady();
  socket.message(
    buildRequest('frameshift_find_engineer', {
      symbol: 'Int_Hyperdrive_Size5_Class5',
      grade: 5,
      language: 'de',
    }),
  );
  expect(navigate).toHaveBeenLastCalledWith('Engineers', 'overview');
  expect(engineering.findEngineer).toHaveBeenCalledWith('Int_Hyperdrive_Size5_Class5', 5, 'de');
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'type')).toBe('tool_result'));
  expect(field(socket.sent.at(-1), 'data')).toEqual({
    fid: 'F1',
    module: { symbol: 'Int_Hyperdrive_Size5_Class5', name: 'Frame Shift Drive' },
    engineers: [],
  });

  engineering.findEngineer.mockResolvedValueOnce({
    ok: false,
    code: 'not_engineerable',
    message: 'no',
  });
  socket.message(
    buildRequest('frameshift_find_engineer', { symbol: 'Int_CargoRack_Size4_Class1' }, 'f2'),
  );
  await vi.waitFor(() =>
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('not_engineerable'),
  );

  engineering.findEngineer.mockRejectedValueOnce(Error('db'));
  socket.message(buildRequest('frameshift_find_engineer', { symbol: 'x' }, 'f3'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('lookup_failed'));
});

it('refuses bad find-engineer arguments before reading anything', async () => {
  const { socket, engineering } = await engineeringReady();
  for (const args of [
    {},
    { symbol: '' },
    { symbol: 'Int Hyperdrive' },
    { symbol: 'x'.repeat(129) },
    { symbol: 'x', grade: 0 },
    { symbol: 'x', grade: 6 },
    { symbol: 'x', grade: 2.5 },
    { symbol: 'x', language: 'Deutsch' },
    { symbol: 'x', blueprint: 'FSD_LongRange' },
  ]) {
    socket.message(buildRequest('frameshift_find_engineer', args, `f${JSON.stringify(args)}`));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(engineering.findEngineer).not.toHaveBeenCalled();
});

const routesReady = () =>
  ready({
    routes: {
      list: vi.fn().mockResolvedValue({
        ok: true,
        fid: 'F1',
        routes: [
          {
            id: 'r1',
            position: 1,
            name: 'Colonia',
            kind: 'carrier',
            origin: 'Sol',
            destination: 'Colonia',
            waypoints: 46,
          },
        ],
      }),
      waypoints: vi.fn().mockResolvedValue({
        ok: true,
        fid: 'F1',
        id: 'r1',
        kind: 'carrier',
        waypoints: [{ system: 'Sol', address: '10477373803' }],
      }),
      track: vi.fn().mockResolvedValue({ ok: true, fid: 'F1', id: 'r1' }),
    },
  });

it('declares the three route tools only when it can answer them', async () => {
  const { socket } = await routesReady();
  expect(field(socket.sent[0], 'tools')).toEqual([
    { name: 'frameshift_list_routes' },
    { name: 'frameshift_route_waypoints' },
    { name: 'frameshift_track_route' },
  ]);
  const { socket: none } = await buildsReady();
  expect(toolNames(none.sent[0])).not.toContain('frameshift_list_routes');
});

it('lists, reads and tracks routes on the Route Planner, passing refusals back', async () => {
  const { socket, navigate, routes } = await routesReady();
  socket.message(buildRequest('frameshift_list_routes', {}, 'l1'));
  expect(navigate).toHaveBeenLastCalledWith('Navigation');
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'data', 'routes', 0, 'id')).toBe('r1'));
  expect(field(socket.sent.at(-1), 'data', 'fid')).toBe('F1');

  socket.message(buildRequest('frameshift_route_waypoints', { id: 'r1' }, 'w1'));
  expect(routes.waypoints).toHaveBeenCalledWith('r1');
  await vi.waitFor(() =>
    expect(field(socket.sent.at(-1), 'data', 'waypoints', 0, 'address')).toBe('10477373803'),
  );

  routes.track.mockResolvedValueOnce({ ok: false, code: 'track_refused', message: 'Switch ships' });
  socket.message(buildRequest('frameshift_track_route', { id: 'r1' }, 't1'));
  expect(routes.track).toHaveBeenCalledWith('r1');
  await vi.waitFor(() =>
    expect(field(socket.sent.at(-1), 'error')).toEqual({
      code: 'track_refused',
      message: 'Switch ships',
    }),
  );

  routes.track.mockRejectedValueOnce(new Error('IPC unavailable'));
  socket.message(buildRequest('frameshift_track_route', { id: 'r1' }, 't2'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('lookup_failed'));
  expect(field(socket.sent.at(-1), 'error', 'message')).not.toContain('IPC');
});

it('refuses bad route arguments before reading anything', async () => {
  const { socket, routes } = await routesReady();
  for (const [tool, args] of [
    ['frameshift_list_routes', { id: 'r1' }],
    ['frameshift_route_waypoints', {}],
    ['frameshift_route_waypoints', { id: 5 }],
    ['frameshift_track_route', { id: '' }],
    ['frameshift_track_route', { id: 'r1', force: true }],
  ] as const) {
    socket.message(buildRequest(tool, args, `${tool}${JSON.stringify(args)}`));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(routes.list).not.toHaveBeenCalled();
  expect(routes.waypoints).not.toHaveBeenCalled();
  expect(routes.track).not.toHaveBeenCalled();
});

const hudReady = () =>
  ready({ hud: vi.fn().mockResolvedValue({ ok: true, enabled: false, visible: false }) });

it('advertises the HUD mode tool and sends the selected and effective modes back to Elite Intel', async () => {
  const tool = 'frameshift_set_hud_mode';
  const data = {
    enabled: true,
    visible: false,
    requestedMode: 'automatic',
    effectiveMode: 'combat',
    temporaryMode: 'combat',
  };
  const { socket, hudMode, navigate } = await ready({
    hudMode: vi.fn().mockResolvedValue({ ok: true, ...data }),
  });
  expect(toolNames(socket.sent[0])).toContain(tool);
  const { socket: withoutLayout } = await hudReady();
  expect(toolNames(withoutLayout.sent[0])).not.toContain(tool);
  socket.message(buildRequest(tool, { mode: 'combat', temporary: true }, 'temporary'));
  expect(hudMode).toHaveBeenLastCalledWith({ mode: 'combat', temporary: true });
  await vi.waitFor(() =>
    expect(socket.sent.at(-1)).toMatchObject({ id: 'temporary', ok: true, data }),
  );
  socket.message(buildRequest(tool, { mode: 'automatic' }, 'automatic'));
  expect(hudMode).toHaveBeenLastCalledWith({ mode: 'automatic', temporary: false });
  expect(navigate).not.toHaveBeenCalled();
});

it('refuses invalid voice layout selections without calling the HUD', async () => {
  const { socket, hudMode } = await ready({ hudMode: vi.fn() });
  const invalid = [
    {},
    { mode: 'disabled' },
    { mode: 'bioscan' },
    { mode: 'automatic', temporary: true },
    { mode: 'combat', temporary: 'true' },
    { mode: 'mining', duration: 60 },
  ];
  for (const [index, args] of invalid.entries()) {
    const id = `invalid-${index}`;
    socket.message(buildRequest('frameshift_set_hud_mode', args, id));
    expect(socket.sent.at(-1)).toMatchObject({
      id,
      ok: false,
      error: { code: 'invalid_arguments' },
    });
  }
  expect(hudMode).not.toHaveBeenCalled();
});

/** A mirror tool whose availability a test switches, as enabling the cockpit mirror does. */
function mirrorTool(available: boolean) {
  const unsubscribe = vi.fn();
  let changed = () => {};
  return {
    unsubscribe,
    control: vi
      .fn()
      .mockResolvedValue({ ok: true, requested: true, visible: true, reason: 'visible' }),
    available: () => available,
    onChange: (listener: () => void) => {
      changed = listener;
      return unsubscribe;
    },
    enable(value: boolean) {
      available = value;
      changed();
    },
  };
}

it('declares the mirror tool only while the mirror is enabled, registering again when that changes', async () => {
  const tool = 'frameshift_mirror';
  const { client, socket, mirror } = await ready({ mirror: mirrorTool(false) });
  expect(toolNames(socket.sent[0])).not.toContain(tool);
  socket.message(buildRequest(tool, { action: 'show' }, 'early'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('unknown_tool');
  expect(mirror.control).not.toHaveBeenCalled();

  mirror.enable(true);
  expect(field(socket.sent.at(-1), 'type')).toBe('integration.register');
  expect(toolNames(socket.sent.at(-1))).toContain(tool);
  mirror.enable(false);
  expect(toolNames(socket.sent.at(-1))).not.toContain(tool);
  client.stop();
  expect(mirror.unsubscribe).toHaveBeenCalledOnce();
});

it('controls the mirror without opening a page, and refuses bad arguments', async () => {
  const tool = 'frameshift_mirror';
  const { socket, navigate, mirror } = await ready({ mirror: mirrorTool(true) });
  for (const action of ['show', 'hide', 'toggle', 'status']) {
    socket.message(buildRequest(tool, { action }, action));
    expect(mirror.control).toHaveBeenLastCalledWith(action);
    await vi.waitFor(() =>
      expect(socket.sent.at(-1)).toMatchObject({
        id: action,
        ok: true,
        data: { requested: true, visible: true, reason: 'visible' },
      }),
    );
  }
  expect(navigate).not.toHaveBeenCalled();

  mirror.control.mockClear();
  for (const [index, args] of [{}, { action: 'larger' }, { action: 'show', x: 1 }].entries()) {
    socket.message(buildRequest(tool, args, `bad-${index}`));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(mirror.control).not.toHaveBeenCalled();

  mirror.control.mockRejectedValueOnce(new Error('IPC unavailable'));
  socket.message(buildRequest(tool, { action: 'show' }, 'broken'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('mirror_failed'));
  expect(field(socket.sent.at(-1), 'error', 'message')).not.toContain('IPC');
});

it('captures the seat position while it is declared, passing what kept it from happening back', async () => {
  const tool = 'frameshift_capture_seat_position';
  let changed = () => {};
  let available = false;
  const { client, socket, navigate, seat } = await ready({
    seat: {
      capture: vi.fn().mockResolvedValue({ ok: true, captured: false, reason: 'suppressed' }),
      available: () => available,
      onChange: (listener: () => void) => {
        changed = listener;
        return () => {
          changed = () => {};
        };
      },
    },
  });
  expect(toolNames(socket.sent[0])).not.toContain(tool);
  available = true;
  changed();
  expect(toolNames(socket.sent.at(-1))).toEqual([tool]);

  socket.message(buildRequest(tool, {}, 's1'));
  await vi.waitFor(() =>
    expect(socket.sent.at(-1)).toMatchObject({
      id: 's1',
      ok: true,
      data: { captured: false, reason: 'suppressed' },
    }),
  );
  socket.message(buildRequest(tool, { force: true }, 's2'));
  expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  expect(seat.capture).toHaveBeenCalledOnce();
  expect(navigate).not.toHaveBeenCalled();

  client.stop();
  const sent = socket.sent.length;
  changed();
  expect(socket.sent).toHaveLength(sent);
});

it('scrolls the open page without opening one, and refuses bad arguments', async () => {
  const tool = 'frameshift_scroll';
  const { socket, navigate, scroll } = await ready({
    scroll: vi.fn().mockResolvedValue({ ok: true, moved: false }),
  });
  expect(toolNames(socket.sent[0])).toEqual([tool]);
  for (const direction of ['up', 'down', 'top', 'bottom']) {
    socket.message(buildRequest(tool, { direction }, direction));
    expect(scroll).toHaveBeenLastCalledWith(direction);
    await vi.waitFor(() =>
      expect(socket.sent.at(-1)).toMatchObject({ id: direction, ok: true, data: { moved: false } }),
    );
  }
  expect(navigate).not.toHaveBeenCalled();

  scroll.mockClear();
  for (const [index, args] of [{}, { direction: 'left' }, { direction: 'up', x: 1 }].entries()) {
    socket.message(buildRequest(tool, args, `bad-${index}`));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(scroll).not.toHaveBeenCalled();

  scroll.mockRejectedValueOnce(new Error('scrollTo is not a function'));
  socket.message(buildRequest(tool, { direction: 'down' }, 'broken'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('scroll_failed'));
  expect(field(socket.sent.at(-1), 'error', 'message')).not.toContain('scrollTo');
});

it('declares the Tactical HUD tool only when it can answer it', async () => {
  const { socket } = await hudReady();
  expect(field(socket.sent[0], 'tools')).toEqual([{ name: 'frameshift_tactical_hud' }]);
  const { socket: none } = await routesReady();
  expect(toolNames(none.sent[0])).not.toContain('frameshift_tactical_hud');
});

it('turns the Tactical HUD off and on without opening a page, passing refusals back', async () => {
  const { socket, navigate, hud } = await hudReady();
  socket.message(buildRequest('frameshift_tactical_hud', { action: 'hide' }, 'h1'));
  expect(hud).toHaveBeenLastCalledWith('hide');
  await vi.waitFor(() =>
    expect(field(socket.sent.at(-1), 'data')).toEqual({ enabled: false, visible: false }),
  );

  hud.mockResolvedValueOnce({ ok: true, enabled: true, visible: true });
  socket.message(buildRequest('frameshift_tactical_hud', { action: 'show' }, 's1'));
  expect(hud).toHaveBeenLastCalledWith('show');
  await vi.waitFor(() =>
    expect(field(socket.sent.at(-1), 'data')).toEqual({ enabled: true, visible: true }),
  );
  expect(navigate).not.toHaveBeenCalled();

  hud.mockResolvedValueOnce({ ok: false, code: 'not_ready', message: 'Still loading' });
  socket.message(buildRequest('frameshift_tactical_hud', { action: 'show' }, 's2'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('not_ready'));

  hud.mockRejectedValueOnce(new Error('IPC unavailable'));
  socket.message(buildRequest('frameshift_tactical_hud', { action: 'hide' }, 'h2'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('hud_failed'));
  expect(field(socket.sent.at(-1), 'error', 'message')).not.toContain('IPC');
});

it('refuses bad Tactical HUD arguments before touching the HUD', async () => {
  const { socket, hud } = await hudReady();
  for (const args of [{}, { action: 'resume' }, { action: 'hide', card: 'left' }, { action: 1 }]) {
    socket.message(buildRequest('frameshift_tactical_hud', args, JSON.stringify(args)));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(hud).not.toHaveBeenCalled();
});

it('drops a tool answer that arrives after the connection changed, and never sends it to the new one', async () => {
  let answerLate!: (outcome: { ok: true; fid: string; builds: [] }) => void;
  let failLate!: (error: Error) => void;
  const late = new Promise((resolve) => (answerLate = resolve));
  const failed = new Promise((_, reject) => (failLate = reject));
  const shipBuilds = shipBuildsFake();
  shipBuilds.list.mockReturnValueOnce(late).mockReturnValueOnce(failed);
  const { client, sockets, socket } = await ready({ shipBuilds });
  socket.message(buildRequest('frameshift_list_builds', {}, 'late'));
  socket.message(buildRequest('frameshift_list_builds', {}, 'failed'));
  socket.close();
  await vi.advanceTimersByTimeAsync(1000);
  sockets[1].open();
  sockets[1].acknowledge();
  expect(client.getSnapshot().phase).toBe('connected');
  answerLate({ ok: true, fid: 'F1', builds: [] });
  failLate(Error('db'));
  await vi.advanceTimersByTimeAsync(0);
  const answered = (s: FakeSocket) =>
    s.sent.filter((m) => field(m, 'type') === 'tool_result').map((m) => field(m, 'id'));
  expect(answered(sockets[1])).toEqual([]);
  expect(answered(socket)).toEqual([]);

  sockets[1].message(buildRequest('frameshift_list_builds', {}, 'fresh'));
  await vi.waitFor(() => expect(answered(sockets[1])).toEqual(['fresh']));
});

it('tells Elite Intel where an alert points only once it has accepted the registration', async () => {
  const destination = { fid: 'F1234567', system: 'Diaguandri', address: '670417429889' };
  const f = fixture();
  await f.client.start();
  f.sockets[0].open();
  expect(f.client.alertDestination(destination)).toBe(false);

  const { client, socket } = await ready({});
  expect(client.alertDestination(destination)).toBe(true);
  expect(socket.sent.at(-1)).toEqual({
    version: 1,
    type: 'alert_destination',
    source: 'frameshift-command',
    fid: 'F1234567',
    system: 'Diaguandri',
    address: '670417429889',
  });
});

async function powerplayReady() {
  const targets = vi.fn().mockResolvedValue({ ok: true, fid: 'F1', count: 0, targets: [] });
  return { ...(await ready({ powerplay: { targets } })), targets };
}

it('declares the Powerplay targets tool only when it can answer it', async () => {
  const { socket } = await powerplayReady();
  expect(field(socket.sent[0], 'tools')).toEqual([{ name: 'frameshift_list_power_targets' }]);
  const { socket: none } = await engineeringReady();
  expect(toolNames(none.sent[0])).not.toContain('frameshift_list_power_targets');
});

it('lists the Powerplay targets on the Powerplay page, passing refusals back', async () => {
  const { socket, navigate, targets } = await powerplayReady();
  socket.message(buildRequest('frameshift_list_power_targets', {}, 'p1'));
  expect(navigate).toHaveBeenLastCalledWith('Powerplay');
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'type')).toBe('tool_result'));
  expect(field(socket.sent.at(-1), 'data')).toEqual({ fid: 'F1', count: 0, targets: [] });

  targets.mockResolvedValueOnce({ ok: false, code: 'simulated', message: 'no' });
  socket.message(buildRequest('frameshift_list_power_targets', {}, 'p2'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('simulated'));

  targets.mockRejectedValueOnce(Error('disk'));
  socket.message(buildRequest('frameshift_list_power_targets', {}, 'p3'));
  await vi.waitFor(() => expect(field(socket.sent.at(-1), 'error', 'code')).toBe('lookup_failed'));

  for (const [args, id] of [
    [{ power: 'Aisling Duval' }, 'p4'],
    [undefined, 'p5'],
    [[], 'p6'],
  ] as const) {
    socket.message(buildRequest('frameshift_list_power_targets', args, id));
    expect(field(socket.sent.at(-1), 'error', 'code')).toBe('invalid_arguments');
  }
  expect(targets).toHaveBeenCalledTimes(3);
});

it('names every advertised page and tab by a key the English catalogue has', () => {
  const lookup = (key: string) => {
    const [namespace, path] = key.split(':');
    let node: unknown = english[namespace as keyof typeof english];
    for (const part of path.split('.'))
      node = (node as Record<string, unknown> | undefined)?.[part];
    return node;
  };
  for (const page of eliteIntelPages)
    for (const item of [page, ...(page.tabs ?? [])]) {
      expect(item.labelKey, item.id).toBeDefined();
      expect(typeof lookup(item.labelKey!), item.labelKey).toBe('string');
    }
});
