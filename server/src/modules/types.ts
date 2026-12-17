import type { Express } from 'express';
import type { Cache } from '../core/cache/index.js';
import type { Config } from '../core/config/index.js';
import type { EngineGateway } from '../core/engineGateway/index.js';
import type { Mailer } from '../core/mailer/index.js';

export type ModuleContext = {
  config: Config;
  /** The one path to the AI engine (ADR-0003); null when ENGINE_BASE_URL / secret are unset. */
  engine: EngineGateway | null;
  /** Redis-backed when REDIS_URL is reachable, in-memory otherwise. */
  cache: Cache;
  /**
   * Outbound email (#636). Always present; `enabled` is false when there is nowhere to send,
   * so a route can refuse honestly instead of answering 202 for a mail that never left.
   */
  mailer: Mailer;
};

/**
 * A server feature module. `mount` receives the Express app and attaches routers under the
 * module's own paths. Modules with a `feature` key are mounted only while that flag is enabled
 * (`FEATURES_ENABLED`); the rest always mount. Modules never import each other.
 */
export type ServerModule = {
  key: string;
  feature?: string;
  mount: (app: Express, ctx: ModuleContext) => void;
};
