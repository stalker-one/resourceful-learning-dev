/**
 * The HTTP contract as the client relies on it.
 *
 * `server/src/types/index.ts` is the authority for these shapes; this file declares the ones the
 * client consumes, because the client image is built from `client/` alone and cannot reach the
 * server's source. Keep the two in step — a mismatch here is a runtime surprise, not a type error.
 */

export type JsonErrorBody = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  requestId?: string;
};

export type FeatureFlag = {
  enabled: boolean;
  roles?: string[];
  plans?: string[];
};

export type FeaturesResponse = {
  features: Record<string, FeatureFlag>;
};
