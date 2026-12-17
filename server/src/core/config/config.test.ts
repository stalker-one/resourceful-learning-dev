import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './index.js';

const base: NodeJS.ProcessEnv = { NODE_ENV: 'test', JWT_SECRET: 'x' };

describe('loadConfig', () => {
  it('applies defaults and derives flags', () => {
    const config = loadConfig({ ...base, MONGODB_URI: 'mongodb://localhost/rl' });
    expect(config.port).toBe(5002);
    expect(config.clientUri).toBe('http://localhost:5173');
    expect(config.isTest).toBe(true);
    expect(config.logLevel).toBe('silent');
    expect(config.queuesEnabled).toBe(false);
    expect(config.paths.uploads.endsWith('uploads')).toBe(true);
  });

  it('lists every problem at once and names the variable', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', PORT: 'abc', ENGINE_BASE_URL: 'not a url', ENGINE_SERVICE_SECRET: 'short' })).toThrow(ConfigError);
    try {
      loadConfig({ NODE_ENV: 'production', PORT: 'abc', ENGINE_BASE_URL: 'not a url', ENGINE_SERVICE_SECRET: 'short' });
    } catch (err) {
      const issues = (err as ConfigError).issues.join('\n');
      expect(issues).toContain('PORT');
      expect(issues).toContain('JWT_SECRET');
      expect(issues).toContain('ENGINE_BASE_URL');
      expect(issues).toContain('ENGINE_SERVICE_SECRET');
    }
  });

  it('requires MONGODB_URI outside tests and treats blanks as unset', () => {
    expect(() => loadConfig({ NODE_ENV: 'development', JWT_SECRET: 'x', MONGODB_URI: '   ' })).toThrow(/MONGODB_URI/);
    expect(loadConfig({ ...base, MONGODB_URI: '' }).mongoUri).toBeUndefined();
  });

  it('refuses an empty JWT_SECRET', () => {
    expect(() => loadConfig({ NODE_ENV: 'test', JWT_SECRET: '' })).toThrow(/JWT_SECRET/);
  });
});
