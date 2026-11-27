import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  EliteIntelClient,
  eliteIntelDefaultAddress,
  eliteIntelPages,
  validateEliteIntelAddress,
} from './elite-intel';
import { tabId } from './routed-tab';

class FakeSocket {
  readyState = 0;
  onopen: WebSocket['onopen'] = null;
  onmessage: WebSocket['onmessage'] = null;
  onerror: WebSocket['onerror'] = null;
  onclose: WebSocket['onclose'] = null;
  sent: Record<string, any>[] = [];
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
  acknowledge() {
    this.message({
      version: 1,
      type: 'integration.registered',
      client: 'frameshift-command',
      ok: true,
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
const config = { enabled: true, address: eliteIntelDefaultAddress, autoReconnect: true };
function fixture(saved: unknown = config) {
  const sockets: FakeSocket[] = [],
    navigate = vi.fn(),
    save = vi.fn().mockResolvedValue(undefined);
  const client = new EliteIntelClient({
    load: vi.fn().mockResolvedValue(saved),
    save,
    navigate,
    createSocket: () => {
      const socket = new FakeSocket();
      sockets.push(socket);
      return socket as unknown as WebSocket;
    },
  });
  clients.push(client);
  return { client, sockets, navigate, save };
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
async function ready() {
  const f = fixture();
  await f.client.start();
  f.sockets[0].open();
  f.sockets[0].acknowledge();
  return { ...f, socket: f.sockets[0] };
}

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
  expect(socket.sent[0].pages.find((p: { id: string }) => p.id === 'materials').tabs).toEqual([
    { id: 'raw', label: 'Raw' },
    { id: 'manufactured', label: 'Manufactured' },
    { id: 'encoded', label: 'Encoded' },
    { id: 'trade-planner', label: 'Trade planner' },
  ]);
  socket.message(request());
  expect(navigate).not.toHaveBeenCalled();
  expect(socket.sent.at(-1)?.error.code).toBe('not_ready');
  socket.acknowledge();
  expect(client.getSnapshot().phase).toBe('connected');
  expect(new Set(eliteIntelPages.map((p) => p.id)).size).toBe(eliteIntelPages.length);
  expect(eliteIntelPages.some((p) => ['Data', 'Components', 'Traders'].includes(p.page))).toBe(
    false,
  );
});

it('one handler opens every advertised page and replies only after its UI commit', async () => {
  const { client, socket, navigate } = await ready();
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
  const { client, socket, navigate } = await ready();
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
  const { client, socket, navigate } = await ready();
  client.pageCommitted('Materials', 'raw');
  socket.message(tabRequest('materials', 'raw'));
  expect(navigate).not.toHaveBeenCalled();
  expect(socket.sent.at(-1)?.ok).toBe(true);
  socket.message(tabRequest('materials', 'encoded', 't2'));
  expect(navigate).toHaveBeenLastCalledWith('Materials', 'encoded');
});

it('rejects a tab the page does not have, and a tab that is not a string', async () => {
  const { socket, navigate } = await ready();
  socket.message(tabRequest('materials', 'my-cargo'));
  expect(socket.sent.at(-1)?.error.code).toBe('unsupported_tab');
  socket.message(tabRequest('dashboard', 'raw', 't2'));
  expect(socket.sent.at(-1)?.error.code).toBe('unsupported_tab');
  socket.message(request('materials', 't3', { arguments: { page: 'materials', tab: 3 } }));
  expect(socket.sent.at(-1)?.error.code).toBe('invalid_arguments');
  expect(navigate).not.toHaveBeenCalled();
});

it('treats the same request ID for another tab as a different request', async () => {
  const { socket } = await ready();
  socket.message(tabRequest('materials', 'raw', 'same'));
  socket.message(tabRequest('materials', 'encoded', 'same'));
  expect(socket.sent.at(-1)?.error.code).toBe('duplicate_request_id');
});

it('can confirm an already visible page without another navigation', async () => {
  const { client, socket, navigate } = await ready();
  client.pageCommitted('Materials');
  socket.message(request());
  expect(navigate).not.toHaveBeenCalled();
  expect(socket.sent.at(-1)?.ok).toBe(true);
});

it('ignores chatter and other clients; rejects invalid tools, versions and arguments', async () => {
  const { socket, navigate } = await ready();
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
    expect(socket.sent.at(-1)?.error.code).toBe(code);
  }
  expect(navigate).not.toHaveBeenCalled();
});

it('deduplicates pending and completed requests and rejects conflicting IDs and concurrent actions', async () => {
  const { client, socket, navigate } = await ready();
  socket.message(request());
  socket.message(request());
  expect(navigate).toHaveBeenCalledTimes(1);
  socket.message(request('engineering', '123'));
  expect(socket.sent.at(-1)?.error.code).toBe('duplicate_request_id');
  socket.message(request('engineering', 'new'));
  expect(socket.sent.at(-1)?.error.code).toBe('busy');
  client.pageCommitted('Materials');
  const result = socket.sent.at(-1);
  socket.message(request());
  expect(socket.sent.at(-1)).toEqual(result);
  expect(navigate).toHaveBeenCalledTimes(1);
});

it('times out uncommitted navigation without a fabricated late success', async () => {
  const { client, socket } = await ready();
  socket.message(request());
  vi.advanceTimersByTime(2000);
  expect(socket.sent.at(-1)?.error.code).toBe('navigation_timeout');
  const count = socket.sent.length;
  client.pageCommitted('Materials');
  expect(socket.sent).toHaveLength(count);
  socket.message(request());
  expect(socket.sent.at(-1)?.error.code).toBe('navigation_timeout');
});

it('disconnect cancels pending work, retry timers and late messages without replaying on reconnect', async () => {
  const { client, sockets, socket, navigate } = await ready();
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
  const { client, sockets, socket } = await ready();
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
  const { client, socket, navigate, save } = await ready();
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
