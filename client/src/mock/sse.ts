export type SseEvent = {
  event: string;
  data: unknown;
};

const wait = (ms: number): Promise<void> => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

export const WORKSHEET_PROGRESS: SseEvent[] = [
  { event: 'progress', data: { stage: 'context', percent: 15 } },
  { event: 'progress', data: { stage: 'drafting', percent: 40 } },
  { event: 'progress', data: { stage: 'checking', percent: 65 } },
  { event: 'progress', data: { stage: 'fixing', percent: 80 } },
  { event: 'progress', data: { stage: 'rendering', percent: 95 } },
  { event: 'done', data: { id: 'ws_quad_20', status: 'ready' } },
];

/** Streams `event:` / `data:` frames. Tests pass `intervalMs: 0`. */
export function createSseResponse(events: SseEvent[], intervalMs = 80): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const item of events) {
        controller.enqueue(encoder.encode(`event: ${item.event}\ndata: ${JSON.stringify(item.data)}\n\n`));
        if (intervalMs > 0) {
          await wait(intervalMs);
        }
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

export async function collectSseEvents(response: Response): Promise<SseEvent[]> {
  const text = await response.text();
  const blocks = text.split('\n\n').map((block) => block.trim()).filter(Boolean);
  return blocks.map((block) => {
    const event = /(?:^|\n)event: (.+)/.exec(block)?.[1]?.trim() ?? 'message';
    const raw = /(?:^|\n)data: (.+)/.exec(block)?.[1] ?? '{}';
    return { event, data: JSON.parse(raw) as unknown };
  });
}
