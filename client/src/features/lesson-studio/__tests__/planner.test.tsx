/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockClass, mockLesson, mockPlan, mockShape, mockSlot, mockState, resetLessonStudioMocks } from '../mock/handlers';
import { MAX_PART_WORDS, addSection, breakdownOf, fromLines, goalProblem, startTimes, timingNote, totalMinutes } from '../plannerLib';
import { renderStudio } from './helpers';

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Samina Haq' } }),
}));

// Wednesday 9 December 2026, 10:30 in London. Only Date is faked, so user events and autosave run.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:30:00Z'));
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  resetLessonStudioMocks();
});

afterEach(() => {
  cleanup();
});

const seedClass = () => {
  const item = mockClass(
    { name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9', duration: 50, needs: ['EAL'], attainment: 'mixed', curriculumName: 'US Common Core State Standards' },
    {},
  );
  mockState.classes = [item];
  return item;
};

const stored = (id: string) => mockState.lessons.find((lesson) => lesson.id === id);

describe('Lesson planner: starting', () => {
  it('asks for a class first when there is none', async () => {
    renderStudio('/lesson-studio/plan');
    expect(await screen.findByText('Add a class first')).toBeInTheDocument();
  });

  it('starts a draft for the chosen class, with its length and a Starter, Main and Plenary', async () => {
    seedClass();
    const { user } = renderStudio('/lesson-studio/plan');
    await user.click(await screen.findByRole('button', { name: /9X Maths/ }));
    expect(await screen.findByRole('heading', { name: 'Plan a lesson' })).toBeInTheDocument();
    expect(screen.getByLabelText('Lesson length (minutes)')).toHaveValue(50);
    expect(screen.getByRole('list', { name: 'From the class profile' })).toHaveTextContent('EAL');
    expect(mockState.lessons).toHaveLength(1);
    expect(mockState.lessons[0].sections.map((section) => section.phase)).toEqual(['starter', 'main', 'plenary']);
  });
});

describe('Lesson planner: Class & Goal', () => {
  it('suggests goals once there is a topic, saves as the teacher types, and checks before moving on', async () => {
    const cls = seedClass();
    const lesson = mockLesson({ classId: cls.id });
    mockState.lessons = [lesson];
    const { user } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);

    const suggest = await screen.findByRole('button', { name: 'Get a suggestion' });
    expect(suggest).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next: Shape the Lesson' }));
    expect(screen.getByText('Add the topic for this lesson.')).toBeInTheDocument();

    await user.type(screen.getByRole('combobox', { name: /^Topic/ }), 'Equivalent fractions{Enter}');
    await user.click(screen.getByRole('button', { name: 'Get a suggestion' }));
    const goals = await screen.findByRole('list', { name: 'Suggested learning goals' });
    expect(within(goals).getAllByRole('listitem')).toHaveLength(3);
    await user.click(within(goals).getAllByRole('button', { name: 'Use this' })[1]);
    expect(screen.getByLabelText(/^Learning goal/)).toHaveValue('Find equivalent fractions by scaling');

    // Standards the AI suggests are marked, and only join the teacher's own once they add them.
    expect(screen.getByText(/AI-suggested/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /I’ve checked it/ }));
    expect(screen.getByLabelText('Your standards (optional)')).toHaveValue('Y5 Recognise equivalent fractions');

    await waitFor(() => expect(stored(lesson.id)?.goal).toBe('Find equivalent fractions by scaling'), { timeout: 3000 });
    expect(stored(lesson.id)?.topic).toBe('Equivalent fractions');
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next: Shape the Lesson' }));
    expect(await screen.findByRole('heading', { name: 'Lesson structure' })).toBeInTheDocument();
  });
});

describe('Lesson planner: unit and topic', () => {
  const ukClass = () => {
    const item = mockClass({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9', keyStage: 'KS3', curriculumName: 'National Curriculum (England)' }, {});
    mockState.classes = [item];
    return item;
  };

  it('picks a curriculum unit and topic, or takes the teacher’s own', async () => {
    const cls = ukClass();
    // Its own id: an earlier test's late autosave must not land on this lesson.
    const lesson = { ...mockLesson({ classId: cls.id }), id: 'lesson-unit-topic' };
    mockState.lessons = [lesson];
    const { user } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);

    const unit = await screen.findByRole('combobox', { name: /^Unit/ }, { timeout: 5000 });
    await user.click(unit);
    await user.click(await screen.findByRole('option', { name: 'Number' }));
    const topic = screen.getByRole('combobox', { name: /^Topic/ });
    await user.click(topic);
    await user.click(await screen.findByRole('option', { name: 'Fractions' }));
    await waitFor(() => expect(stored(lesson.id)).toMatchObject({ unit: 'Number', hubUnitId: 87, topic: 'Fractions', hubTopicId: 201 }), { timeout: 3000 });

    // A unit of the teacher's own: the curriculum topic goes with the old unit; a typed one is kept.
    await user.clear(unit);
    await user.type(unit, 'Picasso project{Enter}');
    expect(topic).toHaveValue('');
    await user.type(topic, 'Cubist portraits{Enter}');
    await waitFor(
      () => expect(stored(lesson.id)).toMatchObject({ unit: 'Picasso project', hubUnitId: null, topic: 'Cubist portraits', hubTopicId: null }),
      { timeout: 3000 },
    );
  });
});

describe('Lesson planner: Shape and Review', () => {
  const ready = () => {
    const cls = seedClass();
    const lesson = mockLesson({ classId: cls.id, topic: 'Equivalent fractions', goal: 'Find equivalent fractions', step: 2 });
    mockState.lessons = [lesson];
    return lesson;
  };

  it('shapes the lesson, creates it, and shows the checked lesson in tabs', async () => {
    const lesson = ready();
    const { user } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);
    expect(await screen.findByRole('heading', { name: 'Lesson structure' })).toBeInTheDocument();
    expect(screen.getByText('Fills the 50-minute lesson.')).toBeInTheDocument();

    await user.click(within(screen.getByRole('group', { name: 'Resources' })).getByRole('button', { name: 'Mini whiteboards' }));
    await user.click(screen.getByRole('button', { name: 'Shape my lesson' }));
    expect(await screen.findByText('Suggestions to strengthen it')).toBeInTheDocument();
    expect(stored(lesson.id)?.resources).toEqual(['Mini whiteboards']);

    await user.click(screen.getByRole('button', { name: 'Next: Create my lesson' }));
    expect(await screen.findByRole('tablist', { name: 'Lesson sections' })).toBeInTheDocument();
    expect(screen.getByText('Checked before you saw it')).toBeInTheDocument();
    expect(screen.getByText(/made 1 correction/)).toBeInTheDocument();
    expect(screen.getByText('Learning objectives')).toBeInTheDocument();
    // #1302: the main part chunk by chunk, with every part of a chunk labelled.
    const chunks = screen.getByRole('list', { name: 'Timed chunks' });
    const first = within(chunks).getAllByRole('listitem')[0];
    expect(first).toHaveTextContent(/^\d+–\d+ min/);
    expect(first).toHaveTextContent('Model on the fraction wall');
    for (const label of ['Teacher', 'Pupils', 'Modelling', 'Questions', 'Check', 'Support', 'Extension', 'TA', 'If pupils struggle or finish early']) {
      expect(within(first).getByText(label, { selector: 'dt' })).toBeInTheDocument();
    }
    expect(within(first).getByText('Expected: No, they are the same length.')).toBeInTheDocument();
    expect(within(first).getByText('EAL')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recommendations to check' })).toBeInTheDocument();
    expect(screen.getByText(/Print a fraction wall for each pair/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Teacher Script' }));
    expect(screen.getByText('Script for Starter')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Assessment' }));
    expect(screen.getByText('Answer: 2')).toBeInTheDocument();
  });

  it('asks how much detail a main part needs, saves it, and shapes it in timed chunks (#1269)', async () => {
    const lesson = ready();
    const { user } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);
    const detail = await screen.findByRole('group', { name: 'Detail for this part' });
    // Only the main part asks; its defaults are shown, not hidden.
    expect(screen.getAllByRole('group', { name: 'Detail for this part' })).toHaveLength(1);
    // #1302: a target, not a floor; blank means the full detail the part needs.
    const words = within(detail).getByLabelText('Length (words)');
    expect(words).toHaveAttribute('placeholder', 'Full detail');
    expect(words).toHaveAttribute('max', '5000');
    const breakdown = within(detail).getByLabelText('Timed breakdown');
    expect(breakdown).toHaveValue('every-10');

    await user.type(words, '300');
    await user.selectOptions(breakdown, 'every-5');
    await waitFor(() => expect(stored(lesson.id)?.sections[1]).toMatchObject({ phase: 'main', words: 300, breakdown: 'every-5' }));

    await user.click(screen.getByRole('button', { name: 'Shape my lesson' }));
    // One row per 5-minute chunk of the main part, each with its time in bold.
    const times = await screen.findAllByText(/^\d+–\d+ min$/);
    expect(times.length).toBeGreaterThan(3);
    expect(times[0].tagName).toBe('STRONG');
    expect(times[0].closest('li')).toHaveTextContent(/the teacher models/);
  });

  it('rewrites one section and edits another without touching the rest', async () => {
    const lesson = ready();
    mockState.lessons = [{ ...lesson, step: 3, shape: mockShape(lesson), plan: mockPlan(lesson), hasPlan: true }];
    const { user } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);

    await user.click(await screen.findByRole('tab', { name: 'Assessment' }));
    await user.click(screen.getByRole('button', { name: 'Regenerate' }));
    await user.type(screen.getByLabelText(/What should change in Assessment/), 'Harder');
    await user.click(screen.getByRole('button', { name: 'Rewrite Assessment' }));
    expect(await screen.findByText('A harder exit ticket')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Lesson Overview' }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const title = screen.getByLabelText('Lesson title');
    await user.clear(title);
    await user.type(title, 'Fractions that match');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('heading', { name: 'Fractions that match' })).toBeInTheDocument();
    await waitFor(() => expect(stored(lesson.id)?.plan?.overview.title).toBe('Fractions that match'), { timeout: 3000 });
    expect(stored(lesson.id)?.plan?.assessment.exitTicket).toBe('A harder exit ticket');
  });

  it('marks the lesson ready, then teaches it part by part and marks it taught', async () => {
    const lesson = ready();
    mockState.lessons = [{ ...lesson, step: 3, shape: mockShape(lesson), plan: mockPlan(lesson), hasPlan: true }];
    const { user, unmount } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);

    await user.click(await screen.findByRole('button', { name: 'Mark ready to teach' }));
    await waitFor(() => expect(stored(lesson.id)?.status).toBe('ready'), { timeout: 3000 });

    // The lesson page has no Teach view button (#1316); the timetable opens it with ?teach=1.
    expect(screen.queryByRole('button', { name: 'Teach view' })).not.toBeInTheDocument();
    unmount();
    renderStudio(`/lesson-studio/lessons/${lesson.id}/plan?teach=1`);
    const teach = await screen.findByRole('region', { name: 'Teach view' });
    expect(within(teach).getByText('Find equivalent fractions')).toBeInTheDocument();
    expect(within(teach).getByRole('button', { name: 'Previous part' })).toBeDisabled();
    // The starter has no chunks; the current part's chunks show as the teacher reaches it.
    expect(within(teach).queryByRole('list', { name: 'Timed chunks' })).not.toBeInTheDocument();
    await user.click(within(teach).getByRole('button', { name: 'Next part' }));
    expect(within(teach).getByText('Script for Main activities')).toBeInTheDocument();
    const chunks = within(teach).getByRole('list', { name: 'Timed chunks' });
    expect(within(chunks).getAllByText(/^\d+–\d+ min$/)).toHaveLength(2);
    expect(within(chunks).getAllByText('You', { selector: 'dt' })).toHaveLength(2);
    expect(within(chunks).getByText('Sits with the EAL group for the first bar.')).toBeInTheDocument();
    await user.click(within(teach).getByRole('button', { name: 'Mark as taught' }));
    await waitFor(() => expect(stored(lesson.id)?.status).toBe('taught'), { timeout: 3000 });
  });
});

describe('Lessons across the studio', () => {
  it('offers Plan lesson on an unplanned timetable block and Continue planning on a draft', async () => {
    const cls = seedClass();
    const slot = mockSlot({ kind: 'lesson', classId: cls.id, day: 3, start: '09:00', end: '09:50' });
    mockState.slots = [slot];
    const { user } = renderStudio('/lesson-studio/timetable');
    const table = await screen.findByRole('table', { name: 'Week timetable' });
    await user.click(within(table).getByRole('button', { name: /9X Maths/ }));
    const panel = screen.getByRole('region', { name: 'Selected block' });
    expect(within(panel).getByRole('link', { name: 'Plan lesson' })).toHaveAttribute(
      'href',
      `/lesson-studio/plan?classId=${cls.id}&slotId=${slot.id}&date=2026-12-09`,
    );
    cleanup();

    mockState.lessons = [mockLesson({ classId: cls.id, slotId: slot.id, date: '2026-12-09', topic: 'Ratio' })];
    const again = renderStudio('/lesson-studio/timetable');
    const week = await screen.findByRole('table', { name: 'Week timetable' });
    await again.user.click(within(week).getByRole('button', { name: /9X Maths/ }));
    expect(within(screen.getByRole('region', { name: 'Selected block' })).getByRole('link', { name: 'Continue planning' })).toHaveAttribute(
      'href',
      `/lesson-studio/lessons/${mockState.lessons[0].id}/plan`,
    );
  });

  it('lists a class’s lessons in its Lesson History, with Plan a lesson', async () => {
    const cls = seedClass();
    mockState.lessons = [mockLesson({ classId: cls.id, topic: 'Ratio', status: 'ready' })];
    const { user } = renderStudio(`/lesson-studio/classes/${cls.id}`);
    expect(await screen.findByRole('link', { name: 'Plan a lesson' })).toHaveAttribute('href', `/lesson-studio/plan?classId=${cls.id}`);
    await user.click(screen.getByRole('tab', { name: /Lesson History/ }));
    expect(await screen.findByRole('link', { name: 'Ratio' })).toHaveAttribute('href', `/lesson-studio/lessons/${mockState.lessons[0].id}/plan`);
  });
});

describe('planner helpers', () => {
  it('adds up timings and says what is left or over', () => {
    const sections = mockLesson({ classId: 'c', duration: 60 }).sections;
    expect(totalMinutes(sections)).toBe(60);
    expect(timingNote(sections, 60)).toBe('');
    expect(timingNote(sections, 70)).toBe('10 min left to plan');
    expect(timingNote(sections, 50)).toBe('10 min over the lesson');
  });

  it('adds an activity before the plenary without changing the total', () => {
    const sections = mockLesson({ classId: 'c', duration: 60 }).sections;
    const next = addSection(sections);
    expect(next.map((section) => section.phase)).toEqual(['starter', 'main', 'main', 'plenary']);
    expect(totalMinutes(next)).toBe(60);
  });

  it('gives a long main part 10-minute chunks unless the teacher says otherwise, and lets them ask for up to 5,000 words', () => {
    const [starter, main] = mockLesson({ classId: 'c', duration: 60 }).sections;
    expect([breakdownOf(main), breakdownOf(starter)]).toEqual(['every-10', 'none']);
    expect(breakdownOf({ ...main, breakdown: 'minute' })).toBe('minute');
    expect(MAX_PART_WORDS).toBe(5000);
  });

  it('checks step 1 and splits lines', () => {
    expect(goalProblem({ topic: '', goal: '', duration: 60 })).toBe('Add the topic for this lesson.');
    expect(goalProblem({ topic: 'Ratio', goal: 'x', duration: 60 })).toBe('Write a learning goal, or get a suggestion.');
    expect(goalProblem({ topic: 'Ratio', goal: 'Share in a ratio', duration: 60 })).toBe('');
    expect(fromLines(' a \n\n b ')).toEqual(['a', 'b']);
    const lesson = mockLesson({ classId: 'c', duration: 60 });
    expect(startTimes(mockPlan(lesson))).toEqual([0, 10, 50]);
  });
});
