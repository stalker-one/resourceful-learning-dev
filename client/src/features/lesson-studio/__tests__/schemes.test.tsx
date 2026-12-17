/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generatedWeeks, mockClass, mockScheme, mockSolTemplate, mockState, resetLessonStudioMocks } from '../mock/handlers';
import { schemeFilename, unitsFromText, unitsToText, weekStarts } from '../schemesLib';
import { renderStudio } from './helpers';

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Jordan Patel' } }),
}));

beforeEach(() => {
  resetLessonStudioMocks();
  mockState.classes = [
    mockClass({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9', keyStage: 'KS3', duration: 50 }, { id: 'class-9x' }),
    mockClass({ name: '8B Science', subject: 'Science', yearGroup: 'Grade 8', curriculumName: 'US Next Generation Science Standards' }, { id: 'class-8b' }),
  ];
});

afterEach(cleanup);

function readyScheme() {
  const scheme = mockScheme({ classId: 'class-9x', title: 'Number: fractions', startDate: '2027-01-04' });
  const view = { ...scheme, weeks: generatedWeeks(scheme), overview: 'Fractions, week by week.' };
  mockState.schemes = [mockScheme(view)];
  return mockState.schemes[0];
}

describe('schemes helpers', () => {
  it('reads typed units and dates the weeks', () => {
    const units = unitsFromText('Forces: Balanced forces; Friction\n\nEnergy\n');
    expect(units).toEqual([
      { title: 'Forces', hubUnitId: null, topics: [{ title: 'Balanced forces', hubTopicId: null }, { title: 'Friction', hubTopicId: null }] },
      { title: 'Energy', hubUnitId: null, topics: [] },
    ]);
    expect(unitsToText(units)).toBe('Forces: Balanced forces; Friction\nEnergy');
    expect(weekStarts('2027-01-04', 3)).toBe('2027-01-18');
    expect(weekStarts('', 3)).toBe('');
  });
});

describe('Schemes of Learning', () => {
  it('offers the three layouts, and links to My Schemes of Learning', async () => {
    readyScheme();
    const { user } = renderStudio('/lesson-studio/schemes');
    const layouts = await screen.findByRole('list', { name: 'Scheme layouts' });
    expect(within(layouts).getAllByRole('listitem').filter((item) => item.parentElement === layouts)).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Schemes of Learning' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('list', { name: 'My schemes' })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'My Schemes of Learning' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'My Schemes of Learning' })).toBeInTheDocument();
  });

  it('lists My Schemes of Learning from its own menu item, current and archived', async () => {
    readyScheme();
    const { user } = renderStudio('/lesson-studio/my-schemes');
    const item = within(screen.getByRole('navigation', { name: 'LessonStudio pages' })).getByRole('link', { name: 'My Schemes of Learning' });
    expect(item).toHaveAttribute('aria-current', 'page');
    const mine = await screen.findByRole('list', { name: 'My schemes' });
    expect(within(mine).getByRole('link', { name: 'Number: fractions' })).toBeInTheDocument();
    expect(mine).toHaveTextContent('0 of 6 lessons planned');
    await user.click(screen.getByRole('tab', { name: /Archived/ }));
    expect(screen.getByText('No archived schemes')).toBeInTheDocument();
  });

  it('plans a new SOL from Resource Hub units for a UK class', async () => {
    const { user } = renderStudio('/lesson-studio/schemes/new?layout=inclusive');
    expect(await screen.findByRole('heading', { name: 'Add details' })).toBeInTheDocument();
    const unit = await screen.findByRole('combobox', { name: 'Units' });
    await waitFor(() => expect(within(unit).getByRole('option', { name: 'Number' })).toBeInTheDocument());
    await user.selectOptions(unit, 'Number');
    await user.click(screen.getByRole('button', { name: 'Add unit' }));
    const chosen = await screen.findByRole('list', { name: 'Units in the scheme' });
    expect(within(chosen).getByRole('checkbox', { name: 'Fractions' })).toBeChecked();
    expect(screen.getByLabelText(/Title/)).toHaveValue('Mathematics: Number');

    await user.clear(screen.getByLabelText(/Weeks/));
    await user.type(screen.getByLabelText(/Weeks/), '4');
    await user.click(screen.getByRole('button', { name: 'Next: generate' }));
    expect(await screen.findByRole('heading', { name: 'Generate with AI' })).toHaveTextContent('Generate with AI');
    expect(screen.getByText('Inclusive Learning Plan')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Generate scheme' }));

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(5);
    const saved = mockState.schemes[0];
    expect(saved).toMatchObject({ layout: 'inclusive', classId: 'class-9x', weekCount: 4, title: 'Mathematics: Number' });
    expect(saved.units).toEqual([{ title: 'Number', hubUnitId: 87, topics: [{ title: 'Fractions', hubTopicId: 201 }] }]);
  });

  it('takes typed units for a class outside the UK curriculum', async () => {
    const { user } = renderStudio('/lesson-studio/schemes/new');
    await user.click(await screen.findByRole('radio', { name: /Weekly Learning Sequence/ }));
    await user.click(screen.getByRole('button', { name: 'Next: add details' }));
    await user.selectOptions(screen.getByLabelText(/Class/), 'class-8b');
    await user.click(screen.getByRole('button', { name: 'Next: generate' }));
    expect(screen.getByText('Give the scheme a title.')).toBeInTheDocument();
    expect(screen.getByText('Type at least one unit.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Title/), 'Forces and motion');
    await user.type(screen.getByLabelText(/Units and topics/), 'Forces: Balanced forces; Friction');
    await user.click(screen.getByRole('button', { name: 'Next: generate' }));
    await user.click(await screen.findByRole('button', { name: 'Generate scheme' }));
    await screen.findByRole('table');
    expect(mockState.schemes[0]).toMatchObject({ layout: 'weekly-sequence', classId: 'class-8b' });
    expect(mockState.schemes[0].units[0].topics.map((t) => t.title)).toEqual(['Balanced forces', 'Friction']);
  });

  it('plans under the teacher’s own headings, from their SOL template, with words for each (#1320)', async () => {
    mockState.solTemplates = [
      mockSolTemplate('Art SOL.docx', {
        columns: [
          { index: 0, header: 'Week', field: 'week' },
          { index: 1, header: 'Task', field: 'lessons' },
          { index: 2, header: 'Learning/Skills focus', field: 'topic' },
          { index: 3, header: 'Going for Gold', field: null },
        ],
      }),
    ];
    const { user } = renderStudio('/lesson-studio/schemes/new?layout=term-overview');
    await user.selectOptions(await screen.findByLabelText(/Class/), 'class-8b');
    await user.type(screen.getByLabelText(/Title/), 'Architecture');
    await user.type(screen.getByLabelText(/Units and topics/), 'Architecture');

    const source = screen.getByLabelText(/Table headings/);
    await waitFor(() => expect(within(source).getByRole('option', { name: 'Headings from Art SOL' })).toBeInTheDocument());
    await user.selectOptions(source, 'Headings from Art SOL');
    const list = screen.getByRole('list', { name: 'Your headings' });
    expect(within(list).getByLabelText('Heading 2')).toHaveValue('Task');
    // "Task" is the school's own column: the AI writes it, in about 40 words.
    await user.selectOptions(within(list).getByLabelText('What Task holds'), 'Its own text (the AI writes it)');
    await user.type(within(list).getByLabelText('Words a week for Task'), '40');
    await user.type(within(list).getByLabelText('Words a week for Going for Gold'), '80');
    await user.click(screen.getByRole('button', { name: 'Add a heading' }));
    await user.click(screen.getByRole('button', { name: 'Next: generate' }));
    expect(screen.getByText('Heading 5: give it a name, or remove it.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove heading 5' }));
    await user.click(screen.getByRole('button', { name: 'Next: generate' }));
    expect(await screen.findByText(/Task \(40 words\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Generate scheme' }));

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Week', 'Task', 'Learning/Skills focus', 'Going for Gold', 'Lessons', 'Actions']);
    expect(within(table).getByText('Task for week 1')).toBeInTheDocument();
    expect(mockState.schemes[0]).toMatchObject({
      solTemplateId: mockState.solTemplates[0].id,
      columns: [
        { heading: 'Week', field: 'week', words: 0 },
        { heading: 'Task', field: null, words: 40 },
        { heading: 'Learning/Skills focus', field: 'topic', words: 0 },
        { heading: 'Going for Gold', field: null, words: 80 },
      ],
    });

    await user.click(screen.getByRole('button', { name: 'Edit week 1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit week 1' });
    await user.clear(within(dialog).getByLabelText('Task'));
    await user.type(within(dialog).getByLabelText('Task'), 'Draw four buildings');
    await user.click(within(dialog).getByRole('button', { name: 'Save week' }));
    expect(await within(table).findByText('Draw four buildings')).toBeInTheDocument();
    expect(mockState.schemes[0].weeks[0].cells[0]).toEqual({ heading: 'Task', text: 'Draw four buildings' });
  });

  it('keeps the draft when generation fails, and generates again from its page', async () => {
    mockState.failGenerate = true;
    const { user } = renderStudio('/lesson-studio/schemes/new?layout=term-overview');
    await user.selectOptions(await screen.findByLabelText(/Class/), 'class-8b');
    await user.type(screen.getByLabelText(/Title/), 'Forces');
    await user.type(screen.getByLabelText(/Units and topics/), 'Forces');
    await user.click(screen.getByRole('button', { name: 'Next: generate' }));
    await user.click(await screen.findByRole('button', { name: 'Generate scheme' }));
    const retry = await screen.findByRole('button', { name: 'Generate weeks' });
    expect(screen.getByRole('alert')).toHaveTextContent('The AI is busy. Try again in a moment.');
    await user.click(retry);
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('edits and regenerates a week and turns its lesson into a planner draft', async () => {
    const scheme = readyScheme();
    const { user } = renderStudio(`/lesson-studio/schemes/${scheme.id}`);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('rowheader', { name: /Week 2/ })).toHaveTextContent('w/c 11 Jan');
    expect(within(table).getAllByText(/AI-suggested/).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Edit week 1' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit week 1' });
    await user.clear(within(dialog).getByLabelText('Objective'));
    await user.type(within(dialog).getByLabelText('Objective'), 'Compare fractions');
    await user.click(within(dialog).getByRole('button', { name: 'Save week' }));
    expect(await screen.findByText('Week 1 saved.')).toBeInTheDocument();
    expect(mockState.schemes[0].weeks[0].objective).toBe('Compare fractions');

    await user.click(screen.getByRole('button', { name: 'Regenerate week 2' }));
    const again = await screen.findByRole('dialog', { name: 'Regenerate week 2' });
    await user.type(within(again).getByLabelText('What should change?'), 'More practical work');
    await user.click(within(again).getByRole('button', { name: 'Regenerate' }));
    expect(await screen.findByText('Week 2 rewritten.')).toBeInTheDocument();
    expect(mockState.regenerated).toEqual([{ number: 2, instruction: 'More practical work' }]);
    expect(screen.getByRole('list', { name: 'Week 2 lessons' })).toHaveTextContent('Practical 1');

    const lesson = mockState.schemes[0].weeks[0].lessons[1];
    await user.click(screen.getByRole('button', { name: `Plan lesson: ${lesson}` }));
    await waitFor(() => expect(mockState.lessons).toHaveLength(1));
    expect(mockState.lessons[0]).toMatchObject({ classId: 'class-9x', topic: lesson, goal: 'Compare fractions' });
    expect(await screen.findByRole('heading', { name: lesson })).toBeInTheDocument();
  });

  it('downloads a scheme as Word, in the standard layout or the teacher’s SOL template (#1267)', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:file'), revokeObjectURL: vi.fn() });
    const scheme = readyScheme();
    mockState.solTemplates = [mockSolTemplate('Maths SOL.docx')];
    const { user } = renderStudio(`/lesson-studio/schemes/${scheme.id}`);
    await user.click(await screen.findByRole('button', { name: 'Download' }));
    const dialog = await screen.findByRole('dialog', { name: 'Download as Word' });
    expect(await within(dialog).findByRole('radio', { name: /Standard layout/ })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Download' }));
    expect(await screen.findByText('Downloaded in the standard layout.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Download' }));
    const again = await screen.findByRole('dialog', { name: 'Download as Word' });
    await user.click(await within(again).findByRole('radio', { name: /Maths SOL/ }));
    await user.click(within(again).getByRole('button', { name: 'Download' }));
    expect(await screen.findByText('Downloaded in “Maths SOL”.')).toBeInTheDocument();
    expect(mockState.schemeDownloads).toEqual([
      { schemeId: scheme.id, templateId: '' },
      { schemeId: scheme.id, templateId: mockState.solTemplates[0].id },
    ]);
    expect(schemeFilename('Number: fractions')).toBe('number-fractions.docx');
    click.mockRestore();
  });

  it('marks a scheme ready, archives it and deletes it', async () => {
    const scheme = readyScheme();
    const { user } = renderStudio(`/lesson-studio/schemes/${scheme.id}`);
    await user.click(await screen.findByRole('button', { name: 'Mark as ready' }));
    expect(await screen.findByText('Marked as ready.')).toBeInTheDocument();
    expect(mockState.schemes[0].status).toBe('ready');
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete scheme' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'My Schemes of Learning' })).toBeInTheDocument();
    expect(mockState.schemes).toHaveLength(0);
  });
});
