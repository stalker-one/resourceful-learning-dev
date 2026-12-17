/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { addRevisionPlan, getRevisionPlans, replaceRevisionPlans, updateProfile } from '../../../utils/profile.js';
import { resetExamPlanMocks } from '../mock/handlers';
import { openingPlan } from '../dates';
import ExamPlannerPage from '../pages/ExamPlannerPage';

const session = vi.hoisted(() => ({ value: { status: 'authenticated', user: { id: 'u1', role: 'student' } } as Record<string, unknown> }));
vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => session.value,
}));

beforeEach(() => {
  localStorage.clear();
  replaceRevisionPlans([]);
  updateProfile({ keyStage: 'GCSE', yearGroupName: 'Year 11' });
  resetExamPlanMocks();
  session.value = { status: 'authenticated', user: { id: 'u1', role: 'student' } };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function open() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <ExamPlannerPage />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'Final GCSE Exams' });
  return user;
}

const setValue = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('the timetable', () => {
  it('opens on the month, with the plan, its exams and its weeks', async () => {
    await open();
    expect(screen.getByRole('button', { name: /Final GCSE Exams/ })).toHaveTextContent('6 weeks · 7 exams');
    expect(screen.getByText('10 May – 18 June 2027 · 7 exams')).toBeInTheDocument();
    expect(screen.getByText('Next exam - Mathematics')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Exams finished' })).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByRole('button', { name: 'Month' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('May 2027')).toBeInTheDocument();
    const maths = screen.getByRole('button', { name: /Mathematics/ });
    expect(maths).toHaveTextContent('9:00 am - 10:30 am');
    expect(maths).toHaveTextContent('1 hr 30 min');
    // June is another month, and nothing before the first exam is on the plan.
    expect(screen.queryByRole('button', { name: /Geography/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Sunday 9 May' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
  });

  it('moves between months, all weeks, one week and one day, and stops at the ends', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByText('June 2027')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Geography/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'All weeks' }));
    expect(screen.getByText('6 weeks at a glance')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open week 1' }));
    expect(screen.getByText('Week 1 of 6')).toBeInTheDocument();
    expect(screen.getByText('Plan your revision around your exams.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open Thursday 13 May' }));
    expect(screen.getByRole('heading', { name: 'Thursday 13 May' })).toBeInTheDocument();
    expect(screen.getByText('1 exam · 0 revision sessions')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(screen.getByRole('heading', { name: 'Wednesday 12 May' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to timetable' }));
    expect(screen.getByText('Week 1 of 6')).toBeInTheDocument();
  });

  it('prints every week, then goes back to the view it was on', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.body.dataset.printing).toBe('exam-plan');
      expect(screen.getByText('6 weeks at a glance')).toBeInTheDocument();
    });
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Print plan' }));
    expect(print).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });
    expect(screen.getByText('May 2027')).toBeInTheDocument();
    expect(document.body.dataset.printing).toBeUndefined();
  });
});

describe('plans and exams', () => {
  it('makes a plan and opens it', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Create exam plan' }));
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Give your plan a name.');

    setValue('Plan name', 'Dec Mocks');
    setValue('First exam date', '2026-12-11');
    setValue('Last exam date', '2026-12-01');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(screen.getByRole('alert')).toHaveTextContent('cannot be before');

    setValue('First exam date', '2026-12-01');
    setValue('Last exam date', '2026-12-11');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByRole('heading', { name: 'Dec Mocks' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^✓ Dec Mocks|^Dec Mocks/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renames and deletes a plan', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Edit plan' }));
    setValue('Plan name', 'Summer exams');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByRole('heading', { name: 'Summer exams' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete plan' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete plan' }));
    expect(await screen.findByText('Make your first exam plan')).toBeInTheDocument();
  });

  it('adds an exam on the day whose + was pressed, edits it and deletes it', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Add an exam on Tuesday 18 May' }));
    expect(screen.getByLabelText('Exam date')).toHaveValue('2027-05-18');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject' }), await screen.findByRole('option', { name: 'Biology' }));
    setValue('Start time', '15:45');
    setValue('Exam date', '2027-07-01');
    await user.click(screen.getByRole('button', { name: 'Save exam' }));
    expect(screen.getByRole('alert')).toHaveTextContent('between the first and last exam');
    setValue('Exam date', '2027-05-18');
    await user.click(screen.getByRole('button', { name: 'Save exam' }));

    await user.click(await screen.findByRole('button', { name: /Biology.*3:45 pm/ }));
    setValue('Paper', 'Listening');
    await user.click(screen.getByRole('button', { name: 'Save exam' }));
    expect(await screen.findByText('Listening')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Biology.*3:45 pm/ }));
    await user.click(screen.getByRole('button', { name: 'Delete exam' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Biology.*3:45 pm/ })).toBeNull());
  });

  it('takes an exam’s subject, unit and topic from the Resource Hub, and shows them', async () => {
    const user = await open();
    const pick = async (label: string, name: string) =>
      user.selectOptions(await screen.findByLabelText(label), await screen.findByRole('option', { name }));
    await user.click(screen.getByRole('button', { name: 'Add an exam on Wednesday 19 May' }));
    await screen.findByRole('option', { name: 'Mathematics' });
    const names = within(screen.getByRole('combobox', { name: 'Subject' })).getAllByRole('option').map((option) => option.textContent);
    expect(names).toEqual(['Choose a subject', 'Mathematics', 'Biology']);

    await pick('Subject', 'Mathematics');
    await pick('Unit it covers', 'Algebra');
    await pick('Topic it covers', 'Quadratic equations');
    setValue('Paper', 'Paper 2');
    await user.click(screen.getByRole('button', { name: 'Save exam' }));
    const card = await screen.findByRole('button', { name: /Quadratic equations/ });
    expect(card).toHaveTextContent('Mathematics');
    expect(card).toHaveTextContent('Paper 2');

    await user.click(card);
    await screen.findByRole('option', { name: 'Linear equations' });
    expect(screen.getByRole('combobox', { name: 'Subject' })).toHaveValue('Mathematics');
    expect(screen.getByLabelText('Unit it covers')).toHaveValue('Algebra');
    expect(screen.getByLabelText('Topic it covers')).toHaveValue('Quadratic equations');
  });

  it('keeps the subject of an exam saved before there was a list', async () => {
    server.use(http.get(api('/api/exam-plans'), () => HttpResponse.json({
      plans: [{ id: 'plan_gcse', name: 'Final GCSE Exams', startDate: '2027-05-10', endDate: '2027-06-18', exams: [
        { id: 'old', subject: 'Ancient Runes', paper: '', date: '2027-05-18', startTime: '09:00', durationMinutes: 60 },
      ], keyStage: 'KS4' }],
      access: 'everyone',
    })));
    const user = await open();
    await user.click(screen.getByRole('button', { name: /Ancient Runes/ }));
    await screen.findByRole('option', { name: 'Mathematics' });
    expect(screen.getByRole('combobox', { name: 'Subject' })).toHaveValue('Ancient Runes');
  });

  it('says so when the hub cannot be reached, and offers another go', async () => {
    server.use(http.get(api('/api/curriculum/subjects'), () => HttpResponse.json({ code: 'ENGINE_UNAVAILABLE', message: 'no' }, { status: 503 }), { once: true }));
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Add an exam on Wednesday 19 May' }));
    expect(await screen.findByText('We could not load your subjects and topics.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Subject' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save exam' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a subject.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('option', { name: 'Biology' })).toBeInTheDocument();
    expect(screen.queryByText('We could not load your subjects and topics.')).toBeNull();
  });

  it('says why the server refused, and keeps what was typed', async () => {
    const user = await open();
    server.use(
      http.put(api('/api/exam-plans/:id'), () =>
        HttpResponse.json({ code: 'EXAM_PLAN_EXAMS_OUTSIDE', message: 'Some of your exams are outside those dates.' }, { status: 409 })),
    );
    await user.click(screen.getByRole('button', { name: 'Edit plan' }));
    setValue('First exam date', '2027-05-12');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('outside those dates');
    expect(screen.getByLabelText('First exam date')).toHaveValue('2027-05-12');
  });
});

describe('connected to the Revision Planner', () => {
  it('shows what was planned here in these weeks, and follows it as it changes', async () => {
    addRevisionPlan({ date: '2027-05-12', time: '10:00', subject: 'English Literature', topic: 'Macbeth quotes', duration: 90, type: 'other', source: 'exam-plan' });
    addRevisionPlan({ date: '2027-04-01', time: '10:00', subject: 'History', topic: 'Before the plan', duration: 30, type: 'other', source: 'exam-plan' });
    const user = await open();
    expect(screen.getAllByText('1 revision session')).toHaveLength(1);

    act(() => {
      addRevisionPlan({ date: '2027-05-12', time: '14:00', subject: 'Maths', topic: 'Algebra', duration: 30, type: 'other', source: 'exam-plan' });
    });
    await user.click(screen.getByRole('button', { name: '2 revision sessions' }));
    expect(screen.getByRole('heading', { name: 'Wednesday 12 May' })).toBeInTheDocument();
    expect(screen.getByText('Macbeth quotes')).toBeInTheDocument();
    expect(screen.getByText('Algebra')).toBeInTheDocument();
  });

  it('adds, ticks and deletes a session on the Revision Planner itself', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Open Monday 10 May' }));
    await user.click(screen.getByRole('button', { name: 'Add revision at 4:00 pm' }));
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Subject' }), await screen.findByRole('option', { name: 'Biology' }));
    await user.selectOptions(await screen.findByLabelText('Unit'), await screen.findByRole('option', { name: 'Genetics' }));
    await user.selectOptions(await screen.findByLabelText('Topic'), await screen.findByRole('option', { name: 'Inheritance' }));
    await user.click(screen.getByRole('button', { name: 'Save revision' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getRevisionPlans()).toEqual([
      expect.objectContaining({ date: '2027-05-10', time: '16:00', subject: 'Biology', unitName: 'Genetics', topic: 'Inheritance', topicId: '', unitId: '', duration: 60, type: 'other', completed: false, source: 'exam-plan' }),
    ]);
    expect(screen.getByText('1 exam · 1 revision session')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Inheritance/ }));
    await user.click(screen.getByRole('button', { name: 'Mark as done' }));
    expect((getRevisionPlans() as Array<{ completed: boolean }>)[0]!.completed).toBe(true);
    expect(screen.getByText(/That is all your revision for Monday 10 May/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Revision done' })).toHaveAttribute('aria-valuenow', '100');

    await user.click(screen.getByRole('button', { name: /Inheritance/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(getRevisionPlans()).toEqual([]);
  });

  it('leaves out homework and what the profile planner or Skill Quest added (#1230)', async () => {
    addRevisionPlan({ date: '2027-05-12', time: '10:00', subject: 'Maths', topic: 'Surds', duration: 30, type: 'skillquest', topicId: 't1', unitId: 'u1' });
    addRevisionPlan({ date: '2027-05-12', time: '12:00', subject: 'Biology', topic: 'Profile notes', duration: 30, type: 'other', activity: 'Learn' });
    addRevisionPlan({ date: '2027-05-12', time: '14:00', subject: 'Maths', topic: 'Algebra', duration: 30, type: 'other', source: 'exam-plan' });
    await open();
    expect(screen.getAllByText('1 revision session')).toHaveLength(1);
    expect(screen.queryByText('Surds')).toBeNull();
    expect(screen.queryByText('Profile notes')).toBeNull();
    expect(screen.queryByText(/Homework/)).toBeNull();
  });
});

describe('what to revise, from the Resource Hub', () => {
  const subject = () => screen.getByRole('combobox', { name: 'Subject' });
  const optionsOf = (element: HTMLElement) => within(element).getAllByRole('option').map((option) => option.textContent);
  const choose = async (user: ReturnType<typeof userEvent.setup>, label: string, name: string) =>
    user.selectOptions(await screen.findByLabelText(label), await screen.findByRole('option', { name }));
  const addOn = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Open Wednesday 12 May' }));
    await user.click(screen.getByRole('button', { name: 'Add revision at 4:00 pm' }));
  };
  const saved = () => getRevisionPlans() as Array<Record<string, unknown>>;

  it('offers the hub’s subjects for the key stage and no others, with nothing to type', async () => {
    const user = await open();
    await addOn(user);
    await screen.findByRole('option', { name: 'Biology' });
    // The plan has exams in English, Chemistry, History, Physics and Geography.
    expect(optionsOf(subject())).toEqual(['Choose a subject', 'Mathematics', 'Biology']);
    expect(screen.getByText('GCSE subjects')).toBeInTheDocument();
    expect(screen.queryByLabelText('Key stage')).toBeNull();
    expect(screen.queryByLabelText('What will you revise?')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save revision' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a subject.');
  });

  it('asks for the units of that key stage only, and starts again when the subject changes', async () => {
    const user = await open();
    await addOn(user);
    await choose(user, 'Subject', 'Mathematics');
    await screen.findByRole('option', { name: 'Algebra' });
    expect(optionsOf(screen.getByLabelText('Unit'))).toEqual(['All of Mathematics', 'Algebra']);
    await choose(user, 'Unit', 'Algebra');
    await screen.findByRole('option', { name: 'Quadratic equations' });
    expect(optionsOf(screen.getByLabelText('Topic'))).toEqual(['The whole unit', 'Quadratic equations', 'Linear equations']);

    await choose(user, 'Subject', 'Biology');
    expect(screen.queryByLabelText('Topic')).toBeNull();
    expect(await screen.findByRole('option', { name: 'Genetics' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Algebra' })).toBeNull();
  });

  it('saves a whole unit by its name, and opens it again as the whole unit', async () => {
    const user = await open();
    await addOn(user);
    await choose(user, 'Subject', 'Mathematics');
    await choose(user, 'Unit', 'Algebra');
    await user.click(screen.getByRole('button', { name: 'Save revision' }));
    await waitFor(() => expect(saved()).toEqual([expect.objectContaining({ subject: 'Mathematics', unitName: 'Algebra', topic: 'Algebra' })]));

    await user.click(screen.getByRole('button', { name: /Algebra/ }));
    await screen.findByRole('option', { name: 'Quadratic equations' });
    expect(subject()).toHaveValue('Mathematics');
    expect(screen.getByLabelText('Unit')).toHaveValue('Algebra');
    expect(screen.getByLabelText('Topic')).toHaveValue('');
  });

  it('keeps what a session already says when only its time changes', async () => {
    addRevisionPlan({ date: '2027-05-12', time: '10:00', subject: 'Biology', topic: 'My own notes', duration: 30, type: 'other', source: 'exam-plan' });
    addRevisionPlan({ date: '2027-05-12', time: '12:00', subject: 'Latin', topic: 'Verbs', duration: 30, type: 'other', source: 'exam-plan' });
    const user = await open();
    await user.click(screen.getByRole('button', { name: '2 revision sessions' }));
    for (const name of ['My own notes', 'Verbs']) {
      await user.click(screen.getByRole('button', { name: new RegExp(name) }));
      await waitFor(() => expect(within(subject()).getByRole('option', { name: 'Mathematics' })).toBeInTheDocument());
      setValue('Start time', '17:00');
      await user.click(screen.getByRole('button', { name: 'Save revision' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(saved()).toEqual([
      expect.objectContaining({ subject: 'Biology', topic: 'My own notes', time: '17:00' }),
      expect.objectContaining({ subject: 'Latin', topic: 'Verbs', time: '17:00' }),
    ]);
  });

  it('asks for the key stage once when no device knows it, and keeps the answer on the plan', async () => {
    updateProfile({ keyStage: '', yearGroupName: '' });
    const user = await open();
    await addOn(user);
    await choose(user, 'Key stage', 'GCSE');
    await choose(user, 'Subject', 'Biology');
    await user.click(screen.getByRole('button', { name: 'Save revision' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Add revision at 6:00 pm' }));
    expect(await screen.findByRole('option', { name: 'Biology' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Key stage')).toBeNull();
  });

  it('offers the plan’s subjects on a device that does not know the learner’s year', async () => {
    // The phone: nothing in its profile, but the plan already says GCSE.
    updateProfile({ keyStage: '', yearGroupName: '' });
    server.use(http.get(api('/api/exam-plans'), () => HttpResponse.json({
      plans: [{ id: 'plan_gcse', name: 'Final GCSE Exams', startDate: '2027-05-10', endDate: '2027-06-18', keyStage: 'KS4', exams: [] }],
      access: 'everyone',
    })));
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Add exam' }));
    expect(await screen.findByText('GCSE subjects')).toBeInTheDocument();
    expect(screen.queryByLabelText('Key stage')).toBeNull();
  });

  it('gives a plan the key stage this device knows, and lets Edit plan change it', async () => {
    const puts: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PUT' && request.url.endsWith('/key-stage')) void request.clone().json().then((body) => puts.push(body));
    });
    const user = await open();
    await waitFor(() => expect(puts).toEqual([{ keyStage: 'KS4' }]));
    server.events.removeAllListeners();

    await user.click(screen.getByRole('button', { name: 'Edit plan' }));
    expect(screen.getByLabelText('Key stage')).toHaveValue('KS4');
    await user.selectOptions(screen.getByLabelText('Key stage'), 'KS3');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Add exam' }));
    expect(await screen.findByText('KS3 subjects')).toBeInTheDocument();
  });

  it('says when the hub has nothing for the key stage', async () => {
    server.use(http.get(api('/api/curriculum/subjects'), () => HttpResponse.json([])));
    const user = await open();
    await addOn(user);
    expect(await screen.findByText('There are no GCSE subjects yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('who sees it', () => {
  it('is open to every student, whatever their year', async () => {
    updateProfile({ keyStage: 'KS2', yearGroupName: 'Year 4' });
    await open();
    expect(screen.getByRole('button', { name: 'Create exam plan' })).toBeInTheDocument();
  });

  it('is for Years 10 to 13 once the server says so', async () => {
    server.use(http.get(api('/api/exam-plans'), () => HttpResponse.json({ plans: [], access: 'exam-years' })));
    updateProfile({ keyStage: 'KS3', yearGroupName: 'Year 8' });
    render(<MemoryRouter><ExamPlannerPage /></MemoryRouter>);
    expect(await screen.findByText('My Exam Planner is for Years 10 to 13')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create exam plan' })).toBeNull();
    cleanup();
    updateProfile({ keyStage: 'GCSE', yearGroupName: 'Year 10' });
    render(<MemoryRouter><ExamPlannerPage /></MemoryRouter>);
    expect(await screen.findByText('Make your first exam plan')).toBeInTheDocument();
  });

  it('asks a visitor to log in, and tells a teacher it is for students', () => {
    session.value = { status: 'anonymous', user: null };
    const { unmount } = render(<MemoryRouter><ExamPlannerPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    unmount();
    session.value = { status: 'authenticated', user: { id: 't1', role: 'teacher' } };
    render(<MemoryRouter><ExamPlannerPage /></MemoryRouter>);
    expect(screen.getByText('My Exam Planner is for students')).toBeInTheDocument();
  });

  it('offers another go when the plans do not load', async () => {
    server.use(http.get(api('/api/exam-plans'), () => HttpResponse.json({ code: 'INTERNAL_ERROR', message: 'no' }, { status: 500 }), { once: true }));
    const user = userEvent.setup();
    render(<MemoryRouter><ExamPlannerPage /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Final GCSE Exams' })).toBeInTheDocument();
  });

  it('opens on the plan that is on now, else the next, else the last', () => {
    const plan = (id: string, startDate: string, endDate: string) => ({ id, name: id, startDate, endDate, exams: [] });
    const plans = [plan('jan', '2027-01-11', '2027-01-22'), plan('may', '2027-05-10', '2027-06-18')];
    expect(openingPlan(plans, '2027-01-15')!.id).toBe('jan');
    expect(openingPlan(plans, '2027-02-01')!.id).toBe('may');
    expect(openingPlan(plans, '2027-09-01')!.id).toBe('may');
    expect(openingPlan([], '2027-09-01')).toBeUndefined();
  });
});
