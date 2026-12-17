/** Match relative `/api/...` in the browser and `http://localhost/api/...` in Vitest. */
export const api = (path: string): string => `*${path}`;
