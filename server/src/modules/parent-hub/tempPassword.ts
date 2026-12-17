/** Readable temporary password for a parent to share (never stored in plaintext). */
export function generateTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Derive a display username from a name, e.g. "Hasnain Khan" → "hasnain.khan". */
export function suggestUsername(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);
  return slug || 'learner';
}

/**
 * Internal unique email for a child who has no address of their own.
 * Sign-in for kids is parent account → pick name → password, not this mailbox.
 */
export function familyChildEmail(parentId: string, username: string): string {
  const safe = username.replace(/[^a-z0-9.]/g, '').slice(0, 28) || 'learner';
  const tag = String(parentId).replace(/[^a-f0-9]/gi, '').slice(-12) || 'parent';
  return `child.${safe}.${tag}@family.local`;
}
