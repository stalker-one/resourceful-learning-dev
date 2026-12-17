/**
 * Shapes shared by the engine gateway and the modules that call it.
 *
 * The engine never sees a cookie or a JWT (ADR-0003): the server proves itself with the service
 * secret and asserts who the end user is in `x-user-context`, signed with the same secret so the
 * engine can verify the assertion was not forged on the way.
 */

export type EngineRole = 'platform_admin' | 'school_admin' | 'teacher' | 'parent' | 'student';

/** What the engine is told about the end user: enough for scoping, quotas and the cost ledger. */
export type EngineUserContext = {
  userId: string;
  role: EngineRole;
  schoolId: string;
  plan?: string;
  /**
   * The one subject a `one-subject` plan was bought for, when that is the plan. Unset on the
   * plans that cover everything, so "no subject" means "every subject" rather than "none".
   */
  subject?: string;
  weakAreas?: string[];
  /** Hub topic ids the learner is weakest on; tools that sample questions need ids, not names. */
  weakTopicIds?: number[];
};

/**
 * Timeout class of a call. `read` is a mirror lookup, `generate` a synchronous model call,
 * `stream` an SSE relay (the timeout is per idle gap, not per call).
 */
export type CallClass = 'read' | 'generate' | 'stream';

export type EngineRequestOptions = {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  user?: EngineUserContext;
  /** Overrides the class timeout for this call (ms). */
  timeoutMs?: number;
  callClass?: CallClass;
  /** Retried on transient failures; defaults to true for GET, false otherwise. */
  idempotent?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

export type EngineResponse<T> = {
  status: number;
  body: T;
  headers: Headers;
};

/** One Server-Sent Event as the engine emitted it. */
export type SseEvent = {
  event: string;
  data: string;
  id?: string;
};

export type BreakerState = 'closed' | 'open' | 'half-open';

export type EngineGatewayState = {
  configured: boolean;
  breaker: BreakerState;
  consecutiveFailures: number;
};
