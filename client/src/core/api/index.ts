/**
 * Core API utilities for making authenticated requests.
 */

export { useSse, sseUrl, type SseEvent, type SseStatus, type UseSseOptions, type UseSseResult } from './sse';

export type ApiError = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  requestId?: string;
};

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;
  readonly requestId?: string;

  constructor(status: number, error: ApiError) {
    super(error.message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = error.code;
    this.details = error.details;
    this.requestId = error.requestId;
  }

  /** True if the error is a quota exceeded error. */
  get isQuotaExceeded(): boolean {
    return this.code === 'QUOTA_EXCEEDED' || this.code === 'WORKSHEET_QUOTA_EXCEEDED';
  }

  /** True if the error is a validation error. */
  get isValidationError(): boolean {
    return this.status === 400 || this.code === 'VALIDATION_ERROR';
  }

  /** True if the engine/service is unavailable. */
  get isUnavailable(): boolean {
    return this.status === 503 || this.code === 'ENGINE_UNAVAILABLE';
  }

  /** True if the generated output was rejected (needs retry with different options). */
  get isOutputRejected(): boolean {
    return this.code === 'TOOL_OUTPUT_REJECTED' || this.code === 'WORKSHEET_INVALID_OUTPUT';
  }
}

/**
 * Makes an authenticated JSON request, throwing ApiRequestError on failure.
 * Paths are root-relative (`/api/...`) so Vite's `/api` proxy reaches the Express server in
 * development (`VITE_APP_DEV_API_URL`); DevTools will show `localhost:5173/api/...` even though
 * the request is forwarded to the backend.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    let error: ApiError;
    try {
      error = await response.json();
    } catch {
      error = {
        code: response.status === 404 ? 'NOT_FOUND' : 'UNKNOWN_ERROR',
        message:
          response.status === 404
            ? 'Worksheet API route not found — is the server running and worksheet-builder enabled?'
            : response.statusText || 'Request failed',
      };
    }
    throw new ApiRequestError(response.status, error);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

/**
 * A response that is a document rather than JSON — the printed page, for the preview.
 */
export async function apiText(path: string, options: RequestInit = {}): Promise<string> {
  return (await apiDocument(path, options)).text;
}

/**
 * Like `apiText`, but with the response headers — for a document whose headers say something
 * about it that the body cannot, such as how many pages a printed page prints as (#298).
 */
export async function apiDocument(
  path: string,
  options: RequestInit = {},
): Promise<{ text: string; headers: Headers }> {
  const response = await fetch(path, { credentials: 'include', ...options });
  if (!response.ok) {
    let error: ApiError;
    try {
      error = await response.json();
    } catch {
      error = { code: 'UNKNOWN_ERROR', message: response.statusText || 'Request failed' };
    }
    throw new ApiRequestError(response.status, error);
  }
  return { text: await response.text(), headers: response.headers };
}

/** Fetch a file as a blob, with the API's error shape when it fails. */
export async function fetchBlob(path: string, options: RequestInit = {}): Promise<Blob> {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
  });

  if (!response.ok) {
    let error: ApiError;
    try {
      error = await response.json();
    } catch {
      error = { code: 'DOWNLOAD_FAILED', message: 'Could not download file' };
    }
    throw new ApiRequestError(response.status, error);
  }

  return response.blob();
}

/** Save a file the page already holds, under `filename`. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Fetch a file and save it, as one step. */
export async function downloadBlob(
  path: string,
  filename: string,
  options: RequestInit = {},
): Promise<void> {
  saveBlob(await fetchBlob(path, options), filename);
}
