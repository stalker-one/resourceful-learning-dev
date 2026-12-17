import { afterEach, describe, expect, it } from 'vitest';
import { addLocalChild, getLocalChild, listLocalFamily, parentStorageKey, updateLocalChild } from '../localFamily';

afterEach(() => {
  localStorage.clear();
});

describe('localFamily', () => {
  it('keys a family by parent id, then email', () => {
    expect(parentStorageKey({ id: 'usr_1', email: 'a@b.c' })).toBe('usr_1');
    expect(parentStorageKey({ email: 'a@b.c' })).toBe('a@b.c');
    expect(parentStorageKey(null)).toBe('parent');
  });

  it('adds and updates a child for one parent only', () => {
    const added = addLocalChild('usr_parent', {
      name: 'Zara Khan',
      password: 'flower',
      yearGroup: 'Year 7',
      mode: 'supervised',
      weeklyGoalMinutes: 60,
    });
    expect(added.name).toBe('Zara Khan');
    expect(added.email).toBeNull();
    expect(added.username).toBe('zara.khan');
    expect(added.temporaryPassword).toBe('flower');
    expect(added.xp).toBe(0);
    expect(listLocalFamily('usr_parent')).toHaveLength(1);
    expect(listLocalFamily('usr_other')).toHaveLength(0);

    const saved = updateLocalChild('usr_parent', added.id, {
      mode: 'independent',
      weeklyGoalMinutes: 120,
      username: 'zara.k',
      email: 'zara@example.com',
    });
    expect(saved?.mode).toBe('independent');
    expect(saved?.username).toBe('zara.k');
    expect(saved?.email).toBe('zara@example.com');
    expect(getLocalChild('usr_parent', added.id)?.weeklyGoalMinutes).toBe(120);
  });
});
