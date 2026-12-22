import type { Boundary } from './generated/Boundary';
import type { IntelStage } from './generated/IntelStage';
import type { IntelTool } from './generated/IntelTool';
import type { SnapshotStage } from './generated/SnapshotStage';

type Send = (generation: number, boundary: Boundary) => Promise<boolean>;
type Request = { ref: number; started: number; tool: IntelTool | null };
type Session = {
  generation: number;
  send: Send;
  queue: Boundary[];
  draining: boolean;
  lost: number;
  requests: Map<string, Request>;
  next: number;
};

let active: Session | undefined;

/** The desktop bridge supplies the typed transport. Nothing is buffered before opt-in. */
export function recording(generation: number, send: Send) {
  if (active?.generation === generation) return;
  active?.requests.clear();
  if (active) active.queue.length = 0;
  active = generation
    ? { generation, send, queue: [], draining: false, lost: 0, requests: new Map(), next: 0 }
    : undefined;
}

async function drain(session: Session) {
  try {
    while (active === session) {
      const event = session.queue.shift();
      if (!event) break;
      if (!(await session.send(session.generation, event))) {
        if (active === session) recording(0, session.send);
        break;
      }
      if (session.lost && active === session && session.queue.length < 64) {
        session.queue.push({ Loss: { count: session.lost } });
        session.lost = 0;
      }
    }
  } catch {
    // Recorder failure must never reject a live snapshot, voice line or tool request.
    if (active === session) recording(0, session.send);
  } finally {
    session.draining = false;
  }
}

function queue(session: Session, event: Boundary) {
  if (session.queue.length >= 64) {
    session.lost = Math.min(session.lost + 1, 0xffffffff);
    return;
  }
  session.queue.push(event);
  if (!session.draining) {
    session.draining = true;
    queueMicrotask(() => void drain(session));
  }
}

function counter(value: number | null | undefined) {
  return value != null && Number.isInteger(value) && value >= 0 && value <= 0xffffffff
    ? value
    : null;
}

export function snapshotEvent(
  stage: SnapshotStage,
  revision?: number | null,
  base?: number | null,
) {
  if (active)
    queue(active, { Snapshot: { stage, revision: counter(revision), base: counter(base) } });
}

/** Correlate untrusted peer IDs in bounded volatile memory only. Never send them across IPC. */
export function intelEvent(
  stage: IntelStage,
  epoch: number,
  id?: string,
  tool: IntelTool | null = null,
) {
  const session = active;
  if (!session) return;
  let request: Request | undefined;
  const now = performance.now();
  if (id && id.length <= 128) {
    const speech = stage.startsWith('Speech') || stage === 'Undelivered';
    const key = JSON.stringify([epoch, speech, id]);
    request = session.requests.get(key);
    if (!request && (stage === 'ToolCall' || stage === 'SpeechSent' || stage === 'Undelivered')) {
      if (session.requests.size >= 128) {
        const first = session.requests.keys().next();
        if (!first.done) session.requests.delete(first.value);
      }
      request = { ref: ++session.next, started: now, tool };
      session.requests.set(key, request);
    }
  }
  queue(session, {
    Intel: {
      stage,
      epoch,
      request: request?.ref ?? null,
      tool: tool ?? request?.tool ?? null,
      duration_ms: request ? counter(Math.round(now - request.started)) : null,
    },
  });
}
