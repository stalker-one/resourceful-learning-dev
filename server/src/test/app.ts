import { createApp } from '../app.js';
import { loadConfig, type Config } from '../core/config/index.js';
import type { ServerModule } from '../modules/index.js';

/** App built from the test environment; pass `env` overrides (e.g. feature flags) or a module subset. */
export function testApp(env: Record<string, string | undefined> = {}, modules?: ServerModule[]) {
  const merged: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  const config: Config = loadConfig(merged);
  return { app: createApp({ config, modules }), config };
}
