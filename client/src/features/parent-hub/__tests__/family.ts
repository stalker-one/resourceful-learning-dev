import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import type {
  ChildDetail,
  ChildSettingsInput,
  ChildSummary,
  DayActivity,
  NewChildInput,
  TemporaryPasswordResponse,
} from '../types';

/** Test-only family and API: the app ships no Parent Hub demo data. */

const daysAgo = (days: number, hours = 0) => new Date(Date.now() - days * 86_400_000 - hours * 3_600_000).toISOString();

function weekOf(minutes: number[]): DayActivity[] {
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return minutes.map((value, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return { date: day.toISOString().slice(0, 10), minutes: value };
  });
}

export function sampleFamily(): ChildDetail[] {
  return [
    {
      id: 'child_mia', name: 'Mia Khan', yearGroup: 'Year 2', keyStage: 'KS1', mode: 'supervised',
      username: 'mia.khan', email: 'mia.khan@email.com',
      lastActiveAt: daysAgo(0, 2), streakDays: 4, xp: 380, weekMinutes: 45, weeklyGoalMinutes: 60,
      allowFriendRequests: true,
      overallProgressPct: 22, focusAreas: ['Telling the time'],
      subjects: [{ subject: 'Maths', progressPct: 30, topicsCompleted: 3, topicsTotal: 10, trend: 'up' }],
      week: weekOf([15, 0, 20, 10, 0, 0, 0]),
      recent: [{ id: 'a1', kind: 'topic', title: 'Counting in twos', subject: 'Maths', at: daysAgo(0, 2) }],
    },
    {
      id: 'child_leo', name: 'Leo Khan', yearGroup: 'Year 10', keyStage: 'KS4', mode: 'independent',
      username: 'leo.khan', email: 'leo.khan@email.com',
      lastActiveAt: daysAgo(4), streakDays: 0, xp: 2140, weekMinutes: 30, weeklyGoalMinutes: 240,
      allowFriendRequests: true,
      overallProgressPct: 58, focusAreas: ['Quadratic equations', 'Cell division', 'Ionic bonding'],
      subjects: [
        { subject: 'Mathematics', progressPct: 64, topicsCompleted: 18, topicsTotal: 28, trend: 'down' },
        { subject: 'Biology', progressPct: 52, topicsCompleted: 11, topicsTotal: 21, trend: 'flat' },
      ],
      week: weekOf([30, 0, 0, 0, 0, 0, 0]),
      recent: [{ id: 'b1', kind: 'test-me', title: 'Quadratic equations', subject: 'Mathematics', at: daysAgo(4), scorePct: 40 }],
      plans: [
        { id: 'p1', date: weekOf([0])[0]!.date, time: '16:00', subject: 'Mathematics', topic: 'Algebra', duration: 30, completed: true, kind: 'skillquest' },
        { id: 'p2', date: weekOf([0])[0]!.date, time: '17:00', subject: 'Biology', topic: 'June 2023 Paper 1', duration: 60, completed: false, kind: 'past-paper' },
      ],
    },
  ];
}

const summary = ({ subjects, week, recent, plans, ...rest }: ChildDetail): ChildSummary => {
  void subjects; void week; void recent; void plans;
  return rest;
};

const notFound = () => HttpResponse.json({ code: 'PARENT_HUB_CHILD_NOT_FOUND', message: 'Not linked.' }, { status: 404 });

/** MSW handlers over an in-memory family; pass the result to `server.use`. */
export function familyHandlers(initial: ChildDetail[] = sampleFamily()) {
  let store = initial;
  const find = (id: unknown) => store.find((child) => child.id === String(id));
  return [
    http.get(api('/api/parent/children'), () => HttpResponse.json({ children: store.map(summary) })),
    http.post(api('/api/parent/children'), async ({ request }) => {
      const input = (await request.json()) as NewChildInput;
      const username = input.name.trim().toLowerCase().replace(/\s+/g, '.') || 'learner';
      const child: ChildDetail = {
        id: `child_${store.length + 1}`,
        name: input.name,
        yearGroup: input.yearGroup,
        mode: input.mode,
        weeklyGoalMinutes: input.weeklyGoalMinutes,
        username,
        email: null,
        keyStage: '',
        lastActiveAt: null,
        streakDays: 0,
        xp: 0,
        weekMinutes: 0,
        overallProgressPct: 0,
        focusAreas: [],
        subjects: [],
        week: weekOf([0, 0, 0, 0, 0, 0, 0]),
        recent: [],
      };
      store = [...store, child];
      return HttpResponse.json({ ...summary(child), temporaryPassword: input.password }, { status: 201 });
    }),
    http.delete(api('/api/parent/children/:id'), ({ params }) => {
      const current = find(params.id);
      if (!current) return notFound();
      store = store.filter((child) => child.id !== current.id);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(api('/api/parent/children/:id'), ({ params }) => {
      const child = find(params.id);
      return child ? HttpResponse.json(child) : notFound();
    }),
    http.patch(api('/api/parent/children/:id'), async ({ params, request }) => {
      const current = find(params.id);
      if (!current) return notFound();
      const next = { ...current, ...((await request.json()) as ChildSettingsInput) };
      store = store.map((child) => (child.id === next.id ? next : child));
      return HttpResponse.json(summary(next));
    }),
    http.post(api('/api/parent/children/:id/session'), async ({ params, request }) => {
      const child = find(params.id);
      if (!child) return notFound();
      const body = (await request.json()) as { password?: string };
      if (!body.password) {
        return HttpResponse.json({ code: 'PARENT_HUB_BAD_PASSWORD', message: 'Enter their password.' }, { status: 401 });
      }
      return HttpResponse.json({
        redirectTo: '/skill-quest',
        yearGroup: child.yearGroup,
        keyStage: child.keyStage,
        allowFriendRequests: child.allowFriendRequests !== false,
      });
    }),
    http.post(api('/api/parent/children/:id/password'), async ({ params, request }) => {
      const child = find(params.id);
      if (!child) return notFound();
      const body = (await request.json()) as { password?: string };
      const payload: TemporaryPasswordResponse = {
        temporaryPassword: body.password && body.password.length >= 4 ? body.password : 'ResetPass456',
      };
      return HttpResponse.json(payload);
    }),
  ];
}
