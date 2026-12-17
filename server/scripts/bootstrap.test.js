import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./bootstrap.js', import.meta.url));
const serverRoot = path.join(path.dirname(script), '..');

function runBootstrap(envOverrides) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script], {
      cwd: serverRoot,
      env: { ...process.env, ...envOverrides },
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('close', (code) => resolve({ code, stderr }));
  });
}

describe('bootstrap script', () => {
  it('exits non-zero when admin env vars are missing', async () => {
    const { code, stderr } = await runBootstrap({
      BOOTSTRAP_ADMIN_EMAIL: '',
      BOOTSTRAP_ADMIN_PASSWORD: '',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
    });
    assert.equal(code, 1);
    assert.match(stderr, /BOOTSTRAP_ADMIN_EMAIL is required/);
  });

  it('exits non-zero when owner email is set without a password', async () => {
    const { code, stderr } = await runBootstrap({
      BOOTSTRAP_ADMIN_EMAIL: 'admin.local',
      BOOTSTRAP_ADMIN_PASSWORD: 'unused',
      BOOTSTRAP_OWNER_EMAIL: 'owner.local',
      BOOTSTRAP_OWNER_PASSWORD: '',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/unused',
    });
    assert.equal(code, 1);
    assert.match(stderr, /BOOTSTRAP_OWNER_EMAIL and BOOTSTRAP_OWNER_PASSWORD/);
  });

  it('exits non-zero when MONGODB_URI is missing', async () => {
    const { code, stderr } = await runBootstrap({
      BOOTSTRAP_ADMIN_EMAIL: 'admin.local',
      BOOTSTRAP_ADMIN_PASSWORD: 'unused',
      BOOTSTRAP_OWNER_EMAIL: '',
      BOOTSTRAP_OWNER_PASSWORD: '',
      MONGODB_URI: '',
    });
    assert.equal(code, 1);
    assert.match(stderr, /MONGODB_URI is required/);
  });
});
