/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { SessionProvider } from '../../../core/session';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import { timeOfDayGreeting } from '../format';
import TeacherDashboardPage from '../pages/TeacherDashboardPage';

function signInAs(role: string) {
  server.use(
    http.get(api('/api/auth/me'), () =>
      HttpResponse.json({ loggedIn: true, user: { id: 'usr_teacher', name: 'Savaira Teacher', role, email: 'savaira@school.test' } }),
    ),
  );
}

function classroomHandlers() {
  let rooms = [{ id: 'cls_1', name: 'Year 8', code: 'SAVAIRA-7B24', maxStudents: 30, studentCount: 0 }];
  return [
    http.get(api('/api/classrooms'), () => HttpResponse.json({ classrooms: rooms })),
    http.post(api('/api/classrooms'), async ({ request }) => {
      const body = (await request.json()) as { name: string };
      const room = {
        id: `cls_${rooms.length + 1}`,
        name: body.name,
        code: 'SAVAIRA-NEW1',
        maxStudents: 30,
        studentCount: 0,
      };
      rooms = [...rooms, room];
      return HttpResponse.json(room, { status: 201 });
    }),
    http.get(api('/api/classrooms/:id/students'), ({ params }) =>
      HttpResponse.json({
        classroom: rooms.find((r) => r.id === params.id) ?? rooms[0],
        students: [],
      }),
    ),
    http.get(api('/api/teacher/overview'), () =>
      HttpResponse.json({
        stats: { studentCount: 0, learningMinutesWeek: 0, onTrackCount: 0, studentTotal: 0 },
        primaryClass: rooms[0] ? { id: rooms[0].id, name: rooms[0].name, code: rooms[0].code } : null,
        students: [],
        recentActivity: [],
        attention: [],
      }),
    ),
    http.post(api('/api/classrooms/:id/reset-code'), ({ params }) => {
      const room = rooms.find((r) => r.id === params.id) ?? rooms[0];
      const next = { ...room, code: 'SAVAIRA-RESET' };
      rooms = rooms.map((r) => (r.id === next.id ? next : r));
      return HttpResponse.json(next);
    }),
    http.patch(api('/api/classrooms/:id'), async ({ params, request }) => {
      const body = (await request.json()) as { name: string };
      const room = rooms.find((r) => r.id === params.id) ?? rooms[0];
      const next = { ...room, name: body.name };
      rooms = rooms.map((r) => (r.id === next.id ? next : r));
      return HttpResponse.json(next);
    }),
    http.delete(api('/api/classrooms/:id'), ({ params }) => {
      rooms = rooms.filter((r) => r.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
    // The homework endpoints (#934) are not deployed yet: the class page falls back to worksheets.
    http.get(api('/api/teacher/classrooms/:id/homework'), () =>
      HttpResponse.json({ code: 'NOT_FOUND', message: 'Not found' }, { status: 404 }),
    ),
  ];
}

const ROSTER = [
  { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Ayaan Khan', email: 'ayaan@school.test', yearGroup: 'Year 8', joinedAt: null },
  { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'Sara Lee', email: 'sara@school.test', yearGroup: 'Year 8', joinedAt: null },
];

function withRoster() {
  server.use(
    http.get(api('/api/classrooms/:id/students'), () =>
      HttpResponse.json({
        classroom: { id: 'cls_1', name: 'Year 8', code: 'SAVAIRA-7B24', maxStudents: 30, studentCount: ROSTER.length },
        students: ROSTER,
      }),
    ),
  );
}

function daysFromNow(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(12, 0, 0, 0);
  return date.toISOString();
}

/** The #934 contract answering, with one task of each type. */
function withHomeworkServer() {
  const created: Record<string, unknown>[] = [];
  server.use(
    http.get(api('/api/teacher/classrooms/:id/homework'), () =>
      HttpResponse.json({
        homework: [
          {
            id: 'hw_1',
            type: 'skills-quest',
            resourceId: 'skill_1',
            title: 'Energy Changes',
            tags: ['KS3', 'Science'],
            assignedTo: { kind: 'class', count: 2 },
            assignedAt: daysFromNow(-1),
            dueAt: daysFromNow(10),
            progress: { completed: 2, total: 2 },
          },
          {
            id: 'hw_2',
            type: 'worksheet',
            resourceId: 'ws_1',
            title: 'Cell Structure',
            tags: ['GCSE', 'Biology'],
            assignedTo: { kind: 'class', count: 2 },
            assignedAt: daysFromNow(-2),
            dueAt: daysFromNow(6),
            progress: { completed: 1, total: 2 },
          },
          {
            id: 'hw_3',
            type: 'past-paper',
            resourceId: 'pp_1',
            title: 'Maths (Paper 1)',
            tags: ['GCSE', 'Maths'],
            assignedTo: { kind: 'students', count: 1 },
            assignedAt: daysFromNow(-3),
            dueAt: daysFromNow(1),
            progress: { completed: 0, total: 1 },
          },
        ],
        students: [
          { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', assigned: 3, done: 2 },
          { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', assigned: 2, done: 2 },
        ],
      }),
    ),
    http.post(api('/api/teacher/homework'), async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      created.push(body);
      const assigned = Array.isArray(body.studentIds) ? body.studentIds.length : ROSTER.length;
      return HttpResponse.json({ homework: { id: 'hw_new' }, items: [], assigned }, { status: 201 });
    }),
    http.get(api('/api/past-papers'), () =>
      HttpResponse.json([
        { id: 'pp_1', title: '', subject: 'maths', subjectName: 'Maths', yearSeries: 'June 2023', board: 'AQA', tier: 'Higher', paperNumber: '1', gradeName: 'Year 11' },
        { id: 'pp_2', title: '', subject: 'biology', subjectName: 'Biology', yearSeries: 'June 2022', board: 'Edexcel', tier: '', paperNumber: '2', gradeName: 'Year 10' },
      ]),
    ),
    http.get(api('/api/key-stages'), () =>
      HttpResponse.json([{ id: 'ks3', name: 'KS3', grades: [{ id: 'g8', name: 'Year 8' }] }]),
    ),
    http.get(api('/api/skillquest/subjects'), () =>
      HttpResponse.json({ subjects: [{ id: 'sub_sci', name: 'Science', unitObjs: [{ id: 'unit_energy', name: 'Energy' }] }] }),
    ),
    http.get(api('/api/skillquest/skills'), () =>
      HttpResponse.json({ skills: [{ id: 'skill_1', name: 'Energy Changes' }, { id: 'skill_2', name: 'Energy Stores' }] }),
    ),
  );
  return created;
}

function renderAt(path = '/teacher') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/teacher" element={<TeacherDashboardPage />} />
              <Route path="/login" element={<p>Sign in page</p>} />
              <Route path="/" element={<p>Home page</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  signInAs('teacher');
  server.use(...classroomHandlers());
});

describe('Teacher hub', () => {
  it('greets by time of day', () => {
    expect(timeOfDayGreeting(new Date('2026-10-29T08:00:00'))).toBe('Good morning');
    expect(timeOfDayGreeting(new Date('2026-10-29T15:00:00'))).toBe('Good afternoon');
    expect(timeOfDayGreeting(new Date('2026-10-29T21:00:00'))).toBe('Good evening');
  });

  it('shows lesson resources and class invite UI', async () => {
    renderAt();
    expect(await screen.findByRole('heading', { name: /Welcome back, Savaira/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Assign Homework/i })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Past papers/i })).toHaveAttribute('href', '/past-papers');
    expect(screen.getByRole('link', { name: /Worksheet Builder/i })).toHaveAttribute('href', '/worksheets');
    // The refreshed welcome banner (#1049).
    expect(document.querySelector('img[src="/images/portals/teacher-portal-banner.png"]')).toBeTruthy();

    expect(await screen.findByText('SAVAIRA-7B24')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Classes' }));
    expect(await screen.findByText(/Linked students: 0 \/ 30/i)).toBeInTheDocument();
    expect(screen.getByText('Nothing due yet.')).toBeInTheDocument();
  });

  it('creates a class from the dashboard with a subject and a year group (#1049)', async () => {
    let sent: Record<string, unknown> = {};
    server.use(
      http.post(api('/api/classrooms'), async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ id: 'cls_9', name: sent.name, code: 'SAVAIRA-NEW9', maxStudents: 30, studentCount: 0 }, { status: 201 });
      }),
    );
    renderAt();
    await screen.findByRole('heading', { name: /Welcome back, Savaira/i });
    await userEvent.click(screen.getAllByRole('button', { name: /Create Class/ })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Create a new class')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Class' }));
    expect(within(dialog).getByText('Give the class a name.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText(/Class name/), 'Y8 Maths');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Subject/), 'Maths');
    await userEvent.selectOptions(within(dialog).getByLabelText('Year group'), 'KS3');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create Class' }));
    expect(await screen.findByText(/Class “Y8 Maths” created/)).toBeInTheDocument();
    expect(sent).toEqual({ name: 'Y8 Maths', subject: 'Maths', yearGroup: 'KS3' });
  });

  it('assigns a worksheet from your resources to the class, or to chosen students (#1049)', async () => {
    withRoster();
    const created = withHomeworkServer();
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Classes' }));
    expect(await screen.findByText('Ayaan K.')).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: /Assign Homework/ }).at(-1)!);
    let dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: /From your resources/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    expect(within(dialog).getByRole('radio', { name: /Worksheet/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(await within(dialog).findByRole('button', { name: /Quadratic Equations/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));

    // Task details: the title is filled in, and the task type and due time are chosen.
    expect(within(dialog).getByLabelText(/Homework title/)).toHaveValue('Quadratic Equations – Homework');
    await userEvent.type(within(dialog).getByLabelText(/Instructions/), 'Questions 1 to 10.');
    await userEvent.click(within(dialog).getByRole('radio', { name: /Quiz/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));

    expect(within(dialog).getByRole('checkbox', { name: /Year 8/ })).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: /Assign Homework/ }));
    expect(await screen.findByText(/Assigned “Quadratic Equations – Homework” to 2 students/)).toBeInTheDocument();
    expect(created[0]).toMatchObject({
      classroomIds: ['cls_1'],
      type: 'worksheet',
      resourceId: 'ws_quad_20',
      title: 'Quadratic Equations – Homework',
      instructions: 'Questions 1 to 10.',
      taskType: 'quiz',
    });
    expect(created[0]!.studentIds).toBeUndefined();
    expect(created[0]!.dueAt).toMatch(/T\d\d:00:00.000Z$/);

    // Chosen students only.
    await userEvent.click(screen.getAllByRole('button', { name: /Assign Homework/ }).at(-1)!);
    dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: /From your resources/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(await within(dialog).findByRole('button', { name: /Quadratic Equations/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('radio', { name: /Selected students only/ }));
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: 'Ayaan Khan' }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Assign Homework/ }));
    await screen.findByText(/to 1 student\b/);
    expect(created[1]).toMatchObject({ studentIds: ['aaaaaaaaaaaaaaaaaaaaaaaa'] });
  });

  it('renames and deletes a class from the Classes tab (#804)', async () => {
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Classes' }));
    expect(await screen.findByRole('heading', { name: 'Year 8' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Rename Year 8' }));
    const nameField = await screen.findByLabelText('Class name');
    await userEvent.clear(nameField);
    await userEvent.type(nameField, 'Year 8 Science');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Year 8 Science' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Delete Year 8 Science' }));
    expect(await screen.findByRole('heading', { name: 'Delete this class?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete class' }));
    expect(await screen.findByText(/Your classroom starts here/i)).toBeInTheDocument();
  });

  it('lists class homework with status filters and progress (#935)', async () => {
    withRoster();
    withHomeworkServer();
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Classes' }));
    await userEvent.click(await screen.findByRole('tab', { name: 'Homework' }));

    expect(await screen.findByText('Skills Quest: Energy Changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All Tasks (3)' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Active (2)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Due Soon (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Completed (1)' })).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getAllByText('Whole class (2)')).toHaveLength(2);
    expect(screen.getByText('1 student')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Due Soon (1)' }));
    const table = screen.getByRole('table', { name: 'Homework tasks' });
    expect(within(table).getByText('Past Paper: Maths (Paper 1)')).toBeInTheDocument();
    expect(within(table).getByText('Tomorrow')).toBeInTheDocument();
    expect(within(table).queryByText('Worksheet: Cell Structure')).toBeNull();
  });

  it('assigns a past paper and a SkillQuest topic, and shows each student\u2019s homework (#1049)', async () => {
    withRoster();
    const created = withHomeworkServer();
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Classes' }));
    expect(await screen.findByText('Ayaan K.')).toBeInTheDocument();
    // The class table reads each student's tally from the server.
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /Ayaan Khan: 67%/ })).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole('button', { name: /Assign Homework/ }).at(-1)!);
    let dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: /From your resources/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('radio', { name: /Past Paper/ }));
    // Filters like the design (#1130): an exam board narrows the list, Clear all brings it back.
    expect(within(dialog).queryByText(/Browse all resources/)).toBeNull();
    await within(dialog).findByRole('button', { name: /AQA · Maths · Paper 1 · June 2023/ });
    await userEvent.selectOptions(within(dialog).getByLabelText('Exam Board'), 'AQA');
    expect(within(dialog).queryByRole('button', { name: /Biology/ })).toBeNull();
    expect(within(dialog).getByRole('button', { name: /Filters/ })).toHaveTextContent('1');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
    await userEvent.type(within(dialog).getByRole('searchbox', { name: 'Search past papers' }), 'biology');
    await userEvent.click(await within(dialog).findByRole('button', { name: /Edexcel · Biology · Paper 2 · June 2022/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Assign Homework/ }));
    expect(await screen.findByText(/Assigned “Edexcel · Biology · Paper 2 · June 2022 – Homework” to 2 students/)).toBeInTheDocument();
    expect(created[0]).toMatchObject({ classroomIds: ['cls_1'], type: 'past-paper', resourceId: 'pp_2' });

    await userEvent.click(screen.getAllByRole('button', { name: /Assign Homework/ }).at(-1)!);
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('radio', { name: /From SkillQuest/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'KS3' }));
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Science' }));
    await userEvent.selectOptions(within(dialog).getByLabelText('Unit'), 'unit_energy');
    await userEvent.selectOptions(within(dialog).getByLabelText('Topic / Sub-topic'), await within(dialog).findByRole('option', { name: 'Energy Stores' }));
    expect(within(dialog).getByText('Energy — Energy Stores')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('radio', { name: /Selected students only/ }));
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: 'Sara Lee' }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Assign Homework/ }));
    expect(await screen.findByText(/Assigned “Energy Stores – Homework” to 1 student/)).toBeInTheDocument();
    expect(created[1]).toMatchObject({ type: 'skills-quest', resourceId: 'skill_2', studentIds: ['bbbbbbbbbbbbbbbbbbbbbbbb'] });
  });

  it('sets a custom task with notes (#1049)', async () => {
    withRoster();
    const created = withHomeworkServer();
    renderAt();
    await screen.findByRole('heading', { name: /Welcome back, Savaira/i });
    await userEvent.click(screen.getByRole('button', { name: /Assign Homework/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: /Custom Homework/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    expect(within(dialog).getByRole('button', { name: /Next/ })).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(/Title/), 'Read chapter 3');
    await userEvent.type(within(dialog).getByLabelText(/Notes/), 'Make notes on the characters.');
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    expect(within(dialog).getByLabelText(/Homework title/)).toHaveValue('Read chapter 3');
    expect(within(dialog).getByLabelText(/Instructions/)).toHaveValue('Make notes on the characters.');
    await userEvent.click(within(dialog).getByRole('button', { name: /Next/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Assign Homework/ }));
    await screen.findByText(/Assigned “Read chapter 3”/);
    expect(created[0]).toMatchObject({ type: 'custom', title: 'Read chapter 3', instructions: 'Make notes on the characters.' });
    expect(created[0]!.resourceId).toBeUndefined();
  });

  it('opens a task to show who it was set for, their results and study time (#1192)', async () => {
    withRoster();
    withHomeworkServer();
    server.use(
      http.get(api('/api/teacher/homework/:id'), () =>
        HttpResponse.json({
          homework: {
            id: 'hw_1',
            type: 'skills-quest',
            resourceId: 'skill_1',
            title: 'Energy Changes',
            tags: [],
            instructions: 'Finish the quiz at the end',
            assignedTo: { kind: 'class', count: 2 },
            assignedAt: daysFromNow(-1),
            dueAt: daysFromNow(10),
            progress: { completed: 1, total: 2 },
            href: '/topic/skill_1',
            classroomId: 'cls_1',
            classroomName: 'Year 8',
          },
          students: [
            { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'Sara Lee', minutesThisWeek: 75, lastActiveAt: daysFromNow(0), done: true, doneAt: daysFromNow(0), result: 'Quiz 7/10 (70%) · Stronger', scorePct: 70 },
            { id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Ayaan Khan', minutesThisWeek: 0, lastActiveAt: null, done: false, doneAt: null, result: null, scorePct: null },
          ],
        }),
      ),
      http.get(api('/api/teacher/classrooms/:cid/students/:sid'), () =>
        HttpResponse.json({
          student: { id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'Sara Lee', minutesThisWeek: 75, streakDays: 2, lastActiveAt: daysFromNow(0), week: [] },
          homework: [
            {
              id: 'hw_1',
              type: 'skills-quest',
              resourceId: 'skill_1',
              title: 'Energy Changes',
              tags: [],
              assignedTo: { kind: 'class', count: 2 },
              assignedAt: daysFromNow(-1),
              dueAt: daysFromNow(10),
              progress: { completed: 1, total: 2 },
              href: '/topic/skill_1',
              done: true,
              doneAt: daysFromNow(0),
              result: 'Quiz 7/10 (70%) · Stronger',
              scorePct: 70,
            },
          ],
        }),
      ),
    );
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Classes' }));
    await userEvent.click(await screen.findByRole('tab', { name: 'Homework' }));
    expect(await screen.findByRole('button', { name: 'Overdue (0)' })).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Skills Quest: Energy Changes' }));
    const drawer = await screen.findByRole('dialog');
    const list = await within(drawer).findByRole('list', { name: 'Students set this homework' });
    expect(within(list).getByRole('button', { name: 'Sara Lee' })).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: 'Ayaan Khan' })).toBeInTheDocument();
    expect(within(list).getByText('Quiz 7/10 (70%) · Stronger')).toBeInTheDocument();
    expect(within(list).getByText(/1 h 15 min this week/)).toBeInTheDocument();
    expect(within(list).getByText('Not done yet')).toBeInTheDocument();
    expect(within(drawer).getByText('Finish the quiz at the end')).toBeInTheDocument();

    // A name opens that student's homework, results and time.
    await userEvent.click(within(list).getByRole('button', { name: 'Sara Lee' }));
    const student = await screen.findByRole('list', { name: 'Homework set for this student' });
    expect(within(student).getByRole('button', { name: 'Skills Quest: Energy Changes' })).toBeInTheDocument();
    expect(within(student).getByText('Quiz 7/10 (70%) · Stronger')).toBeInTheDocument();
    expect(screen.getByText('1 h 15 min')).toBeInTheDocument();
  });

  it('turns away non-teachers', async () => {
    signInAs('student');
    renderAt();
    expect(await screen.findByText('This page is for teacher accounts')).toBeInTheDocument();
  });
});
