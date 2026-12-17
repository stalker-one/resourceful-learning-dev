/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockClass, mockState, resetLessonStudioMocks } from '../mock/handlers';
import { ApiRequestError } from '../../../core/api';
import { applySuggestions, classProblems, emptyClass, fieldLabel, parsePupilList, sortClasses, validationText } from '../lib';
import type { ClassSuggestion } from '../types';
import { renderStudio } from './helpers';

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Samina Haq' } }),
}));

beforeEach(() => {
  resetLessonStudioMocks();
});

afterEach(() => {
  cleanup();
});

const useOtherCurriculum = () => {
  mockState.profile = { ...mockState.profile, curriculumKind: 'other', curriculumName: 'US Common Core', saved: true };
};

const suggestion = (field: ClassSuggestion['field'], value: string, extra: Partial<ClassSuggestion> = {}): ClassSuggestion => ({
  field,
  value,
  detail: '',
  pupilCodes: [],
  quote: value,
  ...extra,
});

describe('Class Profiles list', () => {
  it('invites the first class when there are none', async () => {
    renderStudio('/lesson-studio/classes');
    expect(await screen.findByText('No classes yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add your first class' })).toHaveAttribute('href', '/lesson-studio/classes/new');
  });

  it('lists classes A-Z, sorts them the other way, and keeps archived ones apart', async () => {
    mockState.classes = [
      mockClass({ name: '9X Maths', subject: 'Mathematics', needs: ['EAL', 'SEND', 'Dyslexia', 'ADHD'] }),
      mockClass({ name: '7a Science', subject: 'Science' }),
      mockClass({ name: 'Old class', subject: 'History' }, { archived: true }),
    ];
    const { user } = renderStudio('/lesson-studio/classes');
    const list = await screen.findByRole('list', { name: 'Classes' });
    const names = () => within(list).getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(names()).toEqual(['7a Science', '9X Maths']);
    expect(within(list).getByText('+1 more')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort' }), 'z-a');
    expect(names()).toEqual(['9X Maths', '7a Science']);

    await user.click(screen.getByRole('tab', { name: 'Archived' }));
    expect(await screen.findByRole('heading', { name: 'Old class' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '9X Maths' })).not.toBeInTheDocument();
  });
});

describe('Add a class', () => {
  it('will not move on without a name and a subject', async () => {
    useOtherCurriculum();
    const { user } = renderStudio('/lesson-studio/classes/new');
    await user.click(await screen.findByRole('button', { name: /Next: Learning profile/ }));
    expect(screen.getByText('Give the class a name.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Class name/), '9X Maths');
    await user.click(screen.getByRole('button', { name: /Next: Learning profile/ }));
    expect(screen.getByText('Choose a subject.')).toBeInTheDocument();
  });

  it('walks the three steps, uses only the ticked AI suggestions, keeps codes not names, and saves', async () => {
    useOtherCurriculum();
    mockState.suggestions = [
      suggestion('need', 'EAL', { quote: 'two are new to English' }),
      suggestion('attainment', 'greater-depth', { quote: 'they are flying' }),
    ];
    const { user } = renderStudio('/lesson-studio/classes/new');

    expect(await screen.findByLabelText('Curriculum')).toHaveValue('US Common Core');
    await user.type(screen.getByLabelText(/Class name/), '9X Maths');
    await user.type(screen.getByRole('combobox', { name: /Subject/ }), 'Algebra 1');
    await user.click(screen.getByRole('button', { name: /Next: Learning profile/ }));

    await user.click(screen.getByRole('radio', { name: 'Mixed ability group' }));
    await user.click(screen.getByRole('button', { name: 'Dyslexia' }));
    await user.type(screen.getByLabelText('Your notes'), 'Two are new to English and they are flying');
    await user.click(screen.getByRole('button', { name: 'Organise my notes' }));
    expect(await screen.findByText('“two are new to English”')).toBeInTheDocument();
    expect(screen.getByText('Organised by AI from your notes, check before adding')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Use Attainment: greater-depth' }));
    await user.click(screen.getByRole('button', { name: 'Add ticked to profile' }));
    expect(screen.getByRole('button', { name: 'EAL' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('radio', { name: 'Mixed ability group' })).toBeChecked();

    await user.click(screen.getByRole('button', { name: /Next: Individual support/ }));
    await user.click(screen.getByRole('button', { name: 'Add a group' }));
    await user.type(screen.getByLabelText('Group 1 name'), 'Reading support');
    await user.type(screen.getByLabelText('Pupil code'), 'Amina Khan');
    await user.click(screen.getByRole('button', { name: 'Add pupil' }));
    expect(screen.getByRole('status')).toHaveTextContent('Amina Khan is not a code');
    await user.click(screen.getByText('Paste or import a pupil list'));
    await user.type(screen.getByLabelText(/One code per line/), 'AB, CD{enter}John Smith');
    await user.click(screen.getByRole('button', { name: 'Add these pupils' }));
    expect(screen.getByRole('status')).toHaveTextContent('2 pupils added. Skipped 1');
    await user.click(screen.getAllByRole('checkbox', { name: 'Reading support' })[0]);
    await user.click(screen.getByRole('button', { name: 'Save class' }));

    expect(await screen.findByRole('heading', { level: 1, name: '9X Maths' })).toBeInTheDocument();
    const saved = mockState.classes[0];
    expect(saved).toMatchObject({ subject: 'Algebra 1', attainment: 'mixed', needs: ['Dyslexia', 'EAL'], pupilCount: 2 });
    expect(saved.pupils).toEqual([
      { code: 'AB', groups: ['Reading support'], note: '' },
      { code: 'CD', groups: [], note: '' },
    ]);
  });

  it('offers hub year groups and subjects for a UK class', async () => {
    const { user } = renderStudio('/lesson-studio/classes/new');
    const year = await screen.findByRole('combobox', { name: 'Year group' });
    await waitFor(() => expect(within(year).getByRole('option', { name: 'Year 9' })).toBeInTheDocument());
    await user.selectOptions(year, 'Year 9');
    const subject = await screen.findByRole('combobox', { name: /Subject/ });
    await user.click(subject);
    await waitFor(() => expect(screen.getByRole('option', { name: 'Mathematics' })).toBeInTheDocument());
    await user.click(screen.getByRole('option', { name: 'Biology' }));
    expect(subject).toHaveValue('Biology');
  });

  it('takes a subject the curriculum does not list: type it and press Enter', async () => {
    const { user } = renderStudio('/lesson-studio/classes/new');
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Year group' }), 'Year 9');
    const subject = screen.getByRole('combobox', { name: /Subject/ });
    await user.type(subject, 'Art{Enter}');
    expect(subject).toHaveValue('Art');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Class name/), '9B Art');
    await user.click(screen.getByRole('button', { name: /Next: Learning profile/ }));
    await user.click(screen.getByRole('button', { name: /Next: Individual support/ }));
    await user.click(screen.getByRole('button', { name: 'Save class' }));
    expect(await screen.findByRole('heading', { level: 1, name: '9B Art' })).toBeInTheDocument();
    expect(mockState.classes[0]).toMatchObject({ subject: 'Art', yearGroup: 'Year 9' });
  });

  it('lets the pupil count and lesson length be cleared and retyped (#1301)', async () => {
    const { user } = renderStudio('/lesson-studio/classes/new');
    await user.type(await screen.findByLabelText(/Class name/), '11A Art');
    await user.type(screen.getByRole('combobox', { name: /Subject/ }), 'Art{Enter}');
    const pupils = screen.getByLabelText('Number of pupils');
    expect(pupils).toHaveValue('');
    await user.type(pupils, '02');
    expect(pupils).toHaveValue('2');
    await user.clear(pupils);
    expect(pupils).toHaveValue('');
    await user.type(pupils, '28');
    const length = screen.getByLabelText(/Typical lesson length/);
    await user.clear(length);
    await user.click(screen.getByRole('button', { name: /Next: Learning profile/ }));
    expect(screen.getByText('Lesson length: use a whole number of minutes from 20 to 180.')).toBeInTheDocument();
    await user.type(length, '50');
    await user.click(screen.getByRole('button', { name: /Next: Learning profile/ }));
    await user.click(screen.getByRole('button', { name: /Next: Individual support/ }));
    await user.click(screen.getByRole('button', { name: 'Save class' }));
    expect(await screen.findByRole('heading', { level: 1, name: '11A Art' })).toBeInTheDocument();
    expect(mockState.classes[0]).toMatchObject({ pupilCount: 28, duration: 50 });
  });

  it('says which support group needs a name instead of failing on save (#1301)', async () => {
    const { user } = renderStudio('/lesson-studio/classes/new');
    await user.type(await screen.findByLabelText(/Class name/), '7E Art');
    await user.type(screen.getByRole('combobox', { name: /Subject/ }), 'Art{Enter}');
    await user.click(screen.getByRole('button', { name: /Next: Learning profile/ }));
    await user.click(screen.getByRole('button', { name: /Next: Individual support/ }));
    await user.click(screen.getByRole('button', { name: 'Add a group' }));
    await user.click(screen.getByRole('button', { name: 'Save class' }));
    expect(await screen.findByText('Support group 1: give it a name, or remove it.')).toBeInTheDocument();
    expect(mockState.classes).toHaveLength(0);
  });

  it('keeps changes to a saved class: a new need, the prior learning and the name (#1318)', async () => {
    mockState.classes = [mockClass({ name: '7E', subject: 'Art', needs: ['EAL'], priorLearning: 'Collage' })];
    const id = mockState.classes[0].id;
    const { user } = renderStudio(`/lesson-studio/classes/${id}/edit`);
    const name = await screen.findByLabelText(/Class name/);
    await user.type(name, ' Art');
    expect(name).toHaveValue('7E Art');
    await user.click(screen.getByRole('button', { name: /Next: Learning profile/ }));
    const needs = screen.getByRole('group', { name: 'Learning needs in this class' });
    await user.click(within(needs).getByRole('button', { name: 'ADHD' }));
    expect(within(needs).getByRole('button', { name: 'ADHD' })).toHaveAttribute('aria-pressed', 'true');
    const prior = screen.getByLabelText(/What has the class already learned/);
    await user.type(prior, ' in term one');
    expect(prior).toHaveValue('Collage in term one');
    await user.click(screen.getByRole('button', { name: /Next: Individual support/ }));
    await user.click(screen.getByRole('button', { name: 'Save class' }));
    expect(await screen.findByRole('heading', { level: 1, name: '7E Art' })).toBeInTheDocument();
    expect(mockState.classes[0]).toMatchObject({ name: '7E Art', needs: ['EAL', 'ADHD'], priorLearning: 'Collage in term one' });
  });
});

describe('Validation messages (#1301)', () => {
  it('names the field and the fix instead of "Request validation failed"', () => {
    const error = new ApiRequestError(400, {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: {
        issues: [
          { path: 'body.supportGroups.1.name', message: 'Too small: expected string to have >=1 characters' },
          { path: 'body.needs.3', message: 'Too big: expected string to have <=40 characters' },
          { path: 'body.duration', message: 'Too small: expected number to be >=20' },
          { path: 'body.pupils.0.code', message: 'Use a pupil code or initials (no spaces), never a name' },
        ],
      },
    });
    expect(validationText(error)).toBe(
      'Support group 2 name: fill this in. Learning need 4: keep it to 40 characters or fewer. Lesson length: use 20 or more. And 1 more.',
    );
    expect(fieldLabel('body.pupils.0.code')).toBe('Pupil 1 code');
    expect(validationText(new Error('Network down'))).toBe('');
  });

  it('finds every rule the server checks, on the step that holds it', () => {
    const form = {
      ...emptyClass({ curriculumName: 'Own', defaultDuration: 60 }),
      name: '9B',
      subject: 'Biology',
      needs: ['x'.repeat(41)],
      supportGroups: [{ name: '', strategy: '' }],
      pupils: [
        { code: 'A b', groups: [], note: '' },
        { code: 'cd', groups: [], note: '' },
        { code: 'CD', groups: [], note: '' },
      ],
    };
    expect(classProblems(form).map((problem) => [problem.step, problem.message])).toEqual([
      [1, `Learning need "${'x'.repeat(40)}…": keep each need to 40 characters.`],
      [2, 'Support group 1: give it a name, or remove it.'],
      [2, 'Pupil 1: "A b" is not a pupil code. Use initials or a code of up to 12 letters or digits, with no spaces.'],
      [2, 'Pupil CD is listed twice. Remove one.'],
    ]);
  });
});

describe('A class page', () => {
  it('shows the profile, pupils and groups, archives, restores and deletes', async () => {
    mockState.classes = [
      mockClass({
        name: '9X Maths',
        subject: 'Mathematics',
        yearGroup: 'Year 9',
        attainment: 'expected',
        needs: ['EAL'],
        supportGroups: [{ name: 'Extension', strategy: 'Open problems' }],
        pupils: [{ code: 'AB', groups: ['Extension'], note: '' }],
      }),
    ];
    const { user } = renderStudio('/lesson-studio/classes/class-1');
    expect(await screen.findByRole('heading', { level: 1, name: '9X Maths' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Class Profiles' })).toHaveAttribute('href', '/lesson-studio/classes');
    expect(screen.getByText('At expected')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Pupils/ }));
    expect(screen.getByRole('cell', { name: 'AB' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Support Groups/ }));
    expect(screen.getByText('Pupils: AB')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText(/This class is archived/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(screen.queryByText(/This class is archived/)).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete 9X Maths?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete class' }));
    expect(await screen.findByText('No classes yet')).toBeInTheDocument();
    expect(mockState.classes).toHaveLength(0);
  });

  it('says so when the class is not there', async () => {
    renderStudio('/lesson-studio/classes/class-404');
    expect(await screen.findByText('That class was not found')).toBeInTheDocument();
  });
});

describe('Class helpers', () => {
  it('takes codes from a pasted list and turns names away', () => {
    expect(parsePupilList('AB\nCD; ab\tE-1, Amina Khan,,  waytoolongcode1 ')).toEqual({
      codes: ['AB', 'CD', 'E-1'],
      rejected: ['Amina Khan', 'waytoolongcode1'],
    });
  });

  it('adds suggestions to the form without inventing values it does not know', () => {
    const form = emptyClass({ curriculumName: 'Hub', defaultDuration: 60 });
    const next = applySuggestions(form, [
      suggestion('attainment', 'genius'),
      suggestion('need', 'EAL'),
      suggestion('need', 'EAL'),
      suggestion('prior-learning', 'Fractions'),
      suggestion('support-group', 'Extension', { detail: 'Harder problems', pupilCodes: ['AB', 'Amina Khan'] }),
    ]);
    expect(next.attainment).toBe('');
    expect(next.needs).toEqual(['EAL']);
    expect(next.priorLearning).toBe('Fractions');
    expect(next.supportGroups).toEqual([{ name: 'Extension', strategy: 'Harder problems' }]);
    expect(next.pupils).toEqual([{ code: 'AB', groups: ['Extension'], note: '' }]);
    expect(form.needs).toEqual([]);
  });

  it('sorts by name with numbers in order, or by last change', () => {
    const rows = [
      mockClass({ name: 'Year 10', subject: 'x' }, { updatedAt: '2026-01-01' }),
      mockClass({ name: 'Year 9', subject: 'x' }, { updatedAt: '2026-03-01' }),
    ];
    expect(sortClasses(rows, 'a-z').map((r) => r.name)).toEqual(['Year 9', 'Year 10']);
    expect(sortClasses(rows, 'recent').map((r) => r.name)).toEqual(['Year 9', 'Year 10']);
    expect(sortClasses(rows, 'z-a').map((r) => r.name)).toEqual(['Year 10', 'Year 9']);
  });
});
