import { afterEach, describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { getJwtSecret } from './env.js';

describe('getJwtSecret', () => {
  const original = process.env.JWT_SECRET;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = original;
    }
  });

  it('returns JWT_SECRET when set', () => {
    process.env.JWT_SECRET = 'test-secret';
    assert.equal(getJwtSecret(), 'test-secret');
  });

  it('throws when JWT_SECRET is unset', () => {
    delete process.env.JWT_SECRET;
    assert.throws(() => getJwtSecret(), /JWT_SECRET is not set/);
  });

  it('throws when JWT_SECRET is empty', () => {
    process.env.JWT_SECRET = '';
    assert.throws(() => getJwtSecret(), /JWT_SECRET is not set/);
  });
});
