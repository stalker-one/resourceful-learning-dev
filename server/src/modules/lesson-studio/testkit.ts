/**
 * Shared setup for the LessonStudio route tests: an app with only this module mounted, the flag
 * on, an engine double, and signed-in accounts on a chosen plan.
 */

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import type { EngineGateway, SseEvent } from '../../core/engineGateway/index.js';
import User from '../../legacy/models/User.js';
import { lessonStudioModule } from './index.js';

export type EngineCall = { path: string; body: unknown };

/**
 * An engine that answers from `replies` (keyed by path) and records what it was asked. A stream
 * path's reply is the list of SSE events it sends.
 */
export function fakeEngine(replies: Record<string, (body: unknown) => unknown> = {}) {
  const calls: EngineCall[] = [];
  const engine = {
    post: async (path: string, options: { body?: unknown } = {}) => {
      calls.push({ path, body: options.body });
      const reply = replies[path];
      if (!reply) throw new Error(`no fake engine reply for ${path}`);
      return reply(options.body);
    },
    async *stream(path: string): AsyncGenerator<SseEvent> {
      calls.push({ path, body: undefined });
      const reply = replies[path];
      if (!reply) throw new Error(`no fake engine stream for ${path}`);
      for (const event of reply(undefined) as SseEvent[]) yield event;
    },
    get: async (path: string) => {
      calls.push({ path, body: undefined });
      const reply = replies[path];
      if (!reply) throw new Error(`no fake engine reply for ${path}`);
      return reply(undefined);
    },
  };
  return { engine: engine as unknown as EngineGateway, calls, replies };
}

export function studioApp(engine: EngineGateway | null = null) {
  process.env.FEATURES_ENABLED = 'lesson-studio';
  const config = loadConfig({ ...process.env, FEATURES_ENABLED: 'lesson-studio' });
  return createApp({ config, modules: [lessonStudioModule], engine, cache: createMemoryCache() });
}

type Role = 'teacher' | 'student' | 'parent' | 'school_admin';
type Plan = 'full-access' | 'family-access' | 'one-subject' | 'insider' | 'teacher-individual' | 'school-pro-teacher';

export async function signIn(
  email: string,
  { role = 'teacher' as Role, plan = 'teacher-individual' as Plan | null, name = 'Samina Haq' } = {},
): Promise<{ cookie: string; id: string }> {
  const user = await User.create({
    email,
    password_hash: 'x',
    name,
    role,
    hasActiveSubscription: plan !== null,
    subscriptionPlan: plan,
  });
  const id = user._id.toString();
  return { cookie: `student_token=${jwt.sign({ id, email }, process.env.JWT_SECRET as string)}`, id };
}

export function caller(app: ReturnType<typeof createApp>) {
  return (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, cookie: string) =>
    request(app)[method](`/api/lesson-studio${path}`).set('Cookie', cookie);
}
