/** Derive a sign-in username from a display name, e.g. "Hasnain Khan" → "hasnain.khan". */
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

/** Readable temporary password for a parent to share (never stored in client state long-term). */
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

/** Login status line under Account & Login, e.g. "Last signed in: 2 days ago". */
export function lastSignInLabel(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Has not signed in yet';
  const then = new Date(iso);
  const minutes = Math.max(0, Math.round((now.getTime() - then.getTime()) / 60_000));
  if (minutes < 5) return 'Last signed in: just now';
  if (minutes < 60) return `Last signed in: ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Last signed in: ${hours} h ago`;
  const days = Math.floor((now.getTime() - then.getTime()) / 86_400_000);
  if (days === 1) return 'Last signed in: yesterday';
  if (days < 14) return `Last signed in: ${days} days ago`;
  return `Last signed in: ${then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export function isValidUsername(value: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{1,31}$/i.test(value.trim());
}

export function isValidOptionalEmail(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}
