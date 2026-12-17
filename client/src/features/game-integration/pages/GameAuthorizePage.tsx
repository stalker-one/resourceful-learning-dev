import { useEffect, useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useSession } from '../../../core/session';
import { gameAuthorize } from '../api';
import styles from './GamePages.module.css';

type Check = { gameName: string; allowed: boolean } | null;

/**
 * The RL sign-in page for a game (#993). A game sends the student here with
 * `?redirect_uri=…&state=…`; a student who is not signed in signs in first and comes back, then
 * allows the game, and is sent back to the game with a one-time code. The game never sees their
 * password, and the code can only go to an address the game registered.
 */
export default function GameAuthorizePage() {
  const { status, user } = useSession();
  const location = useLocation();
  const [params] = useSearchParams();
  const redirectUri = params.get('redirect_uri') ?? '';
  const state = params.get('state') ?? '';
  const [check, setCheck] = useState<Check>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!redirectUri) return;
    gameAuthorize
      .check(redirectUri)
      .then(setCheck)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not reach RL'));
  }, [redirectUri]);

  if (status === 'loading') return <main className={styles.page} aria-busy="true" />;
  if (status === 'anonymous') {
    return <Navigate to={`/login?${new URLSearchParams({ next: `${location.pathname}${location.search}` }).toString()}`} replace />;
  }

  const fail = (text: string) => (
    <main className={styles.page}>
      <section className={styles.card}>
        <h1 className={styles.title}>Can’t sign in to the game</h1>
        <p role="alert" className={styles.error}>
          {text}
        </p>
      </section>
    </main>
  );

  if (!redirectUri) return fail('The game did not say where to send you back to.');
  if (error) return fail(error);
  if (!check) return <main className={styles.page} aria-busy="true" />;
  if (!check.allowed) return fail(`${check.gameName} asked to send you to an address it has not registered with RL.`);
  if (user?.role && user.role !== 'student') {
    return fail('Only student accounts can sign in to games. Sign out and sign in with a student account.');
  }

  function back(extra: Record<string, string>) {
    const target = new URL(redirectUri);
    for (const [k, v] of Object.entries(extra)) target.searchParams.set(k, v);
    if (state) target.searchParams.set('state', state);
    window.location.assign(target.toString());
  }

  async function onAllow() {
    setBusy(true);
    try {
      const { redirectTo } = await gameAuthorize.allow(redirectUri, state);
      window.location.assign(redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign you in');
      setBusy(false);
    }
  }

  const name = user?.displayName || user?.name || 'your account';

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="ga-title">
        <p className={styles.eyebrow}>Resourceful Learning</p>
        <h1 id="ga-title" className={styles.title}>
          Play {check.gameName} as {name}?
        </h1>
        <p className={styles.muted}>{check.gameName} will be able to:</p>
        <ul className={styles.list}>
          <li>see your RL username and XP</li>
          <li>add XP to your account when you play</li>
        </ul>
        <p className={styles.muted}>It will not see your password, email or anything else.</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} disabled={busy} onClick={() => void onAllow()}>
            {busy ? 'Signing you in…' : 'Allow and play'}
          </button>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => back({ error: 'access_denied' })}>
            Cancel
          </button>
        </div>
      </section>
    </main>
  );
}
