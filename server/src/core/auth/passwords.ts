/**
 * Password hashing. bcrypt at cost 12 (ADR-0004); the cost is stored inside the hash, so old
 * hashes keep verifying and are upgraded the next time their owner signs in.
 */

import bcrypt from 'bcryptjs';

export const BCRYPT_COST = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash) {
    // Still spend the time: answering instantly for an unknown account leaks that it is unknown.
    await bcrypt.compare(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin');
    return false;
  }
  return bcrypt.compare(password, hash).catch(() => false);
}

/** True when a stored hash was made with a weaker cost than we use now. */
export function needsRehash(hash: string): boolean {
  const match = /^\$2[aby]\$(\d{2})\$/.exec(hash || '');
  return match ? Number(match[1]) < BCRYPT_COST : true;
}
