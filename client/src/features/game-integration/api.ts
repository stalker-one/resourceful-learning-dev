import { apiRequest } from '../../core/api';

/** Game integration (#993): the screen admins and the game developer share, and the student's consent. */

export type XpRules = {
  xpPerGame: number;
  xpPerCorrectAnswer: number;
  maxXpPerGame: number;
  dailyCap: number;
  weeklyCap: number;
};

export type GameKey = { id: string; name: string; prefix: string; active: boolean; lastUsedAt: string | null; createdAt: string | null };
export type TestAccount = { id: string; email: string; displayName: string; createdAt: string | null; gameXp: number };
export type Developer = { id: string; email: string; name: string; active: boolean; lastLoginAt: string | null };

export type GameOverview = {
  role: 'admin' | 'developer';
  apiBase: string;
  signInUrl: string;
  settings: {
    gameName: string;
    redirectUris: string[];
    signupUrl: string;
    signupUrlInUse: string;
    tokenTtlHours: number;
    rules: XpRules;
  };
  keys: GameKey[];
  testAccounts: TestAccount[];
  developers: Developer[];
};

export type SettingsPatch = Partial<{
  gameName: string;
  redirectUris: string[];
  signupUrl: string;
  tokenTtlHours: number;
  rules: XpRules;
}>;

const CONSOLE = '/api/game-console';
const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const gameConsole = {
  me: () => apiRequest<{ role: 'admin' | 'developer'; id: string; email: string }>(`${CONSOLE}/me`),
  login: (email: string, password: string) => apiRequest<{ role: 'developer' }>(`${CONSOLE}/login`, json({ email, password })),
  logout: () => apiRequest<{ success: boolean }>(`${CONSOLE}/logout`, json({})),
  overview: () => apiRequest<GameOverview>(`${CONSOLE}/overview`),
  saveSettings: (patch: SettingsPatch) =>
    apiRequest<{ ok: boolean }>(`${CONSOLE}/settings`, { method: 'PATCH', body: JSON.stringify(patch) }),
  createKey: (name: string) => apiRequest<GameKey & { key: string }>(`${CONSOLE}/keys`, json({ name })),
  revokeKey: (id: string) => apiRequest<{ ok: boolean }>(`${CONSOLE}/keys/${encodeURIComponent(id)}/revoke`, json({})),
  createTestAccount: () =>
    apiRequest<{ id: string; email: string; password: string; displayName: string }>(`${CONSOLE}/test-accounts`, json({})),
  deleteTestAccount: (id: string) => apiRequest<void>(`${CONSOLE}/test-accounts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createDeveloper: (email: string, name: string) =>
    apiRequest<{ id: string; email: string; name: string; password: string }>(`${CONSOLE}/developers`, json({ email, name })),
  deleteDeveloper: (id: string) => apiRequest<void>(`${CONSOLE}/developers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const gameAuthorize = {
  check: (redirectUri: string) =>
    apiRequest<{ gameName: string; allowed: boolean }>(`/api/game/authorize?redirectUri=${encodeURIComponent(redirectUri)}`),
  allow: (redirectUri: string, state: string) =>
    apiRequest<{ redirectTo: string }>('/api/game/authorize', json({ redirectUri, state })),
};
