import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import User from '../../legacy/models/User.js';
import { csvField } from './csv.js';
import { adminUsersModule } from './index.js';

const app = createApp({
  config: loadConfig({ ...process.env }),
  modules: [adminUsersModule],
  engine: null,
  cache: createMemoryCache(),
});
const admin = `admin_token=${jwt.sign({ id: '507f1f77bcf86cd799439011', email: 'admin@test.local', role: 'admin' }, process.env.JWT_SECRET as string)}`;

describe('admin users export (#1136)', () => {
  it('exports every matching user with their details and no secrets', async () => {
    const parent = await User.create({ email: 'mum@csv.test', password_hash: 'secret-hash', name: 'Sara, Khan', role: 'parent' });
    await User.create({
      email: 'kid@csv.test',
      password_hash: 'secret-hash',
      name: 'Leo',
      role: 'student',
      familyOwnerId: parent._id,
      subscriptionPlan: 'full-access',
      hasActiveSubscription: true,
    });
    await User.create({ email: 'teacher@csv.test', password_hash: 'secret-hash', name: '=HYPERLINK("x")', role: 'teacher' });

    const res = await request(app).get('/api/admin/users/export.csv?role=student').set('Cookie', admin);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="users-/);
    const [head, ...rows] = res.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(head).toContain('Parent email');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('kid@csv.test');
    expect(rows[0]).toContain('mum@csv.test');
    expect(rows[0]).toContain('full-access');
    expect(res.text).not.toContain('secret-hash');

    const all = await request(app).get('/api/admin/users/export.csv?q=csv.test').set('Cookie', admin);
    expect(all.text).toContain('"Sara, Khan"');
    expect(all.text).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('is for admins only', async () => {
    expect((await request(app).get('/api/admin/users/export.csv')).status).toBe(401);
  });

  it('escapes fields', () => {
    expect(csvField('a "b"')).toBe('"a ""b"""');
    expect(csvField('+44 7')).toBe("'+44 7");
    expect(csvField(null)).toBe('');
  });
});
