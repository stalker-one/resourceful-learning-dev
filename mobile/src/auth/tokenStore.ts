import * as SecureStore from 'expo-secure-store';

const ACCESS = 'rl.accessToken';
const REFRESH = 'rl.refreshToken';

export type Tokens = { accessToken: string; refreshToken: string };

let memoryAccess: string | null = null;

export async function loadTokens(): Promise<Tokens | null> {
  const [accessToken, refreshToken] = await Promise.all([
    SecureStore.getItemAsync(ACCESS),
    SecureStore.getItemAsync(REFRESH),
  ]);
  if (!accessToken || !refreshToken) return null;
  memoryAccess = accessToken;
  return { accessToken, refreshToken };
}

export async function saveTokens(t: Tokens): Promise<void> {
  memoryAccess = t.accessToken;
  await Promise.all([
    SecureStore.setItemAsync(ACCESS, t.accessToken),
    SecureStore.setItemAsync(REFRESH, t.refreshToken),
  ]);
}

export async function clearTokens(): Promise<void> {
  memoryAccess = null;
  await Promise.all([SecureStore.deleteItemAsync(ACCESS), SecureStore.deleteItemAsync(REFRESH)]);
}

export const getAccessToken = () => memoryAccess;
export const getRefreshToken = () => SecureStore.getItemAsync(REFRESH);
