/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockClass, mockLesson, mockPlan, mockState, resetLessonStudioMocks } from '../mock/handlers';
import { lessonDate, lessonFilename, NO_FILTERS, sortLessons, tabCounts, visibleLessons } from '../myLessonsLib';
import type { LessonView } from '../types';
import { renderStudio } from './helpers';

// The Word file is drawn by docx-preview in the browser; here it draws a stand-in page (#1303).
vi.mock('docx-preview', () => ({
  renderAsync: async (file: Blob, target: HTMLElement) => {
    const page = document.createElement('section');
    page.textContent = `Word page (${file.size} bytes)`;
    target.append(page);
  },
}));

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Jordan Patel' } }),
}));

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:30:00Z'));
});

afterAll(() => {
  vi.useRealTimers();
});

afterEach(() => {
  cleanup();
});

/** A lesson with a written plan, the way the planner leaves it. */
function planned(input: Partial<LessonView> & { classId: string; topic: string }): LessonView {
  const lesson = mockLesson(input);
  const plan = mockPlan(lesson);
  return { ...lesson, plan, hasPlan: true, title: plan.overview.title };
}

let maths: string;
let science: string;

beforeEach(() => {
  resetLessonStudioMocks();
  const nine = mockClass({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9', duration: 50 }, { id: 'class-9x' });
  const eight = mockClass({ name: '8Y Science', subject: 'Science', yearGroup: 'Year 8', duration: 60 }, { id: 'class-8y' });
  mockState.classes = [nine, eight];
  maths = nine.id;
  science = eight.id;
  mockState.lessons = [
    planned({ classId: maths, topic: 'Equivalent fractions', status: 'ready', favourite: true, date: '2026-12-09', updatedAt: '2026-12-08T09:00:00.000Z' }),
    mockLesson({ classId: maths, topic: 'Ratio and proportion', title: 'Ratio and proportion', updatedAt: '2026-12-09T08:00:00.000Z' }),
    planned({ classId: science, topic: 'Forces', status: 'taught', date: '2026-12-02', updatedAt: '2026-12-03T09:00:00.000Z' }),
    mockLesson({ classId: maths, topic: 'Old lesson', title: 'Old lesson', archived: true, updatedAt: '2026-11-01T09:00:00.000Z' }),
  ];
});

/** A tab's accessible name is its label then its count, e.g. "Drafts(2)". */
const tabName = (label: string, count: number) => new RegExp(`^${label}\\s*\\(${count}\\)$`);
const rows = () => within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('listitem');
const titles = () => rows().map((row) => within(row).getAllByRole('link')[0].textContent);
const rowFor = (title: string) => rows().find((row) => within(row).queryByRole('link', { name: title })) as HTMLElement;

async function openMenu(user: ReturnType<typeof renderStudio>['user'], title: string) {
  await user.click(within(rowFor(title)).getByRole('button', { name: `More actions for ${title}` }));
  return screen.getByRole('menu', { name: `More actions for ${title}` });
}

describe('My Lessons: finding lessons', () => {
  it('lists live lessons newest first, with counts on every tab', async () => {
    renderStudio('/lesson-studio/lessons');
    expect(await screen.findByRole('heading', { name: 'My Lessons' })).toBeInTheDocument();
    await waitFor(() => expect(titles()).toEqual(['Ratio and proportion', 'Equivalent fractions', 'Forces']));
    const tabs = screen.getByRole('tablist', { name: 'Lessons by status' });
    expect(within(tabs).getByRole('tab', { name: tabName('All', 3) })).toHaveAttribute('aria-selected', 'true');
    for (const label of ['Drafts', 'Ready to Teach', 'Taught', 'Favourites', 'Archived']) {
      expect(within(tabs).getByRole('tab', { name: tabName(label, 1) })).toBeInTheDocument();
    }
    const fractions = rowFor('Equivalent fractions');
    expect(within(fractions).getByText('9X Maths')).toBeInTheDocument();
    expect(within(fractions).getByText('Wed 9 Dec')).toBeInTheDocument();
    expect(within(fractions).getByText('Ready')).toBeInTheDocument();
    expect(within(rowFor('Ratio and proportion')).getByText('Not scheduled')).toBeInTheDocument();
  });

  it('switches tabs, filters, searches and sorts', async () => {
    const { user } = renderStudio('/lesson-studio/lessons');
    await waitFor(() => expect(titles()).toHaveLength(3));

    await user.click(screen.getByRole('tab', { name: /^Drafts/ }));
    expect(titles()).toEqual(['Ratio and proportion']);
    await user.click(screen.getByRole('tab', { name: /^Favourites/ }));
    expect(titles()).toEqual(['Equivalent fractions']);
    await user.click(screen.getByRole('tab', { name: /^Archived/ }));
    expect(titles()).toEqual(['Old lesson']);
    await user.click(screen.getByRole('tab', { name: /^All/ }));

    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject' }), 'Science');
    expect(titles()).toEqual(['Forces']);
    expect(screen.getByRole('tab', { name: tabName('Drafts', 0) })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Subject' }), '');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Class' }), '9X Maths');
    expect(titles()).toEqual(['Ratio and proportion', 'Equivalent fractions']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Class' }), '');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Title A–Z');
    expect(titles()).toEqual(['Equivalent fractions', 'Forces', 'Ratio and proportion']);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'Lesson date');
    expect(titles()).toEqual(['Equivalent fractions', 'Forces', 'Ratio and proportion']);

    await user.type(screen.getByRole('searchbox', { name: 'Search lessons' }), 'nothing like this');
    expect(screen.getByText('No lessons match these filters')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(titles()).toHaveLength(3);
  });

  it('invites a first lesson when there are none', async () => {
    mockState.lessons = [];
    renderStudio('/lesson-studio/lessons');
    expect(await screen.findByText('No lessons yet')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Plan a lesson' });
    expect(links.every((link) => link.getAttribute('href') === '/lesson-studio/plan')).toBe(true);
  });

  it('is in the studio navigation', async () => {
    renderStudio('/lesson-studio/lessons');
    const nav = await screen.findByRole('navigation', { name: 'LessonStudio pages' });
    expect(within(nav).getByRole('link', { name: 'My Lessons' })).toHaveAttribute('href', '/lesson-studio/lessons');
  });
});

describe('My Lessons: the row menu', () => {
  it('offers the actions the lesson can take', async () => {
    const { user } = renderStudio('/lesson-studio/lessons');
    await waitFor(() => expect(titles()).toHaveLength(3));
    const full = await openMenu(user, 'Equivalent fractions');
    expect(within(full).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Edit',
      'Duplicate',
      'Adapt for another class',
      'Template view',
      'Download',
      'Record teaching feedback',
      'Remove from favourites',
      'Archive',
      'Delete',
    ]);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Adapting and downloading need a written lesson.
    const draft = await openMenu(user, 'Ratio and proportion');
    expect(within(draft).queryByRole('menuitem', { name: 'Adapt for another class' })).not.toBeInTheDocument();
    expect(within(draft).queryByRole('menuitem', { name: 'Download' })).not.toBeInTheDocument();
  });

  it('stars, duplicates, archives and restores', async () => {
    const { user } = renderStudio('/lesson-studio/lessons');
    await waitFor(() => expect(titles()).toHaveLength(3));

    const star = within(rowFor('Forces')).getByRole('button', { name: 'Add Forces to favourites' });
    await user.click(star);
    await waitFor(() => expect(mockState.lessons.find((l) => l.topic === 'Forces')?.favourite).toBe(true));
    expect(within(rowFor('Forces')).getByRole('button', { name: 'Remove Forces from favourites' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('tab', { name: tabName('Favourites', 2) })).toBeInTheDocument();

    await user.click(within(await openMenu(user, 'Equivalent fractions')).getByRole('menuitem', { name: 'Duplicate' }));
    expect(await screen.findByText('“Equivalent fractions (copy)” is in your drafts.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: tabName('Drafts', 2) })).toBeInTheDocument();

    await user.click(within(await openMenu(user, 'Forces')).getByRole('menuitem', { name: 'Archive' }));
    expect(await screen.findByText('“Forces” is archived.')).toBeInTheDocument();
    expect(titles()).not.toContain('Forces');
    await user.click(screen.getByRole('tab', { name: tabName('Archived', 2) }));
    await user.click(within(await openMenu(user, 'Forces')).getByRole('menuitem', { name: 'Restore' }));
    expect(await screen.findByText('“Forces” is back in your lessons.')).toBeInTheDocument();
    expect(mockState.lessons.find((l) => l.topic === 'Forces')?.archived).toBe(false);
  });

  it('deletes only after confirming', async () => {
    const { user } = renderStudio('/lesson-studio/lessons');
    await waitFor(() => expect(titles()).toHaveLength(3));
    await user.click(within(await openMenu(user, 'Ratio and proportion')).getByRole('menuitem', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete this lesson?' });
    expect(dialog).toHaveTextContent('This cannot be undone');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(mockState.lessons).toHaveLength(4);

    await user.click(within(await openMenu(user, 'Ratio and proportion')).getByRole('menuitem', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Delete this lesson?' })).getByRole('button', { name: 'Delete lesson' }));
    expect(await screen.findByText('“Ratio and proportion” is deleted.')).toBeInTheDocument();
    expect(titles()).toEqual(['Equivalent fractions', 'Forces']);
    expect(mockState.lessons).toHaveLength(3);
  });

  it('shows the real Word file in Template view, and downloads that same file only when asked (#1285, #1303)', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:lesson'), revokeObjectURL: vi.fn() });
    const { user } = renderStudio('/lesson-studio/lessons');
    await waitFor(() => expect(titles()).toHaveLength(3));
    await user.click(within(await openMenu(user, 'Equivalent fractions')).getByRole('menuitem', { name: 'Template view' }));
    const dialog = screen.getByRole('dialog', { name: /Template view: Equivalent fractions/ });
    const page = await within(dialog).findByRole('document', { name: 'Equivalent fractions in Detailed Teaching Plan' });
    expect(await within(page).findByText(/Word page/)).toBeInTheDocument();
    expect(within(dialog).getByText(/exactly as it downloads/)).toBeInTheDocument();
    expect(mockState.layouts).toEqual(['detailed']);
    expect(click).not.toHaveBeenCalled();

    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Template' }), 'builtin:quick-daily');
    expect(await within(dialog).findByRole('document', { name: 'Equivalent fractions in Quick Daily Plan' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Download this Word file' }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText(/Saved as equivalent-fractions-2026-12-09\.docx/)).toBeInTheDocument();
    expect(mockState.layouts).toEqual(['detailed', 'quick-daily']);
    click.mockRestore();
  });

  it('gives the lesson page the same actions as My Lessons (#1303)', async () => {
    const lesson = mockState.lessons[0];
    lesson.step = 3;
    const { user } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);
    expect(await screen.findByRole('button', { name: 'Download' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More actions for Equivalent fractions' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Duplicate',
      'Adapt for another class',
      'Record teaching feedback',
      'Remove from favourites',
      'Archive',
      'Delete',
    ]);

    await user.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(await screen.findByText(/is archived\. Find it under Archived in My Lessons\./)).toBeInTheDocument();
    await waitFor(() => expect(mockState.lessons[0].archived).toBe(true));

    await user.click(screen.getByRole('button', { name: 'More actions for Equivalent fractions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(await screen.findByText(/You are now editing “Equivalent fractions/)).toBeInTheDocument();
    expect(mockState.lessons).toHaveLength(5);

    await user.click(screen.getByRole('button', { name: /More actions for/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Delete this lesson?' })).getByRole('button', { name: 'Delete lesson' }));
    expect(await screen.findByRole('heading', { name: 'My Lessons' })).toBeInTheDocument();
    expect(mockState.lessons).toHaveLength(4);
  });

  it('saves the file the teacher wants while planning, and Download opens on it (#1304)', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const names: string[] = [];
    click.mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:lesson'), revokeObjectURL: vi.fn() });
    const lesson = mockState.lessons[0];
    Object.assign(lesson, { step: 1, goal: 'Find equivalent fractions' });
    const { user } = renderStudio(`/lesson-studio/lessons/${lesson.id}/plan`);
    const formats = await screen.findByRole('group', { name: 'Choose the file you want at the end' });
    expect(within(formats).getByRole('radio', { name: /Word document/ })).toBeChecked();
    await user.click(within(formats).getByRole('radio', { name: /PowerPoint slides/ }));
    await waitFor(() => expect(mockState.lessons[0].outputFormat).toBe('pptx'));
    expect(screen.getByRole('link', { name: 'LessonStudio guide' })).toHaveAttribute('href', '/lesson-studio/guide');

    await user.click(screen.getByRole('button', { name: /Review & Teach/ }));
    await user.click(await screen.findByRole('button', { name: 'Download' }));
    const dialog = await screen.findByRole('dialog', { name: 'Download lesson' });
    expect(await within(dialog).findByRole('radio', { name: /PowerPoint slides/ })).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: /LessonStudio slides/ })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Next: check the file' }));
    const check = await screen.findByRole('dialog', { name: 'Check LessonStudio slides' });
    expect(within(check).getByText(/A browser cannot show PowerPoint/)).toBeInTheDocument();
    await user.click(within(check).getByRole('button', { name: 'Download PowerPoint' }));
    expect(await screen.findByText('“Equivalent fractions” downloaded as PowerPoint slides.')).toBeInTheDocument();
    expect(names).toEqual(['equivalent-fractions-2026-12-09.pptx']);

    await user.click(screen.getByRole('button', { name: 'Download' }));
    const again = await screen.findByRole('dialog', { name: 'Download lesson' });
    await user.click(await within(again).findByRole('radio', { name: /^PDF/ }));
    expect(within(again).getByRole('radio', { name: /Detailed Teaching Plan/ })).toBeChecked();
    await user.click(within(again).getByRole('button', { name: 'Next: check the file' }));
    const pdf = await screen.findByRole('dialog', { name: 'Check Detailed Teaching Plan' });
    expect(await within(pdf).findByTitle('Equivalent fractions in Detailed Teaching Plan')).toHaveAttribute('src', 'blob:lesson');
    await user.click(within(pdf).getByRole('button', { name: 'Download PDF' }));
    expect(names.at(-1)).toBe('equivalent-fractions-2026-12-09.pdf');
    expect(mockState.formats).toEqual(['pptx', 'pdf']);
    click.mockRestore();
  });

  it('has a guide for teachers new to LessonStudio (#1304)', async () => {
    renderStudio('/lesson-studio/guide');
    expect(await screen.findByRole('heading', { name: 'LessonStudio guide' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plan a lesson: Class & Goal' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Class Profiles' })).toHaveAttribute('href', '/lesson-studio/classes/new');
    expect(screen.getAllByRole('link', { name: 'Guide' }).length).toBeGreaterThan(0);
  });

  it('adapts a lesson for another class and opens the new draft', async () => {
    const { user } = renderStudio('/lesson-studio/lessons');
    await waitFor(() => expect(titles()).toHaveLength(3));
    await user.click(within(await openMenu(user, 'Equivalent fractions')).getByRole('menuitem', { name: 'Adapt for another class' }));
    const dialog = screen.getByRole('dialog', { name: 'Adapt for another class' });
    const select = within(dialog).getByRole('combobox', { name: 'Adapt it for' });
    expect(within(select).queryByRole('option', { name: /9X Maths/ })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Adapt lesson' }));
    expect(within(dialog).getByText('Choose the class to adapt it for.')).toBeInTheDocument();

    await user.selectOptions(select, science);
    await user.click(within(dialog).getByRole('button', { name: 'Adapt lesson' }));
    expect(await screen.findByRole('heading', { name: 'Equivalent fractions for 8Y Science' })).toBeInTheDocument();
    const adapted = mockState.lessons.at(-1);
    expect(adapted).toMatchObject({ classId: science, status: 'draft', step: 3 });
  });

  it('downloads a written lesson in the default template', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const create = vi.fn(() => 'blob:lesson');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const { user } = renderStudio('/lesson-studio/lessons');
    await waitFor(() => expect(titles()).toHaveLength(3));
    await user.click(within(await openMenu(user, 'Equivalent fractions')).getByRole('menuitem', { name: 'Download' }));
    const dialog = await screen.findByRole('dialog', { name: 'Download lesson' });
    expect(await within(dialog).findByRole('radio', { name: /Detailed Teaching Plan/ })).toBeChecked();
    expect(within(dialog).getByText('Step 1 of 2')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: /Quick Daily Plan/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Next: check the file' }));
    const check = await screen.findByRole('dialog', { name: 'Check Quick Daily Plan' });
    expect(within(check).getByText('Step 2 of 2')).toBeInTheDocument();
    expect(await within(check).findByRole('document', { name: 'Equivalent fractions in Quick Daily Plan' })).toBeInTheDocument();
    expect(click).not.toHaveBeenCalled();
    await user.click(within(check).getByRole('button', { name: 'Download Word file' }));
    expect(await screen.findByText('“Equivalent fractions” downloaded as a Quick Daily Plan.')).toBeInTheDocument();
    expect(mockState.downloads).toEqual([mockState.lessons[0].id]);
    expect(mockState.layouts).toEqual(['quick-daily']);
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:lesson');
    click.mockRestore();
  });
});

describe('My Lessons helpers', () => {
  const base = mockLesson({ classId: 'c', topic: 'x' });
  const lesson = (changes: Partial<LessonView>): LessonView => ({ ...base, ...changes });

  it('names files like the server', () => {
    expect(lessonFilename({ title: 'Fractions: ½ & ¾!', date: '2026-12-09' })).toBe('fractions-2026-12-09.docx');
    expect(lessonFilename({ title: '???', date: '' })).toBe('lesson.docx');
  });

  it('formats dates and sorts timetabled lessons first', () => {
    expect(lessonDate('2026-12-09')).toBe('Wed 9 Dec');
    expect(lessonDate('')).toBe('Not scheduled');
    const sorted = sortLessons(
      [
        lesson({ id: 'none', date: '', updatedAt: '2026-12-09' }),
        lesson({ id: 'old', date: '2026-11-01' }),
        lesson({ id: 'new', date: '2026-12-01' }),
      ],
      'date',
    );
    expect(sorted.map((l) => l.id)).toEqual(['new', 'old', 'none']);
  });

  it('keeps archived lessons out of every tab but Archived', () => {
    const list = [lesson({ id: 'a', status: 'ready', favourite: true }), lesson({ id: 'b', archived: true, favourite: true })];
    expect(tabCounts(list, NO_FILTERS)).toMatchObject({ all: 1, ready: 1, favourites: 1, archived: 1, draft: 0 });
    expect(visibleLessons(list, 'archived', NO_FILTERS).map((l) => l.id)).toEqual(['b']);
  });
});
