import { describe, expect, it } from 'vitest';
import type { JsonErrorBody } from '@contracts/index';

describe('client toolchain', () => {
  it('runs Vitest and resolves shared contract types', () => {
    const body: JsonErrorBody = { code: 'OK', message: 'ok' };
    expect(body.code).toBe('OK');
  });
});
