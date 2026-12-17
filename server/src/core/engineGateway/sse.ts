import type { Request, Response } from 'express';
import type { SseEvent } from './types.js';

/**
 * Parses a `text/event-stream` body into events. Follows the SSE spec's line rules: fields
 * `event`, `data` (multi-line, joined with `\n`), `id`; comment lines (`:` prefix) and unknown
 * fields are ignored; an empty line dispatches. A trailing event without a blank line is
 * dispatched when the stream ends.
 */
export async function* parseSse(
  stream: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<SseEvent> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let event = '';
  let data: string[] = [];
  let id: string | undefined;

  const flush = (): SseEvent | null => {
    if (data.length === 0 && !event) return null;
    const out: SseEvent = { event: event || 'message', data: data.join('\n') };
    if (id !== undefined) out.id = id;
    event = '';
    data = [];
    return out;
  };

  const onAbort = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline !== -1) {
        let line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.endsWith('\r')) line = line.slice(0, -1);
        if (line === '') {
          const ready = flush();
          if (ready) yield ready;
        } else if (!line.startsWith(':')) {
          const colon = line.indexOf(':');
          const field = colon === -1 ? line : line.slice(0, colon);
          let value = colon === -1 ? '' : line.slice(colon + 1);
          if (value.startsWith(' ')) value = value.slice(1);
          if (field === 'event') event = value;
          else if (field === 'data') data.push(value);
          else if (field === 'id') id = value;
        }
        newline = buffer.indexOf('\n');
      }
    }
    if (buffer.length > 0) {
      // Last line had no terminator: treat it as one more field line.
      const line = buffer.endsWith('\r') ? buffer.slice(0, -1) : buffer;
      if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      else if (line.startsWith('event:')) event = line.slice(6).replace(/^ /, '');
    }
    const last = flush();
    if (last) yield last;
  } finally {
    signal?.removeEventListener('abort', onAbort);
    reader.releaseLock();
  }
}

export type RelayOptions = {
  /** Comment heartbeat interval so proxies and browsers keep the connection open (ms). */
  heartbeatMs?: number;
  /** Called for every event before it is written; return false to drop it. */
  onEvent?: (event: SseEvent) => boolean | void;
  /** Called when the client goes away before the stream ended. */
  onDisconnect?: () => void;
};

export function writeSseHeaders(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  // Tells the client's nginx (and the host proxy) not to buffer this response.
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
}

export function formatSse(event: SseEvent): string {
  const lines: string[] = [];
  if (event.id !== undefined) lines.push(`id: ${event.id}`);
  if (event.event && event.event !== 'message') lines.push(`event: ${event.event}`);
  for (const chunk of event.data.split('\n')) lines.push(`data: ${chunk}`);
  return `${lines.join('\n')}\n\n`;
}

/**
 * Relays engine events to the browser as they arrive, with a heartbeat comment every
 * `heartbeatMs`, and cancels the upstream iterator when the client disconnects. Resolves when
 * the stream ends or the client is gone.
 */
export async function relaySse(
  req: Request,
  res: Response,
  events: AsyncIterable<SseEvent>,
  options: RelayOptions = {},
): Promise<void> {
  const heartbeatMs = options.heartbeatMs ?? 15_000;
  const controller = new AbortController();
  let clientGone = false;

  const onClose = () => {
    if (!res.writableFinished) {
      clientGone = true;
      controller.abort();
      options.onDisconnect?.();
    }
  };
  req.on('close', onClose);

  const iterator = events[Symbol.asyncIterator]();
  const disconnected = new Promise<never>((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(new Error('client disconnected')), {
      once: true,
    });
  });
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let headersSent = false;

  try {
    while (!clientGone) {
      const next = await Promise.race([iterator.next(), disconnected]);
      if (!headersSent) {
        // Only now is it certain the upstream accepted the call: an engine refusal before the
        // first event must still become a normal JSON error, not a 200 with an empty stream.
        writeSseHeaders(res);
        headersSent = true;
        heartbeat = setInterval(() => {
          if (!clientGone && !res.writableEnded) res.write(': ping\n\n');
        }, heartbeatMs);
      }
      if (next.done) break;
      const event = next.value;
      if (options.onEvent?.(event) === false) continue;
      res.write(formatSse(event));
    }
  } catch (err) {
    if (!clientGone) throw err;
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    req.off('close', onClose);
    if (clientGone) await iterator.return?.(undefined).catch(() => undefined);
    if (headersSent && !res.writableEnded) res.end();
  }
}
