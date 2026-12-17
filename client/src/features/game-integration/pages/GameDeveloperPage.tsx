import { useEffect, useState, type FormEvent } from 'react';
import { gameConsole } from '../api';
import { GameIntegrationPanel } from '../components/GameIntegrationPanel';
import styles from './GamePages.module.css';

type State = 'loading' | 'signed-out' | 'signed-in';

/**
 * The game developer's own portal (#993): sign in with the login an RL admin created, then the
 * game integration screen — and nothing else of RL's admin.
 */
export default function GameDeveloperPage() {
  const [state, setState] = useState<State>('loading');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    gameConsole
      .me()
      .then(() => setState('signed-in'))
      .catch(() => setState('signed-out'));
  }, []);

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await gameConsole.login(email.trim(), password);
      setPassword('');
      setState('signed-in');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'loading') return <main className={styles.page} aria-busy="true" />;

  if (state === 'signed-out') {
    return (
      <main className={styles.page}>
        <form className={styles.card} onSubmit={(e) => void onLogin(e)} aria-labelledby="gd-title">
          <h1 id="gd-title" className={styles.title}>
            Game developer sign-in
          </h1>
          <p className={styles.muted}>Use the login Resourceful Learning gave you for the game integration.</p>
          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}
          <label className={styles.field}>
            <span>Email</span>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className={styles.field}>
            <span>Password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className={styles.wide}>
      <div className={styles.bar}>
        <strong>Resourceful Learning — Game integration</strong>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            void gameConsole.logout().finally(() => setState('signed-out'));
          }}
        >
          Sign out
        </button>
      </div>
      <GameIntegrationPanel />
    </main>
  );
}
