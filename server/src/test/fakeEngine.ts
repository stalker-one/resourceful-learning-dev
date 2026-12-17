/**
 * A scripted stand-in for the AI engine, listening on a random localhost port.
 *
 * Tests describe routes as handlers; each handler sees the parsed request (method, path, query,
 * headers, JSON body) and answers with JSON, an engine error envelope, a delay, or an SSE
 * script. Every request is recorded so tests can assert on the headers the gateway sent.
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type FakeRequest = {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: IncomingMessage['headers'];
  body: unknown;
};

export type FakeAnswer =
  | { status?: number; json: unknown; delayMs?: number; headers?: Record<string, string> }
  | { status: number; text: string; delayMs?: number }
  | { status?: number; bytes: Buffer; headers?: Record<string, string> }
  | { engineError: { code: string; message: string; status?: number; details?: unknown } }
  | { sse: Array<{ event?: string; data: unknown; id?: string; delayMs?: number }>; keepOpen?: boolean }
  | { hang: true }
  | { destroy: true };

export type FakeHandler = (req: FakeRequest) => FakeAnswer | Promise<FakeAnswer>;

export class FakeEngine {
  readonly requests: FakeRequest[] = [];
  private readonly routes = new Map<string, FakeHandler>();
  private server: Server | null = null;
  private openResponses = new Set<ServerResponse>();
  baseUrl = '';

  /** Registers `METHOD /path`; the handler answers every call until replaced. */
  on(method: string, path: string, handler: FakeHandler): this {
    this.routes.set(`${method.toUpperCase()} ${path}`, handler);
    return this;
  }

  /** Answers the next N calls with `answers` in order, then falls back to `fallback`. */
  sequence(method: string, path: string, answers: FakeAnswer[], fallback?: FakeHandler): this {
    const queue = [...answers];
    return this.on(method, path, (req) => (queue.length > 0 ? queue.shift()! : fallback ? fallback(req) : { status: 500, text: 'no answer scripted' }));
  }

  async start(): Promise<string> {
    this.server = createServer((req, res) => {
      void this.handle(req, res);
    });
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve));
    const { port } = this.server!.address() as AddressInfo;
    this.baseUrl = `http://127.0.0.1:${port}`;
    return this.baseUrl;
  }

  async stop(): Promise<void> {
    for (const res of this.openResponses) res.destroy();
    this.openResponses.clear();
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
    this.server = null;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://fake');
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const raw = Buffer.concat(chunks).toString('utf8');
    const record: FakeRequest = {
      method: req.method ?? 'GET',
      path: url.pathname,
      query: url.searchParams,
      headers: req.headers,
      body: raw ? JSON.parse(raw) : undefined,
    };
    this.requests.push(record);
    const handler = this.routes.get(`${record.method} ${url.pathname}`);
    if (!handler) {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: `no route ${record.method} ${url.pathname}` } }));
      return;
    }
    const answer = await handler(record);
    if ('hang' in answer) {
      this.openResponses.add(res);
      return; // never answers; the gateway's timeout must fire
    }
    if ('destroy' in answer) {
      res.destroy();
      return;
    }
    if ('sse' in answer) {
      this.openResponses.add(res);
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      for (const item of answer.sse) {
        if (item.delayMs) await sleep(item.delayMs);
        if (res.destroyed) return;
        const lines: string[] = [];
        if (item.id) lines.push(`id: ${item.id}`);
        if (item.event) lines.push(`event: ${item.event}`);
        const data = typeof item.data === 'string' ? item.data : JSON.stringify(item.data);
        for (const line of data.split('\n')) lines.push(`data: ${line}`);
        res.write(`${lines.join('\n')}\n\n`);
      }
      if (!answer.keepOpen) {
        res.end();
        this.openResponses.delete(res);
      }
      return;
    }
    if ('engineError' in answer) {
      const { status = 400, ...error } = answer.engineError;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: { ...error, request_id: 'fake-req' } }));
      return;
    }
    if (answer.delayMs) await sleep(answer.delayMs);
    if ('text' in answer) {
      res.writeHead(answer.status, { 'content-type': 'text/plain' });
      res.end(answer.text);
      return;
    }
    if ('bytes' in answer) {
      res.writeHead(answer.status ?? 200, { 'content-type': 'application/octet-stream', 'content-length': String(answer.bytes.length), ...answer.headers });
      res.end(answer.bytes);
      return;
    }
    res.writeHead(answer.status ?? 200, { 'content-type': 'application/json', ...answer.headers });
    res.end(JSON.stringify(answer.json));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
