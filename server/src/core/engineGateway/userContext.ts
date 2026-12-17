import { createHmac, timingSafeEqual } from 'node:crypto';
import type { EngineUserContext } from './types.js';

export const USER_CONTEXT_HEADER = 'x-user-context';
export const USER_SIGNATURE_HEADER = 'x-user-signature';

/** Base64 JSON, the encoding the engine's `parse_user_context` accepts alongside raw JSON. */
export function encodeUserContext(user: EngineUserContext): string {
  const payload: Record<string, unknown> = {
    user_id: user.userId,
    role: user.role,
    school_id: user.schoolId,
  };
  if (user.plan) payload.plan = user.plan;
  if (user.weakAreas && user.weakAreas.length > 0) payload.weak_areas = user.weakAreas;
  if (user.weakTopicIds && user.weakTopicIds.length > 0) payload.weak_topic_ids = user.weakTopicIds;
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
}

/** HMAC-SHA256 over the encoded context, keyed with the service secret. */
export function signUserContext(encoded: string, secret: string): string {
  return createHmac('sha256', secret).update(encoded).digest('hex');
}

export function verifyUserContextSignature(encoded: string, signature: string, secret: string): boolean {
  const expected = Buffer.from(signUserContext(encoded, secret), 'hex');
  const given = Buffer.from(signature, 'hex');
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Both headers for a request made on behalf of `user`. */
export function userContextHeaders(user: EngineUserContext, secret: string): Record<string, string> {
  const encoded = encodeUserContext(user);
  return {
    [USER_CONTEXT_HEADER]: encoded,
    [USER_SIGNATURE_HEADER]: signUserContext(encoded, secret),
  };
}
