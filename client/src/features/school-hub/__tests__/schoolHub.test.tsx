/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { SessionProvider } from '../../../core/session';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import SchoolDashboardPage from '../pages/SchoolDashboardPage';
import type { TeacherAccount } from '../types';

function signInAs(role: string) {
  server.use(
    http.get(api('/api/auth/me'), () =>
      HttpResponse.json({
        loggedIn: true,
        user: { id: 'usr_school', name: 'Amira Admin', role, email: 'amira@school.test' },
      }),
    ),
  );
}

function schoolHandlers() {
  let teachers: TeacherAccount[] = [
    {
      id: 'tea_1',
      name: 'Savaira Teacher',
      email: 'savaira@school.test',
      linkedAt: new Date().toISOString(),
      classCode: 'CLS-ABC123',
      studentCount: 2,
    },
  ];
  return [
    http.get(api('/api/school'), () =>
      HttpResponse.json({
        name: 'River Tuition',
        teacherLicenceLimit: 10,
        teacherLicenceUsed: teachers.length,
        teacherCount: teachers.length,
        classCount: 1,
        studentCount: 2,
        plan: 'full-access',
        hasActiveSubscription: true,
      }),
    ),
    http.get(api('/api/school/teachers'), () => HttpResponse.json({ teachers })),
    http.get(api('/api/school/classes'), () =>
      HttpResponse.json({
        classes: [{ teacherId: 'tea_1', teacherName: 'Savaira Teacher', code: 'CLS-ABC123', studentCount: 2 }],
      }),
    ),
    http.get(api('/api/school/reports'), () =>
      HttpResponse.json({
        students: [{
          id: 'stu_1',
          name: 'Noah',
          email: 'noah@school.test',
          teacherName: 'Savaira Teacher',
          topicsCompleted: 4,
          activitiesWeek: 2,
          minutesWeek: 24,
        }],
      }),
    ),
    http.post(api('/api/school/teachers'), async ({ request }) => {
      const body = (await request.json()) as { email: string };
      const teacher = {
        id: `tea_${teachers.length + 1}`,
        name: body.email.split('@')[0] || 'Teacher',
        email: body.email,
        linkedAt: new Date().toISOString(),
        classCode: null as string | null,
        studentCount: 0,
      };
      teachers = [...teachers, teacher];
      return HttpResponse.json(teacher, { status: 201 });
    }),
  ];
}

function renderAt() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/school']}>
            <Routes>
              <Route path="/school" element={<SchoolDashboardPage />} />
              <Route path="/" element={<p>Home page</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  signInAs('school_admin');
  server.use(...schoolHandlers());
});

describe('School hub', () => {
  it('shows licences, teachers, class codes and reports for a school admin', async () => {
    renderAt();
    expect(await screen.findByRole('heading', { name: /Welcome, Amira/i })).toBeInTheDocument();
    expect(await screen.findByText('Teacher licences')).toBeInTheDocument();
    expect(screen.getAllByText('Savaira Teacher').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/CLS-ABC123/).length).toBeGreaterThan(0);
    expect(screen.getByText('Noah')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Teacher email'), 'new@school.test');
    await userEvent.click(screen.getByRole('button', { name: 'Add teacher' }));
    expect(await screen.findByText('new')).toBeInTheDocument();
  });

  it('turns away students', async () => {
    signInAs('student');
    renderAt();
    expect(await screen.findByText('This page is for school and tuition centre accounts')).toBeInTheDocument();
  });
});
