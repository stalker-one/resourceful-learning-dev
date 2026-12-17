import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminMe } from '../utils/api.js';
import { TOKEN_GROUPS, type TokenEntry } from './tokenCatalogue';

function readToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function Swatch({ token }: { token: TokenEntry }) {
  if (token.kind === 'color') {
    return (
      <span
        className="h-12 w-full rounded-md border border-border"
        style={{ background: `var(${token.name})` }}
        aria-hidden
      />
    );
  }
  if (token.kind === 'gradient') {
    return (
      <span
        className="h-12 w-full rounded-md border border-border"
        style={{ backgroundImage: `var(${token.name})` }}
        aria-hidden
      />
    );
  }
  if (token.kind === 'radius') {
    return (
      <span
        className="h-12 w-full bg-surface-100"
        style={{ borderRadius: `var(${token.name})`, boxShadow: 'var(--shadow-card)' }}
        aria-hidden
      />
    );
  }
  if (token.kind === 'shadow') {
    return (
      <span
        className="h-12 w-full rounded-md bg-surface"
        style={{ boxShadow: `var(${token.name})` }}
        aria-hidden
      />
    );
  }
  if (token.kind === 'space') {
    return (
      <span className="flex h-12 w-full items-center">
        <span
          className="h-3 rounded-sm bg-primary"
          style={{ width: `var(${token.name})` }}
          aria-hidden
        />
      </span>
    );
  }
  if (token.kind === 'font') {
    return (
      <p className="text-body" style={{ fontFamily: `var(${token.name})` }}>
        The quick brown fox
      </p>
    );
  }
  if (token.kind === 'text') {
    return (
      <p className="text-ink" style={{ fontSize: token.name.includes('leading') ? undefined : `var(${token.name})` }}>
        {token.name.includes('leading') ? readLiveValue(token.name) : 'Aa'}
      </p>
    );
  }
  return <span className="text-caption text-ink-muted">{readLiveValue(token.name)}</span>;
}

function readLiveValue(name: string): string {
  if (typeof document === 'undefined') {
    return '';
  }
  return readToken(name);
}

function TokenCard({ token }: { token: TokenEntry }) {
  const [computed, setComputed] = useState(token.value);

  useEffect(() => {
    setComputed(readToken(token.name) || token.value);
  }, [token.name, token.value]);

  return (
    <article className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-card">
      <Swatch token={token} />
      <div>
        <p className="font-mono text-caption text-ink">{token.name}</p>
        <p className="mt-1 break-all font-mono text-caption text-ink-muted">{computed}</p>
      </div>
    </article>
  );
}

export default function TokensPage() {
  const navigate = useNavigate();
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const count = useMemo(
    () => TOKEN_GROUPS.reduce((total, group) => total + group.tokens.length, 0),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    adminMe()
      .then((me) => {
        if (!cancelled && !me?.loggedIn) {
          navigate('/admin/login', { replace: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          navigate('/admin/login', { replace: true });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  return (
    <div className="flex min-h-screen bg-milk text-ink">
      <main className="flex-1 overflow-y-auto px-page py-10">
      <header className="mx-auto max-w-6xl">
        <p className="font-accent text-2xl text-brand-violet">Small steps lead to big futures</p>
        <h1 className="mt-2 text-display">
          Create a <span className="text-gradient">Worksheet</span>
        </h1>
        <p className="mt-4 max-w-2xl text-body text-ink-muted">
          Design tokens for Resourceful Learning. {count} variables from
          {' '}
          <code className="rounded-sm bg-surface-100 px-1 text-caption">ui/tokens.css</code>
          , mirrored in Tailwind. Admin-only gallery — not shown to learners.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            Toggle {theme === 'light' ? 'dark' : 'light'} scaffold
          </button>
          <span className="rounded-full bg-surface-100 px-3 py-1 text-caption text-ink-muted">
            data-theme=&quot;{theme}&quot;
          </span>
        </div>
      </header>

      <div className="mx-auto mt-12 flex max-w-6xl flex-col gap-12">
        {TOKEN_GROUPS.map((group) => (
          <section key={group.id} aria-labelledby={`tokens-${group.id}`}>
            <h2 id={`tokens-${group.id}`} className="text-display-sm">
              {group.title}
            </h2>
            <p className="mt-2 max-w-3xl text-body-sm text-ink-muted">{group.description}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.tokens.map((token) => (
                <TokenCard key={`${theme}-${token.name}`} token={token} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <p className="sr-only">
        {TOKEN_GROUPS.flatMap((group) => group.tokens.map((token) => token.name)).join(', ')}
      </p>
      </main>
    </div>
  );
}
