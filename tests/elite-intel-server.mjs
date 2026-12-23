import { WebSocketServer, WebSocket } from 'ws';

// A synthetic implementation of the agreed server extension. Never opens Elite Intel.
// `speech` offers the speech lifecycle (docs/ELITE-INTEL.md, "Speech"): every accepted line is reported finished.
export async function eliteIntelServer({
  acknowledge = true,
  announce = true,
  speech = true,
} = {}) {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  /**
   * Every message FrameShift sent, parsed. The fields the specs read; others are kept as sent.
   * @type {Array<{ version?: number; type?: string; id?: string; ok?: boolean;
   *   data?: Record<string, unknown>; error?: { code: string; message: string };
   *   pages?: { id: string; label: string; tabs?: unknown[] }[]; tools?: { name: string }[];
   *   [key: string]: unknown }>}
   */
  const messages = [];
  let connections = 0;
  server.on('connection', (socket) => {
    connections++;
    socket.on('message', (data) => {
      const message = JSON.parse(data.toString());
      // Recorder correlation belongs only to the local observer. The v1 peer never receives it.
      for (const key of [
        'recorder',
        'connection_epoch',
        'helper_epoch',
        'cause_id',
        'duration_ms',
        'arrival_utc_ms',
        'elapsed_us',
        'recorder_generation',
        'correlation_id',
      ]) {
        if (Object.hasOwn(message, key))
          throw new Error('Unexpected diagnostic field on the v1 socket');
      }
      messages.push(message);
      if (acknowledge && message.type === 'integration.register') {
        socket.send(
          JSON.stringify({
            version: 1,
            type: 'integration.registered',
            client: 'frameshift-command',
            ok: true,
            ...(speech ? { speechLifecycle: true } : {}),
          }),
        );
      }
      if (announce && message.type === 'announce' && message.source === 'frameshift-command') {
        socket.send(
          JSON.stringify({ version: 1, type: 'announce_result', id: message.id, ok: true }),
        );
        if (speech)
          socket.send(
            JSON.stringify({ version: 1, type: 'announce_finished', id: message.id, ok: true }),
          );
      }
    });
  });
  return {
    address: `ws://127.0.0.1:${server.address().port}`,
    messages,
    get connections() {
      return connections;
    },
    get activeConnections() {
      return server.clients.size;
    },
    send(value) {
      for (const socket of server.clients)
        if (socket.readyState === WebSocket.OPEN)
          socket.send(typeof value === 'string' ? value : JSON.stringify(value));
    },
    disconnect() {
      for (const socket of server.clients) socket.terminate();
    },
    async close() {
      for (const socket of server.clients) socket.terminate();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export const openPage = (page, id) => ({
  version: 1,
  type: 'tool_call',
  id,
  target: 'frameshift-command',
  tool: 'frameshift_open_page',
  arguments: { page },
});

export const scrollPage = (direction, id) => ({
  version: 1,
  type: 'tool_call',
  id,
  target: 'frameshift-command',
  tool: 'frameshift_scroll',
  arguments: { direction },
});

export const selectHudMode = (mode, id, temporary = false) => ({
  version: 1,
  type: 'tool_call',
  id,
  target: 'frameshift-command',
  tool: 'frameshift_set_hud_mode',
  arguments: { mode, temporary },
});
