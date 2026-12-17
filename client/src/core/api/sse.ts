/**
 * SSE (Server-Sent Events) hook for real-time progress streaming.
 * Used by generation flows (worksheets, exams, tests) to show live progress.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export type SseStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

export type SseEvent<T = unknown> = {
  event: string;
  data: T;
};

export type UseSseOptions<T> = {
  /** URL to connect to (should support SSE). */
  url: string;
  /** Whether to start the connection (defaults to true). */
  enabled?: boolean;
  /** Called for each event received. */
  onEvent?: (event: SseEvent<T>) => void;
  /** Called when the stream ends (done, ready, failed, cancelled). */
  onComplete?: (event: SseEvent<T>) => void;
  /** Called when the connection fails. */
  onError?: (error: Error) => void;
  /** Events that should trigger onComplete (terminal events). */
  terminalEvents?: string[];
};

export type UseSseResult<T> = {
  status: SseStatus;
  lastEvent: SseEvent<T> | null;
  error: Error | null;
  close: () => void;
};

const DEFAULT_TERMINAL_EVENTS = ['done', 'ready', 'failed', 'cancelled'];
/** `error` is EventSource's own connection event, so the server names its failure `failed`. */
const DATA_EVENTS = ['progress', 'done', 'ready', 'failed', 'cancelled'];

export function useSse<T = unknown>(options: UseSseOptions<T>): UseSseResult<T> {
  const { url, enabled = true } = options;
  const [status, setStatus] = useState<SseStatus>('idle');
  const [lastEvent, setLastEvent] = useState<SseEvent<T> | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const sourceRef = useRef<EventSource | null>(null);
  const doneRef = useRef(false);

  // Callers pass fresh closures on every render; keeping them in a ref means the connection is
  // opened once per URL instead of being torn down and re-opened on each render (which used to
  // reconnect every second or so and could miss the terminal event).
  const handlers = useRef(options);
  handlers.current = options;

  const close = useCallback(() => {
    if (sourceRef.current) {
      sourceRef.current.close();
      sourceRef.current = null;
    }
    setStatus('closed');
  }, []);

  useEffect(() => {
    if (!enabled || !url) {
      setStatus('idle');
      return;
    }

    doneRef.current = false;
    setStatus('connecting');
    setError(null);

    const source = new EventSource(url, { withCredentials: true });
    sourceRef.current = source;

    source.onopen = () => setStatus('open');

    const handleEvent = (event: MessageEvent) => {
      let data: T;
      try {
        data = JSON.parse(event.data) as T;
      } catch {
        data = event.data as T;
      }
      const sseEvent: SseEvent<T> = { event: event.type, data };
      setLastEvent(sseEvent);
      handlers.current.onEvent?.(sseEvent);

      const terminal = handlers.current.terminalEvents ?? DEFAULT_TERMINAL_EVENTS;
      if (terminal.includes(event.type)) {
        doneRef.current = true;
        handlers.current.onComplete?.(sseEvent);
        source.close();
        sourceRef.current = null;
        setStatus('closed');
      }
    };

    for (const name of DATA_EVENTS) source.addEventListener(name, handleEvent);

    source.onerror = () => {
      // The browser closes the stream itself once the server is done; that is not a failure.
      if (doneRef.current || source.readyState === EventSource.CLOSED) return;
      const err = new Error('SSE connection failed');
      setError(err);
      setStatus('error');
      handlers.current.onError?.(err);
      source.close();
      sourceRef.current = null;
    };

    return () => {
      for (const name of DATA_EVENTS) source.removeEventListener(name, handleEvent);
      source.close();
      sourceRef.current = null;
    };
  }, [url, enabled]);

  return { status, lastEvent, error, close };
}

/**
 * Utility to create an SSE URL with proper query params.
 */
export function sseUrl(path: string, params?: Record<string, string | number | boolean>): string {
  const url = new URL(path, window.location.origin);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, String(value));
    });
  }
  return url.toString();
}
