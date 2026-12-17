import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { useState } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { getSectionContent, importSectionContent } from '../api';
import { AiUploadAdmin } from '../components/admin/AiUploadAdmin';
import { ContentEditor } from '../components/admin/ContentEditor';
import { SectionContentAdmin } from '../components/admin/SectionContentAdmin';
import { conform } from '../content/templates';
import { englishHubHandlers } from '../mock/handlers';

const server = setupServer(...englishHubHandlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

let n = 0;
function article() {
  n += 1;
  return { id: `article-u${n}`, title: 'Macbeth', slug: 'macbeth', kind: 'play' as const };
}

function renderUpload() {
  const onOpen = vi.fn();
  render(<AiUploadAdmin article={article()} onOpen={onOpen} pollMs={10} />);
  return onOpen;
}

// A file upload goes the same way; MSW in jsdom cannot read a File out of a multipart body.
describe('Upload Content with AI (#989)', () => {
  it('lets the AI decide the section, then fills it as a draft to review', async () => {
    const user = userEvent.setup();
    const onOpen = renderUpload();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
    await user.type(screen.getByLabelText('…or paste the text'), 'Theme one: Ambition');
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByText(/This looks like/)).toHaveTextContent('This looks like Themes');
    await user.click(screen.getByRole('button', { name: /Fill Themes/ }));

    expect(await screen.findByText(/Themes is filled/)).toBeVisible();
    expect(screen.getByText(/Found: 1 themes/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Review and publish Themes/ }));
    expect(onOpen).toHaveBeenCalledWith('themes');
  });

  it('goes straight to the section the admin chose', async () => {
    const user = userEvent.setup();
    const onOpen = renderUpload();
    await user.selectOptions(screen.getByLabelText('Section'), 'characters');
    await user.type(screen.getByLabelText('…or paste the text'), 'Macbeth: a soldier');
    await user.click(screen.getByRole('button', { name: 'Upload to Characters' }));

    expect(await screen.findByText(/Characters is filled/)).toBeVisible();
    expect(screen.queryByText(/This looks like/)).toBeNull();
    await user.click(screen.getByRole('button', { name: /Review and publish Characters/ }));
    expect(onOpen).toHaveBeenCalledWith('characters');
  });

  it('shows the Overview draft to check, then publishes it into the Overview parts', async () => {
    const user = userEvent.setup();
    renderUpload();
    await user.selectOptions(screen.getByLabelText('Section'), 'overview');
    await user.type(screen.getByLabelText('…or paste the text'), 'Macbeth at a glance');
    await user.click(screen.getByRole('button', { name: /Upload to Overview/ }));

    expect(await screen.findByText('Overview draft')).toBeVisible();
    // The draft is a form: every part's fields, ready to change before publishing.
    expect(screen.getAllByLabelText('Genre')[0]).toHaveValue('Tragedy');
    await user.click(screen.getByRole('button', { name: /Publish to overview/ }));
    expect(await screen.findByText(/Hero banner, Key facts/)).toBeVisible();
  });
});

describe('a study page’s own editor (#989)', () => {
  it('sends the admin to Upload Content with AI when nothing is there yet', async () => {
    const user = userEvent.setup();
    const onUpload = vi.fn();
    render(<SectionContentAdmin article={article()} section="context" onUpload={onUpload} />);
    expect(await screen.findByText('Nothing has been uploaded for this page yet.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Upload Content with AI/ }));
    expect(onUpload).toHaveBeenCalledWith('context');
  });

  it('says when learners still see the last published version of a re-upload', async () => {
    const a = article();
    server.use(
      http.get('*/api/english-hub/admin/articles/:id/section-content/:section', () =>
        HttpResponse.json({
          sectionKey: 'final-quiz',
          status: 'draft',
          hasContent: true,
          liveOnSite: true,
          data: { quiz: { key: 'final', kind: 'final', title: 'Final Quiz', questions: [] } },
          warnings: [],
          publishedAt: null,
          import: { status: 'succeeded', percent: 100, stage: 'done', error: null, source: null },
        }),
      ),
    );

    render(<SectionContentAdmin article={a} section="final-quiz" onUpload={vi.fn()} />);
    expect(await screen.findByText('New draft — learners still see the last published version')).toBeVisible();
    expect(screen.getByRole('button', { name: /Publish to replace it/ })).toBeVisible();
  });

  it('edits what the AI filled, saves it and publishes it', async () => {
    const user = userEvent.setup();
    const a = article();
    const form = new FormData();
    form.set('text', 'Macbeth: a soldier');
    await importSectionContent(a.id, 'characters', form);
    await getSectionContent(a.id, 'characters');
    await getSectionContent(a.id, 'characters');

    render(<SectionContentAdmin article={a} section="characters" onUpload={vi.fn()} />);
    expect(await screen.findByText('Draft — not on the site yet')).toBeVisible();
    const editor = screen.getByRole('region', { name: 'Edit content' });
    await user.click(within(editor).getByRole('button', { name: /Macbeth/, expanded: false }));
    const name = within(editor).getAllByLabelText('Name')[0]!;
    await user.clear(name);
    await user.type(name, 'Macbeth the soldier');

    // Publishing waits for the edit to be saved.
    expect(screen.getByRole('button', { name: /Publish/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');
    const saved = await getSectionContent(a.id, 'characters');
    expect((saved.data?.characters as { name: string }[])[0]!.name).toBe('Macbeth the soldier');

    await user.click(screen.getByRole('button', { name: /Publish/ }));
    await waitFor(() => expect(screen.getByText('Live on the site')).toBeVisible());
    expect(screen.getByRole('link', { name: /Open learner page/ })).toHaveAttribute('href', '/english-hub/macbeth/characters');
  });
});

function Editor({ initial }: { initial: Record<string, unknown> }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ContentEditor value={value} onChange={setValue} />
      <output data-testid="json">{JSON.stringify(value)}</output>
    </>
  );
}

describe('the content form', () => {
  it('edits any shape: text, lists of items, lists of words and pictures', async () => {
    const user = userEvent.setup();
    render(
      <Editor
        initial={{
          title: 'Themes',
          themes: [{ key: 'ambition', title: 'Ambition', imageUrl: '', imageBrief: 'A crown in shadow' }],
          tags: ['power'],
        }}
      />,
    );
    const json = () => JSON.parse(screen.getByTestId('json').textContent ?? '{}') as Record<string, unknown>;

    await user.type(screen.getByLabelText('Title'), '!');
    expect(json().title).toBe('Themes!');

    await user.click(screen.getByRole('button', { name: /Ambition/, expanded: false }));
    expect(screen.getByText('Suggested picture: A crown in shadow')).toBeVisible();
    expect(screen.getByText('ambition')).toBeVisible();

    const adds = screen.getAllByRole('button', { name: /Add/ });
    await user.click(adds[adds.length - 1]!);
    expect(json().tags).toEqual(['power', '']);
  });

  it('conforms imported content to the page shape', () => {
    const template = { title: '', count: 0, tags: [''], nested: { ok: false }, items: [{ name: '', quote: { text: '' } }] };
    expect(conform({ title: 7, items: [{ name: 'A' }], extra: 1 }, template)).toEqual({
      title: '7',
      count: 0,
      tags: [],
      nested: { ok: false },
      items: [{ name: 'A', quote: { text: '' } }],
      extra: 1,
    });
  });
});
