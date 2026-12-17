/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockClass, mockLesson, mockPlan, mockSolTemplate, mockState, mockTemplate, resetLessonStudioMocks } from '../mock/handlers';
import { editSlot, reviewRows, slotEdits, solSummary, templateFilename } from '../templatesLib';
import type { TemplateSlot } from '../types';
import { renderStudio } from './helpers';

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Jordan Patel' } }),
}));

let click: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  resetLessonStudioMocks();
  click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:file'), revokeObjectURL: vi.fn() });
  const nine = mockClass({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9', duration: 50 }, { id: 'class-9x' });
  mockState.classes = [nine];
  const lesson = mockLesson({ classId: nine.id, topic: 'Equivalent fractions', date: '2026-12-09' });
  const plan = mockPlan(lesson);
  mockState.lessons = [{ ...lesson, plan, hasPlan: true, title: plan.overview.title }];
});

afterEach(() => {
  click.mockRestore();
  cleanup();
});

describe('Templates page', () => {
  it('shows the six built-in layouts and changes the default', async () => {
    const { user } = renderStudio('/lesson-studio/templates');
    const built = await screen.findByRole('list', { name: 'Lesson plan templates' });
    expect(within(built).getAllByRole('listitem')).toHaveLength(6);
    expect(within(built).getByText('Your Word default').closest('li')).toHaveTextContent('Detailed Teaching Plan');
    expect(screen.getByRole('link', { name: 'Templates' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Use Adaptive Teaching Plan as my default' }));
    expect(await screen.findByText('Your lessons now download in this template.')).toBeInTheDocument();
    expect(mockState.defaultId).toBe('builtin:adaptive');
    expect(screen.queryByRole('button', { name: /school default/ })).not.toBeInTheDocument();
  });

  it('names each layout’s sections and previews it with the sample lesson', async () => {
    const { user } = renderStudio('/lesson-studio/templates');
    const built = await screen.findByRole('list', { name: 'Lesson plan templates' });
    const quick = within(built).getByText('Quick Daily Plan').closest('li') as HTMLElement;
    expect(within(quick).getByLabelText('Sections in Quick Daily Plan')).toHaveTextContent('Lesson detailsLearning objectivesSuccess criteriaThe lessonResources+ 1 more');

    await user.click(screen.getByRole('button', { name: 'Preview Adaptive Teaching Plan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Preview: Adaptive Teaching Plan' });
    const page = await within(dialog).findByRole('region', { name: 'Template preview' });
    expect(within(page).getByRole('heading', { name: 'Knowing the learners' })).toBeInTheDocument();
    expect(within(page).getByRole('cell', { name: '9X Maths' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Download the file' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('previews an uploaded template, downloads it as it is, and splits lesson and scheme templates', async () => {
    mockState.templates = [mockTemplate({ name: 'Hillside plan', status: 'ready' }, { hasExample: true })];
    const { user } = renderStudio('/lesson-studio/templates');
    const mine = await screen.findByRole('list', { name: 'My lesson templates' });
    expect(mine).toHaveTextContent('Example plan added');
    await user.click(within(mine).getByRole('button', { name: 'Preview Hillside plan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Preview: Hillside plan' });
    expect(await within(dialog).findByRole('cell', { name: 'Empty box' })).toBeInTheDocument();
    expect(within(dialog).getByText('Morning routine: reading circle')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Download the file' }));
    await waitFor(() => expect(mockState.originals).toEqual([mockState.templates[0].id]));
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    // Four sections, in order (#1267).
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Lesson plan templates',
      'My lesson templates',
      'Scheme of learning templates',
      'My SOL templates',
    ]);
    const schemes = screen.getByRole('list', { name: 'Scheme of learning templates' });
    expect(within(schemes).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/lesson-studio/schemes/new?layout=term-overview',
      '/lesson-studio/schemes/new?layout=weekly-sequence',
      '/lesson-studio/schemes/new?layout=inclusive',
    ]);
  });

  it('adds an example plan the AI matches, shows what was read, and removes it', async () => {
    mockState.templates = [mockTemplate({ name: 'Hillside plan', status: 'ready' })];
    mockState.exampleAs = 'Y9B poem lesson.docx';
    const { user } = renderStudio(`/lesson-studio/templates/${mockState.templates[0].id}`);
    expect(await screen.findByRole('heading', { name: 'Example plan (optional)' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Example plan file'), { target: { files: [new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByText('Upload a Word (.docx) or PowerPoint (.pptx) file.')).toBeInTheDocument();

    const example = new File(['PK'], 'Y9B poem lesson.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    fireEvent.change(screen.getByLabelText('Example plan file'), { target: { files: [example] } });
    expect(await screen.findByText('Y9B poem lesson.docx')).toBeInTheDocument();
    expect(screen.getByLabelText('The start of the example')).toHaveTextContent('Pairs read the model poem aloud');
    expect(mockState.templates[0].hasExample).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Remove example' }));
    expect(await screen.findByText('Add an example plan')).toBeInTheDocument();
    expect(mockState.templates[0].example).toBeNull();
  });

  it('shows no example card on a school template the teacher cannot change', async () => {
    mockState.templates = [mockTemplate({ name: 'School plan', status: 'ready', scope: 'school', mine: false })];
    renderStudio(`/lesson-studio/templates/${mockState.templates[0].id}`);
    expect(await screen.findByRole('button', { name: 'Generate sample' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Example plan (optional)' })).not.toBeInTheDocument();
  });

  it('uploads a template, checks its parts, fills a sample and saves it as the default', async () => {
    const { user } = renderStudio('/lesson-studio/templates/new');
    const file = new File(['PK'], 'Hillside plan.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    await user.upload(screen.getByLabelText('Template file'), file);

    const parts = await screen.findByRole('list', { name: 'Template parts' });
    expect(screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === '3 parts to fill · 1 to check')).toBeInTheDocument();
    expect(within(parts).getAllByRole('listitem')).toHaveLength(3);
    expect(within(parts).getByText('Check')).toBeInTheDocument();
    // The routine stays as it is, and shows only when asked.
    expect(within(parts).queryByText('Morning routine: reading circle')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Show text that stays as it is'));
    expect(within(parts).getByText('Morning routine: reading circle')).toBeInTheDocument();

    // The teacher keeps the standards box as it is.
    await user.selectOptions(screen.getByRole('combobox', { name: 'What to do with Standards' }), 'fixed');
    await user.click(screen.getByRole('button', { name: 'See a sample' }));
    await waitFor(() => expect(mockState.templates[0].fieldCount).toBe(2));
    expect(mockState.templates[0].toCheck).toBe(0); // going on confirms what the AI was unsure of

    await user.click(await screen.findByRole('button', { name: 'Generate sample' }));
    const compare = await screen.findByRole('table', { name: 'Original and sample' });
    expect(within(compare).getByText('What makes equivalent fractions work?')).toBeInTheDocument();
    expect(screen.getByText('Date is blank: the lesson has no date')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download sample' }));
    await waitFor(() => expect(mockState.exports).toHaveLength(1));

    await user.click(screen.getByRole('button', { name: 'Continue' }));
    const name = screen.getByLabelText(/Template name/);
    expect(name).toHaveValue('Hillside plan');
    await user.clear(name);
    await user.type(name, 'Hillside lesson plan');
    expect(screen.queryByLabelText('Share it with the teachers in my school')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save template' }));

    expect(await screen.findByText('“Hillside lesson plan” is saved and your lessons now download in it.')).toBeInTheDocument();
    const mine = screen.getByRole('list', { name: 'My lesson templates' });
    expect(within(mine).getByText('Ready')).toBeInTheDocument();
    expect(within(mine).getByText('Your Word default')).toBeInTheDocument();
    expect(mockState.defaultId).toBe(mockState.templates[0].id);
  });

  it('refuses a file that is not Word or PowerPoint before sending it', async () => {
    renderStudio('/lesson-studio/templates/new');
    fireEvent.change(screen.getByLabelText('Template file'), { target: { files: [new File(['%PDF'], 'plan.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByText('Upload a Word (.docx) or PowerPoint (.pptx) file.')).toBeInTheDocument();
    expect(mockState.templates).toHaveLength(0);
  });

  it('lets a school admin share a template and make it the school default', async () => {
    mockState.canManageSchool = true;
    mockState.templates = [mockTemplate({ name: 'Trust plan' })];
    const { user } = renderStudio(`/lesson-studio/templates/${mockState.templates[0].id}`);
    await user.click(await screen.findByRole('button', { name: 'See a sample' }));
    await user.click(await screen.findByRole('button', { name: 'Generate sample' }));
    await screen.findByRole('table', { name: 'Original and sample' });
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByLabelText('Use it whenever I download a lesson'));
    await user.click(screen.getByLabelText('Share it with the teachers in my school'));
    await user.click(screen.getByLabelText('Make it my school’s default'));
    await user.click(screen.getByRole('button', { name: 'Save template' }));
    expect(await screen.findByText('“Trust plan” is saved.')).toBeInTheDocument();
    expect(mockState.templates[0]).toMatchObject({ scope: 'school', status: 'ready' });
    expect(mockState.schoolDefaultId).toBe(mockState.templates[0].id);
    expect(mockState.defaultId).toBe('');
  });

  it('shows a school’s shared template read-only', async () => {
    mockState.templates = [mockTemplate({ name: 'School plan', status: 'ready', scope: 'school', mine: false })];
    renderStudio(`/lesson-studio/templates/${mockState.templates[0].id}`);
    expect(await screen.findByRole('button', { name: 'Generate sample' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Steps' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue' })).not.toBeInTheDocument();
  });

  it('uploads a Word SOL template, shows the columns it fills, previews it and deletes it (#1267)', async () => {
    const { user } = renderStudio('/lesson-studio/templates');
    const section = (await screen.findByRole('heading', { level: 2, name: 'My SOL templates' })).closest('section') as HTMLElement;
    expect(within(section).getByText('No SOL templates uploaded yet')).toBeInTheDocument();
    const input = screen.getByLabelText('SOL template file');

    fireEvent.change(input, { target: { files: [new File(['PK'], 'sol.pptx')] } });
    expect(await screen.findByText('A scheme of learning template must be a Word (.docx) file.')).toBeInTheDocument();
    mockState.solUploadAs = 'Plain notes, no table.docx';
    fireEvent.change(input, { target: { files: [new File(['PK'], 'notes.docx')] } });
    expect(await screen.findByText(/We could not find a week-by-week table/)).toBeInTheDocument();

    mockState.solUploadAs = 'Science SOL.docx';
    fireEvent.change(input, { target: { files: [new File(['PK'], 'Science SOL.docx')] } });
    expect(await screen.findByText('“Science SOL” is ready. Fills 5 of 6 columns: Week, Unit, Objective, Lessons and Assessment.')).toBeInTheDocument();
    const list = within(section).getByRole('list', { name: 'My SOL templates' });
    const columns = within(list).getByLabelText('Columns in Science SOL');
    expect(columns).toHaveTextContent('Learning objective → Objective');
    expect(columns).toHaveTextContent('Notes · stays empty');

    await user.click(within(list).getByRole('button', { name: 'Preview Science SOL' }));
    const dialog = await screen.findByRole('dialog', { name: 'Preview: Science SOL' });
    expect(await within(dialog).findByRole('heading', { name: 'Year 9 Science: Scheme of Learning' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Download the file' }));
    await waitFor(() => expect(mockState.originals).toEqual([mockState.solTemplates[0].id]));
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    await user.click(within(list).getByRole('button', { name: 'Delete Science SOL' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete this template?' });
    expect(confirm).toHaveTextContent('Schemes you downloaded with it are not affected.');
    await user.click(within(confirm).getByRole('button', { name: 'Delete template' }));
    expect(await screen.findByText('“Science SOL” is deleted.')).toBeInTheDocument();
    expect(mockState.solTemplates).toHaveLength(0);
  });

  it('sums up what a SOL template fills', () => {
    expect(solSummary(mockSolTemplate('A.docx'))).toBe('Fills 5 of 6 columns: Week, Unit, Objective, Lessons and Assessment.');
    expect(solSummary(mockSolTemplate('B.docx', { columns: [{ index: 0, header: 'Week', field: 'week' }, { index: 1, header: 'x', field: null }] }))).toBe('Fills 1 of 2 columns: Week.');
  });
});

describe('Downloading in a school template', () => {
  it('fills the lesson, lets the teacher edit each part, then downloads the file', async () => {
    mockState.templates = [mockTemplate({ name: 'Hillside plan', status: 'ready' })];
    mockState.defaultId = mockState.templates[0].id;
    const { user } = renderStudio('/lesson-studio/lessons');
    const row = (await screen.findAllByRole('listitem')).find((item) => within(item).queryByRole('link', { name: 'Equivalent fractions' })) as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'More actions for Equivalent fractions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download' }));

    const dialog = await screen.findByRole('dialog', { name: 'Download lesson' });
    expect(await within(dialog).findByRole('radio', { name: /Hillside plan/ })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Next: fill and check' }));

    const check = await screen.findByRole('dialog', { name: 'Check Hillside plan' });
    expect(within(check).getByText('AI-suggested — check against your framework')).toBeInTheDocument();
    const question = within(check).getByRole('textbox', { name: 'Big Question' });
    expect(question).toHaveValue('What makes equivalent fractions work?');
    await user.clear(question);
    await user.type(question, 'Why is 1/2 the same as 2/4?');
    await user.click(within(check).getByRole('button', { name: 'Download Word' }));

    expect(await screen.findByText('“Equivalent fractions” downloaded in Hillside plan.')).toBeInTheDocument();
    expect(mockState.exports[0].values).toContainEqual({ id: 't0r1c1', text: 'Why is 1/2 the same as 2/4?' });
    expect(click).toHaveBeenCalledTimes(1);
  });
});

describe('A Word default and a slides default (#1319)', () => {
  it('keeps the Word default when a deck becomes the slides default, and offers drafts a way in', async () => {
    mockState.templates = [
      mockTemplate({ name: 'Repton Template', status: 'ready' }),
      mockTemplate({ name: 'SRS Master', kind: 'pptx', status: 'ready' }),
      mockTemplate({ name: 'Copy before use', kind: 'pptx' }),
    ];
    const [word, deck, draft] = mockState.templates;
    mockState.defaultId = word.id;
    const { user } = renderStudio('/lesson-studio/templates');
    const mine = await screen.findByRole('list', { name: 'My lesson templates' });
    const rowOf = (name: string) => within(mine).getByRole('link', { name }).closest('li') as HTMLElement;
    expect(within(rowOf('Repton Template')).getByText('Your Word default')).toBeInTheDocument();

    await user.click(within(rowOf('SRS Master')).getByRole('button', { name: 'Use SRS Master as my default' }));
    expect(await screen.findByText('Your slides now download in this template. Your Word default stays as it was.')).toBeInTheDocument();
    expect(within(rowOf('SRS Master')).getByText('Your slides default')).toBeInTheDocument();
    expect(within(rowOf('Repton Template')).getByText('Your Word default')).toBeInTheDocument();
    expect(mockState).toMatchObject({ defaultId: word.id, slidesDefaultId: deck.id });

    // A draft is checked first: its button opens the check, where saving makes it the default.
    expect(within(rowOf('Copy before use')).getByRole('link', { name: 'Check Copy before use and use it as my default' })).toHaveAttribute('href', `/lesson-studio/templates/${draft.id}`);

    await user.click(screen.getByRole('button', { name: 'Use LessonStudio slides instead' }));
    expect(await screen.findByText('Your slides now download as LessonStudio slides.')).toBeInTheDocument();
    expect(mockState).toMatchObject({ defaultId: word.id, slidesDefaultId: '' });
  });

  it('opens a slides download on the slides default', async () => {
    mockState.templates = [mockTemplate({ name: 'Repton Template', status: 'ready' }), mockTemplate({ name: 'SRS Master', kind: 'pptx', status: 'ready' })];
    mockState.defaultId = mockState.templates[0].id;
    mockState.slidesDefaultId = mockState.templates[1].id;
    const { user } = renderStudio('/lesson-studio/lessons');
    const row = (await screen.findAllByRole('listitem')).find((item) => within(item).queryByRole('link', { name: 'Equivalent fractions' })) as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'More actions for Equivalent fractions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download' }));
    const dialog = await screen.findByRole('dialog', { name: 'Download lesson' });
    expect(await within(dialog).findByRole('radio', { name: /Repton Template/ })).toBeChecked();
    await user.click(within(dialog).getByRole('radio', { name: /PowerPoint slides/ }));
    expect(await within(dialog).findByRole('radio', { name: /SRS Master/ })).toBeChecked();
  });
});

describe('Template helpers', () => {
  const slot = (id: string, changes: Partial<TemplateSlot> = {}): TemplateSlot => ({
    id,
    location: '',
    context: '',
    original: id,
    maxChars: 300,
    slide: 1,
    group: '',
    role: 'field',
    field: 'starter',
    label: 'Starter',
    purpose: '',
    mode: 'replace',
    confidence: 1,
    needsConfirmation: false,
    ...changes,
  });

  it('shows a repeated strip once and edits it everywhere', () => {
    const slots = [slot('a', { group: 'g', needsConfirmation: true }), slot('b', { group: 'g', slide: 2 }), slot('c', { role: 'fixed' })];
    expect(reviewRows(slots, false).map((row) => [row.id, row.repeats])).toEqual([['a', 2]]);
    expect(reviewRows(slots, true)).toHaveLength(2);
    const edited = editSlot(slots, 'a', { field: 'learning_objectives' });
    expect(edited.map((item) => item.field)).toEqual(['learning_objectives', 'learning_objectives', 'starter']);
    expect(slotEdits(slots, edited).map((edit) => edit.id)).toEqual(['a', 'b']);
    // Confirming a flagged part unchanged still counts as an edit.
    expect(slotEdits(slots, slots).map((edit) => edit.id)).toEqual(['a']);
  });

  it('names a template file like the server', () => {
    expect(templateFilename('Hillside plan sample', 'pptx')).toBe('hillside-plan-sample.pptx');
    expect(templateFilename('!!!', 'docx')).toBe('template.docx');
  });
});
