import { WebSocketServer, WebSocket } from 'ws';

// A synthetic implementation of the agreed server extension. Never opens Elite Intel.
export async function eliteIntelServer({ acknowledge = true } = {}) {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const messages = [];
  let connections = 0;
  server.on('connection', (socket) => {
    connections++;
    socket.on('message', (data) => {
      const message = JSON.parse(data.toString());
      messages.push(message);
      if (acknowledge && message.type === 'integration.register') {
        socket.send(
          JSON.stringify({
            version: 1,
            type: 'integration.registered',
            client: 'frameshift-command',
            ok: true,
          }),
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
