import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { gameConsole, type GameOverview, type XpRules } from '../api';
import styles from './GameIntegrationPanel.module.css';

type Shown = { title: string; lines: [string, string][] } | null;

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={styles.copy}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? 'Copied' : label}
    </button>
  );
}

function Card({ step, title, children, id }: { step: number; title: string; children: ReactNode; id: string }) {
  return (
    <section className={styles.card} aria-labelledby={id}>
      <h3 id={id} className={styles.cardTitle}>
        <span className={styles.step}>{step}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.value}>
      <span className={styles.valueLabel}>{label}</span>
      <code className={styles.code}>{value}</code>
      <Copy text={value} />
    </div>
  );
}

/** Each endpoint the game uses, as the developer reads it. */
function endpoints(o: GameOverview) {
  const base = o.apiBase;
  return [
    {
      method: 'GET',
      path: `${base}/config`,
      auth: 'x-api-key',
      body: '',
      response: `{ "gameName": "${o.settings.gameName}", "signInUrl": "${o.signInUrl}", "signupUrl": "${o.settings.signupUrlInUse}", "xpRules": { … } }`,
      note: 'Your game’s settings: the sign-in and sign-up links and the XP rules.',
    },
    {
      method: 'POST',
      path: `${base}/token`,
      auth: 'x-api-key',
      body: '{ "code": "<code from the redirect>", "redirectUri": "<the same address>" }',
      response: '{ "accessToken": "…", "tokenType": "Bearer", "expiresIn": 604800, "student": { "id", "displayName", "xp" } }',
      note: 'Swap the one-time code (valid 5 minutes, once) for the student’s token. Call this from your server, never from the game client.',
    },
    {
      method: 'POST',
      path: `${base}/login`,
      auth: 'x-api-key (from your server only)',
      body: '{ "email": "student@example.com", "password": "…" }',
      response: '{ "accessToken": "…", "tokenType": "Bearer", "expiresIn": 604800, "student": { "id", "displayName", "xp" } }',
      note: 'Sign a student in on your own login screen. Wrong or unknown details answer 401 INVALID_CREDENTIALS; repeated failures lock the account for a while; parents and teachers answer 403 GAME_STUDENTS_ONLY.',
    },
    {
      method: 'POST',
      path: `${base}/signup`,
      auth: 'x-api-key (from your server only)',
      body: '{ "name": "Zara Ali", "email": "zara@example.com", "password": "…", "age": 13, "username": "ZaraPlays", "parentEmail": "(required under 13)" }',
      response: '201 { "accessToken": "…", "tokenType": "Bearer", "expiresIn": 604800, "student": { … } }',
      note: 'Create a student account on your own sign-up screen and sign them straight in. Under 13 a parent or guardian’s email is required (different from theirs) and RL emails the parent. RL password and username rules apply; a taken email answers 409 EMAIL_IN_USE.',
    },
    {
      method: 'GET',
      path: `${base}/me`,
      auth: 'x-api-key + Authorization: Bearer <accessToken>',
      body: '',
      response: '{ "student": { "id": "…", "displayName": "AmaanK", "xp": { "total": 540, "game": 40, "skillQuest": 500 } } }',
      note: 'The signed-in student’s ID, display name and current XP.',
    },
    {
      method: 'POST',
      path: `${base}/xp`,
      auth: 'x-api-key + Authorization: Bearer <accessToken>',
      body: '{ "gameId": "<unique id for this game>", "correctAnswers": 7, "totalQuestions": 10 }',
      response: '{ "awarded": 19, "earned": 19, "duplicate": false, "capped": false, "xp": { "total": 559, … }, "caps": { … } }',
      note: 'Add XP after a game. RL works out the XP from the rules; the same gameId is only ever counted once (sending it again returns duplicate: true).',
    },
    {
      method: 'GET',
      path: `${base}/xp`,
      auth: 'x-api-key + Authorization: Bearer <accessToken>',
      body: '',
      response: '{ "xp": { "total", "game", "skillQuest" }, "caps": { "dailyCap", "weeklyCap", "remainingToday", "remainingThisWeek" } }',
      note: 'The student’s total XP and what is left under today’s and this week’s caps.',
    },
  ];
}

/** Everything the developer needs, as one text to paste into an email or a ticket. */
function guide(o: GameOverview): string {
  const r = o.settings.rules;
  const lines = [
    `# Linking ${o.settings.gameName} to Resourceful Learning (RL)`,
    '',
    '## 1. Sign-in (RL sign-in page — your game never sees passwords)',
    `Send the student to: ${o.signInUrl}?redirect_uri=<your registered address>&state=<random string>`,
    `Registered addresses: ${o.settings.redirectUris.join(', ') || '(none yet — add one)'}`,
    'RL signs them in, asks them to allow your game, then sends them to your address with ?code=…&state=…',
    `Your server swaps the code: POST ${o.apiBase}/token with header x-api-key and body { code, redirectUri }.`,
    `Student tokens last ${o.settings.tokenTtlHours} hours; after that, send them through sign-in again.`,
    '',
    '## 1b. Sign-in and sign-up on your own screens (from your server only, never the browser)',
    `- POST ${o.apiBase}/login  body { email, password } — answers { accessToken, tokenType, expiresIn, student }, the same as /token. Wrong or unknown details: 401 INVALID_CREDENTIALS; repeated failures lock the account for a while. Parents and teachers: 403 GAME_STUDENTS_ONLY.`,
    `- POST ${o.apiBase}/signup  body { name, email, password, age, username?, parentEmail? } — creates the student and signs them in (201). Under 13, parentEmail is required (and must differ from email); RL emails the parent. RL password and username rules apply; a taken email answers 409 EMAIL_IN_USE.`,
    '',
    '## 2–3. Profile and XP (every call: header x-api-key: <your key>; student calls also Authorization: Bearer <accessToken>)',
    ...endpoints(o).map((e) => `- ${e.method} ${e.path}${e.body ? `  body ${e.body}` : ''} — ${e.note}`),
    '',
    '## 4. XP rules (applied by RL)',
    `${r.xpPerGame} XP per game + ${r.xpPerCorrectAnswer} XP per correct answer, at most ${r.maxXpPerGame} per game.`,
    `Caps: ${r.dailyCap} game XP per day and ${r.weeklyCap} per week (UTC days; weeks start Monday).`,
    '',
    '## 5. Test accounts',
    'Create test students on the Game integration screen; they are kept off leaderboards.',
    '',
    '## 6. Sign-up link for guests',
    o.settings.signupUrlInUse,
  ];
  return lines.join('\n');
}

const RULE_FIELDS: { key: keyof XpRules; label: string }[] = [
  { key: 'xpPerGame', label: 'XP per game' },
  { key: 'xpPerCorrectAnswer', label: 'XP per correct answer' },
  { key: 'maxXpPerGame', label: 'Most XP from one game' },
  { key: 'dailyCap', label: 'Daily cap (game XP)' },
  { key: 'weeklyCap', label: 'Weekly cap (game XP)' },
];

/**
 * The game integration screen (#993): everything a game developer needs to link a game to RL
 * student accounts — connection details, the game's API keys, sign-in, the endpoints, the XP
 * rules, test accounts and the sign-up link. Admins see it on the API Keys page and also manage
 * the developer's own login; the developer sees it at `/game-developer` and can change only their
 * redirect addresses, keys and test accounts.
 */
export function GameIntegrationPanel() {
  const [overview, setOverview] = useState<GameOverview | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shown, setShown] = useState<Shown>(null);
  const [busy, setBusy] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [redirects, setRedirects] = useState('');
  const [gameName, setGameName] = useState('');
  const [signupUrl, setSignupUrl] = useState('');
  const [tokenHours, setTokenHours] = useState(168);
  const [rules, setRules] = useState<XpRules | null>(null);
  const [devEmail, setDevEmail] = useState('');
  const [devName, setDevName] = useState('');

  const load = useCallback(async () => {
    try {
      const next = await gameConsole.overview();
      setOverview(next);
      setRedirects(next.settings.redirectUris.join('\n'));
      setGameName(next.settings.gameName);
      setSignupUrl(next.settings.signupUrl);
      setTokenHours(next.settings.tokenTtlHours);
      setRules(next.settings.rules);
    } catch (err) {
      setError(message(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<void>, done?: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      if (done) setNotice(done);
      await load();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  if (!overview) {
    return (
      <section className={styles.root} aria-label="Game integration">
        <h2 className={styles.title}>Game integration</h2>
        {error ? <p role="alert" className={styles.error}>{error}</p> : <p className={styles.muted}>Loading…</p>}
      </section>
    );
  }

  const admin = overview.role === 'admin';
  const exampleSignIn = `${overview.signInUrl}?redirect_uri=${encodeURIComponent(overview.settings.redirectUris[0] ?? 'https://your-game.example/rl/callback')}&state=RANDOM`;

  return (
    <section className={styles.root} aria-label="Game integration">
      <header className={styles.head}>
        <div>
          <h2 className={styles.title}>Game integration</h2>
          <p className={styles.lead}>
            Everything a game needs to sign RL students in, read their profile and add XP.{' '}
            {admin ? 'Create a game developer login below to hand this screen over.' : 'You are signed in as the game developer.'}
          </p>
        </div>
        <Copy text={guide(overview)} label="Copy guide for the developer" />
      </header>

      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {notice ? <p role="status" className={styles.notice}>{notice}</p> : null}

      {shown ? (
        <div className={styles.secret} role="status">
          <strong>{shown.title}</strong>
          <p className={styles.muted}>Copy these now — they are not shown again.</p>
          {shown.lines.map(([label, value]) => (
            <Value key={label} label={label} value={value} />
          ))}
          <button type="button" className={styles.link} onClick={() => setShown(null)}>
            I have copied them
          </button>
        </div>
      ) : null}

      <Card step={1} title="Connection" id="gi-connection">
        <Value label="API base URL" value={overview.apiBase} />
        <Value label="Sign-in page" value={overview.signInUrl} />
        <p className={styles.muted}>
          Every call sends the game’s API key in the <code>x-api-key</code> header. Calls about a student also send{' '}
          <code>Authorization: Bearer &lt;accessToken&gt;</code>.
        </p>
        {admin ? (
          <form
            className={styles.row}
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void run(() => gameConsole.saveSettings({ gameName }).then(() => undefined), 'Game name saved');
            }}
          >
            <label className={styles.field}>
              <span>Game name (shown to students when they sign in)</span>
              <input value={gameName} maxLength={80} onChange={(e) => setGameName(e.target.value)} />
            </label>
            <button type="submit" className={styles.secondary} disabled={busy}>
              Save
            </button>
          </form>
        ) : (
          <Value label="Game name" value={overview.settings.gameName} />
        )}
      </Card>

      <Card step={2} title="API keys for the game" id="gi-keys">
        <p className={styles.muted}>
          A key with the <code>game</code> scope. Keep it on the game’s server — never inside the game a student downloads.
        </p>
        {overview.keys.length ? (
          <ul className={styles.list} aria-label="Game API keys">
            {overview.keys.map((k) => (
              <li key={k.id} className={styles.item}>
                <span>
                  <strong>{k.name}</strong> <code>rl_live_{k.prefix}…</code>
                </span>
                <span className={styles.muted}>
                  {k.active ? (k.lastUsedAt ? `Last used ${new Date(k.lastUsedAt).toLocaleString()}` : 'Never used') : 'Revoked'}
                </span>
                {k.active ? (
                  <button
                    type="button"
                    className={styles.danger}
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(`Revoke “${k.name}”? The game stops working until it has a new key.`)) return;
                      void run(() => gameConsole.revokeKey(k.id).then(() => undefined), 'Key revoked');
                    }}
                  >
                    Revoke
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>No game keys yet.</p>
        )}
        <form
          className={styles.row}
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void run(async () => {
              const made = await gameConsole.createKey(keyName.trim());
              setShown({ title: `API key “${made.name}”`, lines: [['API key', made.key]] });
              setKeyName('');
            });
          }}
        >
          <label className={styles.field}>
            <span>New key name</span>
            <input value={keyName} maxLength={80} placeholder="e.g. Word Blaster server" onChange={(e) => setKeyName(e.target.value)} />
          </label>
          <button type="submit" className={styles.primary} disabled={busy || !keyName.trim()}>
            Create key
          </button>
        </form>
      </Card>

      <Card step={3} title="Sign-in (through the RL sign-in page)" id="gi-signin">
        <ol className={styles.steps}>
          <li>
            The game sends the student to the RL sign-in page with one of the addresses below and a random <code>state</code>:
            <Value label="Example" value={exampleSignIn} />
          </li>
          <li>RL signs the student in and asks them to allow {overview.settings.gameName}. The game never sees their password.</li>
          <li>
            RL sends them back to that address with <code>?code=…&amp;state=…</code>. Check the state is yours.
          </li>
          <li>
            The game’s server swaps the code at <code>POST {overview.apiBase}/token</code> for the student’s token (valid{' '}
            {overview.settings.tokenTtlHours} hours).
          </li>
        </ol>
        <p className={styles.muted}>
          Or sign students in and up on the game’s own screens: your server calls <code>POST {overview.apiBase}/login</code> and{' '}
          <code>POST {overview.apiBase}/signup</code> (see step 4). Players under 13 need a parent or guardian’s email.
        </p>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            const list = redirects
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean);
            void run(() => gameConsole.saveSettings({ redirectUris: list }).then(() => undefined), 'Addresses saved');
          }}
        >
          <label className={styles.field}>
            <span>Addresses students may be sent back to (one per line; https, or http://localhost while testing)</span>
            <textarea rows={3} value={redirects} onChange={(e) => setRedirects(e.target.value)} placeholder="https://your-game.example/rl/callback" />
          </label>
          <button type="submit" className={styles.secondary} disabled={busy}>
            Save addresses
          </button>
        </form>
      </Card>

      <Card step={4} title="Sign-in, profile and XP endpoints" id="gi-endpoints">
        <ul className={styles.endpoints} aria-label="Endpoints">
          {endpoints(overview).map((e) => (
            <li key={`${e.method} ${e.path}`} className={styles.endpoint}>
              <p>
                <span className={styles.method}>{e.method}</span> <code>{e.path}</code>
              </p>
              <p className={styles.muted}>{e.note}</p>
              <p className={styles.small}>Send: {e.auth}</p>
              {e.body ? <pre className={styles.pre}>{e.body}</pre> : null}
              <pre className={styles.pre}>{e.response}</pre>
            </li>
          ))}
        </ul>
      </Card>

      <Card step={5} title="XP rules" id="gi-rules">
        <p className={styles.muted}>
          RL works out the XP from these rules — the game only says how the student did. Game XP counts in the student’s RL XP:
          the total in the navbar, the leaderboards and rewards.
        </p>
        {rules ? (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void run(() => gameConsole.saveSettings({ rules, tokenTtlHours: tokenHours }).then(() => undefined), 'XP rules saved');
            }}
          >
            <div className={styles.grid}>
              {RULE_FIELDS.map((f) => (
                <label key={f.key} className={styles.field}>
                  <span>{f.label}</span>
                  <input
                    type="number"
                    min={0}
                    value={rules[f.key]}
                    disabled={!admin}
                    onChange={(e) => setRules({ ...rules, [f.key]: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </label>
              ))}
              <label className={styles.field}>
                <span>Student token lasts (hours)</span>
                <input type="number" min={1} value={tokenHours} disabled={!admin} onChange={(e) => setTokenHours(Math.max(1, Number(e.target.value) || 1))} />
              </label>
            </div>
            {admin ? (
              <button type="submit" className={styles.secondary} disabled={busy}>
                Save XP rules
              </button>
            ) : (
              <p className={styles.muted}>Set by RL. Ask an RL admin to change them.</p>
            )}
          </form>
        ) : null}
      </Card>

      <Card step={6} title="Test accounts" id="gi-tests">
        <p className={styles.muted}>Test students for trying the game. They are marked as test and kept off every leaderboard.</p>
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const made = await gameConsole.createTestAccount();
              setShown({
                title: `Test student ${made.displayName}`,
                lines: [
                  ['Email', made.email],
                  ['Password', made.password],
                ],
              });
            })
          }
        >
          Create test student
        </button>
        {overview.testAccounts.length ? (
          <ul className={styles.list} aria-label="Test accounts">
            {overview.testAccounts.map((t) => (
              <li key={t.id} className={styles.item}>
                <span>
                  <strong>{t.displayName}</strong> <code>{t.email}</code>
                </span>
                <span className={styles.muted}>{t.gameXp} game XP</span>
                <button
                  type="button"
                  className={styles.danger}
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(`Delete test student ${t.displayName}?`)) return;
                    void run(() => gameConsole.deleteTestAccount(t.id), 'Test student deleted');
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <Card step={7} title="Sign-up link for guests" id="gi-signup">
        <Value label="Send guests here after a game" value={overview.settings.signupUrlInUse} />
        {admin ? (
          <form
            className={styles.row}
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void run(() => gameConsole.saveSettings({ signupUrl: signupUrl.trim() }).then(() => undefined), 'Sign-up link saved');
            }}
          >
            <label className={styles.field}>
              <span>Different sign-up page (leave empty for RL’s own)</span>
              <input value={signupUrl} placeholder="https://…" onChange={(e) => setSignupUrl(e.target.value)} />
            </label>
            <button type="submit" className={styles.secondary} disabled={busy}>
              Save
            </button>
          </form>
        ) : null}
      </Card>

      {admin ? (
        <Card step={8} title="Game developer login" id="gi-devs">
          <p className={styles.muted}>
            A login that opens this screen at <code>{`${window.location.origin}/game-developer`}</code> and nothing else in the admin.
            Hand this over instead of an admin login.
          </p>
          <form
            className={styles.row}
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void run(async () => {
                const made = await gameConsole.createDeveloper(devEmail.trim(), devName.trim());
                setShown({
                  title: `Game developer login for ${made.email}`,
                  lines: [
                    ['Sign in at', `${window.location.origin}/game-developer`],
                    ['Email', made.email],
                    ['Password', made.password],
                  ],
                });
                setDevEmail('');
                setDevName('');
              });
            }}
          >
            <label className={styles.field}>
              <span>Developer email</span>
              <input type="email" value={devEmail} onChange={(e) => setDevEmail(e.target.value)} />
            </label>
            <label className={styles.field}>
              <span>Name</span>
              <input value={devName} onChange={(e) => setDevName(e.target.value)} />
            </label>
            <button type="submit" className={styles.primary} disabled={busy || !devEmail.trim()}>
              Create login
            </button>
          </form>
          {overview.developers.length ? (
            <ul className={styles.list} aria-label="Game developer logins">
              {overview.developers.map((d) => (
                <li key={d.id} className={styles.item}>
                  <span>
                    <strong>{d.name || d.email}</strong> <code>{d.email}</code>
                  </span>
                  <span className={styles.muted}>
                    {d.lastLoginAt ? `Last signed in ${new Date(d.lastLoginAt).toLocaleString()}` : 'Never signed in'}
                  </span>
                  <button
                    type="button"
                    className={styles.danger}
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(`Remove the login for ${d.email}?`)) return;
                      void run(() => gameConsole.deleteDeveloper(d.id), 'Login removed');
                    }}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}
    </section>
  );
}
