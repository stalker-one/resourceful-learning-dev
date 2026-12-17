import { afterEach, describe, expect, it } from 'vitest';
import {
  clearParentReturn,
  readParentReturn,
  rememberParentReturn,
} from '../parentReturn';

describe('parentReturn', () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it('stores the parent email for the child session', () => {
    rememberParentReturn({ email: 'sara@hub.test', name: 'Sara Khan' });
    expect(readParentReturn()).toEqual({ email: 'sara@hub.test', name: 'Sara Khan' });
  });

  it('ignores a parent with no email', () => {
    rememberParentReturn({ email: '  ', name: 'Sara' });
    expect(readParentReturn()).toBeNull();
  });

  it('clears the stored parent', () => {
    rememberParentReturn({ email: 'sara@hub.test', name: 'Sara' });
    clearParentReturn();
    expect(readParentReturn()).toBeNull();
  });
});
