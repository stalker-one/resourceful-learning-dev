/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertNoSeriousAxeViolations } from '../../../test/axe';
import { emptyDraft, tidyOverrides } from '../api';
import WorksheetTemplatesPage from '../pages/WorksheetTemplatesPage';
import TemplateBuilderPage from '../pages/TemplateBuilderPage';
import { useTemplateApi, type Recorded } from './fixtures';

/**
 * Each test here renders the whole builder — router, five steps, the block editor, the picture
 * library and the live preview — and then drives it through several interactions, every one of
 * which re-renders the lot. On this machine a single one of them already took 5.5s against the
 * default five second budget before this file grew, so whichever test happened to be slowest
 * failed rather than whichever test was wrong. The budget is the thing that was wrong.
 */
vi.setConfig({ testTimeout: 20_000 });

let calls: Recorded;

beforeEach(() => {
  calls = useTemplateApi();
});

afterEach(() => cleanup());

/** The list and the builder are separate pages now, so a test says which one it opened (#240). */
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/worksheet-templates" element={<WorksheetTemplatesPage />} />
        <Route path="/admin/worksheet-templates/new" element={<TemplateBuilderPage />} />
        <Route path="/admin/worksheet-templates/:id" element={<TemplateBuilderPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const openBuilder = (id = 't1') => renderAt(`/admin/worksheet-templates/${id}`);
const openList = () => renderAt('/admin/worksheet-templates');

const rowFor = (name: string) =>
  screen.getByRole('heading', { name }).closest('article') as HTMLElement;

const saveButton = () => screen.getAllByRole('button', { name: /^(Save|Create) template$/ })[0];

describe('a draft only carries what it changes', () => {
  it('drops empty groups so the defaults stay the defaults', () => {
    expect(tidyOverrides({})).toEqual({});
    expect(tidyOverrides({ type: {}, brand: { name: '' } })).toEqual({});
    expect(tidyOverrides({ type: { bodyPt: 13 }, brand: { name: '' } })).toEqual({
      type: { bodyPt: 13 },
    });
    expect(tidyOverrides({ challengeLabel: 'Stretch' })).toEqual({ challengeLabel: 'Stretch' });
    expect(emptyDraft('KS1')).toMatchObject({ keyStage: 'KS1', overrides: {} });
  });
});

describe('the templates list', () => {
  it('shows every template a school can see, and what each one covers', async () => {
    openList();
    expect(await screen.findByRole('heading', { name: 'Oakwood house style' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Platform default' })).toBeVisible();
    expect(screen.getByText(/KS3 · every year · every subject/)).toBeVisible();
  });

  it('gives every row a way to edit, preview, duplicate and delete it', async () => {
    openList();
    await screen.findByRole('heading', { name: 'Oakwood house style' });
    const row = rowFor('Oakwood house style');
    for (const action of ['Edit', 'Preview', 'Duplicate', 'Delete']) {
      expect(within(row).getByRole('button', { name: action })).toBeInTheDocument();
    }
  });

  it('will not let anyone delete the platform default from the list', async () => {
    // It is the floor every other template stands on; losing it is not a one-click mistake.
    openList();
    await screen.findByRole('heading', { name: 'Platform default' });
    expect(within(rowFor('Platform default')).getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('filters by key stage and by name', async () => {
    const user = userEvent.setup();
    openList();
    await screen.findByRole('heading', { name: 'Oakwood house style' });

    await user.selectOptions(screen.getByLabelText('Key stage'), 'KS1');
    expect(screen.queryByRole('heading', { name: 'Oakwood house style' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Platform default' })).toBeVisible();

    await user.selectOptions(screen.getByLabelText('Key stage'), '');
    await user.type(screen.getByLabelText('Search'), 'oakwood');
    expect(screen.queryByRole('heading', { name: 'Platform default' })).not.toBeInTheDocument();
  });

  it('duplicates and deletes through the API', async () => {
    const user = userEvent.setup();
    openList();
    await screen.findByRole('heading', { name: 'Oakwood house style' });

    await user.click(within(rowFor('Oakwood house style')).getByRole('button', { name: 'Duplicate' }));
    await waitFor(() => expect(calls.duplicated).toEqual(['t1']));

    await user.click(within(rowFor('Oakwood house style')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(calls.deleted).toEqual(['t1']));
  });

  it('has no serious or critical axe violations', async () => {
    const { container } = openList();
    await screen.findByRole('heading', { level: 1, name: /Worksheet templates/ });
    await assertNoSeriousAxeViolations(container);
  });
});

describe('the template builder', () => {
  it('opens on basic details and can reach any step', async () => {
    const user = userEvent.setup();
    openBuilder();
    expect(await screen.findByLabelText('Template name')).toHaveValue('Oakwood house style');

    await user.click(screen.getByRole('button', { name: /Style & branding/ }));
    expect(await screen.findByLabelText('School name')).toBeVisible();

    // An editor is not a wizard: you may have come back for one setting on an earlier step.
    await user.click(screen.getByRole('button', { name: /Basic details/ }));
    expect(await screen.findByLabelText('Template name')).toBeVisible();
  });

  it('keeps the preview beside the settings the whole way', async () => {
    const user = userEvent.setup();
    openBuilder();
    await waitFor(() => expect(calls.previews.length).toBeGreaterThan(0));
    expect(calls.previews[0]).toMatchObject({ keyStage: 'KS3' });

    const frame = await screen.findByTitle('Worksheet preview');
    expect(frame).toHaveAttribute('srcdoc', expect.stringContaining('Sample sheet'));
    // Rendered at A4 and scaled down, so nothing is cut off.
    expect(frame).toHaveAttribute('width', '794');
    expect(frame).toHaveAttribute('height', '1123');

    await user.click(screen.getByRole('button', { name: /Rules & behaviour/ }));
    expect(await screen.findByTitle('Worksheet preview')).toBeVisible();
  });

  it('saves only what the template changes', async () => {
    const user = userEvent.setup();
    openBuilder();
    await user.click(await screen.findByRole('button', { name: /Style & branding/ }));

    const body = await screen.findByLabelText('Body size (pt)');
    expect(body).toHaveValue(13);
    await user.clear(body);
    await user.type(body, '15');

    await user.click(saveButton());
    await waitFor(() => expect(calls.saved.length).toBe(1));
    expect((calls.saved[0].overrides as Record<string, unknown>).type).toEqual({ bodyPt: 15 });
  });

  it('starts a new template with the four blocks and nothing else (#264)', async () => {
    const user = userEvent.setup();
    renderAt('/admin/worksheet-templates/new');
    await user.type(await screen.findByLabelText('Template name'), 'Year 8 science');
    await user.click(saveButton());

    await waitFor(() => expect(calls.saved.length).toBe(1));
    expect(calls.saved[0]).toMatchObject({
      name: 'Year 8 science',
      overrides: {
        blocks: [
          { id: 'title', kind: 'title' },
          { id: 'multiple-choice', kind: 'multiple-choice' },
          { id: 'short-questions', kind: 'short-questions' },
          { id: 'well-done', kind: 'well-done' },
        ],
      },
    });
    // Nothing else is set: a new template still only carries what it changes.
    expect(Object.keys(calls.saved[0].overrides as object)).toEqual(['blocks']);
  });

  it('loads year groups from the key stage, then subjects from the pair (#236)', async () => {
    const user = userEvent.setup();
    openBuilder();

    const year = (await screen.findByLabelText('Year group')) as HTMLSelectElement;
    await waitFor(() =>
      expect(within(year).getByRole('option', { name: 'Year 8' })).toBeInTheDocument(),
    );
    expect(within(year).getByRole('option', { name: 'Every year' })).toBeInTheDocument();

    const subject = screen.getByLabelText('Subject') as HTMLSelectElement;
    await waitFor(() =>
      expect(within(subject).getByRole('option', { name: 'Science' })).toBeInTheDocument(),
    );
    await user.selectOptions(year, 'Year 8');
    await waitFor(() =>
      expect(within(subject).queryByRole('option', { name: 'Science' })).not.toBeInTheDocument(),
    );
  });

  it('has no serious or critical axe violations', async () => {
    const { container } = openBuilder();
    await screen.findByLabelText('Template name');
    await assertNoSeriousAxeViolations(container);
  });
});

describe('arranging the blocks', () => {
  const layoutStep = async (user: ReturnType<typeof userEvent.setup>, id = 't1') => {
    openBuilder(id);
    await user.click(await screen.findByRole('button', { name: /Layout & sections/ }));
  };

  /** Adding a block opens its settings, so the palette gives way; close them to add another. */
  const place = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    await user.click(await screen.findByRole('button', { name: new RegExp(`Add ${label}`) }));
    await user.click(await screen.findByRole('button', { name: 'Close block settings' }));
  };

  it('places blocks from the palette, in the order they are added (#224)', async () => {
    const user = userEvent.setup();
    await layoutStep(user);
    await place(user, 'Worked Example');
    await place(user, 'Short Questions');

    await user.click(saveButton());
    await waitFor(() => expect(calls.saved.length).toBe(1));
    expect((calls.saved[0].overrides as Record<string, unknown>).blocks).toEqual([
      { id: 'worked-example', kind: 'worked-example' },
      { id: 'short-questions', kind: 'short-questions' },
    ]);
  });

  it('only offers the group the tab asks for', async () => {
    const user = userEvent.setup();
    await layoutStep(user);
    await user.click(await screen.findByRole('button', { name: 'Fun' }));
    expect(screen.getByRole('button', { name: /Add Well Done Panel/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add Short Questions/ })).not.toBeInTheDocument();
  });

  it('moves a block', async () => {
    const user = userEvent.setup();
    await layoutStep(user);
    await place(user, 'Worked Example');
    await place(user, 'Short Questions');

    await user.click(screen.getByRole('button', { name: 'Move Short Questions up' }));
    await user.click(saveButton());
    await waitFor(() => expect(calls.saved.length).toBe(1));
    expect((calls.saved[0].overrides as Record<string, unknown>).blocks).toEqual([
      { id: 'short-questions', kind: 'short-questions' },
      { id: 'worked-example', kind: 'worked-example' },
    ]);
  });

  it('opens an arrangement the school already saved', async () => {
    const user = userEvent.setup();
    await layoutStep(user, 't2');
    expect(
      await screen.findByRole('button', { name: /Settings for Picture Question/ }),
    ).toBeVisible();
    // What was saved, not the starting four (#264).
    expect(screen.queryByRole('button', { name: /Settings for Multiple Choice/ })).toBeNull();
  });

  it('starts a new template with four blocks rather than an empty sheet (#264)', async () => {
    const user = userEvent.setup();
    renderAt('/admin/worksheet-templates/new');
    await user.click(await screen.findByRole('button', { name: /Layout & sections/ }));

    for (const name of ['Title / Header', 'Multiple Choice', 'Short Questions', 'Well Done Panel']) {
      expect(await screen.findByRole('button', { name: new RegExp(`Settings for ${name}`) }))
        .toBeVisible();
    }
    expect(screen.queryByText(/Nothing placed/)).toBeNull();
  });

  it('places the same block twice, each with its own settings (#264)', async () => {
    const user = userEvent.setup();
    await layoutStep(user);
    await place(user, 'Short Questions');
    await place(user, 'Short Questions');

    await user.click(saveButton());
    await waitFor(() => expect(calls.saved.length).toBe(1));
    expect((calls.saved[0].overrides as Record<string, unknown>).blocks).toEqual([
      { id: 'short-questions', kind: 'short-questions' },
      { id: 'short-questions-2', kind: 'short-questions' },
    ]);
  });

  it('keeps a block in the palette once it is placed, so it can be placed again', async () => {
    const user = userEvent.setup();
    await layoutStep(user);
    await place(user, 'Short Questions');
    expect(screen.getByRole('button', { name: /Add Short Questions/ })).toBeInTheDocument();
  });
});

describe('what one block does (#242)', () => {
  const openBlockSettings = async (user: ReturnType<typeof userEvent.setup>) => {
    openBuilder('t2');
    await user.click(await screen.findByRole('button', { name: /Layout & sections/ }));
    await user.click(await screen.findByRole('button', { name: /Settings for Picture Question/ }));
  };

  it('sets the columns, the colour and whether it may carry pictures', async () => {
    const user = userEvent.setup();
    await openBlockSettings(user);

    await user.selectOptions(screen.getByLabelText('Columns inside the block'), '3');
    await user.selectOptions(screen.getByLabelText('Colour'), 'success');
    // Three meanings, so three choices (#324): when needed, always, never.
    await user.selectOptions(screen.getByLabelText('Pictures'), 'never');

    await user.click(saveButton());
    await waitFor(() => expect(calls.saved.length).toBe(1));
    expect((calls.saved[0].overrides as Record<string, unknown>).blocks).toEqual([
      {
        id: 'picture-question',
        kind: 'picture-question',
        span: 'full',
        columns: 3,
        colour: 'success',
        images: false,
      },
    ]);
  });

  it('can ask a block for a picture on every question (#324)', async () => {
    const user = userEvent.setup();
    await openBlockSettings(user);

    await user.selectOptions(screen.getByLabelText('Pictures'), 'always');

    await user.click(saveButton());
    await waitFor(() => expect(calls.saved.length).toBe(1));
    const blocks = (calls.saved[0].overrides as Record<string, unknown>)
      .blocks as Array<Record<string, unknown>>;
    expect(blocks[0].images).toBe(true);
  });

  it('asks for the content itself only when the block is static', async () => {
    // `delay: null` types the content in one go: every keystroke otherwise re-renders the whole
    // builder, which is seconds of nothing being tested.
    const user = userEvent.setup({ delay: null });
    await openBlockSettings(user);

    // A dynamic block has nothing to type: its content is whatever the learner picked.
    expect(screen.queryByLabelText('Content')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Where the content comes from'), 'static');
    await user.type(await screen.findByLabelText('Content'), 'Read each question twice.');

    await user.click(saveButton());
    await waitFor(() => expect(calls.saved.length).toBe(1));
    expect((calls.saved[0].overrides as Record<string, unknown>).blocks).toEqual([
      {
        id: 'picture-question',
        kind: 'picture-question',
        span: 'full',
        source: 'static',
        content: 'Read each question twice.',
      },
    ]);
  });

  it('offers no way to edit the questions themselves', async () => {
    // The questions, their difficulty and their marks belong to the generator and the curriculum.
    const user = userEvent.setup();
    await openBlockSettings(user);
    for (const forbidden of [/difficulty/i, /^marks$/i, /question text/i]) {
      expect(screen.queryByLabelText(forbidden)).not.toBeInTheDocument();
    }
  });
});

describe('what acts on the whole template (#271)', () => {
  it('keeps export and import in the header, not inside step 1', async () => {
    const user = userEvent.setup();
    renderAt('/admin/worksheet-templates/new');
    await screen.findByLabelText('Template name');

    expect(screen.getByRole('button', { name: /Export JSON/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Import JSON/ })).toBeInTheDocument();
    // They used to sit under a "Files" heading in the Basic details card.
    expect(screen.queryByText('Files')).toBeNull();

    // And they stay there on every step, because they act on the template, not the step.
    await user.click(screen.getByRole('button', { name: /Review & publish/ }));
    expect(screen.getByRole('button', { name: /Export JSON/ })).toBeInTheDocument();
  });

  it('offers save and reset on the last step instead of a Next that can never fire', async () => {
    const user = userEvent.setup();
    openBuilder('t1');
    await user.click(await screen.findByRole('button', { name: /Review & publish/ }));

    expect(screen.queryByRole('button', { name: /^Next$/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reset to defaults' })).toBeEnabled();
    expect(screen.getAllByRole('button', { name: /^Save template$/ }).length).toBeGreaterThan(0);
    // Back is untouched.
    expect(screen.getByRole('button', { name: /Back/ })).toBeEnabled();
  });

  it('gives an imported template ids for its blocks (#263)', async () => {
    // A file exported before blocks could repeat has none, and every row is addressed by id.
    const user = userEvent.setup();
    renderAt('/admin/worksheet-templates/new');
    await screen.findByLabelText('Template name');

    const older = JSON.stringify({
      name: 'From a file',
      keyStage: 'KS2',
      overrides: { blocks: [{ kind: 'short-questions' }, { kind: 'short-questions' }] },
    });
    const file = new File([older], 'template.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText('Import a template as JSON'), file);

    await waitFor(() => expect(screen.getByLabelText('Template name')).toHaveValue('From a file'));
    await user.click(screen.getByRole('button', { name: /Layout & sections/ }));
    // Two rows, each openable on its own — which only works if they were given separate ids.
    const rows = await screen.findAllByRole('button', { name: /Settings for Short Questions/ });
    expect(rows).toHaveLength(2);
  });
});
